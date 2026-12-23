// Create seeded checkout orders with a long expiry so judges can pay
// during and after the contest window. Uses the local ignored operator
// key file only. Run: node scripts/seed-orders.mjs [count] [days]
import { readFileSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as S from "@stellar/stellar-sdk";
const cfg = JSON.parse(readFileSync(new URL("../web/src/api/live-config.json", import.meta.url), "utf8"));
const localKeys = JSON.parse(readFileSync(new URL("./.live-keys.json", import.meta.url), "utf8"));
const server = new S.rpc.Server("https://soroban-testnet.stellar.org");
const PASS = S.Networks.TESTNET, U = 10_000_000n;
const addr = a => S.nativeToScVal(a, { type: "address" });
const u64 = n => S.nativeToScVal(BigInt(n), { type: "u64" });
const i128 = n => S.nativeToScVal(BigInt(n), { type: "i128" });
const bytes32 = s => S.xdr.ScVal.scvBytes(createHash("sha256").update(s).digest());
const sleep = ms => new Promise(r => setTimeout(r, ms));
const count = Number(process.argv[2] || 30);
const days = Number(process.argv[3] || 90);
const expiry = Math.floor(Date.now() / 1000) + days * 86400;
const merchant = S.Keypair.fromSecret(localKeys.seedMerchant);
if (merchant.publicKey() !== cfg.accounts.seedMerchant) throw new Error("seed merchant key mismatch");
const lines = [`seed_orders count=${count} days=${days} expiry=${expiry} expiry_iso=${new Date(expiry * 1000).toISOString()}`];
console.log(lines[0]);
for (let i = 1; i <= count; i++) {
  const account = await server.getAccount(merchant.publicKey());
  let tx = new S.TransactionBuilder(account, { fee: "1000000", networkPassphrase: PASS })
    .addOperation(new S.Contract(cfg.contractId).call("create_order",
      u64(cfg.vaultId), addr(cfg.accounts.seedMerchant), i128(45n * U),
      bytes32(`seed-order-90d-${expiry}-${i}`), u64(expiry)))
    .setTimeout(180).build();
  tx = await server.prepareTransaction(tx);
  tx.sign(merchant);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error("create_order send error at " + i);
  let done = false;
  for (let j = 0; j < 60 && !done; j++) {
    await sleep(1500);
    const got = await server.getTransaction(sent.hash);
    if (got.status === "SUCCESS") {
      const ret = got.returnValue ? S.scValToNative(got.returnValue) : null;
      const line = `create_order_90d_${i} SUCCESS tx=${sent.hash} order=${ret}`;
      console.log(line); lines.push(line); done = true;
    } else if (got.status === "FAILED") throw new Error("create_order failed at " + i);
  }
  if (!done) throw new Error("create_order not confirmed at " + i);
}
appendFileSync(new URL("../docs/live-run.txt", import.meta.url),
  "\n== seed orders 90 day expiry " + new Date().toISOString() + " ==\n" + lines.join("\n") + "\n");
console.log("seed orders complete expiry=" + new Date(expiry * 1000).toISOString());
