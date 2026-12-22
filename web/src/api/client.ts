import type { rpc as Rpc } from '@stellar/stellar-sdk';
type ScVal = Awaited<ReturnType<typeof import('@stellar/stellar-sdk')['nativeToScVal']>>;
import type { Api, Purchase, Role, Tx, Usdc } from './contract';
import { purchases as rows } from '../data/buyer';

export const CONTRACT_ID = 'CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG';
export const TOKEN_ID = 'CD3WI2GEOMZNXKYTDBSMV7NTCA2TWHLNRXN3LXE3TS6ETQMYRR7TB4S6';
export const VAULT_ID = 1;
export const ACCOUNTS = {
  manager: 'GCITE4U6QG4TRJNQDRPGSYNVV2IILKIBBR4MO4Q4NCDUYPSHCQY4L6GX',
  merchant: 'GAPZJGD553GHVCOL4NDZZ6O3YHCXR6UJ2QKQVZTMKII7ZYWHZYFMXEXE',
  buyer: 'GCOHLPIOQXFU55CIQO5OEW3R777QSKRRUSIWHMT5RFHRQBJJCNN6CBTC',
  arbiter: 'GA2JR4KCSWTC5IBD6F4V7EZXNX6QGRO2KF7DCHMMSL64S7TORTV5U3RN',
  backupArbiter: 'GDMUGFNEVFZEUZ6GQ3MIFJCYCWL6J53IIV3NROBSOZLDO36U64VVSS3L',
  depositor: 'GC4JX6LSF57Z6SKU7AACQFYFYDVKFXWQFOJGL62WGA2RXCID3EOY6QQD',
} as const;
export const PROOF = {
  deploy: 'e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace',
  payment: 'dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced',
  refund: 'e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd',
  falseClaim: '7512b5492c87d91350155801a945dcebef089ed31b721d2b7af55d9de673be09',
  silent: '053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077',
  exit: '48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4',
} as const;
/** Full recorded proof list from docs/evidence-matrix.md. */
export const PROOF_ALL: { label: string; story: string; hash: string }[] = [
  {
    "label": "trustline_manager",
    "story": "Setup: manager trustline for demo token",
    "hash": "de4f9da15f9735aafe619113d70d8e4e6ef5e5d926ab880c9de0034c1fd7a1fb"
  },
  {
    "label": "trustline_merchant",
    "story": "Setup: merchant trustline",
    "hash": "d75301b11e85804b81ed6949dfd104eb936da759c61cab7813db639a8b52e0e4"
  },
  {
    "label": "trustline_buyer",
    "story": "Setup: buyer trustline",
    "hash": "3ba917d938225c5a5e06c8275b688775ae303be9de1ca9aba9e4f8590f55b597"
  },
  {
    "label": "trustline_arbiter",
    "story": "Setup: arbiter trustline",
    "hash": "28fd58c7ea279fb983568e6901a0b54174d014af83325b8873b1c9ec68fe0c6a"
  },
  {
    "label": "trustline_backup",
    "story": "Setup: backup arbiter trustline",
    "hash": "11c7f7b97af3f7cfdd5ca9363c8b9fd1fd75edd13f409217322c355363c1fe28"
  },
  {
    "label": "trustline_depositor",
    "story": "Setup: depositor trustline",
    "hash": "f77b1640a300fcccebb3aa6649eb990e479f5e24369c4d740ee4abf6dd3b3ddf"
  },
  {
    "label": "mint_depositor",
    "story": "Setup: demo token minted to depositor",
    "hash": "d9f408d5ac1ebe96fb009138d7b71aa14683f57cac0854deb1ac4d00adf901f6"
  },
  {
    "label": "mint_merchant",
    "story": "Setup: demo token minted to merchant",
    "hash": "642cc2d1595d664f5a42a52d82a40a7ca63fef0c3e504ec788f66a619b49ff91"
  },
  {
    "label": "mint_buyer",
    "story": "Setup: demo token minted to buyer",
    "hash": "22bcae7ce2fcaecc7542548c9b10224a6c4ba88f33bde884bd4ee28b6720915c"
  },
  {
    "label": "upload_wasm",
    "story": "Deploy: contract wasm uploaded",
    "hash": "bfb5d16bb5e1c0872b737db137ca9d041bcdab67025c1264e4a16a8396a8627d"
  },
  {
    "label": "deploy_contract",
    "story": "Deploy: Rivelle contract created",
    "hash": "e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace"
  },
  {
    "label": "init",
    "story": "Deploy: admin and token set once",
    "hash": "a310adc3b74b368b088c75f19dbf66cfd582097edeabe725d567cc5af6a720a7"
  },
  {
    "label": "create_vault",
    "story": "Vault: vault 1 created by manager",
    "hash": "8d3b8233967227cbdcc12266fe24ed68885df72083b0d23ceb436138fb86fa48"
  },
  {
    "label": "deposit",
    "story": "Vault: depositor funded the vault",
    "hash": "2e4a2b4afa9f69428a37d151c7cb98df541ed4addfb07c6e5b4a122d312a1728"
  },
  {
    "label": "apply",
    "story": "Merchant application: submitted",
    "hash": "e0d9580a50919f03b85f843d8aecca34ef328b80e2a16c21aebb2beba531a2d6"
  },
  {
    "label": "review",
    "story": "Merchant application: manager review",
    "hash": "1a6a96d8d22149f8ce43a134fcd947f2eab847d3a510be94b45e8e8a72a3e18c"
  },
  {
    "label": "approve",
    "story": "Merchant application: approved with delay",
    "hash": "304eff281948a967afc63c4995f01fce743d8fc4aec4d1e8433e7bebe2e92668"
  },
  {
    "label": "post_bond",
    "story": "Merchant application: bond posted",
    "hash": "05a3228994d5b09806ef7fa7386043d73236018fc0975cb306f4382f31db6f02"
  },
  {
    "label": "activate",
    "story": "Merchant application: activated after delay",
    "hash": "e7fccea5fb8ea85270bd2bcb65f1ffd438ddeec73b8fc48444959e786cf203d2"
  },
  {
    "label": "create_order_one",
    "story": "Payment one: order created",
    "hash": "83d179d6aceec47f1f3eb282f32cbeeb4e9fbf042ab19d7b404e352721344da7"
  },
  {
    "label": "pay_one",
    "story": "Payment one: instant payout, full reserve",
    "hash": "dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced"
  },
  {
    "label": "open_dispute_one",
    "story": "Dispute one: buyer opened with deposit",
    "hash": "9e690825c08d5012728fe520ab8edf121c9b2f89c88377e7b1b7fa41179aaa22"
  },
  {
    "label": "answer_one",
    "story": "Dispute one: merchant answered with deposit",
    "hash": "eb84525b099e11df44432a9c482fa25d8afa8b9b2288e1bb567204ba2735a2e1"
  },
  {
    "label": "rule_full_refund",
    "story": "Dispute one: full refund ruled, bond first",
    "hash": "e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd"
  },
  {
    "label": "buyer_claim",
    "story": "Dispute one: buyer claimed 105",
    "hash": "4c15dc7e5981d71cd609973a173c59dbd90c6db50d8e3a3c70de99ab09f3a9e1"
  },
  {
    "label": "arbiter_claim",
    "story": "Dispute one: arbiter claimed merchant deposit",
    "hash": "21460ffa7a6e14cf98cb2908a87272ba504c651d1785dcc772ac254a0e43d790"
  },
  {
    "label": "create_order_two",
    "story": "Payment two: order created",
    "hash": "88c9867c8003f0b9871f486e127968a06a05b3b15c8cc179ae6b8a8cdf750d35"
  },
  {
    "label": "pay_two",
    "story": "Payment two: paid with full reserve",
    "hash": "bf8a8418c83e3fc7b05cc66cae6035294c99e7fe73e59460b9b8216de02d16e3"
  },
  {
    "label": "open_dispute_two",
    "story": "False claim: buyer opened dispute",
    "hash": "98999687828fa79668a93fdcb303c6c97b70cb576cc42ac534bfc14884db542c"
  },
  {
    "label": "answer_two",
    "story": "False claim: merchant answered",
    "hash": "0a47b9012f1217882451a4778f4072dc03cde2b712a723fc3a747339a46c5f98"
  },
  {
    "label": "rule_no_refund",
    "story": "False claim: ruled no refund",
    "hash": "7512b5492c87d91350155801a945dcebef089ed31b721d2b7af55d9de673be09"
  },
  {
    "label": "arbiter_claim_two",
    "story": "False claim: arbiter claimed buyer deposit",
    "hash": "1d71dfd6da6d484fd81e641c4a7aeacc92ed48db233a323059736976bee24292"
  },
  {
    "label": "merchant_claim_two",
    "story": "False claim: merchant deposit returned",
    "hash": "953caedac586723d54648ca22fc7a6488d686be62dc30f55251261bd1c37762a"
  },
  {
    "label": "create_order_three",
    "story": "Payment three: order created",
    "hash": "d390eebc7cdc34bc346ae46850b020dbeabc628541db2aeb1b75957a1e20463b"
  },
  {
    "label": "pay_three",
    "story": "Payment three: paid with full reserve",
    "hash": "a7cf5a592ca8bc48c2e1fe6909cbbb640e20bdb1d1b3633996fe513c70d1668c"
  },
  {
    "label": "open_dispute_three",
    "story": "Silent merchant: buyer opened dispute",
    "hash": "7e77b7856131645895c5337371785fc848495a54fa3e85a20b3f818d53ce4c29"
  },
  {
    "label": "silent_win",
    "story": "Silent merchant: default win after deadline",
    "hash": "053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077"
  },
  {
    "label": "buyer_claim_three",
    "story": "Silent merchant: buyer claimed 105",
    "hash": "f4624e8a5124554e3647493460a5f374a068ce140cd22e49a8ede66d03d3486d"
  },
  {
    "label": "create_order_four",
    "story": "Collusion cap: order four created",
    "hash": "d69f2262fbccce90c4b82e10b67a01f22015e9c707fb8df25b19ade44907c835"
  },
  {
    "label": "request_exit",
    "story": "Exit queue: depositor requested exit",
    "hash": "209650ac267b5dd9d1a8c044098ea37c658161335d2d308f95ac17cbf560b022"
  },
  {
    "label": "claim_exit",
    "story": "Exit queue: depositor claimed 423",
    "hash": "48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4"
  },
  {
    "label": "withdraw_free_bond",
    "story": "Bond: free bond withdrawn",
    "hash": "72d7546cf012017079c3b6bed2ea524687ce754f13a8f80b1f2fbdb8e3cb8f75"
  }
];
export const explorerTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const explorerContract = `https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`;

/** 7 decimal token base units to a decimal string. Never a float. */
export function formatUnits(v: bigint | string | number): string {
  const n = BigInt(v); const sign = n < 0n ? '-' : ''; const a = n < 0n ? -n : n;
  const whole = a / 10000000n; const frac = (a % 10000000n).toString().padStart(7, '0').replace(/0+$/, '');
  return sign + whole.toLocaleString('en-US') + (frac ? '.' + frac.padEnd(2, '0') : '.00');
}
export const shortAddress = (a: string) => a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;

const RPC_URL = 'https://soroban-testnet.stellar.org';
let server: Rpc.Server | undefined;

/** Read only contract call through Soroban RPC simulation. No keys, no signing, moves no money. */
export async function readContract<T = unknown>(method: string, args: ((sdk: typeof import('@stellar/stellar-sdk')) => ScVal)[] = []): Promise<T> {
  const sdk = await import('@stellar/stellar-sdk');
  const { Account, Contract, Networks, TransactionBuilder, rpc, scValToNative } = sdk;
  const s = (server ??= new rpc.Server(RPC_URL));
  const source = new Account(ACCOUNTS.buyer, '0'); // simulation only, never submitted
  const tx = new TransactionBuilder(source, { fee: '100', networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(CONTRACT_ID).call(method, ...args.map(a => a(sdk)))).setTimeout(30).build();
  const sim = await s.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  if (!sim.result) throw new Error('No result from contract read');
  return scValToNative(sim.result.retval) as T;
}
const u64 = (n: number) => (sdk: typeof import('@stellar/stellar-sdk')) => sdk.nativeToScVal(n, { type: 'u64' });
const addr = (a: string) => (sdk: typeof import('@stellar/stellar-sdk')) => sdk.nativeToScVal(a, { type: 'address' });
const i128 = (n: bigint) => (sdk: typeof import('@stellar/stellar-sdk')) => sdk.nativeToScVal(n, { type: 'i128' });

export interface Vault { manager: string; total_assets: bigint; total_shares: bigint; reserved: bigint; queued_shares: bigint }
export interface Merchant { status: string[]; limit: bigint; bond_bps: number; fee_bps: number; dispute_window: bigint; free_bond: bigint; open_vault_slices: bigint; cumulative_losses: bigint; arbiter: string; backup_arbiter: string }
export interface Order { vault_id: bigint; merchant: string; amount: bigint; expiry: bigint; payment_id: bigint }
export interface Payment { order_id: bigint; vault_id: bigint; merchant: string; buyer: string; amount: bigint; bond_reserved: bigint; vault_reserved: bigint; fee_paid: bigint; status: string[]; paid_at: bigint; dispute_deadline: bigint; deposit_amount: bigint; arbiter: string; backup_arbiter: string }

export const readIsPaused = () => readContract<boolean>('is_paused');
export const readToken = () => readContract<string>('get_token');
export const readAdmin = () => readContract<string>('get_admin');
export const readVault = (id = VAULT_ID) => readContract<Vault>('get_vault', [u64(id)]);
export const readAvailableCover = (id = VAULT_ID) => readContract<bigint>('available_cover', [u64(id)]);
export const readMerchant = (merchant = ACCOUNTS.merchant, id = VAULT_ID) => readContract<Merchant>('get_merchant', [u64(id), addr(merchant)]);
export const readMerchantRoom = (merchant = ACCOUNTS.merchant, id = VAULT_ID) => readContract<bigint>('merchant_room', [u64(id), addr(merchant)]);
export const readOrder = (id: number) => readContract<Order>('get_order', [u64(id)]);
export const readPayment = (id: number) => readContract<Payment>('get_payment', [u64(id)]);
export const readClaimable = (who = ACCOUNTS.buyer) => readContract<bigint>('claimable_balance', [addr(who)]);
export const readShares = (who = ACCOUNTS.depositor, id = VAULT_ID) => readContract<bigint>('shares_balance', [u64(id), addr(who)]);
export const readQueued = (who = ACCOUNTS.depositor, id = VAULT_ID) => readContract<bigint>('queued_balance', [u64(id), addr(who)]);
export const previewDeposit = (amount: bigint, id = VAULT_ID) => readContract<bigint>('preview_deposit', [u64(id), i128(amount)]);
export const previewWithdraw = (shares: bigint, id = VAULT_ID) => readContract<bigint>('preview_withdraw', [u64(id), i128(shares)]);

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

/** Contract reads above run today. Writes still need passkey signing and reject until connected. */
export class RivelleApi implements Api {
  async signIn(_role: Role): Promise<{ address: string; roles: Role[] }> { return notWired(); }
  async balance(): Promise<Usdc> { return formatUnits(await readClaimable()); }
  async purchases(): Promise<Purchase[]> {
    const payments = await Promise.all([1, 2, 3].map(id => readPayment(id).catch(() => null)));
    const live = payments.filter(Boolean) as Payment[];
    if (!live.length) return [];
    return live.map((p, i) => ({ id: String(p.order_id), merchant: shortAddress(p.merchant), item: rows[i]?.item ?? `Payment ${i + 1}`, price: formatUnits(p.amount), state: (p.status[0] === 'Settled' ? 'Refunded' : p.status[0] === 'Closed' ? 'Completed' : 'Protected') as Purchase['state'], windowEnds: new Date(Number(p.dispute_deadline) * 1000).toISOString(), arbiters: [shortAddress(p.arbiter), shortAddress(p.backup_arbiter)], deposit: formatUnits(p.deposit_amount) }));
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
