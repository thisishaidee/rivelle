# Rivelle build brief

Date: Dec 22, 2026
Contest: Stellar Hacks Full Orbit
Deadline: Dec 29, 2026 at 9pm Lagos time
Source brief: workspace/user/files/Recourse_product_brief__1.pdf

## Haidee direction

Build the recommended first version and add two features:

1. Merchant application to a vault.
2. Sending funds out to another chain.

No real money spend. Testnet only. No public deploy and no submission without Haidee separate approval. Public GitHub repo approved Dec 22, 2026: https://github.com/thisishaidee/rivelle.

Team note: Rivelle is a two person team, Haidee and a male teammate in a contributor role. His display name is not yet recorded. Prepare clean handoff surfaces for him: README, task split, decision log, run instructions and proof checklist. Do not write the project as a solo build.

## Core product

Rivelle is stablecoin checkout with instant merchant payout and a buyer dispute window. Merchant bond pays first and the underwriting vault pays second. Every open payment is fully reserved. Merchant limit counts losses to cap collusion. Reserved money cannot be withdrawn or invested. Purchase terms are copied into the payment record.

First version scope:

- Cover engine.
- Vault shares and exit queue.
- Disputes.
- Passkey checkout through a payment link.
- One merchant page.
- One manager page.
- Merchant application to a vault.
- Cross chain payment in after the core passes.
- Sending funds out to another chain after the core passes.
- Blend only if it uses the same USDC asset, else drop it.

## Merchant application to a vault

Merchant flow:

- Browse vaults and see manager, fee, bond ratio, dispute window, arbiters and available cover.
- Apply with business name, store or profile link, category, payout account, expected volume, requested limit and bond amount offered.
- See status: submitted, under review, approved pending delay, active, rejected or suspended.
- Post or top up bond before activation.
- Application alone grants no cover. Cover starts only after manager approval, approval delay, active status, enough free bond and enough vault room.

Manager flow:

- Review queue with merchant details and requested terms.
- Approve with limit, bond ratio, fee, dispute window and arbiters, or reject with a reason.
- Approval and limit increases wait through the delay from the product brief so depositors can join the exit queue.
- Lowering a limit or suspending a merchant takes effect at once.
- New merchant limit should start with a probation cap in the demo terms.

Contract needs application records, status changes, terms, activation time and events. Profile text can live off chain with a hash on chain.

## Sending funds out to another chain

Outbound transfer is separate from paying in from another chain.

Allowed sources are only free or claimable money:

- Merchant earnings already paid out.
- Merchant free bond after withdrawal rules pass.
- Depositor money after unreserved withdrawal or exit queue payout.
- Buyer refund after it becomes claimable.

Reserved cover, open dispute deposits and vault money backing open payments can never be sent out.

Flow:

- User chooses destination chain and address, enters amount and sees fee and received amount before signing.
- Stellar USDC has seven decimal places and CCTP uses six, so the send amount must convert cleanly and any dust stays behind.
- Burn on Stellar, track attestation, then mint on the destination chain.
- Status screen shows burn transaction, attestation state and mint transaction.
- Retry may resume attestation or mint only. It must never burn twice for one send.
- Wrong destination address warning must be plain because the send cannot be reversed.

Demo target is one real testnet send out with judge openable transaction links, after the core payment and dispute proof passes. If outbound CCTP blocks the core, keep the core demo clean and report the blocker plainly.

## Proof order

1. Contract accounting tests for full reserve, bond first payout and loss counted limit.
2. Merchant application, manager approval, delay and activation.
3. Instant payout checkout.
4. Dispute win, silent merchant loss, false claim cost and collusion cap refusal.
5. Vault shares, exit queue and reserved withdrawal refusal.
6. Passkey checkout proof or a plain blocker report.
7. Cross chain payment in.
8. Sending funds out to another chain.
9. Blend asset check only, unless every earlier proof passes.

## Working rules

- Keep secrets out of the repo and out of chat. Use ignored local env files for testnet keys and never print private keys.
- Say what is real, what is simulated and what is missing.
- Phone preview early once the interface exists.
- Thin fonts, generous spacing, no dashes or hyphens in visible copy where possible.
- Do not deploy publicly or submit without Haidee approval.
