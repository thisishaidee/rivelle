# Rivelle web notes

Date: Dec 22, 2026, updated Dec 25, 2026
Scope: Stellar testnet. Live app https://rivelle-live.vercel.app/ on contract
CB42AU5MYRQZW6SRRFGTDJH2Y7ZITMVOYERVQIMSEMRWZDZV6FZG4TIC. Public GitHub repo
approved by Haidee on Dec 22, 2026.

## Current state, Dec 25, 2026

The live web app in `web/` is React and Vite, wired end to end to the
testnet contract with live reads and signed writes, no placeholder figures
and no operator secrets in the client. Signing is a browser testnet keypair
in local storage. Passkey checkout and real CCTP transfers are roadmap.
Run with `npm ci`, `npm test` and `npm run build` in `web/`.
The Dec 22 notes below are historical, from the first local demo, and do
not describe the current live app.

## Historical Dec 22 notes, not current live app

## What was built then

A phone first web app in `web/` with no install step and no build step. Plain HTML, CSS and JavaScript modules, served by a tiny Node static server.

Run it from `web/` with `node server.mjs`, then open http://localhost:4173. Tests run with `node --test engine.test.js` from the same folder.

Screens, all hash routed in one app:

1. Home with plain pitch, how it works and demo story buttons.
2. Checkout payment link at `#/pay/:orderId` with price, dispute window, arbiter and backup arbiter, deposit rule, passkey sign in attempt with labelled simulated fallback, and a pay action that shows merchant payout less fee plus bond slice first and vault slice second.
3. Merchant page with free and reserved bond, orders, order creation with payment link, vault application form, application status timeline, dispute answering, free bond withdrawal, bond top up and a simulated send out form.
4. Manager page with vault total, reserved, free, room for new cover, fees, losses and share price, application review queue with approve terms or reject reason, merchant limits with losses counted, exit queue controls and a pause toggle for new payments.
5. Buyer orders with time left, dispute opening with deposit, case status, silent merchant claim, demo arbiter ruling controls and refund claiming.
6. Proof runner that drives a fresh engine through instant payout, dispute refund, silent merchant loss, false claim cost, collusion cap refusal, reserved withdrawal refusal and a final invariant check. Every pass or fail line is computed from engine state.

## Engine accounting

`web/engine.js` mirrors the product brief in integer minor units, where one USDC is 10,000,000 units for seven decimal places.

- Bond slice is amount times bond ratio rounded up. Vault slice is the remainder.
- Fee rounds down and lands in the vault only after cover is checked and reserved, so a fee never funds the cover of its own payment.
- Dispute deposit is five percent of price, clamped between 1 and 25 USDC.
- Merchant room is limit less open vault slices less vault losses already paid. Counting losses caps collusion.
- Award pays bond first and vault second. Only the vault part counts as a loss.
- Partial award splits the deposit cost, each side paying half. Full buyer win sends the merchant deposit to the arbiter. Rejected claim sends the buyer deposit to the arbiter. Silent merchant means buyer wins and deposit returns. Lapsed claim returns both deposits.
- Voluntary refund comes from merchant earnings wallet, never from reserve, and releases vault cover first.
- Terms are copied into each payment record. Later term changes do not alter open purchases.
- Approval and limit rises wait through the delay. The demo delay is eleven days, matching window plus response plus both ruling periods. Lowering a limit and suspending take effect at once. New merchants are capped by a probation cap of 500 demo USDC in the seeded vault.
- Vault shares mint in proportion to assets. Fees raise share value and paid claims lower it. Only unreserved money withdraws at once. Queued exits back no new payments and pay in order as reserves release, sharing losses until paid.
- Pause blocks new payments only. Disputes, refunds and free withdrawals still work.
- Send out conversion floors seven decimals to six and leaves dust in the source balance. Only merchant earnings, free bond, buyer claimable refunds and depositor claimable money can be sources. Retry resumes toward mint only and the burn count can never pass one.

## Tests

29 engine tests pass with `node --test engine.test.js`. Coverage includes bond rounding, deposit clamping, fee after reserve refusal, full reserve payout, quiet close, full and partial and bond only awards, silent win, false claim cost, collusion cap, room counting open slices, reserved withdrawal refusal for bond and vault, voluntary refund order, approval delay with probation cap, rejected and suspended merchants, limit rise delay, exit queue behaviour, share price movement, pause scope, copied terms, refund claiming, lapsed claim, send out conversion, dust, source debit and retry safety, plus address shape checks.

Screen flows were also exercised through a DOM shim in Node: every route rendered, passkey fallback labelled itself simulated, checkout payment showed correct slices, order creation, application submission, manager approval, simulated send out through mint with burn count one, silent win claim and the full eight step proof story all passed, with no undefined values and no hyphens in visible text. A real browser screenshot could not be captured in this environment because the bundled Chromium refuses to start outside its sandbox policy, so phone width layout still needs a visual check on a real device or browser.

## Real, simulated and missing

Real: accounting rules and tests, screen flows, and passkey creation on the device when the browser and secure context allow it.

Simulated and labelled on screen: every balance, payment, dispute, ruling, vault share, exit payout and send out step. No hashes, contract identifiers or transaction links are shown because none exist yet.

Missing: contract wiring, passkey smart account deployment, relayer, wallet connection, indexer, keeper, evidence storage, notifications, arbiter own view, account recovery, real CCTP send out and any Blend position.

## Design choices

Thin light type on a system font stack, generous spacing, purple and white gradient wash, hero text directly on the wash with no panel behind it, and no dashes or hyphens in visible copy. Layout is phone first and stacks cleanly at small widths. Demo state lives in memory, so a refresh resets the story, and a demo clock control in the footer advances time for windows, deadlines and approval delays.

## Contract wiring notes for later

The engine method names map closely to expected contract calls: apply, approve, activate, top up bond, withdraw free bond, create order, pay, open dispute, answer, rule, claim silent win, voluntary refund, close window, deposit, withdraw, request exit, process exit queue, set limit, suspend, pause and send out. When contract identifiers exist, swap the seeded engine calls for chain calls behind the same screen actions and keep the simulation labels until each flow proves itself on testnet. Historical only: current live screens carry no simulation labels by Haidee decision, honesty sits in README and docs.
