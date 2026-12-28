# Rivelle deployments: single source of truth

Every number, contract ID and headline hash in this repo comes from this
file. If another doc disagrees with this file, this file wins and the other
doc is the bug. Testnet only. No real money. Nothing here is a mainnet
deployment.

Last updated Dec 28, 2026, after the keyless full flow run on live
CB42 and a local cargo test run printing 27 passed. Contract facts
from the Dec 23, 2026 fresh redeploy
with 90 day seeded orders. The recorded 42 transaction proof run
below is unchanged and ran on the earlier proof contract, not live CB42.

## Live deployment

- Live app: https://rivelle-live.vercel.app/
- Network: Stellar testnet
- Live Rivelle contract: `CB42AU5MYRQZW6SRRFGTDJH2Y7ZITMVOYERVQIMSEMRWZDZV6FZG4TIC`
- Contract explorer: https://stellar.expert/explorer/testnet/contract/CB42AU5MYRQZW6SRRFGTDJH2Y7ZITMVOYERVQIMSEMRWZDZV6FZG4TIC
- Live TESTUSD token SAC: `CAZNAXRMSSWYWWZ3LYEM664ORVCZUBRQB4CFIXYQOMQRI74JNZ6AJVTX`
- Vault 1 seeded with 20,000 TESTUSD, seed merchant active. Checkout
  uses the remaining pre-created orders from the demo merchant,
  45 TESTUSD each, expiring Mar 23, 2027, 90 days after deploy, so
  judges can pay through and after the contest window. The live app
  shows how many seeded orders are left. Contract faucet
  pool funded with 200,000 TESTUSD for one 1,000 TESTUSD claim per
  address.
- Fresh operator accounts were generated at deploy time. Their secrets
  live only in an ignored local key file with restricted permissions,
  never in this repo or the client. Public addresses only in config.
- The web app reads and writes this live contract end to end. Deploy
  and e2e hashes are in docs/live-run.txt.
- No operator secret ships in the client or repo, public addresses
  only in web/src/api/live-config.json. Manager, arbiter and admin
  actions sign only with a locally imported role testnet key. Earlier
  live operator secrets that shipped in the client are burned and
  rotated, never reuse those accounts.
- Constructor sets admin and token in the deploy transaction. Arbiter
  cannot be merchant or manager, buyer cannot be merchant or arbiter,
  terms are bounded, and both arbiters missing refunds the buyer in
  full. Audit: docs/audit-2026-12-23.md.

## Keyless full flow run on live CB42, Dec 28, 2026

Run with no operator keys:
`cd scripts && npm install && node full-flow-keyless.mjs`.
Six fresh Friendbot accounts claimed faucet TESTUSD, created a new
vault on the live contract, then ran deposit, merchant apply, manager
review and approve, bond, the real 14 minute approval delay,
activation, order, pay, dispute, merchant answer, arbiter full refund
ruling and buyer claim. The run completed: buyer paid 45 TESTUSD,
merchant received 44.10 at once, bond 9 and vault 36 were reserved,
and the buyer claimed 47.25 TESTUSD, the 45 refund plus the 2.25
dispute deposit back.

- Contract: `CB42AU5MYRQZW6SRRFGTDJH2Y7ZITMVOYERVQIMSEMRWZDZV6FZG4TIC`
- Vault created by this run: 3
- Order: 33, payment: 9
- Create vault: [509d0f3a3cb1e8d687b630abc61005006ed7ee0fa74e652bb28b774c4ac9de2b](https://stellar.expert/explorer/testnet/tx/509d0f3a3cb1e8d687b630abc61005006ed7ee0fa74e652bb28b774c4ac9de2b)
- Payment: [f824e5108016c51a5ebf4226ba8ef5c2cdddb0752a0f0cea564923ecd2816862](https://stellar.expert/explorer/testnet/tx/f824e5108016c51a5ebf4226ba8ef5c2cdddb0752a0f0cea564923ecd2816862)
- Full refund ruling: [452b998b6010a2b32f7c7f78763bd99694282ef255443c7beecadd25eba353dc](https://stellar.expert/explorer/testnet/tx/452b998b6010a2b32f7c7f78763bd99694282ef255443c7beecadd25eba353dc)
- Buyer claim: [bea1d8e600c8b5a2dd31d01731e27448c8ac2d7f8df075b59cfcba18fd3d62da](https://stellar.expert/explorer/testnet/tx/bea1d8e600c8b5a2dd31d01731e27448c8ac2d7f8df075b59cfcba18fd3d62da)

## Recorded 42 transaction proof run

The proof run below stays on the earlier proof contract, untouched.
Verify it with no keys: `cd scripts && node verify-proof.mjs`.
Expected final line: `verified 42 of 42`.

Honest limits beside this proof: these 42 transactions ran on the older
proof contract. They do not prove the new term minimums or the arbiter
lapse rule on the live contract, those rest on unit tests. The vault
drain by a dishonest manager is slower now, not closed: separate
addresses for merchant, buyer and arbiters can still run it in about
17 minutes on demo terms, because the 14 minute approval delay is a
demo term and far too short for a real depositor exit. Arbiter silence
now means a full refund, so a false claim wins if neither arbiter
rules. That tradeoff protects buyers from silent arbiters and costs
the vault when arbiters sleep.

### Proof network and contract

- Network: Stellar testnet
- Proof contract: `CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG`
- Contract explorer: https://stellar.expert/explorer/testnet/contract/CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG
- Vault ID in the proof run: 1
- Contract source: `contracts/rivelle/src/lib.rs`
- Interface reference: `docs/contract-interface.md`

### Token used in the proof

- Demo token asset: `TESTUSD` issued by the deployer account for this proof
- Demo token SAC: `CD3WI2GEOMZNXKYTDBSMV7NTCA2TWHLNRXN3LXE3TS6ETQMYRR7TB4S6`
- This is a labelled demo token. It is not Circle USDC.
- Circle USDC on Stellar testnet is a different asset. Its verified facts
  live in `docs/cctp-passkey-notes.md`. No proof transaction in this repo
  moved Circle USDC yet. That claim stays roadmap until a transaction
  hash proves it.

### Headline proof transactions

Explorer base: https://stellar.expert/explorer/testnet/tx/

| Story | Hash |
| --- | --- |
| Deploy contract | [e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace](https://stellar.expert/explorer/testnet/tx/e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace) |
| First payment, merchant paid at once, cover reserved | [dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced](https://stellar.expert/explorer/testnet/tx/dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced) |
| Full refund ruling, bond first then vault | [e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd](https://stellar.expert/explorer/testnet/tx/e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd) |
| False claim ruled no refund, deposit lost | [7512b5492c87d91350155801a945dcebef089ed31b721d2b7af55d9de673be09](https://stellar.expert/explorer/testnet/tx/7512b5492c87d91350155801a945dcebef089ed31b721d2b7af55d9de673be09) |
| Silent merchant loses by default | [053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077](https://stellar.expert/explorer/testnet/tx/053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077) |
| Exit queue claim | [48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4](https://stellar.expert/explorer/testnet/tx/48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4) |

Refusals that never became transactions, because simulation rejected them
before submission, are recorded in `docs/proof-run.log` and explained in
`docs/evidence-matrix.md`:

- Early activation refused: contract error 19, DeadlineNotReached.
- Reserved bond withdrawal refused: contract error 14, InsufficientBond.
- Collusion cap payment refused: contract error 15, InsufficientCover.

### Proof totals

- Recorded successful proof transactions: 42
- Verify with no keys: `cd scripts && node verify-proof.mjs`
- The verify script reads `docs/proof-run.log` and checks every hash on
  Stellar testnet RPC. Expected final line: `verified 42 of 42`.
- Full labelled list: `docs/evidence-matrix.md`

## Test counts

Run these before changing code. Counts below are the counts at last update.

| Suite | Command | Count |
| --- | --- | --- |
| Web build | `cd web && npm run build` | clean |
| CCTP spike | `cd spikes/cctp && node --test` | 37 pass |
| Contract | `cd contracts && cargo test` | 27 pass |

## Toolchain

- Rust stable 1.100.1 with the `wasm32v1-none` target
- Stellar CLI 30.1.0
- soroban-sdk 30.1.0
- Node 24 for web, scripts and spike

## Public testnet accounts

Proof run public addresses in `docs/testnet-accounts.md`. Live operator
public addresses in `web/src/api/live-config.json`. Current secrets live
only in ignored local files, never committed or printed. Earlier live
operator secrets that shipped in the client before the Dec 23, 2026
audit are burned and rotated.

## Status labels

Real and proved on testnet: contract cover engine, vault shares, exit
queue, merchant application with approval delay, disputes, claimable
refunds, pause scope in unit tests.

Live web deployment: https://rivelle-live.vercel.app/ on live contract
`CB42AU5MYRQZW6SRRFGTDJH2Y7ZITMVOYERVQIMSEMRWZDZV6FZG4TIC`, as listed at the top of this file. The proof contract
`CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG` stays the recorded 42 transaction story.

Roadmap, not proved: real passkey checkout, real CCTP payment in, real
CCTP send out, Circle USDC proof run, indexer, keeper service, evidence
storage, notifications, account recovery.

Dropped: Blend, because testnet pools lend a separate test token, not
Circle USDC.
