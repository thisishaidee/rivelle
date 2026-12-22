# Rivelle

Stablecoin checkout with instant merchant payout and a buyer dispute window, built for Stellar Hacks Full Orbit. Deadline Dec 29, 2026 at 9pm Lagos time.

Product name Rivelle was locked by Haidee on Dec 22, 2026. Earlier working name was Recourse.

Team: Haidee and Shay xn in a contributor role. This is a two person team build. Roles and handoff notes live in docs/team-handoff.md.

## Verify the proof first, no keys needed

    cd scripts && node verify-proof.mjs

Expected final line: `verified 42 of 42`. The script reads
docs/proof-run.log and checks every recorded hash on Stellar testnet RPC.

- Contract: `CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG`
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
demo token, not Circle USDC. Simulated: placeholder figures on some web screens until full wiring lands. Missing or roadmap: real passkey checkout,
real CCTP payment in and send out, Circle USDC proof run, indexer,
keeper, evidence storage.

One source of truth for IDs, hashes and counts: docs/deployments.md.
Story by story proof: docs/evidence-matrix.md.

## The idea in plain words

A stablecoin payment is final. That suits the seller and leaves the buyer exposed if goods never arrive. Escrow protects the buyer by holding the seller money. Rivelle protects the buyer with separate money reserved for that purpose, so the merchant is paid at once and the buyer can still dispute.

Every open payment carries its own cover. Part is the merchant bond and the rest comes from an underwriting vault. A winning dispute pays from the bond first and the vault second. The merchant limit counts vault losses, so a colluding merchant and buyer can drain at most the limit the manager approved. Reserved money cannot be withdrawn or invested. Purchase terms are copied into the payment record, so later term changes never alter an open purchase.

Merchants apply to a vault, the manager reviews, approval waits through a delay so depositors can exit, and cover starts only after activation, bond posting and available room. Buyers can pay in from another chain through Circle CCTP, and free or claimable money can be sent out to another chain the same way. Reserved cover can never leave.

## What is real, simulated and missing

Real now:
- Soroban contract in contracts/ with 19 accounting tests passing, deployed on Stellar testnet with a verified proof story.
- Phone first React and Vite frontend in web/ by Shay xn, with contract read paths wired through Soroban RPC simulation (vault, cover, merchant room, payment, paused), full 42 proof links and a Horizon read for transaction status. Placeholder figures on some screens and writes remain open.
- CCTP spike in spikes/cctp/ with tested amount conversion, address checks, hook data builder and a send state machine that can never burn twice.
- Official Circle and Stellar facts verified in docs/cctp-passkey-notes.md.

Simulated:
- Placeholder balances, payments, disputes, rulings, shares and send out steps on some screens until full contract wiring lands. Contract reads listed above are live.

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

Testnet proof is live. Contract CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG on Stellar testnet, with 42 recorded transactions covering application, approval delay, instant payout, dispute win, false claim cost, silent merchant loss, collusion cap refusal, reserved withdrawal refusal and exit queue. Verify with no keys:

    cd scripts && node verify-proof.mjs

The proof used a clearly labelled demo token issued for the run, not Circle USDC. Full log in docs/proof-run.log, summary in docs/proof-checklist.md. Nothing here uses real money. Testnet only.

## Limits we state openly

Buyers trust the arbiter to be fair. Depositors trust the vault manager, and the approval delay gives them a chance to leave but does not remove that trust. Protection lasts only for the dispute window and under these rules. It is not a legal chargeback right. Real money use would need a security audit and legal advice.

## Docs

- docs/deployments.md: single source of truth for contract ID, token, hashes and test counts.
- docs/evidence-matrix.md: one row per demo story plus the full 42 transaction list.
- docs/architecture.md: dispute flow, cover maths, shares, delay, CCTP risks, TTL risks, trust limits.
- docs/invariants.md: each invariant mapped to test names and transaction proof.
- docs/contract-interface.md: exact public methods, read paths, events and errors for frontend wiring.
- docs/team-handoff.md: task split and how the two person team picks up work.
- docs/decisions.md: decision log.
- docs/proof-checklist.md: what judges can verify and what is still open.
- docs/contest.md: contest lock, deadline and judging weights.
- docs/cctp-passkey-notes.md: verified CCTP, passkey and Blend facts with sources.
- docs/contract-notes.md and docs/web-notes.md: build notes per surface.
- BUILD_BRIEF.md: Haidee direction and scope order.
