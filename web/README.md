# Rivelle front end
Run: `npm install`, then `npm run dev`. Build: `npm run build` (output in `dist/`).

## Where things are
- `src/App.tsx`, `src/main.tsx`: React shell
- `src/buyer/`: buyer screens 5 to 10 as typed React components; `src/data/buyer.ts`: their placeholder data
- `src/screens.ts`: all other screens, routes and their placeholder data (old buyer templates there are unused)
- `src/styles.css`: styling
- `src/api/contract.ts`: backend interface
- `src/api/client.ts`: contract read paths through Soroban RPC simulation (vault, available cover, merchant, room, order, payment, claimable, shares, queued, previews, paused, token, admin), full 42 proof hashes with explorer links, and a Horizon read for transaction status. Writes still need passkey signing and reject until connected.

## How it was built
Ported from an approved clickable prototype. Buyer screens 5 to 10 are React components. The rest are still HTML templates mounted inside React, with `@ts-nocheck`.

## For the backend engineer
1. Finish `Api` writes in `src/api/client.ts`: contract reads and proof links are wired, writes need passkey signing.
2. In `screens.ts` replace placeholder data: `buys`, `D` (monthly entries) and the literal figures inside `V`, `VIS` and `dash`.
3. Replace `ask()` signing timeout with passkey signing. Transaction links already point to the proof hashes in `client.ts`.
4. Enforce roles on the server; `ALLOW` only hides screens.
5. User text is inserted as HTML. Escape every value from the server (see `esc`) until screens become components.

## Routes (screen number: route)
2 auth, 3 account, 4 case, 5-7 checkout, 8 purchases, 9 purchase, 10 dispute, 11 setup, 12 merchant, 13 bond, 14 neworder, 15 orders, 16 order, 17 disputes, 18 createvault, 19 vault, 20 vmerchants, 21 terms, 23 vaults, 24 vaultdetail, 25 deposits, 26 queue, 27 pause; 1 home.

## Not done
Another chain wallet connect and approval, failed payment retry on checkout, real passkeys, wallets and contract writes, removal of placeholder data. Roles are a client guard only and must be enforced on the server.
