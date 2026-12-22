// Rivelle testnet proof story. Testnet only, no real money.
// Needs identities in ../.stellar (deployer, manager, merchant, buyer,
// arbiter, backup, depositor) funded by Friendbot, and the contract
// wasm built at contracts/target/wasm32v1-none/release/rivelle.wasm.
// Demo token TESTUSD is issued by the deployer for this proof, seven
// decimals like Stellar USDC. It is not Circle USDC. CCTP legs use
// real Circle testnet USDC and are proved separately.
// Run: cd scripts && npm install && node proof-testnet.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import * as StellarSdk from "@stellar/stellar-sdk";

const { rpc, Contract, Keypair, TransactionBuilder, Networks, Operation,
  Asset, Address, nativeToScVal, scValToNative, xdr, StrKey } = StellarSdk;

const server = new rpc.Server("https://soroban-testnet.stellar.org");
const PASS = Networks.TESTNET;
const U = 10_000_000n;
const log = [];
function say(line) { console.log(line); log.push(line); }
function key(name) {
  const toml = readFileSync(new URL(`../.stellar/identity/${name}.toml`, import.meta.url), "utf8");
  const m = toml.match(/secret_key\s*=\s*"([^"]+)"/) || toml.match(/seed_phrase\s*=\s*"([^"]+)"/);
  if (!m) throw new Error(`no secret in identity ${name}`);
  if (!m[1].includes(" ")) return Keypair.fromSecret(m[1]);
  // SEP-0005: BIP39 seed, SLIP-0010 ed25519, path m/44'/148'/0'
  const seed = pbkdf2Sync(m[1].normalize("NFKD"), "mnemonic", 2048, 64, "sha512");
  let I = createHmac("sha512", "ed25519 seed").update(seed).digest();
  let k = I.subarray(0, 32), c = I.subarray(32);
  for (const idx of [44, 148, 0]) {
    const data = Buffer.alloc(37);
    data[0] = 0; k.copy(data, 1); data.writeUInt32BE(idx + 0x80000000, 33);
    I = createHmac("sha512", c).update(data).digest();
    k = I.subarray(0, 32); c = I.subarray(32);
  }
  return Keypair.fromRawEd25519Seed(k);
}
const K = Object.fromEntries(["deployer","manager","merchant","buyer","arbiter","backup","depositor"].map(n => [n, key(n)]));
const A = Object.fromEntries(Object.entries(K).map(([n, k]) => [n, k.publicKey()]));
const sha = s => createHash("sha256").update(s).digest();
const bytes32 = s => xdr.ScVal.scvBytes(sha(s));
const addr = a => nativeToScVal(a, { type: "address" });
const u64 = n => nativeToScVal(BigInt(n), { type: "u64" });
const u32 = n => nativeToScVal(n, { type: "u32" });
const i128 = n => nativeToScVal(BigInt(n), { type: "i128" });
const bool = b => nativeToScVal(b, { type: "bool" });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function send(label, signer, ops, expectFail = false, classic = false) {
  const account = await server.getAccount(signer.publicKey());
  let tx = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: PASS });
  for (const op of ops) tx = tx.addOperation(op);
  tx = tx.setTimeout(120).build();
  try {
    if (!classic) tx = await server.prepareTransaction(tx);
  } catch (e) {
    say(`${label} simulation_failed ${String(e.message || e).slice(0, 160)}`);
    if (expectFail) return null;
    throw e;
  }
  tx.sign(signer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    say(`${label} send_error tx=${sent.hash}`);
    if (expectFail) return null;
    throw new Error(`${label} send error`);
  }
  let got;
  for (let i = 0; i < 40; i++) {
    await sleep(1500);
    got = await server.getTransaction(sent.hash);
    if (got.status !== "NOT_FOUND") break;
  }
  const ret = got.returnValue ? scValToNative(got.returnValue) : null;
  say(`${label} status=${got.status} tx=${sent.hash} return=${typeof ret === "bigint" ? ret.toString() : JSON.stringify(ret)}`);
  if (got.status !== "SUCCESS") {
    if (expectFail) return null;
    throw new Error(`${label} failed on chain`);
  }
  if (expectFail) throw new Error(`${label} should have failed but succeeded`);
  return { hash: sent.hash, ret, raw: got };
}
const call = (contract, fn, ...args) => new Contract(contract).call(fn, ...args);

async function main() {
  say(`== accounts deployer=${A.deployer} manager=${A.manager} merchant=${A.merchant} buyer=${A.buyer}`);
  const asset = new Asset("TESTUSD", A.deployer);
  const tokenId = asset.contractId(PASS);
  say(`token_sac=${tokenId} asset=TESTUSD:${A.deployer}`);
  try { await send("deploy_sac", K.deployer, [Operation.createStellarAssetContract({ asset })]); }
  catch { say("deploy_sac already exists, continuing"); }
  for (const who of ["manager","merchant","buyer","arbiter","backup","depositor"]) {
    await send(`trustline_${who}`, K[who], [Operation.changeTrust({ asset })], false, true);
  }
  await send("mint_depositor", K.deployer, [Operation.payment({ destination: A.depositor, asset, amount: "2000" })], false, true);
  await send("mint_merchant", K.deployer, [Operation.payment({ destination: A.merchant, asset, amount: "500" })], false, true);
  await send("mint_buyer", K.deployer, [Operation.payment({ destination: A.buyer, asset, amount: "1000" })], false, true);

  const wasm = readFileSync(new URL("../contracts/target/wasm32v1-none/release/rivelle.wasm", import.meta.url));
  const up = await send("upload_wasm", K.deployer, [Operation.uploadContractWasm({ wasm })]);
  const wasmHash = Buffer.from(up.ret);
  const salt = randomBytes(32);
  const dep = await send("deploy_contract", K.deployer, [
    Operation.createCustomContract({ address: Address.fromString(A.deployer), wasmHash, salt }),
  ]);
  const contractId = Address.fromScVal(dep.raw.returnValue).toString();
  say(`contract=${contractId}`);
  const C = (fn, ...args) => call(contractId, fn, ...args);
  await send("init", K.deployer, [C("init", addr(A.deployer), addr(tokenId))]);

  const vault = (await send("create_vault", K.manager, [C("create_vault", addr(A.manager), bytes32("rivelle-demo-vault"))])).ret;
  await send("deposit", K.depositor, [C("deposit", u64(vault), addr(A.depositor), i128(1000n * U))]);
  await send("apply", K.merchant, [C("apply", u64(vault), addr(A.merchant), bytes32("demo-store"), i128(170n * U), i128(200n * U))]);
  await send("review", K.manager, [C("review_application", u64(vault), addr(A.manager), addr(A.merchant))]);
  const activation = (await send("approve", K.manager, [C("approve_merchant", u64(vault), addr(A.manager), addr(A.merchant),
    i128(170n * U), u32(2000), u32(200), u64(180), u64(60), u64(30), addr(A.arbiter), addr(A.backup))])).ret;
  say(`activation_time=${activation}`);
  await send("post_bond", K.merchant, [C("post_bond", u64(vault), addr(A.merchant), i128(200n * U))]);
  await send("activate_too_early_refused", K.merchant, [C("activate_merchant", u64(vault), addr(A.merchant))], true);
  const waitS = Math.max(0, Number(activation) - Math.floor(Date.now() / 1000) + 8);
  say(`waiting ${waitS}s for approval delay`); await sleep(waitS * 1000);
  await send("activate", K.merchant, [C("activate_merchant", u64(vault), addr(A.merchant))]);

  async function payOrder(label) {
    const expiry = Math.floor(Date.now() / 1000) + 7200;
    const order = (await send(`create_order_${label}`, K.merchant,
      [C("create_order", u64(vault), addr(A.merchant), i128(100n * U), bytes32(`order-${label}`), u64(expiry))])).ret;
    const payment = (await send(`pay_${label}`, K.buyer, [C("pay", u64(order), addr(A.buyer))])).ret;
    say(`payment_${label}=${payment}`);
    return payment;
  }
  const view = async (label, fn, ...args) => {
    const account = await server.getAccount(A.deployer);
    const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: PASS })
      .addOperation(C(fn, ...args)).setTimeout(60).build();
    const sim = await server.simulateTransaction(tx);
    const ret = sim.result?.retval ? scValToNative(sim.result.retval) : null;
    say(`${label} return=${typeof ret === "bigint" ? ret.toString() : JSON.stringify(ret, (k, v) => typeof v === "bigint" ? v.toString() : v)}`);
    return ret;
  };

  say("== payment one, instant payout, reserved withdrawal refused, dispute won");
  const p1 = await payOrder("one");
  await view("merchant_room_after_pay1", "merchant_room", u64(vault), addr(A.merchant));
  await send("withdraw_reserved_bond_refused", K.merchant, [C("withdraw_bond", u64(vault), addr(A.merchant), i128(190n * U))], true);
  await send("open_dispute_one", K.buyer, [C("open_dispute", u64(p1), addr(A.buyer), bytes32("evidence-one"))]);
  await send("answer_one", K.merchant, [C("answer_dispute", u64(p1), addr(A.merchant), bytes32("answer-one"), bool(false))]);
  await send("rule_full_refund", K.arbiter, [C("rule", u64(p1), addr(A.arbiter), i128(100n * U))]);
  await view("buyer_claimable", "claimable_balance", addr(A.buyer));
  await send("buyer_claim", K.buyer, [C("claim", addr(A.buyer))]);
  await send("arbiter_claim", K.arbiter, [C("claim", addr(A.arbiter))]);

  say("== payment two, false claim costs the deposit");
  const p2 = await payOrder("two");
  await send("open_dispute_two", K.buyer, [C("open_dispute", u64(p2), addr(A.buyer), bytes32("evidence-two"))]);
  await send("answer_two", K.merchant, [C("answer_dispute", u64(p2), addr(A.merchant), bytes32("answer-two"), bool(true))]);
  await send("rule_no_refund", K.arbiter, [C("rule", u64(p2), addr(A.arbiter), i128(0n))]);
  await send("arbiter_claim_two", K.arbiter, [C("claim", addr(A.arbiter))]);
  await send("merchant_claim_two", K.merchant, [C("claim", addr(A.merchant))]);

  say("== payment three, silent merchant loses");
  const p3 = await payOrder("three");
  await send("open_dispute_three", K.buyer, [C("open_dispute", u64(p3), addr(A.buyer), bytes32("evidence-three"))]);
  say("waiting 70s for response deadline"); await sleep(70_000);
  await send("silent_win", K.deployer, [C("claim_silent_win", u64(p3))]);
  await send("buyer_claim_three", K.buyer, [C("claim", addr(A.buyer))]);

  say("== collusion cap, next payment refused by loss counted limit");
  await view("merchant_room_final", "merchant_room", u64(vault), addr(A.merchant));
  const expiry4 = Math.floor(Date.now() / 1000) + 7200;
  const order4 = (await send("create_order_four", K.merchant,
    [C("create_order", u64(vault), addr(A.merchant), i128(100n * U), bytes32("order-four"), u64(expiry4))])).ret;
  await send("pay_four_refused", K.buyer, [C("pay", u64(order4), addr(A.buyer))], true);

  say("== exit queue and free bond withdrawal");
  const shares = await view("shares_balance", "shares_balance", u64(vault), addr(A.depositor));
  await send("request_exit", K.depositor, [C("request_exit", u64(vault), addr(A.depositor), i128(BigInt(shares) / 2n))]);
  await send("claim_exit", K.depositor, [C("claim_exit", u64(vault), addr(A.depositor))]);
  await send("withdraw_free_bond", K.merchant, [C("withdraw_bond", u64(vault), addr(A.merchant), i128(50n * U))]);
  await view("get_vault", "get_vault", u64(vault));
  await view("available_cover", "available_cover", u64(vault));
  say(`PROOF COMPLETE contract=${contractId} token=${tokenId} vault=${vault}`);
  writeFileSync(new URL("../docs/proof-run.log", import.meta.url), log.join("\n") + "\n");
}
main().catch(e => { console.error("PROOF FAILED", e.message); writeFileSync(new URL("../docs/proof-run.log", import.meta.url), log.join("\n") + "\n"); process.exit(1); });
