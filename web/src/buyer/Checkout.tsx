import { useEffect, useState } from 'react';
import { Card, Line, Timeline, TxLink, go, timeLeft } from './ui';
import { formatUnits, readAvailableCover, readIsPaused } from '../api/client';
export default function Checkout() {
  const [step, setStep] = useState(0); const [from, setFrom] = useState('Stellar balance'); const [cover, setCover] = useState<string | null>(null);
  useEffect(() => { let live = true; Promise.all([readAvailableCover(), readIsPaused()]).then(([free, paused]) => live && setCover(paused ? 'Paused' : `${formatUnits(free)} USDC available`)).catch(() => live && setCover('Could not check right now')); return () => { live = false; }; }, []);
  const steps = from === 'Stellar balance' ? ['Signed with your passkey','Payment sent','Paid'] : ['Sent from your wallet','Waiting for Circle','Arrived in your account','Paid'];
  useEffect(() => { if (!step || step > steps.length) return; const t = setTimeout(() => setStep(step + 1), 1100); return () => clearTimeout(t); }, [step, steps.length]);
  const where = step < steps.length ? (from === 'Stellar balance' ? 'Still in your account until the payment confirms.' : ['In your wallet until the transfer confirms.','On its way through Circle.','In your account on Stellar.'][step - 1]) : 'Confirming the payment to the merchant.';
  return <><div className="head"><h2>{!step ? 'Checkout' : step <= steps.length ? 'Paying' : 'Paid'}</h2></div>
    <div className="pay"><Card title="Your protection" w="w12"><Timeline steps={['Review','Pay','7 day window','Released']} at={!step ? 0 : step > steps.length ? 2 : 1} /></Card>
    {!step ? <><Card title="Adire & Co, order RC-1042"><div className="big">45.00 <small>USDC</small></div><p>Ankara tote bag</p><Line a="Order expires" b="24 Dec 2026, 18:00" /><Line a="Dispute window" b="7 days after payment" /><Line a="Arbiter" b="Arbiter A" /><Line a="Backup arbiter" b="Arbiter B" /><Line a="Deposit if you dispute" b="2.25 USDC" /><Line a="Cover" b={cover ?? 'Checking…'} /></Card>
      <Card title="Pay with"><div className="row">{['Stellar balance','Another chain'].map(x => <button key={x} className={`btn${x === from ? ' on2' : ''}`} onClick={() => setFrom(x)}>{x}</button>)}</div><p style={{ marginTop: 16 }}>If goods don’t arrive, dispute within 7 days. You get your deposit back if you win. The terms are fixed when you pay.</p><button className="btn blue full" onClick={() => setStep(1)}>Pay 45.00 USDC to Adire & Co</button></Card></>
    : step <= steps.length ? <><Card title="Payment progress">{steps.map((x, i) => <Line key={x} a={x} b={i < step - 1 ? <>Done <TxLink /></> : i === step - 1 ? 'In progress' : 'Not yet'} />)}</Card><Card title="Where your money is"><p>{where}</p></Card></>
    : <><Card title="Receipt"><div className="big">45.00 <small>USDC paid</small></div><Line a="Merchant" b="Adire & Co" /><Line a="Order" b="RC-1042, Ankara tote bag" /><Line a="Protected until" b={`29 Dec 2026, 14:00 (${timeLeft('2026-12-29T14:00:00')})`} /><Line a="Dispute deposit" b="2.25 USDC" /><p><TxLink /></p></Card>
      <section className="card grad"><h3>You’re protected</h3><p>Find this purchase any time under My purchases, signed in with the same passkey.</p><button className="btn full" style={{ color: 'var(--ink)' }} onClick={() => go('purchases')}>Go to My purchases</button></section></>}
    </div></>;
}
