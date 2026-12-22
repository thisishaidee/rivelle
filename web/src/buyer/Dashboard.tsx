import { useEffect, useState } from 'react';
import { PROOF_ALL, explorerTx, formatUnits, readAvailableCover, readIsPaused, readVault } from '../api/client';
import { purchases, months, entries } from '../data/buyer';
import { Card, Line, Ring, CountUp, go, timeLeft } from './ui';
function Spending() {
  const [m, setM] = useState(5); const [dir, setDir] = useState<-1|1>(-1);
  const totals = entries.map(es => es.reduce((t, e) => t + (e[2] * dir > 0 ? Math.abs(e[2]) : 0), 0));
  const top = Math.max(...totals);
  return <Card title={dir < 0 ? 'Spending' : 'Money in'} w="w8">
    <div className="big"><CountUp to={totals[m]} /><small>USDC in {months[m]}</small></div>
    <div className="bars">{totals.map((v, i) => <div key={i} role="button" tabIndex={0} aria-pressed={i === m} className={i === m ? 'on' : ''} onClick={() => setM(i)} onKeyDown={e => e.key === 'Enter' && setM(i)}>
      <b>{v}</b><i style={{ height: (v / top) * 100, ['--c' as string]: 'var(--blue)' }} /><span>{months[i].slice(0, 3)}</span></div>)}</div>
    <div className="row" style={{ justifyContent: 'start', marginTop: 12 }}>{([-1, 1] as const).map(d => <button key={d} className={`chip${d === dir ? ' on2' : ''}`} onClick={() => setDir(d)}>{d < 0 ? 'Money out' : 'Money in'}</button>)}</div>
    <div className="scroll"><table><tbody>{entries[m].filter(e => e[2] * dir > 0).map(e => <tr key={e[1]}><td>{e[0]} {months[m].slice(0, 3)}</td><td>{e[1]}</td><td style={{ textAlign: 'right' }}>{Math.abs(e[2])} USDC</td></tr>)}</tbody></table></div>
  </Card>;
}

function CoverVault() {
  const [v, setV] = useState<{ total: string; free: string; reserved: string; paused: boolean } | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { let live = true; Promise.all([readVault(), readAvailableCover(), readIsPaused()]).then(([vault, free, paused]) => live && setV({ total: formatUnits(vault.total_assets), free: formatUnits(free), reserved: formatUnits(vault.reserved), paused })).catch(() => live && setErr(true)); return () => { live = false; }; }, []);
  return <Card title="Cover vault"><div className="big">{v ? v.free : '…'} <small>USDC available for cover</small></div>
    {err ? <p className="mute">Could not load vault right now.</p> : v ? <><Line a="Vault total" b={`${v.total} USDC`} /><Line a="Reserved" b={`${v.reserved} USDC`} /><Line a="New payments" b={v.paused ? 'Paused' : 'Running'} /></> : <p className="mute">Loading vault…</p>}
    <p style={{ marginTop: 16 }}><a className="chip" href={explorerTx(PROOF_ALL[20].hash)} target="_blank" rel="noreferrer">View payment transaction</a></p></Card>;
}
export default function Dashboard() {
  const [f, setF] = useState('All');
  const rows = purchases.filter(p => f === 'All' || p.state === f);
  return <><div className="head"><h2>My purchases</h2></div><div className="grid">
    <Spending /><CoverVault />
    <section className="card grad"><h3>Protected right now</h3><div className="big">45.00</div><p>Ankara tote bag. {timeLeft('2026-12-29T14:00:00')} to dispute.</p><button className="btn" style={{ color: 'var(--ink)', marginTop: 16 }} onClick={() => go('purchase')}>View purchase</button></section>
    <Card title="Where your money is"><div className="rings"><Ring pct={62} color="blue" value="212" label="Balance" /><Ring pct={13} color="green" value="45" label="Protected" /><Ring pct={23} color="pink" value="80" label="In dispute" /></div></Card>
    <Card title="Your purchases"><div className="split2">{['blue','pink','green'].map(c => <i key={c} style={{ flex: 1, background: `var(--${c})` }} />)}</div>
      <div className="legend">{[['blue','Protected'],['pink','In dispute'],['green','Completed']].map(([c, l]) => <span key={l}><i style={{ background: `var(--${c})` }} />{l} 1</span>)}</div></Card>
    <Card title="Needs attention"><p>Desk lamp: waiting for the merchant to answer by 24 Dec, 14:00.</p><button className="btn blue full" onClick={() => go('case')}>Follow case</button></Card>
    <Card title="Purchases" w="w12"><div className="row" style={{ justifyContent: 'start' }}>{['All','Protected','Waiting for merchant','Completed','Refunded'].map(x => <button key={x} className={`chip${x === f ? ' on2' : ''}`} onClick={() => setF(x)}>{x}</button>)}</div>
      {rows.length ? <div className="scroll"><table><thead><tr>{['Item','Merchant','USDC','Date','State','Time left'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(p => <tr key={p.item} className="tr" tabIndex={0} onClick={() => go('purchase')} onKeyDown={e => e.key === 'Enter' && go('purchase')}>{Object.values(p).map((v, i) => <td key={i}>{v}</td>)}</tr>)}</tbody></table></div> : <p className="mute">Nothing here yet.</p>}</Card>
  </div></>;
}
