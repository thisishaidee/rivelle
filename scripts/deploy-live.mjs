// Deploy a live Rivelle instance on Stellar testnet with fresh operator
// accounts. Secrets go only to scripts/.live-keys.json, gitignored, never
// to the web client or repo. Visitors claim TESTUSD from the contract
// faucet pool and pay seeded orders, so no secret ships. Build wasm
// first: cd contracts && stellar contract build
// Run: node scripts/deploy-live.mjs
import { writeFileSync, mkdirSync, existsSync, readFileSync, appendFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import * as S from "@stellar/stellar-sdk";
const { rpc, Contract, Keypair, TransactionBuilder, Networks, Operation, Asset, Address, nativeToScVal, scValToNative, xdr } = S;
const server = new rpc.Server("https://soroban-testnet.stellar.org");
const PASS = Networks.TESTNET, U = 10_000_000n;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const addr = a => nativeToScVal(a, { type: "address" });
const u64 = n => nativeToScVal(BigInt(n), { type: "u64" });
const u32 = n => nativeToScVal(n, { type: "u32" });
const i128 = n => nativeToScVal(BigInt(n), { type: "i128" });
const bytes32 = s => xdr.ScVal.scvBytes(createHash("sha256").update(s).digest());
const log = [];
const say = l => { console.log(l); log.push(l); };

async function send(label, signer, ops, classic = false) {
  const account = await server.getAccount(signer.publicKey());
  let tx = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: PASS });
  for (const op of ops) tx = tx.addOperation(op);
  tx = tx.setTimeout(180).build();
  if (!classic) tx = await server.prepareTransaction(tx);
  tx.sign(signer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error(label + " send error " + JSON.stringify(sent.errorResult || ""));
  let got;
  for (let i = 0; i < 60; i++) { await sleep(1500); got = await server.getTransaction(sent.hash); if (got.status !== "NOT_FOUND") break; }
  const ret = got.returnValue ? scValToNative(got.returnValue) : null;
  say(`${label} ${got.status} tx=${sent.hash} return=${typeof ret === "bigint" ? ret : JSON.stringify(ret)}`);
  if (got.status !== "SUCCESS") throw new Error(label + " failed");
  return { hash: sent.hash, ret, raw: got };
}
async function friendbot(kp) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!r.ok) throw new Error("friendbot " + r.status);
}
const wasmPath = new URL("../contracts/target/wasm32v1-none/release/rivelle.wasm", import.meta.url);
if (!existsSync(wasmPath)) throw new Error("Build wasm first: cd contracts && stellar contract build");
const wasm = readFileSync(wasmPath);
// Fresh accounts every deploy: earlier operator secrets were published in
// the client and are burned, never reused.
const names = ["admin", "manager", "arbiter", "backup", "seedMerchant", "faucet"];
const keyFile = new URL("./.live-keys.json", import.meta.url);
const saved = Object.fromEntries(names.map(n => [n, Keypair.random().secret()]));
writeFileSync(keyFile, JSON.stringify(saved), { mode: 0o600 });
const K = Object.fromEntries(names.map(n => [n, Keypair.fromSecret(saved[n])]));
for (const n of names) { await friendbot(K[n]); say(`funded ${n} ${K[n].publicKey()}`); }
const asset = new Asset("TESTUSD", K.admin.publicKey());
const tokenId = asset.contractId(PASS);
try { await send("deploy_sac", K.admin, [Operation.createStellarAssetContract({ asset })]); } catch { say("deploy_sac exists"); }
for (const n of names.slice(1)) await send("trustline_" + n, K[n], [Operation.changeTrust({ asset })], true);
await send("mint_faucet", K.admin, [Operation.payment({ destination: K.faucet.publicKey(), asset, amount: "500000" })], true);
await send("mint_seed_merchant", K.admin, [Operation.payment({ destination: K.seedMerchant.publicKey(), asset, amount: "5000" })], true);
await send("mint_manager", K.admin, [Operation.payment({ destination: K.manager.publicKey(), asset, amount: "1000" })], true);

say(`wasm_bytes=${wasm.length}`);
const up = await send("upload_wasm", K.admin, [Operation.uploadContractWasm({ wasm })]);
const dep = await send("deploy_contract", K.admin, [
  Operation.createCustomContract({ address: Address.fromString(K.admin.publicKey()), wasmHash: Buffer.from(up.ret), salt: randomBytes(32),
    constructorArgs: [addr(K.admin.publicKey()), addr(tokenId)] }),
]);
const contractId = Address.fromScVal(dep.raw.returnValue).toString();
say(`contract=${contractId} token=${tokenId}`);
const C = (fn, ...a) => new Contract(contractId).call(fn, ...a);
const vault = (await send("create_vault", K.manager, [C("create_vault", addr(K.manager.publicKey()), bytes32("rivelle-live-vault"))])).ret;
await send("deposit", K.faucet, [C("deposit", u64(vault), addr(K.faucet.publicKey()), i128(20000n * U))]);
await send("fund_faucet", K.faucet, [C("fund_faucet", addr(K.faucet.publicKey()), i128(200000n * U))]);
await send("apply_seed", K.seedMerchant, [C("apply", u64(vault), addr(K.seedMerchant.publicKey()), bytes32("rivelle-seed-store"), i128(10000n * U), i128(2000n * U))]);
await send("review_seed", K.manager, [C("review_application", u64(vault), addr(K.manager.publicKey()), addr(K.seedMerchant.publicKey()))]);
// Terms: dispute 300s, response 180s, ruling 180s. Activation delay 840s.
const activation = (await send("approve_seed", K.manager, [C("approve_merchant", u64(vault), addr(K.manager.publicKey()), addr(K.seedMerchant.publicKey()),
  i128(10000n * U), u32(2000), u32(200), u64(300), u64(180), u64(180), addr(K.arbiter.publicKey()), addr(K.backup.publicKey()))])).ret;
await send("post_bond_seed", K.seedMerchant, [C("post_bond", u64(vault), addr(K.seedMerchant.publicKey()), i128(2000n * U))]);
say(`activation_time=${activation} waiting`);
const waitS = Math.max(0, Number(activation) - Math.floor(Date.now() / 1000) + 10);
await sleep(waitS * 1000);
await send("activate_seed", K.seedMerchant, [C("activate_merchant", u64(vault), addr(K.seedMerchant.publicKey()))]);
let order = null;
for (let i = 1; i <= 30; i++) {
  const o = (await send("create_order_seed_" + i, K.seedMerchant, [C("create_order", u64(vault), addr(K.seedMerchant.publicKey()), i128(45n * U), bytes32("seed-order-" + i), u64(Math.floor(Date.now() / 1000) + 90 * 86400))])).ret;
  if (order === null) order = o;
}
say(`seed_orders=30 first=${order}`);

const config = {
  network: "testnet", contractId, tokenId, vaultId: Number(vault),
  assetCode: "TESTUSD", assetIssuer: K.admin.publicKey(),
  accounts: Object.fromEntries(names.map(n => [n, K[n].publicKey()])),
  terms: { disputeWindow: 300, responseSecs: 180, rulingSecs: 180, bondBps: 2000, feeBps: 200 },
  seedOrderId: Number(order),
};
mkdirSync(new URL("../web/src/api", import.meta.url), { recursive: true });
writeFileSync(new URL("../web/src/api/live-config.json", import.meta.url), JSON.stringify(config, null, 2) + "\n");
appendFileSync(new URL("../docs/live-run.txt", import.meta.url), "\n== deploy " + new Date().toISOString() + " no shipped operator secrets ==\n" + log.join("\n") + "\n");
say("config written web/src/api/live-config.json public addresses only");
