# Rivelle architecture

Status labels used in this file: **proved** means a testnet transaction
or a passing test backs the claim, **simulated** means the web demo shows
it with labelled demo state, **roadmap** means designed or researched but
not proved. Numbers and hashes live in `docs/deployments.md`. Story proof
lives in `docs/evidence-matrix.md`. Method names live in
`docs/contract-interface.md`.

## Shape of the system

One Soroban contract, `Rivelle`, in `contracts/rivelle/src/lib.rs`, holds
vaults, merchant records, orders, payments, shares, exit queue and
claimable balances. One token for the whole contract, set at `init`. In
the proof run that token is a labelled demo token. In production shape it
would be the Circle USDC Stellar Asset Contract. That swap is roadmap
until a Circle USDC proof run lands.

Around the contract:

- `web/` phone first frontend with live Soroban contract reads and proof
  links. Placeholder figures remain on some screens. Checkout payment link,
  merchant page, manager page, buyer dispute view, proof runner.
- `spikes/cctp/` cross chain code and tests. Roadmap for real transfers.
- `scripts/` testnet proof runner and the no keys verify script. Proved.
- Evidence files stay off chain. Only evidence hashes go on chain.

## Cover maths

For a payment of amount `A` under merchant terms with bond ratio
`bond_bps` and fee `fee_bps`, both in basis points:

- Bond slice `b = ceil(A * bond_bps / 10000)`, taken from merchant free
  bond. Ceil rounding means the bond slice is never short by a fraction.
- Vault slice `v = A - b`, reserved from available vault money.
- Fee `f = ceil(A * fee_bps / 10000)`. Buyer pays `A`. Merchant receives
  `A - f` at once, in the same transaction.
- Cover check happens before the fee is added. The fee never counts
  toward cover for the payment that produced it. Proved by unit test
  `fee_never_counts_toward_own_cover`.
- Every open payment is fully reserved: `b + v` equals the amount still
  refundable. Reserved money cannot be withdrawn or invested. Proved on
  testnet and by unit test `reserved_money_cannot_be_withdrawn`.
- Purchase terms are copied into the payment record at payment time:
  bond ratio, fee, dispute window, response time, ruling time, arbiters,
  deposit amount. Later merchant or manager changes never alter an open
  purchase.

Merchant room under a vault limit:

    room = limit - open vault slices - cumulative vault losses

Only the amount actually paid from the vault counts as a loss. Bond paid
refunds do not eat the limit. Counting losses caps collusion: a merchant
and fake buyer pair can drain at most the approved limit from the vault
until the manager deliberately raises it. Proved on testnet by the
collusion cap refusal and by unit test
`loss_counted_limit_blocks_collusion_repeat`.

Available vault money for new cover or ordinary withdrawal:

    available = total_assets - reserved - current value of queued shares

Queued exit money backs no new payments from the moment exit is
requested.

## Vault shares and exit queue

Depositors receive shares. Share price uses a virtual offset to block
first depositor donation manipulation, with floor rounding so dust stays
with the vault:

    shares minted = floor(amount * (total_shares + 1_000_000)
                          / (total_assets + 1))
    assets for shares = floor(shares * (total_assets + 1)
                              / (total_shares + 1_000_000))

Fees raise `total_assets`, so share value rises. Vault paid claim losses
lower `total_assets`, so share value falls. Proved by unit tests
`share_value_rises_on_fees_and_falls_on_losses` and
`first_depositor_cannot_steal_with_a_donation`.

Exit flow: `request_exit` moves shares into the queue. Queued shares
still share fees and losses until paid. `claim_exit` pays the lesser of
current queued value and gross unreserved money, burns matching shares,
and can be called again as reserves release. Known limit: queue claims
are not strict first in first out across depositors. Each claim takes
from the same free pool. A strict queue is roadmap.

## Merchant application and approval delay

States: `None`, `Submitted`, `UnderReview`, `ApprovedPending`, `Active`,
`Rejected`, `Suspended`.

Flow: merchant applies with profile hash, requested limit and bond
offered. Manager reviews, then approves with limit, bond ratio, fee,
dispute window, response time, ruling time, arbiter and backup arbiter,
or rejects with a reason hash. Approval alone grants no cover.

Activation waits for a delay equal to the longest life of a payment
under those terms:

    delay = dispute_window + response_secs + ruling_secs + ruling_secs

The second ruling period is the backup arbiter window. Depositors who
object to a new merchant or a limit raise can join the exit queue during
the delay, and queued money backs no new payments, so it can leave
before the risky approval takes effect. Lowering a limit and suspending
a merchant take effect at once. Resuming a suspended merchant goes back
through the delay. There is no probation cap in code yet, so demo terms
should set a small first limit. Proved on testnet by the application
story and unit tests `application_grants_no_cover_before_activation`,
`rejected_application_and_reapply` and
`limit_raise_waits_lower_and_suspend_are_immediate`.

Cover starts only when all of these hold: merchant active, enough free
bond for the bond slice, enough room under the loss counted limit, and
enough available vault money. If any check fails, the whole payment
fails and no money moves.

## Dispute flow

Payment states: `Open`, `Disputed`, `Answered`, `Settled`, `Closed`,
`Refunded`. Deadlines are ledger timestamps. Opening and answering are
allowed at the deadline second. Follow up actions open after it.

1. Buyer opens a dispute inside the dispute window with `open_dispute`,
   posting a deposit and an evidence hash. Deposit is 5 percent of price
   rounded up, at least 1 USDC, at most 25 USDC, fixed in payment terms.
2. Merchant answers inside the response time with `answer_dispute`,
   posting a matching deposit from free bond or from the merchant wallet,
   with an evidence hash.
3. Silent merchant: after the response deadline with no answer, anyone
   calls `claim_silent_win`. Buyer gets the full amount still refundable,
   bond slice first then vault, plus the buyer deposit back, as claimable
   credit. Proved on testnet.
4. Answered dispute: arbiter rules inside the first ruling period, or
   backup arbiter inside the second, with `rule(payment_id, arbiter,
   award)`. Award can be full, partial or zero. Bond pays first, vault
   pays the rest. Only the vault paid part counts as a merchant loss.
   Unused slices release.
5. Deposit costs: zero award means buyer deposit pays the arbiter and
   merchant deposit returns. Full award means merchant deposit pays the
   arbiter and buyer deposit returns. Partial award splits the cost,
   each side forfeits half its deposit, odd unit stays with its owner.
   Proved by unit test `bond_first_partial_award_splits_deposit_cost`
   and on testnet for full and zero awards.
6. Both arbiters miss: anyone calls `claim_lapsed` after the backup
   deadline. Arbiter failure is not the buyer fault, so the buyer is
   refunded in full from reserve, bond first then vault, and both
   deposits return. Proved by unit test `backup_arbiter_then_lapse`.
7. Voluntary refund: merchant refunds from their own wallet with
   `voluntary_refund`, never from reserve. It releases vault cover first,
   then bond cover, credits the buyer, and a full refund closes the
   payment and returns deposits. Proved by unit test
   `voluntary_refund_releases_vault_cover_first`.
8. Quiet window: anyone calls `close_expired` after the dispute window
   with no dispute. Reserve releases untouched. Proved by unit test
   `close_expired_releases_reserve_untouched`.

Refunds, returned deposits and arbiter pay are claimable credits
withdrawn with `claim`, so one blocked recipient cannot freeze
settlement. Merchant payout at payment time is a direct transfer, and a
failed transfer reverts the whole payment, reserve included.

Emergency pause: `set_paused` blocks new payments only. Disputes,
refunds, claims, bond withdrawals and share withdrawals keep working.
Proved by unit test `pause_blocks_new_payments_only`.

## CCTP decimal and hook risks

Roadmap. No real CCTP transfer has been proved yet. Verified facts and
sources live in `docs/cctp-passkey-notes.md`. Spike code lives in
`spikes/cctp/` with 37 tests.

Decimal risk: Stellar USDC has 7 decimals. CCTP messages and EVM USDC
use 6. Sending out from Stellar, only the first six decimal digits burn
and the seventh digit stays behind as dust. The spike amount conversion
refuses amounts that do not convert cleanly for sends, so dust is never
silently lost. Paying in to Stellar, the minted amount scales by 10.

Hook risk: inbound CCTP to Stellar must set both `mintRecipient` and
`destinationCaller` to the Circle CctpForwarder contract, with hook data
naming the buyer account as forward recipient. A wrong mint recipient or
malformed hook data can strand funds permanently. The spike builds hook
data in code and tests address checks, including refusing secret seeds as
destinations. A real testnet transfer must prove the exact bytes before
the flow is trusted.

Send out safety: only free or claimable money can leave. Reserved cover,
open dispute deposits and vault money backing open payments can never be
sent out. The send state machine can resume attestation or mint on
retry, and can never burn twice for one send. Proved by spike tests.
Real burn, attestation and mint are roadmap.

Passkey checkout is roadmap. It needs Smart Account Kit, a Channels
relayer key kept server side, and one stable HTTPS origin. The web demo
has a labelled passkey attempt with fallback. No passkey payment is
proved yet.

## TTL and storage risks

Instance storage holds admin, token, pause flag and ID counters.
Persistent storage holds vaults, merchants, orders, payments, shares,
queue and claimable balances. Reads and writes do not extend lifetime by
themselves, so the contract extends TTL on the instance and on each
persistent record it touches: extend to 200,000 ledgers when at or below
100,000. Keeper entry points `bump_payment`, `bump_vault` and
`bump_merchant` exist for records that must outlive that window.

Risks: a very long dispute window can outlive the bump window if nobody
calls the bump functions, and archived entries need restore before use.
Rent cost on testnet should be watched during the demo. A keeper service
that bumps open payments before archival is roadmap. Contract init is a
normal entry point, not a constructor, so deploy tooling must call
`init` immediately after deploy. Whoever calls it first sets admin and
token. Moving to a constructor is the cleaner production shape, roadmap.

## Trust limits, stated plainly

- Buyers trust the arbiter to be fair.
- Depositors trust the vault manager. The approval delay gives an exit
  chance. It does not remove manager trust.
- Protection lasts only for the dispute window and under these rules.
  It is not a legal chargeback right.
- Evidence lives off chain. The contract stores hashes only, so evidence
  availability depends on the parties and any storage service added
  later. Evidence storage is roadmap.
- Testnet build only. Real money use would need a security audit and
  legal advice. No independent audit exists.
- Blend is dropped. Testnet pools lend a separate test token, not Circle
  USDC, so reserved cover staying liquid in the same asset cannot be
  proved there.
