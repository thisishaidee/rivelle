# Rivelle contract notes

One Soroban contract, `Rivelle`, in `contracts/rivelle/src/lib.rs`, with unit
tests in `contracts/rivelle/src/test.rs`. Local and testnet only. The
contract is deployed on Stellar testnet for the proof run, see
docs/deployments.md. No real money should ever touch this build without
an audit.

## Toolchain and sources checked Dec 22, 2026

- `soroban-sdk` 30.1.0, pinned in `contracts/Cargo.toml`. Official docs list
  Smart Contract Rust SDK 30.0.0 for Protocol 30 on testnet and mainnet, and
  the coordinator confirmed crates.io max stable 30.1.0 on Dec 18, 2026,
  matching Stellar CLI 30.1.0. The 30.x line is the right one either way.
  https://developers.stellar.org/docs/networks/software-versions
- Setup: Rust 1.91 or higher for soroban-sdk 30, `wasm32v1-none` target, and
  build with `stellar contract build` using a CLI whose major version is at
  least the SDK major version. Plain `cargo build` for the wasm target is
  refused by soroban-sdk 28 and later.
  https://developers.stellar.org/docs/build/smart-contracts/getting-started/setup
  https://developers.stellar.org/docs/build/smart-contracts/getting-started/hello-world
- Token calls: `token::TokenClient::new(env, &token_address).transfer(...)`,
  amounts are i128 in the token smallest unit, and the token address is the
  deployed Stellar Asset Contract address for USDC, not the issuer. A failed
  transfer fails the whole call, which is what makes payment atomic. Tests
  register a mock SAC with `env.register_stellar_asset_contract_v2(issuer)`
  and mint with `token::StellarAssetClient`.
  https://developers.stellar.org/docs/build/guides/tokens/stellar-asset-contract
- Storage and lifetime: instance storage for admin, token, pause and id
  counters; persistent storage for vaults, merchants, orders, payments,
  shares, queue and claimable balances. Reads and writes do not extend
  lifetime, so the contract calls `extend_ttl(threshold, extend_to)` on the
  instance and on each persistent record it touches, and exposes
  `bump_payment`, `bump_vault` and `bump_merchant` for a keeper.
  https://developers.stellar.org/docs/build/guides/archival/keep-data-alive
  https://developers.stellar.org/docs/build/smart-contracts/getting-started/storing-data
  https://developers.stellar.org/docs/build/guides/archival/extending-wasm-ttl
- Auth: `address.require_auth()` for the actor of each entry point, checked
  against the stored manager, merchant, buyer or arbiter where the role
  matters. Tests use `env.mock_all_auths()`.
  https://developers.stellar.org/docs/build/guides/auth/check-auth-tutorials
  https://developers.stellar.org/docs/build/guides/testing/test-environment
- Events: `#[contractevent]` structs with `#[topic]` filter fields, published
  with `.publish(&env)`. The older `env.events().publish` is deprecated.
  https://developers.stellar.org/docs/build/guides/events/publish
  https://developers.stellar.org/docs/build/smart-contracts/example-contracts/events
- Ledger time: `env.ledger().timestamp()` for every deadline, set in tests
  with `env.ledger().set_timestamp(...)` from the testutils `Ledger` trait.

## Money model

Amounts are i128 base units. Stellar USDC has 7 decimals, so 1 USDC is
10_000_000 units. The contract keeps its own accounting and never trusts its
token balance, so a direct donation to the contract address changes nothing.

Three pots, tracked separately:

1. Vault assets per vault: `total_assets` is unreserved plus vault reserved.
   `reserved` is the sum of vault slices on open payments. Gross unreserved
   is `total_assets - reserved`. Money available for new payments or ordinary
   withdrawals is gross unreserved minus the current value of queued shares.
2. Merchant bond per vault and merchant: `free_bond` plus bond slices
   reserved inside payment records.
3. Dispute deposits held inside payment records, and claimable credits.

Buyer refunds, returned deposits and arbiter pay are credited to a claimable
balance and withdrawn with `claim`. That way one recipient who cannot receive
a transfer right now never freezes settlement. The merchant payout at payment
time is a direct transfer, and the whole payment reverts if it fails. Bond
withdrawals, share withdrawals, exit claims and claims are direct transfers
to the caller who asked for them.

## Shares and exit queue

Share pricing uses a virtual offset: shares minted are
`floor(amount * (total_shares + 1_000_000) / (total_assets + 1))`, and assets
for shares are the mirror image with floor rounding. The offset plus floor
rounding keeps dust with the vault and makes the first depositor donation
attack unprofitable. There is a test for that attack.

Fees raise `total_assets`, so share value rises. Vault paid claim losses lower
`total_assets`, so share value falls. Reserved money is inside `total_assets`
but outside available money, so it can never be withdrawn while reserved.

`request_exit` moves shares into the queue. Queued shares back no new payments
from that moment, because available money subtracts their current value. They
still share fees and losses until paid, since their value floats with the
share price. `claim_exit` pays the lesser of the current queued value and
gross unreserved money, burns the matching shares, and can be called again as
reserves release. Queue order between different depositors is first come in
practice, because each claim takes from the same free pool. A strict first in
first out queue is a known gap, listed below.

## Merchant application

States: `None` (bond posted before applying), `Submitted`, `UnderReview`,
`ApprovedPending`, `Active`, `Rejected`, `Suspended`.

`apply(vault, merchant, profile_hash, requested_limit, bond_offered)` stores
the application. Profile text lives off chain. Bond offered is a statement of
intent; actual bond moves with `post_bond`, which works any time, before or
after activation, and `withdraw_bond` only ever touches free bond.

`approve_merchant` sets terms: limit, bond ratio bps, fee bps, dispute window
seconds, response seconds, ruling seconds, arbiter and backup arbiter. The
ruling period is `ruling_secs`, given first to the arbiter and then to the
backup. Activation time is now plus dispute window plus response plus two
ruling periods, the longest life of a payment, so depositors can join the exit
queue before new cover starts. `activate_merchant` needs the delay served and
free bond above zero. Application alone, approval alone and a served delay
without activation all grant no cover. Payment checks `Active` every time.

`reject_merchant` stores a reason hash, and a rejected merchant can apply
again. `suspend_merchant` is immediate. `resume_merchant` goes back through
the approval delay, there is no instant unsuspend. `set_limit` lowers at once
and parks a raise as pending for the same delay, applied by anyone with
`apply_pending_limit` once the time passes.

## Payment

`create_order(vault, merchant, amount, reference_hash, expiry)` reserves
nothing. `pay(order, buyer)` does the real work:

1. Pause check, buyer auth, order unpaid and unexpired, merchant active.
2. Bond slice `b = ceil(A * bond_bps / 10000)`, vault slice `v = A - b`,
   fee `ceil(A * fee_bps / 10000)`. Ceil rounding means the bond slice and
   the fee are never under collected by a fraction of a unit.
3. Checks, all before any money moves: free bond at least `b`; room under the
   limit, which is limit minus open vault slices minus cumulative vault
   losses, at least `v`; available vault money at least `v`.
4. Reserve `b` from free bond and `v` from vault unreserved. Only then add
   the fee to vault assets as unreserved money. The fee never counts toward
   the cover of the payment that produced it. There is a test where the vault
   holds exactly `v - fee` and payment fails, then holds exactly `v` and
   payment succeeds leaving only the fee unreserved.
5. Copy terms into the payment record, including arbiters and the dispute
   deposit: 5 percent of `A` rounded up, at least 1 USDC (10_000_000 units),
   at most 25 USDC (250_000_000 units).
6. Pull `A` from the buyer, push `A - fee` to the merchant at once. Any
   failed transfer reverts everything, reserve included.

## Disputes

States: `Open`, `Disputed`, `Answered`, `Settled`, `Closed`, `Refunded`.
Deadlines are ledger timestamps. Opening and answering are allowed at the
deadline second; the follow up actions open after it.

- `open_dispute` by the buyer inside the window, posting the deposit and an
  evidence hash. Evidence files live off chain.
- `answer_dispute` by the merchant inside the response time, posting the
  matching deposit from free bond (`from_free_bond = true`) or pulled from
  the merchant wallet, with an evidence hash.
- `claim_silent_win` by anyone after the response deadline with no answer:
  full refund of the amount still refundable, bond slice first then vault,
  plus the buyer deposit back, all as claimable credit.
- `rule` by the arbiter inside the first ruling period, or the backup arbiter
  inside the second. Award `x` pays `min(x, bond slice)` from bond and the
  rest from the vault. Only the vault paid part counts as a merchant loss.
  Unused slices are released. Deposit costs: award zero means the buyer
  deposit pays the arbiter and the merchant deposit returns; full award means
  the merchant deposit pays the arbiter and the buyer deposit returns; partial
  award means each side forfeits half its deposit to the arbiter and gets
  half back, with the odd unit of an uneven deposit staying with its owner.
- `claim_lapsed` by anyone after the backup deadline with no ruling:
  buyer refunded in full from reserve, bond first then vault, both
  deposits return in full. Arbiter failure never costs the buyer.
- `voluntary_refund` by the merchant from their own wallet any time before
  settlement. It releases vault cover first, then bond cover, credits the
  buyer, and a full refund of the amount still refundable closes the payment
  and returns any deposits. It never touches the reserve as a source.
- `close_expired` by anyone after the dispute window with no dispute: reserve
  releases untouched.

Pause blocks `pay` only. Disputes, refunds, claims, bond withdrawals and
share withdrawals all keep working while paused, and there is a test.

## Events

PausedChanged, VaultCreated, Deposited, Withdrawn, ExitRequested, ExitClaimed,
ApplicationSubmitted, ApplicationReviewed, MerchantApproved, MerchantRejected,
MerchantActivated, MerchantSuspended, LimitChanged, LimitPending, BondPosted,
BondWithdrawn, OrderCreated, PaymentMade, DisputeOpened, DisputeAnswered,
Ruled, SilentWin, ClaimLapsed, VoluntaryRefund, PaymentClosed, ClaimWithdrawn,
FaucetFunded, FaucetClaimed.
Ids a reader filters by are topics; amounts and resulting state are data.

## Tests

`cargo test` in `contracts/`, using the SDK test host, a mock SAC token and
mocked auth. Coverage: full reserve and instant payout, fee not counting
toward own cover, bond first partial award with deposit split, false claim
costing the deposit, silent merchant losing, backup arbiter and lapse,
application granting no cover before activation, rejection and reapply,
reserved withdrawal refused for bond and shares, loss counted limit blocking
a collusion repeat, exit queue blocking new cover and paying as reserves
release, share value up on fees and down on losses, first depositor donation
attack, voluntary refund releasing vault cover first, pause scope, closing an
expired window, limit raise delay with immediate lower and suspend, deposit
clamp, and whole payment failure on short bond.

## Known gaps and choices to revisit

- `init` is a normal entry point, not a constructor, so deploy tooling calls
  it right after deploy. Whoever calls it first sets admin and token, so the
  deploy script must call it in the same breath as deployment. Moving to a
  constructor is the cleaner production shape.
- Exit queue claims are not strict first in first out across depositors. Each
  claim takes the lesser of its queued value and gross unreserved money.
- Returned merchant dispute deposits are claimable credits even when the
  deposit came from free bond. The merchant claims them, then can repost as
  bond. Crediting straight back to free bond is a possible refinement.
- Storage lifetime bump is fixed at extend to 200_000 ledgers when at or below
  100_000. Very long dispute windows need the keeper bump functions, and rent
  cost on testnet should be watched during the demo.
- No Blend, no cross chain logic and no passkey account logic in this
  contract. Those sit outside the cover engine by design.
- Terms are validated for sanity (limit above zero, bond bps at most 10000,
  fee bps below 10000, windows above zero, distinct arbiters) but there is no
  probation cap in code. Demo terms should set a small first limit.
- One token for the whole contract, set at init. Every vault uses the same
  USDC SAC.
