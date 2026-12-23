# Rivelle deployments: single source of truth

Every number, contract ID and headline hash in this repo comes from this
file. If another doc disagrees with this file, this file wins and the other
doc is the bug. Testnet only. No real money. Nothing here is a mainnet
deployment.

Last updated Dec 23, 2026, for the live web deployment lead. The
recorded 42 transaction proof run below is unchanged.

## Live deployment

- Live app: https://rivelle-live.vercel.app/
- Network: Stellar testnet
- Live Rivelle contract: `CD63A4W5HKBA7NYG5CZDV5ADGU2634TPND2YC63AXAUCMYCKQZNV3AE7`
- Contract explorer: https://stellar.expert/explorer/testnet/contract/CD63A4W5HKBA7NYG5CZDV5ADGU2634TPND2YC63AXAUCMYCKQZNV3AE7
- Live TESTUSD token SAC: `CBJKNEXMOENP35RYRMHYGKTWVDIDA6XV4ZUUXORLWI55OK6V7EY3XYRC`
- Vault 1 seeded with 20,000 TESTUSD, seed merchant active.
- The web app reads and writes this live contract end to end. Deploy
  and e2e hashes are in docs/live-run.txt.
- This fresh instance of the same contract wasm exists because its
  token issuer and operator accounts let browser users fund accounts
  and complete every role flow on testnet.

## Recorded 42 transaction proof run

The proof run below stays on the earlier proof contract, untouched.
Verify it with no keys: `cd scripts && node verify-proof.mjs`.
Expected final line: `verified 42 of 42`.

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
| Web simulation engine | `cd web && node --test engine.test.js` | 29 pass |
| CCTP spike | `cd spikes/cctp && node --test` | 37 pass |
| Contract | `cd contracts && cargo test` | 19 pass |

## Toolchain

- Rust stable 1.100.1 with the `wasm32v1-none` target
- Stellar CLI 30.1.0
- soroban-sdk 30.1.0
- Node 24 for web, scripts and spike

## Public testnet accounts

Public addresses only, in `docs/testnet-accounts.md`. Secret keys live in
an ignored local folder, are never committed, never printed and never
part of any code packet.

## Status labels

Real and proved on testnet: contract cover engine, vault shares, exit
queue, merchant application with approval delay, disputes, claimable
refunds, pause scope in unit tests.

Live web deployment: https://rivelle-live.vercel.app/ on live contract
`CD63A4W5HKBA7NYG5CZDV5ADGU2634TPND2YC63AXAUCMYCKQZNV3AE7`, as listed at the top of this file. The proof contract
`CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG` stays the recorded 42 transaction story.

Roadmap, not proved: real passkey checkout, real CCTP payment in, real
CCTP send out, Circle USDC proof run, indexer, keeper service, evidence
storage, notifications, account recovery.

Dropped: Blend, because testnet pools lend a separate test token, not
Circle USDC.
