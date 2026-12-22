# Rivelle CCTP spike

Dependency light Node 24 code for the cross chain legs of Rivelle.
Testnet only. No keys, no signing, no transactions in this spike.

Full research notes with official citations:
`../../docs/cctp-passkey-notes.md`

## Run

```sh
node --test
node probes/read-only-check.mjs
```

## Modules

- `src/constants.mjs`: verified testnet domains and contract addresses.
  Re-read the official pages before a real run.
- `src/amounts.mjs`: Stellar 7 decimal to CCTP 6 decimal conversion.
  Dust is rejected by default and only left behind on explicit opt in.
- `src/addresses.mjs`: EVM format plus EIP-55 checksum validation, Stellar
  strkey decoding with checksum verification, raw payload extraction.
- `src/hook.mjs`: inbound `CctpForwarder` hook data builder and parser,
  plus the full inbound burn parameter set. The format is officially
  documented, so this is real code, not a placeholder.
- `src/state-machine.mjs`: outbound send record persisted by idempotency
  key. Once a burn hash exists, retry only polls attestation or submits
  and checks the mint. It can never burn twice for one send.
- `src/attestation.mjs`: Circle Iris testnet attestation poller and fee
  quote reader with injected fetch, so tests mock the documented shape.
- `probes/read-only-check.mjs`: live read only checks against Iris
  sandbox, Horizon testnet, and Soroban testnet RPC. Last output is saved
  in `probes/read-only-check-output.txt`.

## What this spike does not do

It does not sign or submit anything. The real testnet inbound and outbound
proofs still need funded testnet accounts and the Stellar and EVM SDKs.
Exact steps are in the notes doc, section "Next steps".
