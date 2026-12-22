# Rivelle invariants

Each invariant maps to the contract test that proves it and the testnet
transaction proof where one exists. Roadmap means no proof yet, and the
claim must not be presented as proved. Test names are exact function
names in `contracts/rivelle/src/test.rs`. Run them with
`cd contracts && cargo test`. Transaction proof detail lives in
`docs/evidence-matrix.md`. Numbers live in `docs/deployments.md`.

| Invariant | Contract test | Testnet proof | Status |
| --- | --- | --- | --- |
| Every open payment is fully reserved: bond slice plus vault slice equals amount still refundable, merchant paid at once less fee | `full_reserve_and_instant_payout` | pay_one, reserve 20 bond plus 80 vault on a 100 payment | Proved |
| Fee never counts toward cover for the payment that produced it | `fee_never_counts_toward_own_cover` | No separate testnet story. The fee in pay_one was added after cover checks by construction | Proved by test |
| Reserved money cannot be withdrawn, bond or shares | `reserved_money_cannot_be_withdrawn` | Reserved bond withdrawal refused in simulation, error 14 InsufficientBond | Proved |
| Short bond or short cover fails the whole payment, no partial money movement | `insufficient_bond_or_cover_fails_whole_payment` | Collusion cap refusal, error 15 InsufficientCover, is the cover side on testnet | Proved |
| Merchant limit counts open vault slices plus cumulative vault losses, capping collusion drain at the approved limit | `loss_counted_limit_blocks_collusion_repeat` | Losses of 160 under a 170 limit left room of 10, next 100 payment refused | Proved |
| Only vault paid part of an award counts as merchant loss, bond paid part does not | `bond_first_partial_award_splits_deposit_cost`, `full_reserve_and_instant_payout` | Full refund ruling paid bond first then vault. Loss accounting visible in the collusion cap room read | Proved |
| Application, approval or served delay alone grants no cover. Cover needs active status, free bond, limit room and available vault money | `application_grants_no_cover_before_activation` | Apply, approve, early activation refused error 19, activate after delay | Proved |
| Rejected merchant can apply again, reason hash stored | `rejected_application_and_reapply` | No testnet story | Proved by test |
| Limit raise waits through approval delay. Limit lower and suspend take effect at once. Resume waits through delay | `limit_raise_waits_lower_and_suspend_are_immediate` | Approval delay proved in application story. Raise, lower and suspend paths are test only | Proved by test, delay proved on testnet |
| Exit queue shares back no new payments and pay out as reserves release | `exit_queue_blocks_new_cover_and_pays_as_reserves_release` | request_exit then claim_exit of 423 | Proved |
| Share value rises on fees and falls on vault paid losses | `share_value_rises_on_fees_and_falls_on_losses` | Vault totals after proof run recorded in log. Fee and loss direction is test proof | Proved by test |
| First depositor cannot steal with a donation, virtual offset and floor rounding keep dust with vault | `first_depositor_cannot_steal_with_a_donation` | No testnet story | Proved by test |
| Dispute deposit is 5 percent of price rounded up, minimum 1 USDC, maximum 25 USDC, fixed in payment terms | `deposit_amount_is_clamped` | Deposits of 5 on 100 payments in dispute stories | Proved |
| False claim costs the buyer deposit, merchant deposit returns, arbiter is paid | `false_claim_costs_the_deposit` | rule_no_refund plus arbiter and merchant claims | Proved |
| Silent merchant loses in full after response deadline, buyer deposit returns | `silent_merchant_loses_in_full` | silent_win plus buyer claim of 105 | Proved |
| Backup arbiter takes over after first ruling deadline. If both miss, claim lapses, deposits return, reserve releases with no refund | `backup_arbiter_then_lapse` | No testnet story | Proved by test |
| Partial award splits arbiter cost between both sides, odd unit stays with owner | `bond_first_partial_award_splits_deposit_cost` | Full and zero awards proved on testnet. Partial split is test only | Proved by test |
| Voluntary refund comes from merchant wallet, never reserve, releases vault cover first, full refund closes payment and returns deposits | `voluntary_refund_releases_vault_cover_first` | No testnet story | Proved by test |
| Quiet dispute window closes with reserve released untouched | `close_expired_releases_reserve_untouched` | No testnet story. Proof payments all entered disputes or refusal | Proved by test |
| Pause blocks new payments only. Disputes, refunds, claims and withdrawals keep working | `pause_blocks_new_payments_only` | No testnet story | Proved by test |
| Purchase terms copied into payment record cannot be changed by later merchant or manager changes | Covered inside dispute and limit tests through copied terms reads. No single named test isolates term mutation after payment | Payment records carry copied terms on testnet. No mutation attempt in proof story | Partial. Named isolation test is roadmap |
| Claimable credits mean one blocked recipient cannot freeze settlement | Settlement paths credit claimable balances in dispute tests, then `claim` withdraws | Buyer and arbiter claims after rulings | Proved for normal claim path. Blocked recipient scenario is roadmap |
| Cross chain send retry never burns twice | Spike state machine tests in `spikes/cctp/test/state-machine.test.mjs` | No real transfer yet | Proved by spike tests, real transfer roadmap |
| CCTP hook data names buyer account and forwarder fields are built in code, secret seeds refused as destinations | Spike tests in `spikes/cctp/test/hook.test.mjs` and `addresses.test.mjs` | No real transfer yet | Proved by spike tests, real transfer roadmap |
| Passkey checkout pays through a payment link with sponsored fees | No contract test. Web demo passkey attempt is labelled with fallback | No transaction yet | Roadmap |
| Strict first in first out exit queue across depositors | No test. Known gap in contract notes | Exit claim proved for one depositor only | Roadmap |
| Probation cap for new merchants enforced in code | No test. Demo terms set a small first limit instead | Limit of 170 set by manager in proof | Roadmap |
| Keeper bumps storage TTL before archival for long dispute windows | Bump entry points exist. No keeper service test | No long window story | Roadmap |
