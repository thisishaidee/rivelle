import { useEffect, useState } from 'react';
import { PROOF, fetchTxStatus, formatUnits, readPayment, shortAddress, type Payment } from '../api/client';
import { Card, Line, Timeline, Sign, TxLink, go, timeLeft } from './ui';
export function Detail() {
  const [proof, setProof] = useState<'loading' | 'confirmed' | 'failed' | 'error'>('loading');
  const [pay, setPay] = useState<Payment | null>(null); const [payErr, setPayErr] = useState(false);
  useEffect(() => { let live = true; fetchTxStatus(PROOF.payment).then(s => live && setProof(s)).catch(() => live && setProof('error')); readPayment(1).then(p => live && setPay(p)).catch(() => live && setPayErr(true)); return () => { live = false; }; }, []);
  return <><div className="head"><h2>Ankara tote bag</h2></div><div className="grid">
    <Card title="Protection timeline" w="w12"><Timeline steps={['Paid 22 Dec','Protected','Window closes 29 Dec','Completed']} at={1} /></Card>
    <Card title="Purchase" w="w8"><Line a="State" b="Protected" /><Line a="Paid" b="45.00 USDC to Adire & Co" /><Line a="Time left" b={`${timeLeft('2026-12-29T14:00:00')}, until 29 Dec 2026, 14:00`} /><Line a="Arbiters" b="Arbiter A, backup Arbiter B" /><Line a="Dispute deposit" b="2.25 USDC" />
    {payErr ? <p className="mute" style={{ marginTop: 16 }}>Could not load contract payment right now.</p> : pay ? <><Line a="Contract payment" b={`${formatUnits(pay.amount)} USDC, ${pay.status[0]}`} /><Line a="Fee paid" b={`${formatUnits(pay.fee_paid)} USDC`} /><Line a="Merchant" b={shortAddress(pay.merchant)} /></> : <p className="mute" style={{ marginTop: 16 }}>Loading contract payment…</p>}</Card>
    <Card title="History"><p>22 Dec, 14:00: paid</p><p className="mute">{proof === 'loading' ? 'Checking transaction…' : proof === 'confirmed' ? 'Confirmed on Stellar' : proof === 'failed' ? 'Transaction failed' : 'Could not check right now'}</p><p style={{ marginTop: 12 }}><TxLink /></p><button className="btn blue full" onClick={() => go('dispute')}>Open a dispute</button></Card>
  </div></>;
}
export function Dispute() {
  const [amt, setAmt] = useState(45); const [what, setWhat] = useState(''); const [open, setOpen] = useState(false); const [err, setErr] = useState('');
  const submit = () => { if (amt > 0 && amt <= 45 && what.trim()) { setErr(''); setOpen(true); } else setErr('Add what happened and an amount up to 45'); };
  return <><div className="head"><h2>Open dispute</h2></div><div className="grid">
    <Card title="What happens next" w="w12"><Timeline steps={['You submit','Merchant answers (3 days)','Arbiter rules','Outcome']} at={0} /></Card>
    <Card title="Your claim" w="w8"><label className="f">Reason<select>{['Goods never arrived','Not as described','Damaged'].map(o => <option key={o}>{o}</option>)}</select></label>
      <label className="f">Amount claimed (USDC, up to 45)<span className="num"><button onClick={() => setAmt(Math.max(0, amt - 1))} aria-label="Decrease">−</button><input type="number" value={amt} onChange={e => setAmt(+e.target.value)} /><button onClick={() => setAmt(Math.min(45, amt + 1))} aria-label="Increase">+</button></span></label>
      <label className="f">What happened<input value={what} onChange={e => setWhat(e.target.value)} /></label><label className="f">Evidence<input type="file" multiple /></label>
      {err && <p className="warn">{err}</p>}<button className="btn blue full" onClick={submit}>Review and submit</button></Card>
    <Card title="Before you submit"><p>Deposit: 2.25 USDC. Returned if you win, lost if you lose, half returned on a partial refund.</p><p>The merchant has 3 days to answer. If they don’t, you win.</p></Card>
  </div>{open && <Sign label="Dispute deposit" amount="2.25" to="held by the Rivelle contract" onClose={() => setOpen(false)} onDone={() => go('case')} />}</>;
}
