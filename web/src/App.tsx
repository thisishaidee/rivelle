import { useEffect, useState } from 'react';
import { start } from './screens';
import Dashboard from './buyer/Dashboard';
import Checkout from './buyer/Checkout';
import { Detail, Dispute } from './buyer/Purchase';
import { go } from './buyer/ui';
declare global { interface Window { role: string } }
const buyer: Record<string, () => JSX.Element> = { purchases: Dashboard, purchase: Detail, dispute: Dispute, checkout: Checkout };
export default function App() {
  const [route, setRoute] = useState('');
  useEffect(() => {
    start(); const sync = () => setRoute(location.hash.slice(1));
    addEventListener('hashchange', sync); sync(); return () => removeEventListener('hashchange', sync);
  }, []);
  const Screen = buyer[route] && (route === 'checkout' || window.role === 'Buyer') ? buyer[route] : null;
  return (<>
    <div className="app" id="app" hidden={!!Screen} />
    {Screen && <div className="app enter" key={route}>
      <nav><button className="logo" onClick={() => go('home')}><span className="mark"><i /><i /><i /><i /></span>Rivelle</button>
        {[['purchases','Dashboard'],['account','Account']].map(([h, l]) => <button key={h} className={`tab${h === route ? ' on' : ''}`} onClick={() => go(h)}>{l}</button>)}</nav>
      <main><Screen /></main></div>}
    <div id="toast" role="status" /><div id="modal" role="dialog" aria-modal="true" hidden />
  </>);
}
