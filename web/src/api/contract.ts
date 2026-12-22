/** What the screens need from the backend and Stellar contract. See client.ts for the read path that is wired and the writes that still need signing. */
export type PurchaseState = 'Protected'|'Waiting for merchant'|'With arbiter'|'With backup arbiter'|'Refunded'|'Partly refunded'|'Claim rejected'|'Claim lapsed'|'Refunded by merchant'|'Completed';
export type Role = 'Buyer'|'Merchant'|'Vault manager'|'Depositor'|'Arbiter'|'Admin';
export type Usdc = string; // decimal string, never a float
export interface Tx { hash: string; status: 'waiting'|'confirmed'|'failed' }
export interface Purchase { id: string; merchant: string; item: string; price: Usdc; state: PurchaseState; windowEnds: string; arbiters: [string, string]; deposit: Usdc }
export interface Order { id: string; description: string; price: Usdc; expires: string; vaultId: string }
export interface Api {
  signIn(role: Role): Promise<{ address: string; roles: Role[] }>;
  balance(): Promise<Usdc>;
  send(to: string, amount: Usdc, network: 'stellar'|'cctp'): Promise<Tx>;
  purchases(): Promise<Purchase[]>;
  pay(orderId: string): Promise<Tx>;
  openDispute(purchaseId: string, amount: Usdc, reason: string, text: string, files: File[]): Promise<Tx>;
  answerDispute(caseId: string, text: string): Promise<Tx>;
  rule(caseId: string, award: 'full'|'partial'|'none', reason: string, amount?: Usdc): Promise<Tx>;
  refund(orderId: string, amount: Usdc): Promise<Tx>;
  createOrder(o: Omit<Order,'id'>): Promise<Order>;
  moveBond(amount: Usdc, direction: 'deposit'|'withdraw'): Promise<Tx>;
  setTerms(merchantId: string, t: { limit: Usdc; bondRatio: number; fee: number; windowDays: number; arbiters: [string,string] }): Promise<Tx>;
  vaultDeposit(vaultId: string, amount: Usdc): Promise<Tx>;
  vaultExit(vaultId: string, amount: Usdc, queue: boolean): Promise<Tx>;
  setPaused(paused: boolean, reason: string): Promise<Tx>;
}
