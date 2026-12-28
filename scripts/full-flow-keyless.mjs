// Keyless full-flow proof on the live Rivelle testnet contract.
//
// No operator keys and no saved secrets: this creates six fresh testnet
// accounts (manager, depositor, merchant, buyer, arbiter, backup arbiter),
// funds each with Friendbot, claims TESTUSD from the contract faucet, then
// creates a NEW vault on the live contract and runs the whole story:
// deposit, merchant apply, manager review and approve, bond, the real
// 14 minute approval delay, activation, order, pay, dispute, merchant
// answer, arbiter full refund ruling, buyer claim.
//
// Run from the repo root:
//   cd scripts && npm install && node full-flow-keyless.mjs
//
// It takes about 16 minutes because the approval delay is real: dispute
// window 300s + response 180s + two ruling periods of 180s = 840s.
// Each run claims 6,000 TESTUSD from the shared faucet pool and leaves one
// extra vault and settled payment visible on the live contract. Testnet
// only. The fresh secrets live only in this process memory and are never
// printed or written to disk.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as S from "@stellar/stellar-sdk";

const cfg = JSON.parse(
  readFileSync(new URL("../web/src/api/live-config.json", import.meta.url), "utf8"),
);
const server = new S.rpc.Server("https://soroban-testnet.stellar.org");
const PASS = S.Networks.TESTNET;
const U = 10_000_000n;
const addr = (a) => S.nativeToScVal(a, { type: "address" });
const u64 = (n) => S.nativeToScVal(BigInt(n), { type: "u64" });
const u32 = (n) => S.nativeToScVal(n, { type: "u32" });
const i128 = (n) => S.nativeToScVal(BigInt(n), { type: "i128" });
const bool = (b) => S.nativeToScVal(b, { type: "bool" });
const bytes32 = (s) =>
  S.xdr.ScVal.scvBytes(createHash("sha256").update(s).digest());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (units) => (Number(BigInt(units)) / 10_000_000).toFixed(2);

async function send(label, signer, ops, classic = false) {
  const account = await server.getAccount(signer.publicKey());
  let builder = new S.TransactionBuilder(account, {
    fee: "1000000",
    networkPassphrase: PASS,
  });
  for (const op of ops) builder = builder.addOperation(op);
  let tx = builder.setTimeout(180).build();
  if (!classic) tx = await server.prepareTransaction(tx);
  tx.sign(signer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error(`${label} send error`);
  for (let i = 0; i < 80; i++) {
    await sleep(1500);
    const got = await server.getTransaction(sent.hash);
    if (got.status === "SUCCESS") {
      const ret = got.returnValue ? S.scValToNative(got.returnValue) : null;
      console.log(
        `${label} SUCCESS tx=${sent.hash} return=${
          typeof ret === "bigint" ? ret : JSON.stringify(ret)
        }`,
      );
      return { hash: sent.hash, ret };
    }
    if (got.status === "FAILED") throw new Error(`${label} failed on chain`);
  }
  throw new Error(`${label} not confirmed`);
}

const C = (fn, ...a) => new S.Contract(cfg.contractId).call(fn, ...a);
const write = (signer, label, fn, ...a) => send(label, signer, [C(fn, ...a)]);

async function read(label, fn, ...a) {
  const source = await server.getAccount(roles.manager.publicKey());
  const tx = new S.TransactionBuilder(source, {
    fee: "1000000",
    networkPassphrase: PASS,
  })
    .addOperation(C(fn, ...a))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (!sim.result) throw new Error(`${label} simulation failed`);
  const value = S.scValToNative(sim.result.retval);
  console.log(`${label}=${typeof value === "bigint" ? value : JSON.stringify(value)}`);
  return value;
}

const roleNames = ["manager", "depositor", "merchant", "buyer", "arbiter", "backup"];
const roles = Object.fromEntries(roleNames.map((n) => [n, S.Keypair.random()]));
const asset = new S.Asset(cfg.assetCode, cfg.assetIssuer);

console.log(`contract=${cfg.contractId}`);
for (const name of roleNames) {
  const kp = roles[name];
  console.log(`${name}=${kp.publicKey()}`);
  const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot ${name} ${res.status}`);
}
await sleep(3000);

const poolBefore = await read("faucet_pool_before", "faucet_pool");
if (BigInt(poolBefore) < 6000n * U) {
  throw new Error(
    `faucet pool ${fmt(poolBefore)} TESTUSD is below the 6000 this run claims`,
  );
}

for (const name of roleNames) {
  await send(`trustline_${name}`, roles[name], [
    S.Operation.changeTrust({ asset }),
  ], true);
  await write(roles[name], `claim_faucet_${name}`, "claim_faucet", addr(roles[name].publicKey()));
}

const vault = (await write(
  roles.manager,
  "create_vault",
  "create_vault",
  addr(roles.manager.publicKey()),
  bytes32("keyless-full-flow-vault-" + Date.now()),
)).ret;
console.log(`vault_id=${vault}`);

await write(
  roles.depositor,
  "deposit",
  "deposit",
  u64(vault),
  addr(roles.depositor.publicKey()),
  i128(500n * U),
);
await write(
  roles.merchant,
  "apply_merchant",
  "apply",
  u64(vault),
  addr(roles.merchant.publicKey()),
  bytes32("keyless-full-flow-store"),
  i128(500n * U),
  i128(100n * U),
);
await write(
  roles.manager,
  "review_application",
  "review_application",
  u64(vault),
  addr(roles.manager.publicKey()),
  addr(roles.merchant.publicKey()),
);
// Terms match the live demo: 20 percent bond, 2 percent fee, dispute
// window 300s, response 180s, ruling 180s. Approval delay is therefore
// 300 + 180 + 180 + 180 = 840 seconds, 14 minutes.
const activation = (await write(
  roles.manager,
  "approve_merchant",
  "approve_merchant",
  u64(vault),
  addr(roles.manager.publicKey()),
  addr(roles.merchant.publicKey()),
  i128(500n * U),
  u32(2000),
  u32(200),
  u64(300),
  u64(180),
  u64(180),
  addr(roles.arbiter.publicKey()),
  addr(roles.backup.publicKey()),
)).ret;
await write(
  roles.merchant,
  "post_bond",
  "post_bond",
  u64(vault),
  addr(roles.merchant.publicKey()),
  i128(100n * U),
);

const waitSeconds = Math.max(0, Number(activation) - Math.floor(Date.now() / 1000) + 10);
console.log(
  `activation_time=${activation} waiting ${waitSeconds}s for the real approval delay`,
);
for (let left = waitSeconds; left > 0; left -= 60) {
  await sleep(Math.min(60, left) * 1000);
  console.log(`approval delay: ${Math.max(0, left - 60)}s left`);
}

await write(
  roles.merchant,
  "activate_merchant",
  "activate_merchant",
  u64(vault),
  addr(roles.merchant.publicKey()),
);
const order = (await write(
  roles.merchant,
  "create_order",
  "create_order",
  u64(vault),
  addr(roles.merchant.publicKey()),
  i128(45n * U),
  bytes32("keyless-full-flow-order-" + Date.now()),
  u64(Math.floor(Date.now() / 1000) + 86400),
)).ret;
const payment = (await write(
  roles.buyer,
  "pay",
  "pay",
  u64(order),
  addr(roles.buyer.publicKey()),
)).ret;
console.log(
  "paid 45.00 TESTUSD: merchant receives 44.10 at once, bond 9.00 and vault 36.00 reserved",
);
await write(
  roles.buyer,
  "open_dispute",
  "open_dispute",
  u64(payment),
  addr(roles.buyer.publicKey()),
  bytes32("goods never arrived"),
);
await write(
  roles.merchant,
  "answer_dispute",
  "answer_dispute",
  u64(payment),
  addr(roles.merchant.publicKey()),
  bytes32("shipped, tracking attached off chain"),
  bool(true),
);
await write(
  roles.arbiter,
  "rule_full_refund",
  "rule",
  u64(payment),
  addr(roles.arbiter.publicKey()),
  i128(45n * U),
);
const claimable = await read(
  "buyer_claimable",
  "claimable_balance",
  addr(roles.buyer.publicKey()),
);
if (BigInt(claimable) !== 472500000n) {
  throw new Error(`expected buyer claimable 47.25 TESTUSD, got ${fmt(claimable)}`);
}
const claimed = (await write(
  roles.buyer,
  "claim",
  "claim",
  addr(roles.buyer.publicKey()),
)).ret;
console.log(`buyer claimed ${fmt(claimed)} TESTUSD: 45.00 refund plus 2.25 deposit back`);
await read("faucet_pool_after", "faucet_pool");
console.log("full flow complete: apply, approve, delay, activate, pay, dispute, answer, rule, claim");
