# Rivelle web

Live: https://rivelle-live.vercel.app/

React and Vite frontend wired end to end to the Stellar testnet contract
`CCNTO72NI3G7AJ4HM2RP6GD65Q2BLJXJLLKOI2ZHRB3OIP6L5YMZWFL4` (config in src/api/live-config.json).

- src/App.tsx: home, checkout, purchases, purchase, merchant, vault,
  manager, arbiter, admin and account screens. All figures read live.
- src/api/chain.ts: Soroban RPC reads, signed writes, Friendbot and
  faucet provisioning, sequential order and payment scans.
- User accounts are testnet keypairs in browser local storage, with a
  plain warning never to import a real account. The secret is never
  shown on screen.
- No operator secret ships in live-config.json or this repo, public
  addresses only. Manager, arbiter and admin actions sign only with a
  role testnet key locally imported on the Account screen. Visitors
  claim TESTUSD once from the contract faucet pool and pay seeded seed
  merchant orders. Passkey checkout stays roadmap.

Run: npm install, npm run dev. Build: npm run build.
