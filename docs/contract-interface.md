# Rivelle contract interface

Exact public interface of `contracts/rivelle/src/lib.rs` at last update.
If this file and the code disagree, the code wins and this file is the
bug. Deployed testnet contract ID and headline hashes live in
`docs/deployments.md`.

Amounts are `i128` token base units. Stellar USDC has 7 decimals, so
1 USDC is 10,000,000 units. Times are ledger timestamps in seconds.
`BytesN<32>` values are hashes. Profile text and evidence files live off
chain.

## Write methods

| Method | Arguments | Returns | Auth |
| --- | --- | --- | --- |
| `__constructor` | admin: Address, token: Address | none, runs in deploy transaction | deployer |
| `set_paused` | paused: bool | `Result<(), Error>` | admin signs |
| `create_vault` | manager: Address, profile_hash: BytesN<32> | `Result<u64, Error>` | manager signs |
| `deposit` | vault_id: u64, depositor: Address, amount: i128 | `Result<i128, Error>` | depositor signs |
| `withdraw` | vault_id: u64, depositor: Address, shares: i128 | `Result<i128, Error>` | depositor signs |
| `request_exit` | vault_id: u64, depositor: Address, shares: i128 | `Result<(), Error>` | depositor signs |
| `claim_exit` | vault_id: u64, depositor: Address | `Result<i128, Error>` | depositor signs |
| `apply` | vault_id: u64, merchant: Address, profile_hash: BytesN<32>, requested_limit: i128, bond_offered: i128 | `Result<(), Error>` | merchant signs |
| `review_application` | vault_id: u64, manager: Address, merchant: Address | `Result<(), Error>` | vault manager signs |
| `approve_merchant` | vault_id: u64, manager: Address, merchant: Address, limit: i128, bond_bps: u32, fee_bps: u32, dispute_window: u64, response_secs: u64, ruling_secs: u64, arbiter: Address, backup_arbiter: Address | `Result<u64, Error>` | vault manager signs |
| `reject_merchant` | vault_id: u64, manager: Address, merchant: Address, reason_hash: BytesN<32> | `Result<(), Error>` | vault manager signs |
| `activate_merchant` | vault_id: u64, merchant: Address | `Result<(), Error>` | merchant signs |
| `suspend_merchant` | vault_id: u64, manager: Address, merchant: Address | `Result<(), Error>` | vault manager signs |
| `resume_merchant` | vault_id: u64, manager: Address, merchant: Address | `Result<u64, Error>` | vault manager signs |
| `set_limit` | vault_id: u64, manager: Address, merchant: Address, new_limit: i128 | `Result<(), Error>` | vault manager signs |
| `apply_pending_limit` | vault_id: u64, merchant: Address | `Result<i128, Error>` | anyone, after pending time |
| `post_bond` | vault_id: u64, merchant: Address, amount: i128 | `Result<i128, Error>` | merchant signs |
| `withdraw_bond` | vault_id: u64, merchant: Address, amount: i128 | `Result<i128, Error>` | merchant signs |
| `create_order` | vault_id: u64, merchant: Address, amount: i128, reference_hash: BytesN<32>, expiry: u64 | `Result<u64, Error>` | merchant signs |
| `pay` | order_id: u64, buyer: Address | `Result<u64, Error>` | buyer signs |
| `open_dispute` | payment_id: u64, buyer: Address, evidence_hash: BytesN<32> | `Result<(), Error>` | buyer signs |
| `answer_dispute` | payment_id: u64, merchant: Address, evidence_hash: BytesN<32>, from_free_bond: bool | `Result<(), Error>` | merchant signs |
| `claim_silent_win` | payment_id: u64 | `Result<i128, Error>` | anyone, after response deadline |
| `rule` | payment_id: u64, arbiter: Address, award: i128 | `Result<(), Error>` | arbiter or backup arbiter signs, inside their ruling window |
| `claim_lapsed` | payment_id: u64 | `Result<i128, Error>` full buyer refund | anyone, after backup deadline |
| `voluntary_refund` | payment_id: u64, merchant: Address, amount: i128 | `Result<i128, Error>` | merchant signs |
| `close_expired` | payment_id: u64 | `Result<(), Error>` | anyone, after dispute window |
| `claim` | who: Address | `Result<i128, Error>` | recipient signs |
| `bump_payment` | payment_id: u64 | `Result<(), Error>` | anyone |
| `bump_vault` | vault_id: u64 | `Result<(), Error>` | anyone |
| `bump_merchant` | vault_id: u64, merchant: Address | `Result<(), Error>` | anyone |

Notes for frontend wiring:

- The constructor sets admin and token inside the deploy transaction,
  so there is no init call to front run.
- `fund_faucet(funder, amount)` and `claim_faucet(who)`: one capped test
  token claim per address from an accounted pool, never from vault
  assets. Reads: `faucet_pool`, `faucet_claimed(who)`.
- `approve_merchant` rejects arbiter or backup equal to merchant or
  manager, and bounds terms: bond 500 to 10000 bps, fee 1 to 2000 bps,
  dispute window 300 seconds to 60 days, response and ruling 180
  seconds to 30 days. `pay` rejects buyer equal to merchant or arbiter.
- `approve_merchant` returns the activation time. Cover starts only
  after that time, activation, bond posting, limit room and available
  vault money all hold.
- `pay` returns the payment ID. It pulls the full amount from the buyer,
  pays the merchant at once less fee, and reserves bond plus vault cover
  in the same transaction. Any failed check or transfer reverts all of
  it.
- `answer_dispute` with `from_free_bond` true takes the matching deposit
  from free bond. False pulls it from the merchant wallet.
- `rule` award is the refund amount, from zero to the amount still
  refundable. Bond pays first, vault second.
- Refunds, returned deposits and arbiter pay land in claimable balance.
  Read it with `claimable_balance`, withdraw with `claim`.
- `set_paused` blocks `pay` only. Disputes, refunds, claims and
  withdrawals keep working while paused.

## Read methods

These are the frontend read paths. They need no auth and move no money.

| Method | Arguments | Returns | Auth |
| --- | --- | --- | --- |
| `get_admin` | none | `Result<Address, Error>` | read only, no auth |
| `get_token` | none | `Result<Address, Error>` | read only, no auth |
| `is_paused` | none | `bool` | read only, no auth |
| `get_vault` | vault_id: u64 | `Result<Vault, Error>` | read only, no auth |
| `get_merchant` | vault_id: u64, merchant: Address | `Result<Merchant, Error>` | read only, no auth |
| `get_order` | order_id: u64 | `Result<Order, Error>` | read only, no auth |
| `get_payment` | payment_id: u64 | `Result<Payment, Error>` | read only, no auth |
| `shares_balance` | vault_id: u64, who: Address | `i128` | read only, no auth |
| `queued_balance` | vault_id: u64, who: Address | `i128` | read only, no auth |
| `claimable_balance` | who: Address | `i128` | read only, no auth |
| `available_cover` | vault_id: u64 | `Result<i128, Error>` | read only, no auth |
| `merchant_room` | vault_id: u64, merchant: Address | `Result<i128, Error>` | read only, no auth |
| `preview_deposit` | vault_id: u64, amount: i128 | `Result<i128, Error>` | read only, no auth |
| `preview_withdraw` | vault_id: u64, shares: i128 | `Result<i128, Error>` | read only, no auth |

Frontend mapping:

- Vault page: `get_vault`, `available_cover`, `shares_balance`,
  `queued_balance`, `preview_deposit`, `preview_withdraw`.
- Merchant page: `get_merchant`, `merchant_room`.
- Checkout and order status: `get_order`, then `get_payment` once paid.
- Buyer dispute view: `get_payment` for status, deadlines, deposits and
  evidence hashes, plus `claimable_balance` for money waiting to claim.
- Admin and token display: `get_admin`, `get_token`, `is_paused`.

## Record shapes

`Vault`: manager, profile_hash, total_assets, total_shares, reserved,
queued_shares.

`Merchant`: status, profile_hash, requested_limit, bond_offered,
reason_hash, limit, bond_bps, fee_bps, dispute_window, response_secs,
ruling_secs, arbiter, backup_arbiter, activation_time, pending_limit,
pending_limit_time, free_bond, open_vault_slices, cumulative_losses.

`Order`: vault_id, merchant, amount, reference_hash, expiry, payment_id.
Payment ID zero means unpaid. `create_order` sets it to zero and `pay`
refuses any order whose payment ID is not zero.

`Payment`: order_id, vault_id, merchant, buyer, amount, bond_reserved,
vault_reserved, fee_paid, voluntary_refunded, status, paid_at,
dispute_deadline, response_deadline, ruling_deadline, backup_deadline,
bond_bps, fee_bps, dispute_window, response_secs, ruling_secs, arbiter,
backup_arbiter, deposit_amount, buyer_deposit, merchant_deposit,
buyer_evidence, merchant_evidence.

Merchant status values: `None`, `Submitted`, `UnderReview`,
`ApprovedPending`, `Active`, `Rejected`, `Suspended`.

Payment status values: `Open`, `Disputed`, `Answered`, `Settled`,
`Closed`, `Refunded`.

## Events

Topics carry IDs a reader filters by. Data carries amounts and state
after the change where that helps an indexer. Field list below is exact
from the event structs. Topic fields are marked in code with
`#[topic]`.

| Event | Fields |
| --- | --- |
| `PausedChanged` | `paused: bool` |
| `VaultCreated` | `vault_id: u64`, `manager: Address` |
| `Deposited` | `vault_id: u64`, `depositor: Address`, `amount: i128`, `shares: i128` |
| `Withdrawn` | `vault_id: u64`, `depositor: Address`, `amount: i128`, `shares: i128` |
| `ExitRequested` | `vault_id: u64`, `depositor: Address`, `shares: i128` |
| `ExitClaimed` | `vault_id: u64`, `depositor: Address`, `amount: i128`, `shares_burned: i128`, `shares_left: i128` |
| `ApplicationSubmitted` | `vault_id: u64`, `merchant: Address`, `requested_limit: i128`, `bond_offered: i128` |
| `ApplicationReviewed` | `vault_id: u64`, `merchant: Address` |
| `MerchantApproved` | `vault_id: u64`, `merchant: Address`, `limit: i128`, `activation_time: u64` |
| `MerchantRejected` | `vault_id: u64`, `merchant: Address`, `reason_hash: BytesN<32>` |
| `MerchantActivated` | `vault_id: u64`, `merchant: Address` |
| `MerchantSuspended` | `vault_id: u64`, `merchant: Address` |
| `LimitChanged` | `vault_id: u64`, `merchant: Address`, `limit: i128` |
| `LimitPending` | `vault_id: u64`, `merchant: Address`, `pending_limit: i128`, `pending_limit_time: u64` |
| `BondPosted` | `vault_id: u64`, `merchant: Address`, `amount: i128`, `free_bond: i128` |
| `BondWithdrawn` | `vault_id: u64`, `merchant: Address`, `amount: i128`, `free_bond: i128` |
| `OrderCreated` | `order_id: u64`, `vault_id: u64`, `merchant: Address`, `amount: i128`, `expiry: u64` |
| `PaymentMade` | `payment_id: u64`, `vault_id: u64`, `merchant: Address`, `buyer: Address`, `amount: i128`, `bond_slice: i128`, `vault_slice: i128`, `fee: i128`, `dispute_deadline: u64` |
| `DisputeOpened` | `payment_id: u64`, `buyer: Address`, `deposit: i128`, `response_deadline: u64` |
| `DisputeAnswered` | `payment_id: u64`, `merchant: Address`, `deposit: i128`, `ruling_deadline: u64` |
| `Ruled` | `payment_id: u64`, `arbiter: Address`, `award: i128`, `bond_paid: i128`, `vault_paid: i128` |
| `SilentWin` | `payment_id: u64`, `award: i128`, `bond_paid: i128`, `vault_paid: i128` |
| `ClaimLapsed` | `payment_id: u64` |
| `VoluntaryRefund` | `payment_id: u64`, `amount: i128`, `refundable_left: i128` |
| `PaymentClosed` | `payment_id: u64` |
| `ClaimWithdrawn` | `who: Address`, `amount: i128` |

## Errors

| Code | Error |
| --- | --- |
| 1 | `AlreadyInitialized` |
| 2 | `NotInitialized` |
| 3 | `Unauthorized` |
| 4 | `InvalidAmount` |
| 5 | `InvalidTerms` |
| 6 | `VaultNotFound` |
| 7 | `MerchantNotFound` |
| 8 | `OrderNotFound` |
| 9 | `PaymentNotFound` |
| 10 | `WrongStatus` |
| 11 | `Paused` |
| 12 | `OrderExpired` |
| 13 | `OrderAlreadyPaid` |
| 14 | `InsufficientBond` |
| 15 | `InsufficientCover` |
| 16 | `InsufficientShares` |
| 17 | `InsufficientFreeFunds` |
| 18 | `DeadlinePassed` |
| 19 | `DeadlineNotReached` |
| 20 | `AwardTooLarge` |
| 21 | `NothingToClaim` |
| 22 | `Overflow` |

Refusals seen in the proof run: 19 DeadlineNotReached on early
activation, 14 InsufficientBond on reserved bond withdrawal, 15
InsufficientCover on the collusion cap payment. See
`docs/evidence-matrix.md`.
