import { useEffect, useState, type ReactNode } from 'react';
export const go = (h: string) => { location.hash = h; };
import { PROOF, explorerTx } from '../api/client';
export const TxLink = ({ hash = PROOF.payment }: { hash?: string }) => <a className="chip" href={explorerTx(hash)} target="_blank" rel="noreferrer">View transaction</a>;
export function timeLeft(until: string) { const ms = new Date(until).getTime() - Date.now(); if (ms <= 0) return 'window closed'; const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24; return d ? `${d} days ${h} hours left` : `${h} hours left`; }
export const Card = ({ title, children, w = '' }: { title: string; children: ReactNode; w?: string }) =>
  <section className={`card ${w}`}><h3>{title}</h3>{children}</section>;
export const Line = ({ a, b }: { a: string; b: ReactNode }) => <div className="line"><span className="mute">{a}</span><b>{b}</b></div>;
export const Timeline = ({ steps, at }: { steps: string[]; at: number }) =>
  <ol className="tl">{steps.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}>{s}</li>)}</ol>;
export const Ring = ({ pct, color, value, label }: { pct: number; color: string; value: string; label: string }) =>
  <div className="ring"><svg viewBox="0 0 36 36"><circle r="15.9" cx="18" cy="18" /><circle className="v" r="15.9" cx="18" cy="18" style={{ stroke: `var(--${color})`, strokeDasharray: `${pct} 100` }} /></svg><b>{value}</b><span>{label}</span></div>;
export function CountUp({ to }: { to: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) { setV(to); return; }
    let id = 0; const s = performance.now();
    const f = (now: number) => { const k = Math.min(1, (now - s) / 700); setV(Math.round(to * k)); if (k < 1) id = requestAnimationFrame(f); };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [to]);
  return <>{v.toLocaleString('en-US')} </>;
}
/** Signing flow. Replace the timeout with the real passkey and transaction calls. */
export function Sign({ label, amount, to, onClose, onDone }: { label: string; amount: string; to: string; onClose: () => void; onDone?: () => void }) {
  const [s, setS] = useState<'review'|'waiting'|'confirmed'|'failed'>('review');
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  useEffect(() => { if (s !== 'waiting') return; const t = setTimeout(() => { setS('confirmed'); if (onDone) setTimeout(onDone, 1200); }, 1400); return () => clearTimeout(t); }, [s]);
  return <div id="modal" role="dialog" aria-modal="true" onClick={e => e.target === e.currentTarget && onClose()}><div className="box">
    {s === 'review' && <><h3>{label}</h3><div className="big">{amount} <small>USDC</small></div><Line a="To" b={to} />
</>}
    {s === 'waiting' && <><h3>Waiting for confirmation</h3><div className="spin" /></>}
    {s === 'confirmed' && <><div className="tick">✓</div><h3>Confirmed</h3><p>{amount} USDC, {to}</p><TxLink /></>}
    {s === 'failed' && <><h3>Failed</h3><p>The transaction did not go through. Your money has not moved.</p></>}
    <div className="row" style={{ marginTop: 20 }}><button className="btn" onClick={onClose}>Close</button>
      {(s === 'review' || s === 'failed') && <button className="btn blue" onClick={() => setS(s === 'review' ? 'waiting' : 'review')}>{s === 'review' ? 'Sign with passkey' : 'Try again'}</button>}</div>
  </div></div>;
}
