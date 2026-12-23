# Proof checklist

Contest: Stellar Hacks Full Orbit. Deadline Dec 29, 2026 at 9pm Lagos time. Judges need a public repo, a clear README and Stellar testnet or mainnet proof they can verify. We use testnet only.

## Done and verified

- Contest rules, deadline and judging weights locked in docs/contest.md.
- Contract tests: 25 pass. Run cd contracts and cargo test. Web build: cd web and npm run build.
- CCTP spike tests: 37 pass. Run cd spikes/cctp and node --test.
- CCTP, passkey and Blend facts verified from official Circle and Stellar docs in docs/cctp-passkey-notes.md.
- Seven testnet accounts funded with Friendbot XLM. Public addresses in docs/testnet-accounts.md.
- Toolchain: Rust stable 1.100.1, wasm32v1-none target, Stellar CLI 30.1.0, soroban-sdk 30.1.0.

## In progress

- Web demo visual check on a real phone screen.
- Passkey checkout proof, CCTP payment in and send out proofs.

## Proof story to land on testnet

Done on testnet Dec 22, 2026, full log in docs/proof-run.log:
1. Merchant applied, manager reviewed and approved, early activation refused, delay passed, bond posted, merchant active.
2. Buyer paid 100, merchant paid at once less the 2 fee, reserve slices 20 bond and 80 vault, merchant room fell to 90 under the 170 limit.
3. Buyer disputed, merchant answered, arbiter ruled full refund, buyer claimed 105 including the returned deposit, arbiter claimed the merchant deposit.
4. Silent merchant lost by default on payment three, buyer claimed 105.
5. False claim on payment two was ruled no refund and cost the buyer the 5 deposit.
6. Vault losses of 160 left room of 10, so the next 100 payment was refused by the loss counted limit.
7. Withdrawal of reserved bond was refused while payment one was open.
8. Exit queue paid half the depositor shares, 423, and free bond withdrawal worked.

Still open:
9. Buyer pays in from another chain through CCTP.
10. Free money is sent out to another chain through CCTP, with burn, attestation and mint status.
11. Passkey checkout proof on a stable HTTPS origin.

## Contract IDs and transaction hashes

Single source of truth: docs/deployments.md. Story proof:
docs/evidence-matrix.md. Values below mirror deployments.md for quick
reading. If they ever disagree, deployments.md wins.

Real Stellar testnet values from the Dec 22, 2026 proof run. Demo token TESTUSD was issued by the deployer for this proof and is not Circle USDC.

- Rivelle contract: CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG
- Demo token SAC: CD3WI2GEOMZNXKYTDBSMV7NTCA2TWHLNRXN3LXE3TS6ETQMYRR7TB4S6
- Deploy transaction: e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace
- First payment: dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced
- Full refund ruling: e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd
- Silent merchant win: 053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077
- Exit queue claim: 48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4
- All 42 recorded transactions verified SUCCESS with one command and no keys: cd scripts and node verify-proof.mjs.

## Open decisions for Haidee

- Contributor shaydez, GitHub devshaydez. Public repo: https://github.com/thisishaidee/rivelle. Push approved by Haidee on Dec 22, 2026.
- Phone preview route once the web demo needs her eyes.
- Public deploy and submission approvals, each separate.
- Product name Rivelle locked by Haidee on Dec 22, 2026, collision risk noted in docs/decisions.md.
