// End to end proof against the live testnet deployment, using the same
// contract calls the web UI makes. New user account, friendbot, trustline,
// faucet, pay, dispute, answer, rule, claim, vault deposit and withdraw,
// merchant application. Run: node scripts/e2e-live.mjs
import { readFileSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as S from "@stellar/stellar-sdk";
const cfg = JSON.parse(readFileSync(new URL("../web/src/api/live-config.json", import.meta.url), "utf8"));
// Operator keys live only in this ignored local file, never in the repo
// or the web client. See scripts/deploy-live.mjs.
const localKeys = JSON.parse(readFileSync(new URL("./.live-keys.json", import.meta.url), "utf8"));
const server = new S.rpc.Server("https://soroban-testnet.stellar.org");
const PASS = S.Networks.TESTNET, U = 10_000_000n;
const addr = a => S.nativeToScVal(a, { type: "address" });
const u64 = n => S.nativeToScVal(BigInt(n), { type: "u64" });
const u32 = n => S.nativeToScVal(n, { type: "u32" });
const i128 = n => S.nativeToScVal(BigInt(n), { type: "i128" });
const bool = b => S.nativeToScVal(b, { type: "bool" });
const bytes32 = s => S.xdr.ScVal.scvBytes(createHash("sha256").update(s).digest());
const op = n => S.Keypair.fromSecret(localKeys[n]);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lines = [];
const say = l => { console.log(l); lines.push(l); };
async function send(label, signer, ops, classic = false) {
  const account = await server.getAccount(signer.publicKey());
  let b = new S.TransactionBuilder(account, { fee: "1000000", networkPassphrase: PASS });
  for (const o of ops) b = b.addOperation(o);
  let tx = b.setTimeout(180).build();
  if (!classic) tx = await server.prepareTransaction(tx);
  tx.sign(signer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error(label + " send error");
  for (let i = 0; i < 60; i++) {
    await sleep(1500);
    const got = await server.getTransaction(sent.hash);
    if (got.status === "SUCCESS") {
      const ret = got.returnValue ? S.scValToNative(got.returnValue) : null;
      say(`${label} SUCCESS tx=${sent.hash} return=${typeof ret === "bigint" ? ret : JSON.stringify(ret)}`);
      return { hash: sent.hash, ret };
    }
    if (got.status === "FAILED") throw new Error(label + " failed on chain");
  }
  throw new Error(label + " not confirmed");
}
const C = (fn, ...a) => new S.Contract(cfg.contractId).call(fn, ...a);
const write = (signer, label, fn, ...a) => send(label, signer, [C(fn, ...a)]);

const user = S.Keypair.random();
say(`user=${user.publicKey()}`);
await fetch(`https://friendbot.stellar.org/?addr=${user.publicKey()}`);
await sleep(3000);
const asset = new S.Asset(cfg.assetCode, cfg.assetIssuer);
await send("trustline", user, [S.Operation.changeTrust({ asset })], true);
await send("claim_faucet", user, [C("claim_faucet", addr(user.publicKey()))]);

const order = (await write(op("seedMerchant"), "create_order", "create_order", u64(cfg.vaultId), addr(cfg.accounts.seedMerchant), i128(45n * U), bytes32("e2e-" + Date.now()), u64(Math.floor(Date.now() / 1000) + 86400))).ret;
const payment = (await write(user, "pay", "pay", u64(order), addr(user.publicKey()))).ret;
await write(user, "open_dispute", "open_dispute", u64(payment), addr(user.publicKey()), bytes32("goods never arrived"));
await write(op("seedMerchant"), "answer_dispute", "answer_dispute", u64(payment), addr(cfg.accounts.seedMerchant), bytes32("shipped"), bool(true));
await write(op("arbiter"), "rule_full_refund", "rule", u64(payment), addr(cfg.accounts.arbiter), i128(45n * U));
await write(user, "claim", "claim", addr(user.publicKey()));
const shares = (await write(user, "deposit", "deposit", u64(cfg.vaultId), addr(user.publicKey()), i128(100n * U))).ret;
await write(user, "withdraw", "withdraw", u64(cfg.vaultId), addr(user.publicKey()), i128(BigInt(shares) / 2n));
await write(user, "apply_merchant", "apply", u64(cfg.vaultId), addr(user.publicKey()), bytes32("e2e-store"), i128(2000n * U), i128(400n * U));
await write(op("manager"), "review", "review_application", u64(cfg.vaultId), addr(cfg.accounts.manager), addr(user.publicKey()));
const activation = (await write(op("manager"), "approve", "approve_merchant", u64(cfg.vaultId), addr(cfg.accounts.manager), addr(user.publicKey()),
  i128(2000n * U), u32(cfg.terms.bondBps), u32(cfg.terms.feeBps), u64(cfg.terms.disputeWindow), u64(cfg.terms.responseSecs), u64(cfg.terms.rulingSecs),
  addr(cfg.accounts.arbiter), addr(cfg.accounts.backup))).ret;
await write(user, "post_bond", "post_bond", u64(cfg.vaultId), addr(user.publicKey()), i128(400n * U));
say(`merchant_activation_time=${activation}`);
appendFileSync(new URL("../docs/live-run.txt", import.meta.url), "\n== e2e ==\n" + lines.join("\n") + "\n");
say("e2e complete");
