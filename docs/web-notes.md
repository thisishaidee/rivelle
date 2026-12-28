# Rivelle web notes

Date: Dec 22, 2026, updated Dec 25, 2026
Scope: Stellar testnet. Live app https://rivelle-live.vercel.app/ on contract
CB42AU5MYRQZW6SRRFGTDJH2Y7ZITMVOYERVQIMSEMRWZDZV6FZG4TIC.

## Current state, Dec 25, 2026

The live web app in `web/` is React and Vite, wired end to end to the
testnet contract with live reads and signed writes, no placeholder figures
and no operator secrets in the client. Signing is a browser testnet keypair
in local storage. Passkey checkout and real CCTP transfers are roadmap.
Run with `npm ci`, `npm test` and `npm run build` in `web/`.
The Dec 22 notes below are historical, from the first local demo, and do
not describe the current live app.
