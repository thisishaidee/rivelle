# Team handoff

Rivelle is a two person team build: Haidee and Shay xn in a contributor role. Nothing in this repo should frame the work as a solo build.

Sharing note: contributor is connected on Muse as Shay xn, Muse name shay. Shay confirmed three shared files open, packet honest, numbers line up. His blocker was no code, no web screens, no contract interface, missing BUILD_BRIEF and decisions, and incomplete proof links. That blocker is addressed by the code packet and new docs below. Public repo: https://github.com/thisishaidee/rivelle. Contributor GitHub: devshaydez.

## How to pick up work

1. Read README.md, then docs/deployments.md, then BUILD_BRIEF.md, then docs/decisions.md.
2. Check docs/evidence-matrix.md for story proof, docs/contract-interface.md for read method names, docs/architecture.md and docs/invariants.md for rules, and docs/proof-checklist.md for what is still open.
3. Run the three test suites before changing code: web engine, CCTP spike, contracts.
4. Claim a task below by putting your name beside it in this file.
5. Keep secrets out of the repo. Testnet keys live in ignored local folders only.
6. Live app: https://rivelle-live.vercel.app/ (accepted, keep it live). No submission without Haidee separate approval.

## Task split

Contract core, contracts/:
- Cover engine accounting, vault shares and exit queue, merchant application, disputes. Status: built and proved on Stellar testnet, contract CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG, 25 contract tests pass, 3 web tests pass, 37 CCTP spike tests pass, 42 proof transactions verified.
- Owner: open for the contributor to claim, or Haidee to assign.

Web app, web/:
- Phone first frontend, checkout payment link, merchant page, manager page, proof runner. Status: live at https://rivelle-live.vercel.app/, wired end to end to contract CB42AU5MYRQZW6SRRFGTDJH2Y7ZITMVOYERVQIMSEMRWZDZV6FZG4TIC with live reads and signed writes, no placeholder figures. Browser accounts sign with testnet keypairs in local storage; passkey checkout is roadmap.
- Next: phone test fixes and submission packet. Passkey and CCTP stay roadmap.
- Owner: contributor, Shay xn.

CCTP and passkey, spikes/ and docs/cctp-passkey-notes.md:
- Verified facts, conversion and state machine code, 37 tests pass.
- Next: one real inbound testnet transfer, then one outbound send, then passkey checkout on a stable HTTPS origin.
- Owner: open for the contributor to claim, or Haidee to assign.

Proof and submission packet:
- Testnet deployment, proof story transactions, README proof section, demo film, DoraHacks packet.
- Owner: open for the contributor to claim, or Haidee to assign. Submission needs Haidee approval on the exact packet.

## Run instructions

Web demo:

    cd web
    node server.mjs

Open http://localhost:4173. No install step. Node 24 works.

Tests:

    cd web && node --test engine.test.js
    cd spikes/cctp && node --test
    cd contracts && cargo test

Contract build needs Rust stable, the wasm32v1-none target and Stellar CLI 30.1.0:

    rustup target add wasm32v1-none
    stellar --version

Testnet accounts are listed by public address in docs/testnet-accounts.md. Friendbot funds testnet XLM. Never use mainnet keys in this repo.

## Working agreements

- Thin fonts, generous spacing, no dashes or hyphens in visible copy where possible.
- Say what is real and what is roadmap in every update.
- Money rules live in contract code, never in prompts or front end checks alone.
- Retry on a cross chain send may resume attestation or mint only. It must never burn twice.
- Blend stays dropped unless the same USDC asset is confirmed on testnet.

## Code packet for Shay

File: rivelle-code-packet.zip, prepared Dec 22, 2026. Contents: web
screens and engine, contracts source without target, CCTP spike, scripts,
README, BUILD_BRIEF and docs including deployments, evidence matrix,
architecture, invariants and contract interface. Excluded: secret keys,
.stellar identities, node_modules, target, .git and env files. Zip was
scanned for secret key and seed phrase patterns before handoff.

Shay blocker status: code and screens now in packet, contract interface
and read methods documented, BUILD_BRIEF and decisions included, proof
links completed per story including false claim, collusion cap refusal
and reserved withdrawal refusal, full 42 transaction list in evidence
matrix. Remaining gaps: demo video, team record and prize split, final submission
approval. Real CCTP and passkey proofs are still roadmap. No secrets are
shared.
