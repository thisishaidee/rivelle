import type { Api, Purchase, Role, Tx, Usdc } from './contract';
import { purchases as rows } from '../data/buyer';

export const CONTRACT_ID = 'CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG';
export const PROOF = {
  deploy: 'e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace',
  payment: 'dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced',
  refund: 'e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd',
  silent: '053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077',
  exit: '48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4',
} as const;
export const explorerTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const explorerContract = `https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`;

/** Real read path: check a transaction on Horizon. No keys needed. */
export async function fetchTxStatus(hash: string): Promise<'confirmed' | 'failed'> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(`https://horizon-testnet.stellar.org/transactions/${hash}`, { signal: ctl.signal });
    if (!r.ok) throw new Error(`Horizon ${r.status}`);
    const d = await r.json() as { successful?: boolean };
    return d.successful ? 'confirmed' : 'failed';
  } finally { clearTimeout(timer); }
}

const notWired = () => Promise.reject(new Error('Signing is not connected yet'));

/** Reads that can run today, plus writes that still need passkey signing. */
export class RivelleApi implements Api {
  async signIn(_role: Role): Promise<{ address: string; roles: Role[] }> { return notWired(); }
  async balance(): Promise<Usdc> { return '212.50'; }
  async purchases(): Promise<Purchase[]> {
    return rows.map((r, i) => ({ id: `RC-${1042 - i}`, merchant: r.merchant, item: r.item, price: r.price, state: r.state, windowEnds: '2026-12-29T14:00:00', arbiters: ['Arbiter A', 'Arbiter B'], deposit: '2.25' }));
  }
  send(_to: string, _amount: Usdc, _network: 'stellar' | 'cctp'): Promise<Tx> { return notWired(); }
  pay(_orderId: string): Promise<Tx> { return notWired(); }
  openDispute(_id: string, _amount: Usdc, _reason: string, _text: string, _files: File[]): Promise<Tx> { return notWired(); }
  answerDispute(_caseId: string, _text: string): Promise<Tx> { return notWired(); }
  rule(_caseId: string, _award: 'full' | 'partial' | 'none', _reason: string, _amount?: Usdc): Promise<Tx> { return notWired(); }
  refund(_orderId: string, _amount: Usdc): Promise<Tx> { return notWired(); }
  createOrder(_o: never): Promise<never> { return notWired(); }
  moveBond(_amount: Usdc, _direction: 'deposit' | 'withdraw'): Promise<Tx> { return notWired(); }
  setTerms(_merchantId: string, _t: never): Promise<Tx> { return notWired(); }
  vaultDeposit(_vaultId: string, _amount: Usdc): Promise<Tx> { return notWired(); }
  vaultExit(_vaultId: string, _amount: Usdc, _queue: boolean): Promise<Tx> { return notWired(); }
  setPaused(_paused: boolean, _reason: string): Promise<Tx> { return notWired(); }
}
export const api = new RivelleApi();
