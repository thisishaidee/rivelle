import { useCallback, useEffect, useRef, useState } from 'react';
import * as S from '@stellar/stellar-sdk';
import { ACCOUNTS, CONTRACT_ID, TERMS, TOKEN_ID, VAULT_ID, arg, balances, explorerContract, explorerTx, fmt, fmtNum, importSecret, money, provision, read, scanOrders, scanPayments, sha32, short, statusName, toUnits, userKeypair, write } from './api/chain';

const go = (h: string) => { location.hash = h; };
const nowS = () => Math.floor(Date.now() / 1000);
function left(until: number, now: number) {
  const s = until - now; if (s <= 0) return 'deadline passed';
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, sec = s % 60;
  return d ? `${d}d ${h}h left` : h ? `${h}h ${m}m left` : m ? `${m}m ${sec}s left` : `${sec}s left`;
}
const fullDate = (ts: number) => new Date(ts * 1000).toLocaleString();
const exactUnits = (v: bigint) => { const a = v < 0n ? -v : v; return (v < 0n ? '-' : '') + (a / 10000000n).toString() + '.' + (a % 10000000n).toString().padStart(7, '0'); };
const Incomplete = () => <p className="warn" style={{ marginBottom: 14 }}>Some records could not be read, so this list may be incomplete. Refresh to retry.</p>;
const validId = (v: any) => /^\d+$/.test(String(v ?? '')) && Number(v) > 0 && Number.isSafeInteger(Number(v));
const plural = (n: number, w: string) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;
const mins = (sec: number) => sec % 60 === 0 ? plural(sec / 60, 'minute') : sec >= 60 ? `${Math.floor(sec / 60)} min ${sec % 60} sec` : plural(sec, 'second');
const Card = ({ title, w = '', children }: any) => <section className={`card ${w}`}><h3>{title}</h3>{children}</section>;
const Line = ({ a, b }: any) => <div className="line"><span className="mute">{a}</span><b>{b}</b></div>;

export default function App() {
  const [route, setRoute] = useState(location.hash.slice(1) || 'home');
  const [kp, setKp] = useState<S.Keypair>(() => userKeypair());
  const [bal, setBal] = useState<{ xlm: string; usd: string } | null>(null);
  const [busy, setBusy] = useState('');
  type Toast = { id: number; msg: string; kind: 'ok' | 'err' | 'info'; leaving?: boolean };
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const dismiss = useCallback((id: number) => {
    setToasts(prev => prev.map(t => t.id === id ? { ...t, leaving: true } : t));
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 260);
  }, []);
  const notify = useCallback((msg: string, kind: Toast['kind'] = 'ok') => {
    const id = ++toastId.current;
    setToasts(prev => prev.some(t => t.msg === msg && !t.leaving)
      ? prev
      : [...prev.filter(x => !x.leaving), { id, msg, kind }].slice(-3));
    setTimeout(() => dismiss(id), kind === 'err' ? 5000 : 3500);
  }, [dismiss]);
  const [lastTx, setLastTx] = useState('');
  const [menu, setMenu] = useState(false);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(nowS());
  const provisionedFor = useRef('');
  const pub = kp.publicKey();

  useEffect(() => {
    const sync = () => { setRoute(location.hash.slice(1) || 'home'); setMenu(false); scrollTo(0, 0); };
    addEventListener('hashchange', sync);
    const t = setInterval(() => setNow(nowS()), 1000);
    return () => { removeEventListener('hashchange', sync); clearInterval(t); };
  }, []);
  useEffect(() => { // scroll reveal
    const els = document.querySelectorAll('.sec,.cta,footer,.tile,.role');
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .1 });
    els.forEach((e, i) => { e.classList.add('rv'); (e as HTMLElement).style.setProperty('--d', (i % 4) * .09 + 's'); io.observe(e); });
    return () => io.disconnect();
  }, [route, tick]);
  const refreshBal = useCallback(async () => setBal(await balances(pub)), [pub]);
  useEffect(() => { refreshBal().catch(() => {}); }, [refreshBal, tick]);
  useEffect(() => {
    if (provisionedFor.current === pub) return; provisionedFor.current = pub;
    (async () => {
      try {
        const b = await balances(pub);
        if (Number(b.xlm) < 5 || Number(b.usd) < 100) {
          setBusy('Setting up your testnet account…');
          setBal(await provision(kp, setBusy));
          setTick(t => t + 1);
        }
      } catch (e: any) { notify('Account setup needs a retry: ' + e.message, 'err'); }
      finally { setBusy(''); }
    })();
  }, [kp, pub, notify]);

  async function act(label: string, fn: () => Promise<{ hash: string; ret: unknown } | void>) {
    setBusy(label);
    try {
      const r = await fn();
      if (r?.hash) setLastTx(r.hash);
      notify(label.replace(/…$/, '') + ' done');
      setTick(t => t + 1); await refreshBal();
      return r;
    } catch (e: any) {
      const m = String(e?.message || e);
      notify(m.includes('Error(Contract') ? 'Contract refused: ' + (m.match(/Error\(Contract, #(\d+)\)/)?.[0] || m.slice(0, 120)) : m.slice(0, 160), 'err');
    } finally { setBusy(''); }
  }
  const ctx = { kp, pub, bal, busy, act, now, tick, setKp, refreshBal, notify, bump: () => setTick(t => t + 1) };
  const [page, param] = route.split('/');
  const pages: Record<string, any> = {
    home: <Home {...ctx} />, checkout: <Checkout {...ctx} orderId={param} />, purchases: <Purchases {...ctx} />,
    purchase: <Purchase {...ctx} id={param} />, merchant: <Merchant {...ctx} />, vault: <Vault {...ctx} />,
    manager: <Manager {...ctx} />, arbiter: <Arbiter {...ctx} />, admin: <Admin {...ctx} />, account: <Account {...ctx} />,
  };
  const tabs = [['home', 'Home'], ['checkout', 'Checkout'], ['purchases', 'Purchases'], ['merchant', 'Merchant'], ['vault', 'Vault'], ['manager', 'Manager'], ['arbiter', 'Arbiter'], ['admin', 'Admin'], ['account', 'Account']];
  return <div className="app enter">
    <nav>
      <button className="logo" onClick={() => go('home')}><span className="mark"><i /><i /><i /><i /></span>Rivelle</button>
      <div className={`tabs${menu ? ' open' : ''}`}>
        {tabs.map(([h, l]) => <button key={h} className={`tab${page === h ? ' on' : ''}`} onClick={() => go(h)}>{l}</button>)}
        <span className="chip navchip" title={pub}>{short(pub)} · {bal ? fmtNum(bal.usd) : '…'} TESTUSD</span>
      </div>
      <button className="burger" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? '×' : '☰'}</button>
    </nav>
    {busy && <div className="warn" style={{ margin: '0 22px 14px' }}><span className="spin" style={{ display: 'inline-block', width: 16, height: 16, margin: '0 10px 0 0', verticalAlign: -3 }} />{busy}</div>}
    <div className="page" key={route}>{pages[page] || pages.home}</div>
    {lastTx && <p style={{ padding: '0 22px 22px' }}><a className="chip" href={explorerTx(lastTx)} target="_blank" rel="noreferrer">View last transaction</a></p>}
    <div className="toasts" aria-live="polite">{toasts.map(t =>
      <div key={t.id} className={`toast ${t.kind}${t.leaving ? ' leaving' : ''}`} role={t.kind === 'err' ? 'alert' : 'status'}>
        <span className="tmark"><i /><i /><i /><i /></span><span className="tmsg">{t.msg}</span>
        <button className="tclose" aria-label="Dismiss" onClick={() => dismiss(t.id)}>×</button><span className="tbar" />
      </div>)}</div>
  </div>;
}

function useLive<T>(fn: () => Promise<T>, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState('');
  useEffect(() => { let live = true; setData(null); setErr(''); fn().then(d => live && setData(d)).catch(e => live && setErr(String(e.message || e))); return () => { live = false; }; }, deps);
  return { data, err };
}

function Home(c: any) {
  const { data, err } = useLive(async () => {
    const [vault, cover, payments, paused, orders, faucet] = await Promise.all([
      read<any>('get_vault', arg.u64(VAULT_ID)), read<bigint>('available_cover', arg.u64(VAULT_ID)),
      scanPayments(), read<boolean>('is_paused'), scanOrders(), read<bigint>('faucet_pool')]);
    const seededLeft = orders.filter(o => o.value.merchant === ACCOUNTS.seedMerchant && !Number(o.value.payment_id) && Number(o.value.expiry) > nowS()).length;
    return { vault, cover, payments, paused, seededLeft, faucet, incomplete: !!((payments as any).incomplete || (orders as any).incomplete) };
  }, [c.tick]);
  const open = data?.payments.filter(p => ['Open', 'Disputed', 'Answered'].includes(statusName(p.value.status))).length;
  return <>
    <section className="hero">
      <div className="float note" style={{ left: '4%', top: 50, transform: 'rotate(-5deg)' }}>Goods never arrived? Open a dispute before the window closes.</div>
      <div className="float" style={{ right: '3%', top: 40, transform: 'rotate(6deg)' }}><b>Cover vault</b><div>{data ? `${fmt(data.cover)} TESTUSD available` : 'Reading contract…'}<p className="bar" style={{ margin: '8px 0 0', width: '70%' }} /></div></div>
      <div className="t3" style={{ left: '19%', top: 175, rotate: '-8deg' }}><i>✓</i></div>
      <div className="t3" style={{ right: '19%', top: 150, rotate: '9deg' }}><i style={{ background: 'var(--green)' }}>$</i></div>
      <div className="icon"><span className="mark"><i /><i /><i /><i /></span></div>
      <h1>Merchants get paid now.<span>Buyers can still get money back.</span></h1>
      <p>A stablecoin checkout that sets aside separate money to cover each purchase. Every figure here is read live from the Stellar testnet contract.</p>
      <div className="row">
        <button className="btn blue" onClick={() => go('checkout')}>Pay with cover</button>
        <button className="btn" onClick={() => go('merchant')}>Sell with Rivelle</button>
        <button className="btn" onClick={() => go('vault')}>Fund the vault</button>
      </div>
      <small>{data ? `${data.incomplete ? 'At least ' : ''}${plural(data.payments.length, 'payment')} on chain · ${open} still protected · new payments ${data.paused ? 'paused' : 'running'} · ${data.seededLeft} seeded orders left · faucet pool ${fmt(data.faucet)} TESTUSD${data.incomplete ? ' · some records could not be read, counts may be incomplete' : ''}` : err ? 'Could not read live contract state. Check connection and refresh.' : 'Loading live contract state…'}</small>
      <div className="float" style={{ left: '3%', bottom: -6, transform: 'rotate(4deg)' }}><b>Cover for 100.00 TESTUSD</b><div>Merchant bond, 20.00 TESTUSD<p className="bar" style={{ width: '20%', ['--c' as any]: 'var(--pink)' }} /><br />Cover vault, 80.00 TESTUSD<p className="bar" style={{ width: '80%', ['--c' as any]: 'var(--green)' }} /></div></div>
      <div className="float" style={{ right: '4%', bottom: -6, transform: 'rotate(-4deg)' }}><b>If you dispute</b><div>The merchant answers, then an arbiter decides. A backup arbiter steps in if needed.</div></div>
    </section>
    <section className="sec"><h2>How a purchase stays protected<span>The merchant is paid at once. The cover waits.</span></h2>
      <div className="three">{[['1. Order', 'The merchant creates an order and sends you the link. You see the price, the dispute window and both arbiters before paying.'],
        ['2. Pay', 'The merchant receives the price less a fee. In the same transaction, enough to refund you in full is set aside.'],
        ['3. Window', 'If it closes quietly, the cover is released. If you dispute and win, your refund is paid from the cover.']]
        .map(s => <div className="float tile" key={s[0]}><b>{s[0]}</b><div>{s[1]}</div></div>)}</div></section>
    <section className="sec"><h2>Live on testnet<span>Read it yourself, no trust needed</span></h2>
      <div className="grid">
        <Card title="Cover vault"><div className="big">{data ? fmt(data.vault.total_assets) : '…'} <small>TESTUSD</small></div>
          <Line a="Available for cover" b={data ? money(data.cover) : '…'} /><Line a="Reserved" b={data ? money(data.vault.reserved) : '…'} />
          <button className="btn full" onClick={() => go('vault')}>Open vault</button></Card>
        <Card title="Contract"><p className="mute" style={{ wordBreak: 'break-all' }}>{CONTRACT_ID}</p>
          <p style={{ marginTop: 14 }}><a className="chip" href={explorerContract} target="_blank" rel="noreferrer">View contract</a></p></Card>
        <Card title="Your account"><div className="big">{c.bal ? fmtNum(c.bal.usd) : '…'} <small>TESTUSD</small></div>
          <Line a="Address" b={short(c.pub)} /><button className="btn full" onClick={() => go('account')}>Open account</button></Card>
      </div></section>
    <section className="cta"><h2>Get paid at once, with buyers covered</h2><p>Apply to the vault, post your bond, create your first order.</p>
      <button className="btn" onClick={() => go('merchant')}>Create merchant account</button></section>
    <footer><div><span className="logo"><span className="mark"><i /><i /><i /><i /></span>Rivelle</span><p className="mute">Stablecoin checkout with money set aside for refunds.</p></div>
      <div><b>Product</b><button onClick={() => go('checkout')}>Checkout</button><button onClick={() => go('vault')}>Vault</button></div>
      <div><b>Roles</b><button onClick={() => go('merchant')}>Merchants</button><button onClick={() => go('manager')}>Managers</button><button onClick={() => go('arbiter')}>Arbiters</button></div>
      <div className="mute end">© 2026 Rivelle. Stellar testnet. Cover depends on vault funds and merchant bonds. <a href={explorerContract} target="_blank" rel="noreferrer">View contract</a></div></footer>
  </>;
}

function Checkout(c: any) {
  const [orderId, setOrderId] = useState(c.orderId || ''); const [scanWarn, setScanWarn] = useState(false);
  useEffect(() => { setOrderId(c.orderId || ''); }, [c.orderId]);
  const orderValid = validId(orderId);
  const { data: order, err: orderErr } = useLive(async () => orderValid ? read<any>('get_order', arg.u64(Number(orderId))) : null, [orderId, c.tick]);
  const merchantAddr = order ? order.merchant : (!orderId ? ACCOUNTS.seedMerchant : null);
  const vaultId = order ? Number(order.vault_id) : VAULT_ID;
  const { data: merchant, err: merchantErr } = useLive(async () => merchantAddr ? read<any>('get_merchant', arg.u64(vaultId), arg.addr(merchantAddr)) : null, [merchantAddr, vaultId, c.tick]);
  const { data: cover } = useLive(() => read<bigint>('available_cover', arg.u64(vaultId)), [vaultId, c.tick]);
  const { data: paused } = useLive(() => read<boolean>('is_paused'), [c.tick]);
  const { data: seeded } = useLive(async () => { const o = await scanOrders(); const open = o.filter(x => x.value.merchant === ACCOUNTS.seedMerchant && !Number(x.value.payment_id) && Number(x.value.expiry) > nowS()); return { left: open.length, amount: open[0]?.value.amount, incomplete: !!(o as any).incomplete }; }, [c.tick]);
  async function pickSeeded() {
    const orders = await scanOrders(); setScanWarn(!!(orders as any).incomplete);
    return orders.find(o => o.value.merchant === ACCOUNTS.seedMerchant && !Number(o.value.payment_id) && Number(o.value.expiry) > nowS());
  }
  async function createAndPay() {
    const r = await c.act('Finding a seeded order…', async () => {
      const open = await pickSeeded();
      if (!open) throw new Error('No seeded orders are left. Paste an order ID from a merchant payment link, or ask a merchant to create a fresh order. Nothing has been charged.');
      return { hash: '', ret: open.id };
    });
    if (r?.ret != null) setOrderId(String(r.ret));
  }
  const expired = order ? Number(order.expiry) <= c.now : false;
  const paid = order ? !!Number(order.payment_id) : false;
  const balanceUnits = c.bal ? toUnits(c.bal.usd) : null;
  const lowBalance = order && balanceUnits != null && balanceUnits < BigInt(order.amount);
  const lowCover = order && merchant && cover != null && cover < BigInt(order.amount) - (BigInt(order.amount) * BigInt(merchant.bond_bps) + 9999n) / 10000n;
  const lowBond = order && merchant && BigInt(merchant.free_bond) < (BigInt(order.amount) * BigInt(merchant.bond_bps) + 9999n) / 10000n;
  const walletReady = !!c.pub && c.bal != null;
  const payBlocked = !order || paid || expired || paused || lowBalance || lowCover || lowBond || !!merchantErr || !merchant || !walletReady;
  async function pay() {
    if (!walletReady) { c.notify('Wallet not ready yet. Wait for account setup to finish, or refresh. If this stays, open Account to check your key.', 'err'); return; }
    if (lowBalance) { c.notify(`Not enough TESTUSD: you have ${fmtNum(c.bal.usd)}, this order needs ${money(order.amount)}. Claim the faucet grant on Account if you have not yet, then retry.`, 'err'); return; }
    if (!orderValid) { c.notify('Enter a valid order ID', 'err'); return; }
    const r = await c.act('Paying with cover…', () => write(c.kp, 'pay', arg.u64(Number(orderId)), arg.addr(c.pub)));
    if (r?.ret != null) { go('purchase/' + String(r.ret)); return; }
    // Race or refusal: re-read, explain plainly, offer next seeded order.
    try {
      const fresh = await read<any>('get_order', arg.u64(Number(orderId)));
      c.bump();
      if (Number(fresh.payment_id)) c.notify('That order was just paid by someone else. Picking the next seeded order.', 'err');
      else if (Number(fresh.expiry) <= nowS()) c.notify('That order has expired. Picking a fresh seeded order.', 'err');
      else c.notify('Payment was refused. Check balance, cover and merchant bond, then retry.', 'err');
      if (fresh.merchant === ACCOUNTS.seedMerchant) { const next = await pickSeeded(); if (next && String(next.id) !== orderId) setOrderId(String(next.id)); }
    } catch { c.notify('Payment failed and the order could not be re-read. Refresh to retry.', 'err'); }
  }
  return <main><div className="head"><h2>Checkout</h2><span className="chip">Balance {c.bal ? fmtNum(c.bal.usd) : '…'} TESTUSD</span></div>
    <div className="pay">
      <Card title={order && order.merchant !== ACCOUNTS.seedMerchant ? 'Order merchant terms' : 'Pay the seed store'}>
        {(scanWarn || seeded?.incomplete) && <Incomplete />}
        <p className="mute">{orderId && !order ? 'Loading this order. Terms appear once it reads, no seed store terms are shown for another order.' : order && order.merchant !== ACCOUNTS.seedMerchant ? 'Terms below belong to the merchant on this order.' : `Seeded testnet orders of ${seeded?.amount != null ? fmt(seeded.amount) : '…'} TESTUSD, created by the seed merchant at deploy time. ${seeded ? seeded.left + ' seeded orders left. ' : ''}No merchant secret ships in this app.`}</p>
        <Line a="Merchant" b={merchantAddr ? short(merchantAddr) : '…'} />
        {(!order || order.merchant === ACCOUNTS.seedMerchant) && <Line a="Seeded order amount" b={order ? money(order.amount) : seeded?.amount != null ? money(seeded.amount) : '…'} />}
        <Line a="Vault" b={order ? '#' + vaultId : '#' + VAULT_ID} />
        <Line a="Dispute window" b={merchant ? `${mins(Number(merchant.dispute_window))} after payment` : merchantErr ? 'Could not read merchant terms' : '…'} />
        <Line a="Arbiter" b={merchant ? short(merchant.arbiter) : '…'} />
        <Line a="Backup arbiter" b={merchant ? short(merchant.backup_arbiter) : '…'} />
        <Line a="Cover available" b={cover != null ? money(cover) : '…'} />
        <button className="btn blue full" disabled={!!c.busy || seeded?.left === 0} onClick={createAndPay}>{seeded?.left === 0 ? 'No seeded orders left' : 'Use a seeded order'}</button>
        {seeded?.left === 0 && <p className="warn">No seeded orders are left, so there is nothing to pay here yet. Paste an order ID from a merchant payment link on the right, or ask a merchant to create a fresh order. Nothing has been charged.</p>}
        {!walletReady && <p className="warn">Wallet not ready yet. Your testnet account is still being set up, so paying is held. Wait a moment or refresh. If this stays, open Account to check your key.</p>}
      </Card>
      <Card title="Pay an order">
        <label className="f">Order ID<input value={orderId} onChange={e => setOrderId(e.target.value)} placeholder="From a payment link" /></label>
        {orderId && !orderValid ? <p className="mute">That order ID is not valid. Check the payment link and try again.</p> : orderErr ? <p className="mute">{orderErr.includes('#8') ? 'Order not found. Check the payment link.' : 'Could not read that order. Check your connection and try again.'}</p> : order ? <>
          <div className="big">{fmt(order.amount)} <small>TESTUSD</small></div>
          <Line a="Merchant" b={short(order.merchant)} />
          <Line a="Expires" b={`${new Date(Number(order.expiry) * 1000).toLocaleString()} (${left(Number(order.expiry), c.now)})`} />
          <Line a="Status" b={paid ? 'Paid, payment ' + order.payment_id : expired ? 'Expired' : 'Unpaid'} />
          {paused && <p className="warn">New payments are paused right now.</p>}
          {lowBalance && <p className="warn">Not enough TESTUSD: you have {fmtNum(c.bal.usd)} TESTUSD, this order needs {money(order.amount)}. Claim the faucet grant on Account if you have not yet, then retry. Nothing has been charged.</p>}
          {lowCover && <p className="warn">Vault cover available is below what this order needs.</p>}
          {lowBond && <p className="warn">Merchant free bond is below what this order needs.</p>}
          {merchantErr && <p className="warn">Merchant terms could not be read, so paying is held. Refresh to retry.</p>}
          {paid
            ? <button className="btn blue full" onClick={() => go('purchase/' + order.payment_id)}>View purchase</button>
            : <button className="btn blue full" disabled={!!c.busy || payBlocked} onClick={pay}>{expired ? 'Order expired' : 'Pay ' + money(order.amount)}</button>}
        </> : <p className="mute">Use a seeded order, or paste an order ID from a merchant payment link. Paying reserves full refund cover in the same transaction.</p>}
      </Card>
    </div></main>;
}

function Purchases(c: any) {
  const { data, err } = useLive(() => scanPayments(), [c.tick]);
  const mine = data?.filter(p => p.value.buyer === c.pub || p.value.merchant === c.pub) || [];
  const rows = (list: any[]) => list.length ? <div className="scroll"><table><thead><tr><th>Payment</th><th>Amount</th><th>Status</th><th>Buyer</th><th>Merchant</th><th /></tr></thead>
    <tbody>{list.map(p => <tr key={p.id} className="tr" onClick={() => go('purchase/' + p.id)}><td data-label="Payment">#{p.id}</td><td data-label="Amount">{money(p.value.amount)}</td>
      <td data-label="Status"><span className="st">{statusName(p.value.status)}</span></td><td data-label="Buyer">{short(p.value.buyer)}</td><td data-label="Merchant">{short(p.value.merchant)}</td><td data-label="">{'Open ›'}</td></tr>)}</tbody></table></div>
    : <p className="mute">Nothing here yet.</p>;
  return <main><div className="head"><h2>Purchases</h2><button className="btn blue" onClick={() => go('checkout')}>New payment</button></div>
    {(data as any)?.incomplete && <p className="warn" style={{ marginBottom: 14 }}>Some payments could not be read, so this list may be incomplete. Refresh to retry.</p>}
    <div className="grid">
      <Card title="Yours" w="w12">{data ? rows(mine) : <p className="mute">{err || 'Reading payments from chain…'}</p>}</Card>
      <Card title="All payments on this contract" w="w12">{data ? rows([...data].reverse()) : <p className="mute">Reading payments from chain…</p>}</Card>
    </div></main>;
}

function Purchase(c: any) {
  const idValid = validId(c.id);
  const { data: p, err } = useLive(async () => idValid ? read<any>('get_payment', arg.u64(Number(c.id))) : null, [c.id, c.tick]);
  const { data: merchantRec } = useLive(async () => p ? read<any>('get_merchant', arg.u64(Number(p.vault_id)), arg.addr(p.merchant)).catch(() => null) : null, [p, c.tick]);
  const { data: claimable } = useLive(() => read<bigint>('claimable_balance', arg.addr(c.pub)), [c.tick]);
  const [award, setAward] = useState('');
  const [evidence, setEvidence] = useState('');
  const [refundAmt, setRefundAmt] = useState('');
  if (!idValid) return <main><div className="head"><h2>Purchase not found</h2></div><div className="grid"><Card title="Payment" w="w12"><p className="mute">That purchase link is not valid. Check the link, or open Purchases to pick a payment.</p><button className="btn blue" onClick={() => go('purchases')}>Open purchases</button></Card></div></main>;
  if (!p) return <main><div className="head"><h2>Purchase #{c.id}</h2></div><div className="grid"><Card title="Payment" w="w12"><p className="mute">{err ? (err.includes('#9') ? 'Purchase not found. It may not exist on this contract yet.' : 'Could not read this purchase. Check your connection and refresh.') : 'Reading payment from chain…'}</p></Card></div></main>;
  const status = statusName(p.status);
  const isBuyer = p.buyer === c.pub, isMerchant = p.merchant === c.pub;
  const merchantSigner = isMerchant ? c.kp : null;
  const steps = ['Paid', 'Protected', 'Dispute window', 'Settled'];
  const at = status === 'Open' ? 1 : ['Disputed', 'Answered'].includes(status) ? 2 : 3;
  return <main><div className="head"><h2>Purchase #{c.id}</h2><span className="st">{status}</span></div>
    <div className="grid">
      <Card title="Protection timeline" w="w12"><ol className="tl">{steps.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}>{s}</li>)}</ol></Card>
      <Card title="Payment" w="w8">
        <div className="big">{fmt(p.amount)} <small>TESTUSD</small></div>
        <Line a="Buyer" b={short(p.buyer) + (isBuyer ? ' (you)' : '')} /><Line a="Merchant" b={short(p.merchant) + (isMerchant ? ' (you)' : '')} />
        <Line a="Bond reserved" b={money(p.bond_reserved)} /><Line a="Vault reserved" b={money(p.vault_reserved)} />
        <Line a="Fee paid" b={money(p.fee_paid)} /><Line a="Refunded so far" b={money(p.voluntary_refunded)} />
        <Line a="Dispute deadline" b={`${fullDate(Number(p.dispute_deadline))} (${left(Number(p.dispute_deadline), c.now)})`} />
        {Number(p.response_deadline) > 0 && <Line a="Merchant must answer" b={`${fullDate(Number(p.response_deadline))} (${left(Number(p.response_deadline), c.now)})`} />}
        {Number(p.ruling_deadline) > 0 && <Line a="Arbiter must rule" b={`${fullDate(Number(p.ruling_deadline))} (${left(Number(p.ruling_deadline), c.now)})`} />}
        {Number(p.backup_deadline) > 0 && <Line a="Backup arbiter until" b={`${fullDate(Number(p.backup_deadline))} (${left(Number(p.backup_deadline), c.now)})`} />}
        <Line a="Dispute deposit" b={money(p.deposit_amount)} />
      </Card>
      <Card title="Actions">
        <label className="f">Evidence note<input value={evidence} onChange={e => setEvidence(e.target.value)} placeholder="What happened" /></label>
        <p className="mute">Only a fingerprint of this note goes on chain. The note itself is not stored, so share it with the arbiter off chain.</p>
        {status === 'Open' && isBuyer && <button className="btn blue full" disabled={!!c.busy} onClick={async () =>
          c.act('Opening dispute…', async () => write(c.kp, 'open_dispute', arg.u64(Number(c.id)), arg.addr(c.pub), await sha32(evidence || 'dispute-' + c.id)))}>Open dispute, deposit {money(p.deposit_amount)}</button>}
        {['Open', 'Disputed', 'Answered'].includes(status) && merchantSigner && <>
          <label className="f">Voluntary refund (TESTUSD)<input type="number" step="0.0000001" value={refundAmt} onChange={e => setRefundAmt(e.target.value)} placeholder={'Enter amount, up to ' + exactUnits(BigInt(p.amount) - BigInt(p.voluntary_refunded))} /></label>
          <p className="mute">Enter a refund amount first. Empty or below 0.0000001 will not refund. Remaining refundable {exactUnits(BigInt(p.amount) - BigInt(p.voluntary_refunded))} TESTUSD.</p>
          <button className="btn full" disabled={!!c.busy || toUnits(refundAmt) <= 0n || toUnits(refundAmt) > BigInt(p.amount) - BigInt(p.voluntary_refunded)} onClick={() => {
            if (!confirm(`Refund exactly ${exactUnits(toUnits(refundAmt))} TESTUSD to the buyer from your wallet?`)) return;
            c.act('Refunding…', () => write(merchantSigner, 'voluntary_refund', arg.u64(Number(c.id)), arg.addr(p.merchant), arg.i128(toUnits(refundAmt))));
          }}>Refund buyer from your wallet</button></>}
        {status === 'Disputed' && merchantSigner && (() => { const fromBond = merchantRec ? BigInt(merchantRec.free_bond) >= BigInt(p.deposit_amount) : true; return <>
          <p className="mute">Answer deposit {money(p.deposit_amount)} will come from {fromBond ? 'your free bond' : 'your wallet, because free bond is short'}.</p>
          <button className="btn blue full" disabled={!!c.busy} onClick={async () =>
          c.act('Answering dispute…', async () => write(merchantSigner, 'answer_dispute', arg.u64(Number(c.id)), arg.addr(p.merchant), await sha32(evidence || 'answer-' + c.id), arg.bool(fromBond)))}>Answer dispute with deposit</button></>; })()}
        {status === 'Disputed' && c.now > Number(p.response_deadline) && <button className="btn blue full" disabled={!!c.busy} onClick={() =>
          c.act('Claiming silent win…', () => write(c.kp, 'claim_silent_win', arg.u64(Number(c.id))))}>Claim silent win</button>}
        {status === 'Answered' && <>
          <label className="f">Award to buyer (TESTUSD, 0 to {exactUnits(BigInt(p.bond_reserved) + BigInt(p.vault_reserved))} remaining refundable)<input type="number" step="0.0000001" value={award} onChange={e => setAward(e.target.value)} /></label>
          {(c.pub === p.arbiter || c.pub === p.backup_arbiter)
            ? <><p className="mute">Enter an award first. Award 0 rules against the buyer, and the buyer deposit goes to the arbiter.</p>
              <button className="btn blue full" disabled={!!c.busy || award.trim() === '' || toUnits(award) < 0n || (toUnits(award) === 0n && Number(award) !== 0) || toUnits(award) > BigInt(p.bond_reserved) + BigInt(p.vault_reserved)} onClick={() => {
                const units = toUnits(award);
                const loser = units === 0n ? 'Buyer loses the dispute deposit to the arbiter.' : units >= BigInt(p.bond_reserved) + BigInt(p.vault_reserved) ? 'Merchant loses the dispute deposit to the arbiter.' : 'Dispute deposits split the arbiter cost.';
                if (!confirm(`Rule award exactly ${exactUnits(units)} TESTUSD to the buyer? ${loser}`)) return;
                c.act('Ruling…', () => write(c.kp, 'rule', arg.u64(Number(c.id)), arg.addr(c.pub), arg.i128(toUnits(award))));
              }}>Rule as arbiter</button></>
            : <p className="mute">Only the named arbiter can rule, signing with a locally imported testnet key. If both arbiters miss their deadlines, the buyer is refunded in full from cover.</p>}
          {c.now > Number(p.backup_deadline) && <button className="btn full" disabled={!!c.busy} onClick={() =>
            c.act('Claiming lapsed…', () => write(c.kp, 'claim_lapsed', arg.u64(Number(c.id))))}>Claim full refund, arbiters lapsed</button>}</>}
        {status === 'Open' && c.now > Number(p.dispute_deadline) && <button className="btn blue full" disabled={!!c.busy} onClick={() =>
          c.act('Closing payment…', () => write(c.kp, 'close_expired', arg.u64(Number(c.id))))}>Close, release cover</button>}
        <Line a="Claimable by you" b={claimable != null ? money(claimable) : '…'} />
        {claimable != null && claimable > 0n && <button className="btn blue full" disabled={!!c.busy} onClick={() =>
          c.act('Claiming…', () => write(c.kp, 'claim', arg.addr(c.pub)))}>Claim {money(claimable)}</button>}
        {!isBuyer && !merchantSigner && status === 'Open' && <p className="mute">You are watching this purchase. Buyer and merchant actions appear for their accounts.</p>}
      </Card>
    </div></main>;
}

function Merchant(c: any) {
  const { data: mWrap } = useLive(async () => { try { return { m: await read<any>('get_merchant', arg.u64(VAULT_ID), arg.addr(c.pub)), rpcError: false }; } catch (e: any) { return { m: null, rpcError: !String(e.message || e).includes('#7') }; } }, [c.tick]);
  const m = mWrap?.m; const merchantRpcError = !!mWrap?.rpcError;
  const { data: room } = useLive(() => m ? read<bigint>('merchant_room', arg.u64(VAULT_ID), arg.addr(c.pub)) : Promise.resolve(null), [m, c.tick]);
  const { data: orders, err: ordersErr } = useLive(() => scanOrders(), [c.tick]);
  const [limit, setLimit] = useState('2000'); const [bond, setBond] = useState('400');
  const [amount, setAmount] = useState('45'); const [expiry, setExpiry] = useState('60');
  const status = m ? statusName(m.status) : 'None';
  async function apply() {
    await c.act('Applying to vault…', async () => write(c.kp, 'apply', arg.u64(VAULT_ID), arg.addr(c.pub), await sha32('store-' + c.pub), arg.i128(toUnits(limit)), arg.i128(toUnits(bond))));
  }
  const mine = orders?.filter(o => o.value.merchant === c.pub) || [];
  return <main><div className="head"><h2>Merchant</h2><span className="st">{merchantRpcError ? 'Read failed' : status}</span></div>
    {merchantRpcError && <p className="warn" style={{ marginBottom: 14 }}>Your merchant record could not be read. This does not mean you have no record. Refresh to retry before applying again.</p>}
    {(orders as any)?.incomplete && <Incomplete />}
    <div className="grid">
      {merchantRpcError ? <Card title="Merchant record" w="w8"><p className="mute">Reading failed, so the apply form is held to avoid a duplicate application. Refresh to retry.</p></Card> : !mWrap ? <Card title="Merchant record" w="w8"><p className="mute">Reading your merchant record…</p></Card> : !m || status === 'None' || status === 'Rejected' ? <Card title="Apply to Harbor Vault" w="w8">
        <label className="f">Requested limit (TESTUSD)<input type="number" value={limit} onChange={e => setLimit(e.target.value)} /></label>
        <label className="f">Bond you will post<input type="number" value={bond} onChange={e => setBond(e.target.value)} /></label>
        <p className="mute">The vault manager reviews and approves with their own key, no manager secret ships here. Terms: 20% bond per payment, 2% fee, {mins(TERMS.disputeWindow)} dispute window. Approval waits {mins(TERMS.disputeWindow + TERMS.responseSecs + 2 * TERMS.rulingSecs)} before activation so depositors can exit first.</p>
        <button className="btn blue full" disabled={!!c.busy} onClick={apply}>Apply to vault</button>
      </Card> : <Card title="Your merchant record" w="w8">
        <Line a="Status" b={status} /><Line a="Limit" b={money(m.limit)} /><Line a="Free bond" b={money(m.free_bond)} />
        <Line a="Room left" b={room != null ? money(room) : '…'} /><Line a="Losses counted" b={money(m.cumulative_losses)} />
        <Line a="Activation time" b={Number(m.activation_time) ? `${fullDate(Number(m.activation_time))} (${left(Number(m.activation_time), c.now)})` : '—'} />
        <label className="f">Bond amount<input type="number" value={bond} onChange={e => setBond(e.target.value)} /></label>
        <div className="row" style={{ justifyContent: 'flex-start' }}>
          <button className="btn blue" disabled={!!c.busy} onClick={() => c.act('Posting bond…', () => write(c.kp, 'post_bond', arg.u64(VAULT_ID), arg.addr(c.pub), arg.i128(toUnits(bond))))}>Post bond</button>
          <button className="btn" disabled={!!c.busy} onClick={() => c.act('Withdrawing bond…', () => write(c.kp, 'withdraw_bond', arg.u64(VAULT_ID), arg.addr(c.pub), arg.i128(toUnits(bond))))}>Withdraw free bond</button>
          {status !== 'Active' && <button className="btn blue" disabled={!!c.busy || c.now < Number(m.activation_time)} onClick={() =>
            c.act('Activating…', () => write(c.kp, 'activate_merchant', arg.u64(VAULT_ID), arg.addr(c.pub)))}>Activate{c.now < Number(m.activation_time) ? ` in ${left(Number(m.activation_time), c.now)}` : ''}</button>}
        </div>
      </Card>}
      <Card title="Create order">
        <label className="f">Amount (TESTUSD)<input type="number" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label className="f">Expires in minutes<input type="number" value={expiry} onChange={e => setExpiry(e.target.value)} /></label>
        <button className="btn blue full" disabled={!!c.busy || status !== 'Active'} onClick={async () => {
          const r = await c.act('Creating order…', async () => write(c.kp, 'create_order', arg.u64(VAULT_ID), arg.addr(c.pub), arg.i128(toUnits(amount)), await sha32('order-' + Date.now()), arg.u64(nowS() + Number(expiry) * 60)));
          if (r?.ret != null) go('checkout/' + String(r.ret));
        }}>{status === 'Active' ? 'Create payment link' : 'Activate first to create orders'}</button>
      </Card>
      <Card title="Your orders" w="w12">{ordersErr ? <p className="mute">Orders could not be read. Refresh to retry, this does not mean you have none.</p> : !orders ? <p className="mute">Reading orders…</p> : mine.length ? <div className="scroll"><table><thead><tr><th>Order</th><th>Amount</th><th>Expires</th><th>Status</th><th /></tr></thead>
        <tbody>{mine.map(o => <tr key={o.id}><td data-label="Order">#{o.id}</td><td data-label="Amount">{money(o.value.amount)}</td><td data-label="Expires">{fullDate(Number(o.value.expiry))} ({left(Number(o.value.expiry), c.now)})</td>
          <td data-label="Status">{Number(o.value.payment_id) ? 'Paid' : 'Unpaid'}</td>
          <td data-label="Link"><button className="chip" onClick={() => { navigator.clipboard?.writeText(location.origin + location.pathname + '#checkout/' + o.id); c.notify('Payment link copied', 'info'); }}>Copy link</button></td></tr>)}</tbody></table></div>
        : <p className="mute">No orders yet.</p>}</Card>
    </div></main>;
}

function Vault(c: any) {
  const { data, err } = useLive(async () => {
    const [vault, cover, shares, queued, claimable] = await Promise.all([
      read<any>('get_vault', arg.u64(VAULT_ID)), read<bigint>('available_cover', arg.u64(VAULT_ID)),
      read<bigint>('shares_balance', arg.u64(VAULT_ID), arg.addr(c.pub)), read<bigint>('queued_balance', arg.u64(VAULT_ID), arg.addr(c.pub)),
      read<bigint>('claimable_balance', arg.addr(c.pub))]);
    return { vault, cover, shares, queued, claimable };
  }, [c.tick]);
  const [amount, setAmount] = useState('100'); const [sharesIn, setSharesIn] = useState('');
  return <main><div className="head"><h2>Harbor Vault</h2><span className="chip">Manager {short(ACCOUNTS.manager)}</span></div>
    <div className="grid">
      <Card title="Cover vault" w="w8">
        <div className="big">{data ? fmt(data.cover) : '…'} <small>TESTUSD available for cover</small></div>
        <Line a="Vault total" b={data ? money(data.vault.total_assets) : '…'} /><Line a="Reserved" b={data ? money(data.vault.reserved) : '…'} />
        <Line a="Total shares (1,000,000 per TESTUSD deposited)" b={data ? fmt(data.vault.total_shares) : '…'} /><Line a="Queued shares" b={data ? fmt(data.vault.queued_shares) : '…'} />
        {err && <p className="mute">{err}</p>}
      </Card>
      <Card title="Your position">
        <Line a="Your shares (1,000,000 per TESTUSD deposited)" b={data ? fmt(data.shares) : '…'} /><Line a="Queued to exit" b={data ? fmt(data.queued) : '…'} />
        <Line a="Claimable" b={data ? money(data.claimable) : '…'} />
        {data && data.claimable > 0n && <button className="btn blue full" disabled={!!c.busy} onClick={() => c.act('Claiming…', () => write(c.kp, 'claim', arg.addr(c.pub)))}>Claim {money(data.claimable)}</button>}
        {data && data.queued > 0n && <button className="btn full" disabled={!!c.busy} onClick={() => c.act('Claiming exit…', () => write(c.kp, 'claim_exit', arg.u64(VAULT_ID), arg.addr(c.pub)))}>Claim exit</button>}
      </Card>
      <Card title="Deposit">
        <label className="f">Amount (TESTUSD)<input type="number" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <button className="btn blue full" disabled={!!c.busy} onClick={() => c.act('Depositing…', () => write(c.kp, 'deposit', arg.u64(VAULT_ID), arg.addr(c.pub), arg.i128(toUnits(amount))))}>Deposit, earn from fees</button>
        <p className="mute" style={{ marginTop: 12 }}>Deposits back buyer refunds. They can be lost when claims are paid.</p>
      </Card>
      <Card title="Withdraw">
        <label className="f">Shares (1,000,000 per TESTUSD deposited)<input type="number" value={sharesIn} onChange={e => setSharesIn(e.target.value)} placeholder={data ? fmt(data.shares) : ''} /></label>
        {data && data.shares > 0n && <button className="chip" style={{ marginBottom: 10 }} onClick={() => setSharesIn(exactUnits(data.shares))}>Use exact share balance</button>}
        <div className="row" style={{ justifyContent: 'flex-start' }}>
          <button className="btn blue" disabled={!!c.busy} onClick={() => c.act('Withdrawing…', () => write(c.kp, 'withdraw', arg.u64(VAULT_ID), arg.addr(c.pub), arg.i128(toUnits(sharesIn || '0'))))}>Withdraw free shares</button>
          <button className="btn" disabled={!!c.busy} onClick={() => c.act('Requesting exit…', () => write(c.kp, 'request_exit', arg.u64(VAULT_ID), arg.addr(c.pub), arg.i128(toUnits(sharesIn || '0'))))}>Queue exit</button>
        </div>
        <p className="mute" style={{ marginTop: 12 }}>Reserved cover cannot leave. Queued exits pay as reserves release.</p>
      </Card>
    </div></main>;
}

function Manager(c: any) {
  const [applicant, setApplicant] = useState(''); const [loadedApplicant, setLoadedApplicant] = useState('');
  const { data } = useLive(async () => {
    const payments = await scanPayments();
    const addrs = [...new Set([ACCOUNTS.seedMerchant, c.pub, ...(loadedApplicant ? [loadedApplicant] : []), ...payments.map(p => p.value.merchant)])];
    const merchants = await Promise.all(addrs.map(async a => { try { return { a, m: await read<any>('get_merchant', arg.u64(VAULT_ID), arg.addr(a)), rpcError: false }; } catch (e: any) { return { a, m: null, rpcError: !String(e.message || e).includes('#7') }; } }));
    const out: any = merchants.filter(x => x.m && statusName(x.m.status) !== 'None');
    out.incomplete = !!(payments as any).incomplete || merchants.some(x => x.rpcError);
    const loaded = merchants.find(x => x.a === loadedApplicant);
    if (loadedApplicant && loaded?.rpcError) out.applicantError = true;
    else if (loadedApplicant && !out.some((x: any) => x.a === loadedApplicant)) out.applicantMissing = true;
    return out;
  }, [c.tick, loadedApplicant]);
  const [limits, setLimits] = useState<Record<string, string>>({});
  return <main><div className="head"><h2>Vault manager</h2><span className="chip">{short(ACCOUNTS.manager)}</span></div>
    <div className="grid"><Card title="Load an applicant" w="w12">
      <label className="f">Applicant address<input value={applicant} onChange={e => setApplicant(e.target.value.trim())} placeholder="G… merchant address" /></label>
      <button className="btn blue" disabled={!S.StrKey.isValidEd25519PublicKey(applicant)} onClick={() => setLoadedApplicant(applicant)}>Load applicant</button>
      {applicant && !S.StrKey.isValidEd25519PublicKey(applicant) && <p className="mute" style={{ marginTop: 10 }}>That is not a valid Stellar address.</p>}
      {data?.applicantMissing && <p className="mute" style={{ marginTop: 10 }}>No merchant application found for that address in this vault.</p>}
      {data?.applicantError && <p className="warn" style={{ marginTop: 10 }}>That applicant could not be read. Refresh to retry, this does not mean no application exists.</p>}
      <p className="mute" style={{ marginTop: 10 }}>New applicants have no payments yet, so load them by address to review, approve or reject.</p>
    </Card><Card title="Merchants" w="w12">
      {data?.incomplete && <Incomplete />}
      {data ? data.length ? <div className="scroll"><table><thead><tr><th>Merchant</th><th>Status</th><th>Limit</th><th>Free bond</th><th>Losses</th><th>New limit</th><th /></tr></thead>
        <tbody>{data.map(({ a, m }: any) => { const limit = limits[a] ?? exactUnits(BigInt(m.requested_limit || m.limit || 0)); const setLimit = (v: string) => setLimits(prev => ({ ...prev, [a]: v })); return <tr key={a}><td data-label="Merchant">{short(a)}{a === c.pub ? ' (you)' : ''}</td><td data-label="Status"><span className="st">{statusName(m.status)}</span></td>
          <td data-label="Limit">{money(m.limit)}<br /><small className="mute">requested {money(m.requested_limit)}</small></td><td data-label="Free bond">{money(m.free_bond)}</td><td data-label="Losses">{money(m.cumulative_losses)}</td>
          <td data-label="New limit (TESTUSD)"><input style={{ width: 110 }} type="number" value={limit} onChange={e => setLimit(e.target.value)} /></td>
          <td data-label="Actions"><div className="row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
            {['Submitted', 'UnderReview'].includes(statusName(m.status)) && c.pub === ACCOUNTS.manager && <>
              <button className="chip" disabled={!!c.busy} onClick={() => c.act('Reviewing…', () => write(c.kp, 'review_application', arg.u64(VAULT_ID), arg.addr(c.pub), arg.addr(a)))}>Review</button>
              <button className="chip" disabled={!!c.busy} onClick={() => { if (toUnits(limit) <= 0n) { c.notify('Enter a limit above zero', 'err'); return; } if (!confirm(`Approve ${short(a)} with limit exactly ${exactUnits(toUnits(limit))} TESTUSD? Requested ${exactUnits(BigInt(m.requested_limit))} TESTUSD.`)) return; c.act('Approving…', () => write(c.kp, 'approve_merchant', arg.u64(VAULT_ID), arg.addr(c.pub), arg.addr(a), arg.i128(toUnits(limit)), arg.u32(TERMS.bondBps), arg.u32(TERMS.feeBps), arg.u64(TERMS.disputeWindow), arg.u64(TERMS.responseSecs), arg.u64(TERMS.rulingSecs), arg.addr(ACCOUNTS.arbiter), arg.addr(ACCOUNTS.backup))); }}>Approve</button>
              <button className="chip" disabled={!!c.busy} onClick={async () => { if (!confirm('Reject this merchant application?')) return; c.act('Rejecting…', async () => write(c.kp, 'reject_merchant', arg.u64(VAULT_ID), arg.addr(c.pub), arg.addr(a), await sha32('rejected-' + a))); }}>Reject</button></>}
            {c.pub === ACCOUNTS.manager && <>{statusName(m.status) === 'Active'
              ? <button className="chip" disabled={!!c.busy} onClick={() => { if (!confirm(`Suspend merchant ${short(a)} now? New payments for this merchant stop at once.`)) return; c.act('Suspending…', () => write(c.kp, 'suspend_merchant', arg.u64(VAULT_ID), arg.addr(c.pub), arg.addr(a))); }}>Suspend</button>
              : <button className="chip" disabled={!!c.busy} onClick={() => { if (!confirm(`Resume merchant ${short(a)}?`)) return; c.act('Resuming…', () => write(c.kp, 'resume_merchant', arg.u64(VAULT_ID), arg.addr(c.pub), arg.addr(a))); }}>Resume</button>}
            <button className="chip" disabled={!!c.busy} onClick={() => { if (toUnits(limit) <= 0n) { c.notify('Enter a limit above zero', 'err'); return; } if (!confirm(`Set limit for ${short(a)} to exactly ${exactUnits(toUnits(limit))} TESTUSD? Raises wait through the approval delay, lowers apply at once.`)) return; c.act('Setting limit…', () => write(c.kp, 'set_limit', arg.u64(VAULT_ID), arg.addr(c.pub), arg.addr(a), arg.i128(toUnits(limit)))); }}>Set limit</button>
            <button className="chip" disabled={!!c.busy} onClick={() => c.act('Applying pending limit…', () => write(c.kp, 'apply_pending_limit', arg.u64(VAULT_ID), arg.addr(a)))}>Apply pending</button></>}
          </div></td></tr>; })}</tbody></table></div> : <p className="mute">No merchants yet.</p> : <p className="mute">Reading merchants from chain…</p>}
      <p className="mute" style={{ marginTop: 14 }}>Limit raises wait through the approval delay. Lowering and suspending are immediate. Manager actions sign only with a locally imported manager testnet key, imported on the Account screen. No operator secret ships in this app.</p>
    </Card></div></main>;
}

function Arbiter(c: any) {
  const { data } = useLive(() => scanPayments(), [c.tick]);
  const open = data?.filter(p => ['Disputed', 'Answered'].includes(statusName(p.value.status))) || [];
  return <main><div className="head"><h2>Arbiter</h2><span className="chip">{short(ACCOUNTS.arbiter)} · backup {short(ACCOUNTS.backup)}</span></div>
    <div className="grid"><Card title="Cases waiting" w="w12">
      {(data as any)?.incomplete && <Incomplete />}
      {data ? open.length ? <div className="scroll"><table><thead><tr><th>Payment</th><th>Amount</th><th>Status</th><th>Deadline</th><th /></tr></thead>
        <tbody>{open.map(p => <tr key={p.id} className="tr" onClick={() => go('purchase/' + p.id)}><td data-label="Payment">#{p.id}</td><td data-label="Amount">{money(p.value.amount)}</td>
          <td data-label="Status"><span className="st">{statusName(p.value.status)}</span></td>
          <td data-label="Deadline">{fullDate(Number(statusName(p.value.status) === 'Disputed' ? p.value.response_deadline : p.value.ruling_deadline))} ({left(Number(statusName(p.value.status) === 'Disputed' ? p.value.response_deadline : p.value.ruling_deadline), c.now)})</td><td data-label="">{'Open case ›'}</td></tr>)}</tbody></table></div>
        : <p className="mute">No open disputes. Pay for something and dispute it to see a case here.</p> : <p className="mute">Reading cases from chain…</p>}
    </Card></div></main>;
}

function Admin(c: any) {
  const { data } = useLive(async () => {
    const [paused, admin, token] = await Promise.all([read<boolean>('is_paused'), read<string>('get_admin'), read<string>('get_token')]);
    return { paused, admin, token };
  }, [c.tick]);
  return <main><div className="head"><h2>Admin</h2><span className="st">{data ? data.paused ? 'Paused' : 'Running' : '…'}</span></div>
    <div className="grid">
      <Card title="Contract" w="w8">
        <Line a="Contract" b={short(CONTRACT_ID)} /><Line a="Token" b={data ? short(data.token) : '…'} /><Line a="Admin" b={data ? short(data.admin) : '…'} />
        <Line a="New payments" b={data ? data.paused ? 'Paused' : 'Running' : '…'} />
        <p className="mute" style={{ marginTop: 12 }}>Pause blocks new payments only. Disputes, refunds, claims and withdrawals keep working.</p>
        {data && c.pub === data.admin
          ? <button className="btn blue full" disabled={!!c.busy} onClick={() => c.act(data.paused ? 'Resuming payments…' : 'Pausing payments…', () =>
            write(c.kp, 'set_paused', arg.bool(!data.paused)))}>{data.paused ? 'Resume payments' : 'Pause payments'}</button>
          : <p className="mute">Only the contract admin can pause, signing with a locally imported testnet key. No admin secret ships in this app.</p>}
      </Card>
      <Card title="Proof">
        <p><a className="chip" href={explorerContract} target="_blank" rel="noreferrer">Contract on explorer</a></p>
        <p style={{ marginTop: 12 }}><a className="chip" href="https://github.com/thisishaidee/rivelle/blob/main/docs/deployments.md" target="_blank" rel="noreferrer">Deployments and proof</a></p>
        <p className="mute" style={{ marginTop: 14 }}>Stellar testnet. TESTUSD is the test token for this deployment, not Circle USDC.</p>
      </Card>
    </div></main>;
}

function Account(c: any) {
  const [secret, setSecret] = useState('');
  const { data: claimable } = useLive(() => read<bigint>('claimable_balance', arg.addr(c.pub)), [c.tick]);
  const { data: faucet } = useLive(async () => ({ pool: await read<bigint>('faucet_pool'), claimed: await read<boolean>('faucet_claimed', arg.addr(c.pub)) }), [c.tick]);
  return <main><div className="head"><h2>Account</h2><span className="chip">Stellar testnet</span></div>
    <div className="grid">
      <Card title="Your testnet account" w="w8">
        <div className="big">{c.bal ? fmtNum(c.bal.usd) : '…'} <small>TESTUSD</small></div>
        <Line a="Address" b={short(c.pub)} /><Line a="XLM for fees" b={c.bal ? fmtNum(c.bal.xlm) + ' XLM' : '…'} />
        <Line a="Claimable" b={claimable != null ? money(claimable) : '…'} />
        <Line a="Faucet pool left" b={faucet ? money(faucet.pool) : '…'} />
        <Line a="Faucet claimed by you" b={faucet ? faucet.claimed ? 'Yes' : 'No' : '…'} />
        <div className="row" style={{ justifyContent: 'flex-start', marginTop: 16 }}>
          <button className="btn blue" disabled={!!c.busy || faucet?.claimed || (faucet != null && faucet.pool < 10000000000n)} onClick={() => c.act('Claiming faucet grant…', async () => { const before = c.bal ? toUnits(c.bal.usd) : 0n; const after = await provision(c.kp, () => {}); if (toUnits(after.usd) <= before) throw new Error('Faucet grant did not land. It may already be claimed or the pool may be empty.'); })}>{faucet?.claimed ? 'Faucet already claimed' : faucet != null && faucet.pool < 10000000000n ? 'Faucet pool empty' : 'Claim faucet grant'}</button>
          {claimable != null && claimable > 0n && <button className="btn" disabled={!!c.busy} onClick={() => c.act('Claiming…', () => write(c.kp, 'claim', arg.addr(c.pub)))}>Claim {money(claimable)}</button>}
          <button className="chip" onClick={() => { navigator.clipboard?.writeText(c.pub); c.notify('Address copied', 'info'); }}>Copy address</button>
        </div>
      </Card>
      <Card title="Key">
        <p className="mute">Testnet only. Your secret is stored in this browser local storage and never sent anywhere, but any script on this page could read it, so it must never hold real value. Never import a real account or a mainnet secret. Role actions, manager, arbiter and admin, work only after you locally import that role testnet key here.</p>
        <label className="f" style={{ marginTop: 16 }}>Import testnet secret<input type="password" autoComplete="off" value={secret} onChange={e => setSecret(e.target.value)} placeholder="S…" /></label>
        <p className="mute" style={{ marginTop: 10 }}>Importing replaces your current account {short(c.pub)} in this browser. Copy that address first. There is no export here, so keep its secret safe elsewhere before you replace it.</p>
        <button className="btn full" disabled={!secret.trim()} onClick={() => {
          if (!confirm(`Import this key and replace current account ${c.pub}? Copy the current address first. This browser will switch accounts.`)) return;
          try { c.setKp(importSecret(secret)); setSecret(''); c.notify('Testnet key imported, account switched', 'info'); } catch { c.notify('That secret is not valid', 'err'); }
        }}>Import testnet key</button>
      </Card>
    </div></main>;
}
