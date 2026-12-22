import * as S from '@stellar/stellar-sdk';
import config from './live-config.json';

export const CONTRACT_ID = config.contractId;
export const TOKEN_ID = config.tokenId;
export const VAULT_ID = config.vaultId;
export const ACCOUNTS = config.accounts;
export const TERMS = config.terms;
export const explorerTx = (h: string) => `https://stellar.expert/explorer/testnet/tx/${h}`;
export const explorerContract = `https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`;
const server = new S.rpc.Server('https://soroban-testnet.stellar.org');
const PASS = S.Networks.TESTNET;
export const U = 10_000_000n;
export const toUnits = (v: string | number) => BigInt(Math.round(Number(v) * 1e7));
export function fmt(v: bigint | number | string): string {
  const n = BigInt(v); const neg = n < 0n; const a = neg ? -n : n;
  const cents = (a + 50_000n) / 100_000n; // round to exactly 2 decimals
  return (neg && cents ? '-' : '') + (cents / 100n).toLocaleString('en-US') + '.' + (cents % 100n).toString().padStart(2, '0');
}
export const fmtNum = (v: string | number) => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (v: bigint | number | string) => fmt(v) + ' TESTUSD';
export const short = (a: string) => a && a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
const addr = (a: string) => S.nativeToScVal(a, { type: 'address' });
const u64 = (n: number | bigint) => S.nativeToScVal(BigInt(n), { type: 'u64' });
const u32 = (n: number) => S.nativeToScVal(n, { type: 'u32' });
const i128 = (n: bigint) => S.nativeToScVal(n, { type: 'i128' });
const bool = (b: boolean) => S.nativeToScVal(b, { type: 'bool' });
export async function sha32(text: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return S.xdr.ScVal.scvBytes(new Uint8Array(d) as never);
}

/* ---- user account: testnet keypair in local storage ---- */
const KEY = 'rivelle-testnet-secret';
export function userKeypair(): S.Keypair {
  let secret = localStorage.getItem(KEY);
  if (!secret) { const kp = S.Keypair.random(); secret = kp.secret(); localStorage.setItem(KEY, secret); }
  return S.Keypair.fromSecret(secret);
}
export function importSecret(secret: string) { const kp = S.Keypair.fromSecret(secret.trim()); localStorage.setItem(KEY, kp.secret()); return kp; }
export const operator = (name: keyof typeof config.operatorSecrets) => S.Keypair.fromSecret(config.operatorSecrets[name]);

async function send(signer: S.Keypair, ops: S.xdr.Operation[], classic = false): Promise<{ hash: string; ret: unknown }> {
  const account = await server.getAccount(signer.publicKey());
  let b = new S.TransactionBuilder(account, { fee: '1000000', networkPassphrase: PASS });
  for (const op of ops) b = b.addOperation(op);
  let tx = b.setTimeout(180).build();
  if (!classic) tx = await server.prepareTransaction(tx);
  tx.sign(signer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === 'ERROR') throw new Error('Transaction rejected by network');
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 1500));
    const got = await server.getTransaction(sent.hash);
    if (got.status === 'SUCCESS') return { hash: sent.hash, ret: got.returnValue ? S.scValToNative(got.returnValue) : null };
    if (got.status === 'FAILED') throw new Error('Transaction failed on chain');
  }
  throw new Error('Transaction not confirmed yet, check explorer');
}
const call = (fn: string, ...args: S.xdr.ScVal[]) => new S.Contract(CONTRACT_ID).call(fn, ...args);
export const write = (signer: S.Keypair, fn: string, ...args: S.xdr.ScVal[]) => send(signer, [call(fn, ...args)]);

export async function read<T = any>(fn: string, ...args: S.xdr.ScVal[]): Promise<T> {
  const source = new S.Account(ACCOUNTS.manager, '0');
  const tx = new S.TransactionBuilder(source, { fee: '100', networkPassphrase: PASS })
    .addOperation(call(fn, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (S.rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return S.scValToNative(sim.result!.retval) as T;
}
export const arg = { addr, u64, u32, i128, bool };

/* ---- provisioning: friendbot + trustline + faucet ---- */
export async function balances(pub: string): Promise<{ xlm: string; usd: string }> {
  const r = await fetch(`https://horizon-testnet.stellar.org/accounts/${pub}`);
  if (r.status === 404) return { xlm: '0', usd: '0' };
  const d = await r.json();
  const get = (code?: string) => d.balances?.find((b: any) => code ? b.asset_code === code && b.asset_issuer === config.assetIssuer : b.asset_type === 'native')?.balance ?? '0';
  return { xlm: get(), usd: get(config.assetCode) };
}
export async function provision(kp: S.Keypair, onStep: (s: string) => void) {
  const pub = kp.publicKey();
  let bal = await balances(pub);
  if (Number(bal.xlm) < 5) {
    onStep('Funding account from Friendbot…');
    await fetch(`https://friendbot.stellar.org/?addr=${pub}`);
    for (let i = 0; i < 20 && Number((bal = await balances(pub)).xlm) < 5; i++) await new Promise(r => setTimeout(r, 1500));
  }
  const asset = new S.Asset(config.assetCode, config.assetIssuer);
  const acct = await fetch(`https://horizon-testnet.stellar.org/accounts/${pub}`).then(r => r.json());
  if (!acct.balances?.some((b: any) => b.asset_code === config.assetCode && b.asset_issuer === config.assetIssuer)) {
    onStep('Adding TESTUSD trustline…');
    await send(kp, [S.Operation.changeTrust({ asset })], true);
  }
  bal = await balances(pub);
  if (Number(bal.usd) < 100) {
    onStep('Sending 1,000 TESTUSD from the testnet faucet…');
    await send(operator('faucet'), [S.Operation.payment({ destination: pub, asset, amount: '1000' })], true);
  }
  return balances(pub);
}

/* ---- scans: sequential ids, direct reads (indexer by RPC) ---- */
async function scan<T>(fn: string, max = 60): Promise<{ id: number; value: T }[]> {
  const out: { id: number; value: T }[] = [];
  for (let start = 1; start <= max; start += 10) {
    const batch = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => read<T>(fn, u64(start + i))));
    let misses = 0;
    batch.forEach((r, i) => { if (r.status === 'fulfilled') out.push({ id: start + i, value: r.value }); else misses++; });
    if (misses === 10) break;
  }
  return out;
}
export const scanOrders = () => scan<any>('get_order');
export const scanPayments = () => scan<any>('get_payment');
export const statusName = (s: any) => Array.isArray(s) ? s[0] : String(s ?? '');
