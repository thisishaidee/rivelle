# Rivelle web

Live: https://rivelle-live.vercel.app/

React and Vite frontend wired end to end to the Stellar testnet contract
`CD63A4W5HKBA7NYG5CZDV5ADGU2634TPND2YC63AXAUCMYCKQZNV3AE7` (config in src/api/live-config.json).

- src/App.tsx: home, checkout, purchases, purchase, merchant, vault,
  manager, arbiter, admin and account screens. All figures read live.
- src/api/chain.ts: Soroban RPC reads, signed writes, Friendbot and
  faucet provisioning, sequential order and payment scans.
- User accounts are testnet keypairs in browser local storage.
- Testnet operator keys (manager, arbiter, backup, admin, seed merchant,
  faucet) ship in live-config.json so role flows complete on testnet.
  They hold no real value. Production needs separate signers and passkey
  checkout, which stay roadmap.

Run: npm install, npm run dev. Build: npm run build.
