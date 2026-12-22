// Deploy a live-working Rivelle instance on Stellar testnet.
// Same wasm as the proof contract, fetched from chain. New token issuer
// and operator accounts so browser users can be funded and every role
// flow can complete. Testnet only. Operator secrets are written to
// web/src/api/live-config.json for client-side testnet signing; they
// hold no real value. Run: node scripts/deploy-live.mjs
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import * as S from "@stellar/stellar-sdk";
const { rpc, Contract, Keypair, TransactionBuilder, Networks, Operation, Asset, Address, nativeToScVal, scValToNative, xdr } = S;
const server = new rpc.Server("https://soroban-testnet.stellar.org");
const PASS = Networks.TESTNET, U = 10_000_000n;
const OLD = "CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG";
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
async function wasmOf(contractId) {
  const key = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: Address.fromString(contractId).toScAddress(),
    key: xdr.ScVal.scvLedgerKeyContractInstance(), durability: xdr.ContractDataDurability.persistent,
  }));
  const e = await server.getLedgerEntries(key);
  const inst = e.entries[0].val.contractData.val.instance;
  const hash = inst.executable.wasmHash;
  const codeKey = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash }));
  const c = await server.getLedgerEntries(codeKey);
  return c.entries[0].val.contractCode.code;
}

const names = ["admin", "manager", "arbiter", "backup", "seedMerchant", "faucet"];
const keyFile = new URL("./.live-keys.json", import.meta.url);
let saved = existsSync(keyFile) ? JSON.parse(readFileSync(keyFile, "utf8")) : null;
if (!saved) { saved = Object.fromEntries(names.map(n => [n, Keypair.random().secret()])); writeFileSync(keyFile, JSON.stringify(saved)); }
const K = Object.fromEntries(names.map(n => [n, Keypair.fromSecret(saved[n])]));
for (const n of names) { await friendbot(K[n]); say(`funded ${n} ${K[n].publicKey()}`); }
const asset = new Asset("TESTUSD", K.admin.publicKey());
const tokenId = asset.contractId(PASS);
try { await send("deploy_sac", K.admin, [Operation.createStellarAssetContract({ asset })]); } catch { say("deploy_sac exists"); }
for (const n of names.slice(1)) await send("trustline_" + n, K[n], [Operation.changeTrust({ asset })], true);
await send("mint_faucet", K.admin, [Operation.payment({ destination: K.faucet.publicKey(), asset, amount: "500000" })], true);
await send("mint_seed_merchant", K.admin, [Operation.payment({ destination: K.seedMerchant.publicKey(), asset, amount: "5000" })], true);
await send("mint_manager", K.admin, [Operation.payment({ destination: K.manager.publicKey(), asset, amount: "1000" })], true);

const wasm = await wasmOf(OLD);
say(`wasm_bytes=${wasm.length}`);
const up = await send("upload_wasm", K.admin, [Operation.uploadContractWasm({ wasm })]);
const dep = await send("deploy_contract", K.admin, [
  Operation.createCustomContract({ address: Address.fromString(K.admin.publicKey()), wasmHash: Buffer.from(up.ret), salt: randomBytes(32) }),
]);
const contractId = Address.fromScVal(dep.raw.returnValue).toString();
say(`contract=${contractId} token=${tokenId}`);
const C = (fn, ...a) => new Contract(contractId).call(fn, ...a);
await send("init", K.admin, [C("init", addr(K.admin.publicKey()), addr(tokenId))]);
const vault = (await send("create_vault", K.manager, [C("create_vault", addr(K.manager.publicKey()), bytes32("rivelle-live-vault"))])).ret;
await send("deposit", K.faucet, [C("deposit", u64(vault), addr(K.faucet.publicKey()), i128(20000n * U))]);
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
const order = (await send("create_order_seed", K.seedMerchant, [C("create_order", u64(vault), addr(K.seedMerchant.publicKey()), i128(45n * U), bytes32("seed-order-1"), u64(Math.floor(Date.now() / 1000) + 86400))])).ret;
say(`seed_order=${order}`);

const config = {
  network: "testnet", contractId, tokenId, vaultId: Number(vault),
  assetCode: "TESTUSD", assetIssuer: K.admin.publicKey(),
  accounts: Object.fromEntries(names.map(n => [n, K[n].publicKey()])),
  // Testnet-only operator keys for client signing. No real value.
  operatorSecrets: Object.fromEntries(names.map(n => [n, K[n].secret()])),
  terms: { disputeWindow: 300, responseSecs: 180, rulingSecs: 180, bondBps: 2000, feeBps: 200 },
  seedOrderId: Number(order),
};
mkdirSync(new URL("../web/src/api", import.meta.url), { recursive: true });
writeFileSync(new URL("../web/src/api/live-config.json", import.meta.url), JSON.stringify(config, null, 2));
writeFileSync(new URL("../docs/live-run.txt", import.meta.url), log.join("\n") + "\n");
say("config written web/src/api/live-config.json");
