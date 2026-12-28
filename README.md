# Rivelle

**Paid now. Covered still.**

Demo video, 1 minute 13 seconds: https://youtu.be/ixnG7Bao_C4

Escrow protects buyers by making merchants wait. Rivelle pays the
merchant at once and reserves separate cover for the buyer.

Rivelle is stablecoin checkout on Stellar that separates payout from
protection: the merchant is settled in the same transaction, while
separate cover money is reserved at that same moment to refund the
buyer in full if a dispute is won.

The reserve has two slices, merchant bond first and underwriting vault
second. Every open payment is fully reserved, reserved money cannot be
withdrawn, and the merchant limit counts vault losses already paid, so
a merchant colluding with fake buyers can cost the vault at most the
manager approved limit. That loss counted limit is the centrepiece:
cover is pre funded, capped and priced, not promised.

Built for Stellar Hacks Full Orbit by Haidee with shaydez as
contributor. Stellar testnet only, TESTUSD demo token, not Circle USDC.

Prove it in one command, no keys:

    cd scripts && node verify-proof.mjs

Expected final line: `verified 42 of 42`.

## Who this is for first

First target user, as a hypothesis and not validated demand: small
social media sellers taking stablecoin payment from buyers who do not
know them yet. The hypothesis is that these sellers lose first sales
when buyers fear there is no refund path, and cannot afford to wait
out an escrow dispute window for cash they need to restock or deliver.
We have not validated this with sellers yet, and we claim no users,
partners or revenue.

Worked example at the demo terms the contract tests use, 20 percent
merchant bond, 2 percent fee, dispute deposit 5 percent. Order amount
100. At payment the merchant receives 98 at once, the 2 fee goes to
the vault, and cover of 100 is reserved in the same transaction: 20
from the merchant bond and 80 from the underwriting vault. The fee
never counts toward cover for the payment that produced it.

| Outcome | Buyer | Merchant | Vault and arbiter |
|---|---|---|---|
| No dispute, window closes | Paid 100, goods received, nothing more | Keeps 98, the reserved 20 bond slice frees up for the next sale | Vault keeps the 2 fee, reserved 80 frees up |
| Valid claim, arbiter awards full 100 | Posts 5 deposit to dispute, gets 100 refund plus the 5 deposit back, 105 claimable | Keeps the settled 98, loses the 20 bond slice to the refund and the 5 answer deposit to the arbiter | Vault pays 80 of the refund, net vault loss 78 after the 2 fee, arbiter earns the merchant 5 deposit |
| False claim, arbiter awards 0 | Posts 5 deposit, gets no refund and loses the 5 deposit | Keeps 98, answer deposit returned, reserved 20 bond slice frees up | Vault pays nothing and keeps the 2 fee, arbiter earns the buyer 5 deposit |

These numbers are checked against the contract tests:
full_reserve_and_instant_payout, close_expired_releases_reserve_untouched,
silent_merchant_loses_in_full and false_claim_costs_the_deposit.

Depositor break even at these terms, per 100 of sales volume. Fee
income is 2. Vault loss is 80 percent of the volume buyers win in
disputes, because bond pays the first 20 percent of each refund.

| Won dispute volume | Fee income | Vault loss | Net to vault |
|---|---|---|---|
| 0 percent | 2.00 | 0.00 | +2.00 |
| 1 percent | 2.00 | 0.80 | +1.20 |
| 2.5 percent | 2.00 | 2.00 | 0.00 |
| 5 percent | 2.00 | 4.00 | -2.00 |
| 10 percent | 2.00 | 8.00 | -6.00 |

Break even is a 2.5 percent won dispute rate: 2 divided by 80.
Above that, depositors lose unless the manager raises the fee or
bond, cuts the limit, or suspends the merchant. Full economics:
docs/economics.md.

Next validation: interview 10 sellers about upfront payment trust and
willingness to post a bond.

## Why not escrow

|  | Direct stablecoin payment | Escrow refund design | Rivelle |
|---|---|---|---|
| Merchant paid | At once | After dispute window, or early withdrawal terms | At once, less fee |
| Buyer refund path | None once sent | From the held payment | From cover reserved at checkout |
| Who funds protection | Nobody | The merchant sale itself | Merchant bond first, underwriting vault second |
| Fraud cap | Not applicable | Held amount | Loss counted merchant limit caps vault loss |
| Cost shape | No fee, no trust | Merchant cash flow locked | Explicit fee plus bond working capital |

Escrow is simpler where a merchant can wait. Rivelle is for sellers
where cash flow and first purchase trust decide the sale. The closest
known design, Circle Refund Protocol, holds payment in escrow with an
arbiter. Rivelle never holds the sale: settlement and cover are two
separate pots moving in one transaction.

## Live app

Live: https://rivelle-live.vercel.app/

Live contract on Stellar testnet:
`CB42AU5MYRQZW6SRRFGTDJH2Y7ZITMVOYERVQIMSEMRWZDZV6FZG4TIC`
Explorer: https://stellar.expert/explorer/testnet/contract/CB42AU5MYRQZW6SRRFGTDJH2Y7ZITMVOYERVQIMSEMRWZDZV6FZG4TIC

Latest live payment and dispute win on this contract, seeded order 4,
payment 6, buyer paid 45 TESTUSD, merchant answered, arbiter ruled a
full refund and the buyer claimed 47.25 TESTUSD:

- Payment: https://stellar.expert/explorer/testnet/tx/a5fbc14408ff0fea7d0abf66a5d7b0753ebd15ad611528bac210fcf484734e55
- Dispute win ruling: https://stellar.expert/explorer/testnet/tx/b47b13105486ec7418a57c4e8ac496196adf678bd44ec67ca34db7e997abc6eb
- Buyer claim: https://stellar.expert/explorer/testnet/tx/8ddf93659d3d2ce686150e4eeb0414e5d06b2aa23637a545d7ea3243e7b4c1e5

TESTUSD token: `CAZNAXRMSSWYWWZ3LYEM664ORVCZUBRQB4CFIXYQOMQRI74JNZ6AJVTX`.
The live app is wired end to end to this contract. Browser accounts are
testnet keypairs in local storage, funded by Friendbot and a one time
claim from the contract faucet pool. No operator secret ships in the
client or this repo: manager, arbiter and admin actions sign only with
a role testnet key locally imported by its holder. Checkout uses
the remaining pre-created orders from the demo merchant, 45 TESTUSD
each, expiring Mar 23, 2027.
Every screen reads live contract state. Run log:
docs/live-run.txt. Reprove it with local operator keys:
`node scripts/e2e-live.mjs`.

The recorded 42 transaction proof run below is on the earlier proof
contract, kept untouched as the verifiable story. The live contract
above is the one the app uses.

## Judge path, five minutes, no waiting

1. Open https://rivelle-live.vercel.app/ and go to Checkout. The seed
   store is already active with seeded orders, so there is no approval
   wait. Use a seeded order, pay it, merchant is paid at once and cover
   is reserved.
2. Open the purchase, dispute it, then claim the silent win after the
   short response window, or close it after the dispute window.
3. Vault and Manager screens show reserved cover, limits and losses.
   Manager, arbiter and admin actions need a locally imported role
   testnet key by design, no operator secret ships.
4. Verify the 42 transaction proof below with one command, no keys.
5. Or run the whole story yourself with no operator keys:
   `cd scripts && npm install && node full-flow-keyless.mjs`. It creates
   six fresh Friendbot accounts, claims faucet TESTUSD, creates a new
   vault on the live contract, then runs apply, approve, bond, the real
   14 minute approval delay, activation, pay, dispute, merchant answer,
   arbiter ruling and buyer claim. About 16 minutes end to end.

Why the money works, merchant bond, fee, depositor risk and the escrow
comparison: docs/economics.md.

## Verify the 42 transaction proof, no keys needed

    cd scripts && node verify-proof.mjs

Expected final line: `verified 42 of 42`. The script reads
docs/proof-run.log and checks every recorded hash on Stellar testnet RPC.

Honest limits beside this proof: the 42 transactions ran on the older
proof contract below. They do not prove the new term minimums or the
arbiter lapse rule on the live contract, those rest on unit tests.
The vault drain by a dishonest manager is slower now, not closed: with
separate addresses for merchant, buyer and arbiters it can still run in
about 17 minutes on demo terms, because the 14 minute approval delay is
a demo term and far too short for a real depositor exit. Real terms
need a delay depositors can actually act inside. Arbiter silence now
means a full refund to the buyer, so a false claim wins if neither
arbiter rules. That protects buyers from silent arbiters and costs the
vault when arbiters sleep, stated openly.

- Proof contract: `CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG`
  on Stellar testnet. Explorer:
  https://stellar.expert/explorer/testnet/contract/CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG
- Deploy: [e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace](https://stellar.expert/explorer/testnet/tx/e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace)
- First payment: [dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced](https://stellar.expert/explorer/testnet/tx/dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced)
- Full refund ruling: [e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd](https://stellar.expert/explorer/testnet/tx/e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd)
- False claim ruled no refund: [7512b5492c87d91350155801a945dcebef089ed31b721d2b7af55d9de673be09](https://stellar.expert/explorer/testnet/tx/7512b5492c87d91350155801a945dcebef089ed31b721d2b7af55d9de673be09)
- Silent merchant win: [053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077](https://stellar.expert/explorer/testnet/tx/053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077)
- Exit queue claim: [48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4](https://stellar.expert/explorer/testnet/tx/48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4)

Real: contract cover engine, vault shares, exit queue, merchant
application with delay and disputes, proved on testnet with a labelled
demo token, not Circle USDC. Missing or roadmap: real passkey checkout,
real CCTP payment in and send out, Circle USDC proof run, keeper,
evidence storage. Audit Dec 23, 2026, docs/audit-2026-12-23.md, found
operator secrets shipped in the earlier client. Those accounts are
burned and rotated: the current client ships public addresses only,
role actions need a locally imported testnet key, and visitors use the
contract faucet pool and seeded orders.

One source of truth for IDs, hashes and counts: docs/deployments.md.
Story by story proof: docs/evidence-matrix.md.

## The idea in plain words

A stablecoin payment is final. That suits the seller and leaves the buyer exposed if goods never arrive. Escrow protects the buyer by holding the seller money. Rivelle protects the buyer with separate money reserved for that purpose, so the merchant is paid at once and the buyer can still dispute.

Every open payment carries its own cover. Part is the merchant bond and the rest comes from an underwriting vault. A winning dispute pays from the bond first and the vault second. The merchant limit counts vault losses, so a colluding merchant and buyer can drain at most the limit the manager approved. Reserved money cannot be withdrawn or invested. Purchase terms are copied into the payment record, so later term changes never alter an open purchase.

Merchants apply to a vault, the manager reviews, approval waits through a delay so depositors can exit, and cover starts only after activation, bond posting and available room. On the roadmap, buyers will be able to pay in from another chain through Circle CCTP, and free or claimable money will be able to be sent out to another chain the same way. Reserved cover can never leave.

## What is real, simulated and missing

Real now:
- Soroban contract in contracts/ with 27 tests passing, deployed on Stellar testnet with a verified proof story.
- React and Vite frontend in web/ by shaydez, wired end to end: live reads and signed writes for buyer, merchant and vault flows, with manager, arbiter and admin actions gated to locally imported role keys. No placeholder figures, no sample data.
- CCTP spike in spikes/cctp/ with tested amount conversion, address checks, hook data builder and a send state machine that can never burn twice.
- Official Circle and Stellar facts verified in docs/cctp-passkey-notes.md.
- Role separation in the current client: no operator secret ships, so a
  visitor cannot act as manager, arbiter or admin. Balances, payments,
  disputes and shares are read from chain.

Simulated:
- The seed merchant is seeded at deploy time and its checkout orders
  are pre-created, so judges do not wait for merchant approval.

Missing or later:
- Passkey smart account checkout with relayer, real CCTP transfers, indexer, keeper service, evidence storage, notifications, account recovery.
- Blend is dropped. Testnet pools lend a separate test token, not Circle USDC, so it fails the same asset rule.

## Run it

Frontend:

    cd web
    npm install
    npm run dev

Build check: npm run build. Other tests:

    cd spikes/cctp && node --test

Contracts need Rust stable with the wasm32v1-none target and Stellar CLI 30.1.0:

    rustup target add wasm32v1-none
    cd contracts && cargo test

The 42 transaction proof run is on proof contract CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG on Stellar testnet, with 42 recorded transactions covering application, approval delay, instant payout, dispute win, false claim cost, silent merchant loss, collusion cap refusal, reserved withdrawal refusal and exit queue. Verify with no keys:

    cd scripts && node verify-proof.mjs

The proof used a clearly labelled demo token issued for the run, not Circle USDC. Full log in docs/proof-run.log, summary in docs/proof-checklist.md. Nothing here uses real money. Testnet only.

## Trust, who pays, who earns, who loses

Only what the code does:

- Who pays for cover: the merchant posts bond, and the first slice of
  every refund comes from that bond. Vault depositors fund the second
  slice. The merchant also pays the fee, deducted from the payout, and
  the fee lands in the vault as unreserved money. The buyer pays the
  order amount, plus a dispute deposit only if they dispute. The
  merchant posts a matching deposit only if they answer.
- Who earns: depositors earn through share value, which rises when
  fees land and falls when the vault pays an award. The arbiter earns
  the losing side dispute deposit, half from each side on a partial
  award. On a silent merchant or lapsed arbiter outcome both deposits
  return and the arbiter earns nothing. Nobody is promised a yield.
- Who loses: on a buyer win the merchant loses the bond slice first
  and depositors lose the vault slice, counted against the merchant
  limit. On a failed claim the buyer loses their deposit to the
  arbiter. Queued depositors still share fees and losses until paid,
  and only unreserved money can be withdrawn, so reserved cover
  cannot leave early. The fairness limit below still applies.
- Trust: buyers trust the arbiter and backup arbiter named in the
  payment terms to rule fairly. If the merchant stays silent the
  buyer wins by default, and if both arbiters miss their periods the
  buyer is refunded in full, so a false claim can win when neither
  arbiter rules. Merchant limits cap the exposure, the bond pays
  first and the vault covers the rest. This is a known trust risk
  in the testnet version. Planned, not built: an independent
  arbiter panel with penalties for missed deadlines. Depositors
  trust the vault manager, who approves
  merchants and sets limits, bond ratio, fee, windows and arbiters.
  Approval and limit raises wait through a delay so depositors can
  queue an exit first, while lowering a limit and suspending apply at
  once. The delay does not remove manager trust, and a dishonest
  manager using separate merchant, buyer and arbiter addresses can
  still extract up to an approved limit. The admin can pause new
  payments only; disputes, refunds, claims and free withdrawals keep
  working while paused. Evidence is a hash commitment only: the note
  text is not stored, so the arbiter cannot read evidence in the app.
- Storage TTL: an entry is extended to 200,000
  ledgers only once it has 100,000 or fewer left. A new testnet entry
  starts at 120,960, about 7 days, so creation does not extend it.
  Loading a vault, merchant, order or payment extends that entry the
  same way. Share,
  queued and claimable balances extend on write, not on read. Terms
  can run far longer, up to a 60 day dispute window plus 30 day
  response and two 30 day ruling periods, and there is no keeper
  service, so long lived records need periodic touches or an external
  TTL extension before they archive.

## Limits we state openly

Known collusion limit: the loss counted limit caps total vault loss per merchant, but within that limit a scam still profits, and no partner is needed. On a 100 sale at demo terms the merchant keeps the 98 payout, the buyer is refunded 100 from bond 20 and vault 80, and the merchant nets about 78 from the vault after the 2 fee, whether the buyer is a colluding partner or a real buyer the merchant simply never ships to, until paid losses consume the approved limit. Earned cover, where open cover plus past losses cannot exceed fees already paid, is the planned fix after this contest. Counting past losses matters: without them, a scammer could repeat the scam on the same fees.

Known fairness limit: depositors can dodge a pending loss. If A and B each deposit 100, a 100 payment reserves 80 from the vault and pays a 2 fee, then the buyer disputes, A can withdraw 101 while the dispute is pending because only reserved money is locked. If the buyer then wins, B is left with 21, when a fair split is 61 each. The same applies through the exit queue claim. A real fix, such as freezing withdrawals during disputes, needs a contract redeploy and lets buyers stall depositors, so it is not rushed before the deadline.

Buyers trust the arbiter to be fair. Depositors trust the vault manager, and the approval delay gives them a chance to leave but does not remove that trust. Protection lasts only for the dispute window and under these rules. It is not a legal chargeback right. Real money use would need a security audit and legal advice.

Known ruling race: a merchant can send a small voluntary refund just
before a ruling. If the award then exceeds what is left, the ruling is
refused and the arbiter must send a lower award before the deadline.

## Docs

- docs/economics.md: merchant, depositor, buyer and arbiter economics, worked numbers, escrow comparison.
- docs/deployments.md: single source of truth for contract ID, token, hashes and test counts.
- docs/evidence-matrix.md: one row per demo story plus the full 42 transaction list.
- docs/architecture.md: dispute flow, cover maths, shares, delay, CCTP risks, TTL risks, trust limits.
- docs/invariants.md: each invariant mapped to test names and transaction proof.
- docs/contract-interface.md: exact public methods, read paths, events and errors for frontend wiring.
- docs/proof-checklist.md: what judges can verify and what is still open.
- docs/cctp-passkey-notes.md: verified CCTP, passkey and Blend facts with sources.
- docs/contract-notes.md and docs/web-notes.md: build notes per surface.
