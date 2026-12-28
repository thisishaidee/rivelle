import * as S from '@stellar/stellar-sdk';
import config from './live-config.json';
import { scanAll } from './paginate.mjs';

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
export function toUnits(v: string | number): bigint {
  const s = String(v).trim(); if (!/^-?\d*(\.\d*)?$/.test(s) || s === '' || s === '.' || s === '-') return 0n;
  const neg = s.startsWith('-'); const [w, f = ''] = s.replace('-', '').split('.');
  const units = BigInt(w || '0') * U + BigInt((f + '0000000').slice(0, 7));
  return neg ? -units : units;
}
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
/* No operator secret ships in this client. Manager, arbiter, admin and
   seed merchant actions sign only when the visitor has locally imported
   that role testnet key on the Account screen. */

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
/* Balances read from Soroban RPC ledger entries, not Horizon: a Horizon
   error body has no balances array, so the old read reported 0 for a
   restored account holding 1,000 TESTUSD on chain. The trustline key is
   built from the configured asset code and issuer, whose derived SAC is
   the configured tokenId. A missing account or trustline entry is a real
   zero; an RPC failure throws instead of masquerading as zero. */
const unitsToDecimal = (units: bigint) => `${units / U}.${(units % U).toString().padStart(7, '0')}`;
async function ledgerBalances(pub: string) {
  const accountId = S.Keypair.fromPublicKey(pub).xdrAccountId();
  const asset = new S.Asset(config.assetCode, config.assetIssuer).toTrustLineXdrObject();
  const { entries } = await server.getLedgerEntries(
    S.xdr.LedgerKey.account(new S.xdr.LedgerKeyAccount({ accountId })),
    S.xdr.LedgerKey.trustline(new S.xdr.LedgerKeyTrustLine({ accountId, asset })));
  let xlm = 0n, usd = 0n, hasTrustline = false;
  for (const e of entries as any[]) {
    if (e.val?.account) xlm = BigInt(e.val.account.balance);
    if (e.val?.trustLine) { hasTrustline = true; usd = BigInt(e.val.trustLine.balance); }
  }
  return { xlm: unitsToDecimal(xlm), usd: unitsToDecimal(usd), hasTrustline };
}
export async function balances(pub: string): Promise<{ xlm: string; usd: string }> {
  const { xlm, usd } = await ledgerBalances(pub);
  return { xlm, usd };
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
  if (!(await ledgerBalances(pub)).hasTrustline) {
    onStep('Adding TESTUSD trustline…');
    await send(kp, [S.Operation.changeTrust({ asset })], true);
  }
  bal = await balances(pub);
  if (Number(bal.usd) < 100) {
    // One claim per address: a returning user who already claimed and spent
    // below 100 must not fail setup on every load. Skip silently then, and
    // when the pool cannot pay a full grant.
    const claimed = await read<boolean>('faucet_claimed', addr(pub));
    const pool = claimed ? 0n : await read<bigint>('faucet_pool');
    if (!claimed && pool >= 10000000000n) {
      onStep('Claiming 1,000 TESTUSD from the contract faucet…');
      await write(kp, 'claim_faucet', addr(pub));
    }
  }
  return balances(pub);
}

/* ---- scans: sequential ids, paginated until a full batch misses,
   so order and payment 61 and beyond still appear ---- */
export const scanOrders = () => scanAll<any>(id => read<any>('get_order', arg.u64(id)));
export const scanPayments = () => scanAll<any>(id => read<any>('get_payment', arg.u64(id)));
export const statusName = (s: any) => Array.isArray(s) ? s[0] : String(s ?? '');
