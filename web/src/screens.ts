// @ts-nocheck
/* Screen templates ported from the prototype. Not yet typed or split into components. */
export function start(){
if(window.__rivelle)return;window.__rivelle=true;

const $=s=>document.querySelector(s);
let state='healthy',sel=1;
function say(t){const e=$('#toast');e.textContent=t;e.style.display='block';clearTimeout(e.t);e.t=setTimeout(()=>e.style.display='none',2200)}
const soon=(n,l,c='btn')=>`<button class="${c}" onclick="open_(${n})">${l}</button>`;
const logo='<span class="mark"><i></i><i></i><i></i><i></i></span>';
function home(){return `<nav><span class="logo">${logo}Rivelle</span>${[['how','How it works'],['who','Who it’s for'],['faq','Questions']].map(l=>`<button class="tab" onclick="go('${l[0]}')">${l[1]}</button>`).join('')}<span style="margin-right:auto"></span>${btn('Sign in',"signIn('Buyer')",'tab')}${soon(2,'Create account')}</nav>
<section class="hero">
<div class="float note" style="left:4%;top:50px;transform:rotate(-5deg)">Goods never arrived? Open a dispute before the window closes.</div>
<div class="float" style="right:3%;top:40px;transform:rotate(6deg)"><b>Your purchase</b><div>Protected<br><span class="mute">6 days 4 hours left to dispute</span><p class="bar" style="margin:8px 0 0;width:70%"></p></div></div>
<div class="t3" style="left:19%;top:175px;rotate:-8deg"><i>✓</i></div><div class="t3" style="right:19%;top:150px;rotate:9deg"><i style="background:var(--green)">$</i></div>
<div class="icon">${logo}</div>
<h1>Merchants get paid now.<span>Buyers can still get money back.</span></h1>
<p>A stablecoin checkout that sets aside separate money to cover each purchase.</p>
<div class="row">${btn('Sign in as merchant',"signIn('Merchant')",'btn blue')}${btn('Sign in as depositor',"signIn('Depositor')",'btn')}${btn('Sign in as arbiter',"signIn('Arbiter')",'btn')}</div>
<small>Buying something? Open the payment link your merchant sent you.</small>
<div class="row" style="margin-top:14px"><button class="chip" style="text-decoration:underline" onclick="location.hash='checkout'">Open checkout</button><button class="chip" style="text-decoration:underline" onclick="location.hash='merchant'">Preview the merchant overview</button></div>
<div class="float" style="left:3%;bottom:-6px;transform:rotate(4deg)"><b>Cover for 100 USDC</b><div>Merchant bond, 20 USDC<p class="bar" style="width:20%;--c:var(--pink)"></p><br>Cover vault, 80 USDC<p class="bar" style="width:80%;--c:var(--green)"></p></div></div>
<div class="float" style="right:4%;bottom:-6px;transform:rotate(-4deg)"><b>If you dispute</b><div>The merchant answers, then an arbiter decides. A backup arbiter steps in if needed.</div></div>
</section>
<section class="sec" id="how"><h2>How a purchase stays protected<span>The merchant is paid at once. The cover waits.</span></h2><div class="three">
${[['1. Order','The merchant creates an order and sends you the link. You see the price, the dispute window and both arbiters before paying.'],['2. Pay','The merchant receives the price less a fee. In the same transaction, enough to refund you in full is set aside.'],['3. Window','If it closes quietly, the cover is released. If you dispute and win, your refund is paid from the cover.']].map(s=>`<div class="float tile"><b>${s[0]}</b><div>${s[1]}</div></div>`).join('')}</div></section>
<section class="sec" id="who"><h2>One checkout<span>for everyone behind the purchase</span></h2><div class="two">
${[['Buyers','Pay with USDC on Stellar or from another chain, and dispute if goods never arrive.','Start from your merchant’s payment link'],['Merchants','Post a bond, create orders and get paid without waiting for the window to close.',btn('Sign in as merchant',"signIn('Merchant')",'btn')],['Vault managers','Run a cover vault and decide which merchants it backs, and on what terms.',btn('Sign in as manager',"signIn('Vault manager')",'btn')],['Depositors','Fund a vault and earn from fees. Deposits can be lost when claims are paid.',btn('Sign in as depositor',"signIn('Depositor')",'btn')]].map(w=>`<div class="role"><h3>${w[0]}</h3><p>${w[1]}</p><p class="mute">${w[2]}</p></div>`).join('')}</div></section>
<section class="sec split" id="faq"><h2>Questions<span>answered plainly</span></h2><div>
${[['Why is this needed?','Stablecoin transfers are final. Without separate cover, a buyer has nothing to fall back on.'],['What does a dispute cost?','A deposit of 5% of the price, at least 1 USDC and at most 25 USDC. It is returned if you win.'],['What if the merchant doesn’t answer?','You win the dispute.'],['What if no arbiter rules in time?','The claim lapses and both deposits are returned.'],['Can the terms change after I pay?','No. The terms of a purchase are fixed when it is paid.']].map(q=>`<details><summary>${q[0]}</summary><p>${q[1]}</p></details>`).join('')}</div></section>
<section class="cta"><h2>Get paid at once, with buyers covered</h2><p>Set up your shop, apply to a vault and post your bond.</p>${btn('Create merchant account',"signIn('Merchant')",'btn')}</section>
<footer><div><span class="logo">${logo}Rivelle</span><p class="mute">Stablecoin checkout with money set aside for refunds.</p></div>
<div><b>Product</b><button onclick="go('how')">How it works</button><button onclick="go('faq')">Questions</button></div>
<div><b>Sign in</b>${btn('Merchants',"signIn('Merchant')",'')}${btn('Depositors',"signIn('Depositor')",'')}${btn('Arbiters',"signIn('Arbiter')",'')}</div>
<div class="mute end">© 2026 Rivelle. <button onclick="signIn('Admin')">Administrator</button> Cover depends on vault funds and merchant bonds. <a href="https://stellar.expert/explorer/testnet/contract/CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG" target="_blank" rel="noreferrer">View contract</a></div></footer>`}
function go(id){document.getElementById(id).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}
const stat=(t,v,u,p,c)=>`<section class="card"><h3>${t}<span class="dots">···</span></h3><div class="big">${v} <small>${u}</small></div><p class="bar" style="--c:${c};width:${p}%"></p></section>`;
const funnel=[['Created',96],['Paid',81],['Not disputed',77],['Completed',54]];
const dots=a=>`<div class="dot">${a.map(n=>`<div${n===Math.max(...a)?' class="pk"':''}>${'<i></i>'.repeat(n)}</div>`).join('')}</div>`;
function dash(){
const low=state==='low',sus=state==='suspended',free=low?30:1260,res=2000-free,cover=res*4,room=10000-cover-120,max=sus?0:Math.min(free/.2,room/.8),n=v=>v.toLocaleString('en-US');
const [name,count]=funnel[sel],prev=funnel[sel-1]?.[1]??count,conv=Math.round(count/prev*100);
const sales=[420,510,480,700,640,900,820,1100,980,1240,760,890,610,930],path=sales.map((v,i)=>`H${i*20}V${110-v/12}`).join('');
return `${nav()}<main><div class="head"><h2>Overview <button class="chip" aria-label="Copy link" onclick="copyText(location.href)">🔗</button></h2><div class="row"><span class="chip">1 to 22 Dec</span><span class="mute">compared to</span><span class="chip">1 to 22 Nov</span></div></div><div class="grid">
${low?`<div class="warn">Your free bond only covers orders up to ${n(max)} USDC.</div>`:''}${sus?'<div class="warn">Harbor Vault has suspended your account. You can’t take new orders.</div>':''}
<section class="card w8"><h3>Payments<span class="dots">···</span></h3><div class="fun">${funnel.map((f,i)=>`<button class="${i===sel?'on':''}" style="--a:${f[1]*1.8}px;--b:${(funnel[i+1]?.[1]??f[1]*.9)*1.8}px" onclick="sel=${i};draw()"><span>${f[0]}</span><strong>${f[1]}</strong><i></i><em></em></button>`).join('')}</div>
<div class="tip"><b>${count}</b> orders | Conversion: <b>${conv}%</b> | Drop off: <b>${conv-100}%</b></div>
</section>
<section class="card"><h3>Gross volume<span class="dots">···</span></h3><div class="big">$12,480</div>${[['Completed sales','8,320',67,'var(--green)'],['Still protected','3,700',30,'var(--blue)'],['In dispute','460',8,'var(--pink)']].map(g=>`<div class="line"><span>${g[0]}</span><b>${g[1]}</b></div><p class="bar big2" style="--c:${g[3]};width:${g[2]}%"></p>`).join('')}</section>
<section class="card"><h3>Daily sales<span class="dots">···</span></h3><svg viewBox="0 0 280 110" preserveAspectRatio="none" role="img" aria-label="Daily sales"><defs><pattern id="h" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="2" height="5" fill="#ee3b8655"/></pattern></defs><path d="M0 110V75${path}H280V110Z" fill="url(#h)"/><path d="M0 75${path}H280" fill="none" stroke="#ee3b86" stroke-width="2"/></svg></section>
<section class="card"><h3>Transactions<span class="dots">···</span></h3><div class="big">81 <small>+14 vs last period</small></div>${dots([2,3,2,4,7,4,3,2,3,2,2,2])}</section>
<section class="card grad"><h3>Insights</h3><div style="font-size:64px;line-height:1">67%</div><p>of paid orders have completed.</p></section>
<section class="card"><h3>Bond</h3><div class="line"><span>Free</span><b>${n(free)}</b></div><p class="bar" style="--c:var(--green);width:${Math.max(free/20,3)}%"></p><div class="line"><span>Reserved</span><b>${n(res)}</b></div><p class="bar" style="--c:var(--pink);width:${res/20}%"></p></section>
<section class="card"><h3>Room left, Harbor Vault</h3><div id="live-reads"><p class="mute">Loading room…</p></div><div class="big">${n(room)} <small>USDC</small></div><p class="mute">Limit 10,000. Largest next order ${n(max)}.</p></section>
<section class="card"><h3>Fees paid</h3><div class="big">187.20 <small>USDC</small></div>${btn('New order','open_(14)')}</section></div></main>`}
let step=0,from='Stellar balance',cs='ready',timer;
const blocks={expired:'This order has expired. Ask the merchant for a new link.',paid:'This order is already paid.',cover:'There isn’t enough cover for this order right now. Nothing has been taken.',suspended:'This merchant is suspended and can’t take payments.',paused:'New payments are paused. Disputes and refunds still work.',balance:'Your balance is 12.00 USDC. Add 33.00 USDC to pay.'};
const line=(a,b)=>`<div class="line"><span class="mute">${a}</span><b>${b}</b></div>`;
const PROOF={contract:'CAUZLU55X3DYM3EWZ5ZTD2QI54AG4LAXYHGJZOMOD56LYRIUWAN542RG',deploy:'e6379540a5bec5901c309cd2bba3f47d7b0094ab440b3c0af2317335cbc7dace',payment:'dbc83f50467857d75cda263ea1b1ed4eabbd72a838e4184a4be550364292fced',refund:'e8c88f4e757d5a9c2a7ad6f2995e9f0db897e8188bbffe19111551540d119fdd',silent:'053ea6560184e3382fde73741392972a7333e37eda41d25e168a8b5b5d555077',exit:'48da85b24e62b495ff2945b3e9a58578886b473844a2e89e8aac4f94bddbbaf4'};
const txLink=h=>`<a class="chip" href="https://stellar.expert/explorer/testnet/tx/${h}" target="_blank" rel="noreferrer">View transaction</a>`;
const tx=txLink(PROOF.payment);
function copyText(s){(navigator.clipboard?.writeText(s)||Promise.reject()).then(()=>say('Link copied')).catch(()=>say(s))}
function left(until){const ms=new Date(until)-Date.now();if(ms<=0)return 'window closed';const d=Math.floor(ms/864e5),h=Math.floor(ms/36e5)%24;return d?`${d} days ${h} hours left`:`${h} hours left`}
const steps=()=>from==='Stellar balance'?['Signed with your passkey','Payment sent','Paid']:['Sent from your wallet','Waiting for Circle','Arrived in your account','Paid'];
function run(){clearInterval(timer);step=1;draw();timer=setInterval(()=>{step++;if(step>steps().length)clearInterval(timer);draw()},1100)}
function checkout(){const s=steps();let body;
if(!step)body=`<section class="card"><h3>Adire & Co <span class="mute">Order RC-1042</span></h3><div class="big">45.00 <small>USDC</small></div><p>Ankara tote bag</p>${line('Order expires','24 Dec 2026, 18:00')}${line('Dispute window','7 days after payment')}${line('Arbiter','Arbiter A')}${line('Backup arbiter','Arbiter B')}${line('Deposit if you dispute','2.25 USDC')}${line('Cover',cs==='cover'?'Not available':'Available')}</section>
<section class="card"><h3>Pay with</h3><div class="row">${['Stellar balance','Another chain'].map(f=>`<button class="btn${f===from?' on2':''}" onclick="from='${f}';draw()">${f}</button>`).join('')}</div><p style="margin-top:14px">If goods don’t arrive, dispute within 7 days. You get your deposit back if you win. The terms are fixed when you pay.</p>${blocks[cs]?`<p class="warn" style="margin-top:14px">${blocks[cs]}</p>`:''}<button class="btn blue full" ${blocks[cs]?'disabled':''} onclick="run()">Pay 45.00 USDC to Adire & Co</button></section>`;
else if(step<=s.length)body=`<section class="card"><h3>Payment progress</h3>${s.map((x,i)=>line(x,i<step-1?'Done '+tx:i===step-1?'In progress':'Not yet')).join('')}</section><section class="card"><h3>Where your money is</h3><p>${step<s.length?(from==='Stellar balance'?'Still in your account until the payment confirms.':['In your wallet until the transfer confirms.','On its way through Circle.','In your account on Stellar.'][step-1]):'Confirming the payment to the merchant.'}</p></section>`;
else body=`<section class="card"><h3>Receipt</h3><div class="big">45.00 <small>USDC paid</small></div>${line('Merchant','Adire & Co')}${line('Order','RC-1042, Ankara tote bag')}${line('Protected until','29 Dec 2026, 14:00 (7 days left)')}${line('Dispute deposit','2.25 USDC')}<p style="margin-top:14px">${tx}</p></section><section class="card grad"><h3>You’re protected</h3><p>Find this purchase any time under My purchases, signed in with the same passkey.</p><button class="btn full" style="color:var(--ink)" onclick="open_(8)">Go to My purchases</button></section>`;
return `<nav><span class="logo">${logo}Rivelle</span><button class="tab" onclick="location.hash='home'">Home</button>${btn('Sign in',"signIn('Buyer')",'tab')}</nav><div class="head" style="padding:0 16px"><h2>${!step?'Checkout':step<=s.length?'Paying':'Paid'}</h2></div><div class="pay">${body}</div>`}
function draw(){$('#app').innerHTML={'#merchant':dash,'#checkout':checkout}[location.hash]?.()??home()}
if(!matchMedia('(prefers-reduced-motion:reduce)').matches)addEventListener('pointermove',e=>{const h=$('.hero');if(h){h.style.setProperty('--x',e.clientX/innerWidth-.5);h.style.setProperty('--y',e.clientY/innerHeight-.5)}});
addEventListener('hashchange',()=>{clearInterval(timer);step=0;draw();scrollTo(0,0)});


const R={2:'auth',3:'account',4:'case',5:'checkout',8:'purchases',9:'purchase',10:'dispute',11:'setup',12:'merchant',13:'bond',14:'neworder',26:'queue',15:'orders',16:'order',17:'disputes'};
function open_(n){R[n]?location.hash=R[n]:say(`Screen ${n} comes in the next pass`)}
let flt='All',role='Buyer';
const esc=s=>String(s).replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
const card=(t,b,w='')=>`<section class="card ${w}"><h3>${t}</h3>${b}</section>`;
const field=(id,l,v='',t='text')=>`<label class="f">${esc(l)}<input id="${id}" type="${t}" value="${esc(v)}"></label>`;
const pick=(id,l,o)=>`<label class="f">${esc(l)}<select id="${id}">${o.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label>`;
const val=id=>$('#'+id).value.trim();
const btn=(l,js,c='btn blue')=>`<button class="${c}" onclick="${js}">${l}</button>`;
const table=(h,rows,to)=>rows.length?`<div class="scroll"><table><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${rows.map(r=>`<tr ${to?`tabindex="0" class="tr" onclick="open_(${to})" onkeydown="if(event.key==='Enter')open_(${to})"`:''}>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`:'<p class="mute">Nothing here yet.</p>';
const filters=list=>`<div class="row" style="justify-content:start;margin-bottom:10px">${list.map(x=>btn(x,`flt='${x}';draw()`,'chip'+(x===flt?' on2':''))).join('')}</div>`;
let pending='Buyer',held=['Buyer'];
const HOME={Buyer:'purchases',Merchant:'merchant',Arbiter:'queue'};
const TABS={Buyer:[[8,'My purchases'],[3,'Account']],Merchant:[[12,'Overview'],[14,'New order'],[15,'Orders'],[17,'Disputes'],[13,'Bond'],[11,'Setup'],[3,'Account']],Arbiter:[[26,'Case queue'],[3,'Account']]};
const ALLOW={Buyer:['account','case','purchases','purchase','dispute'],Merchant:['account','case','setup','merchant','bond','neworder','orders','order','disputes'],Arbiter:['account','case','queue']};
const nav=()=>`<nav><button class="logo" onclick="location.hash='home'">${logo}Rivelle</button>${TABS[role].map(t=>btn(t[1],`open_(${t[0]})`,'tab'+(location.hash==='#'+R[t[0]]?' on':''))).join('')}<button class="chip on2" onclick="open_(3)">${role}</button></nav>`;
const shell=(title,body)=>`${nav()}<main><div class="head"><h2>${title}</h2></div><div class="grid">${body}</div></main>`;
function go_(h){location.hash===('#'+h)?draw():location.hash=h}
function use(r){role=r;go_(HOME[r])}
function signIn(r){if(!HOME[r])return say(`${r} screens come in the next pass`);pending=r;go_('auth')}
function finish(){if(!held.includes(pending))held.push(pending);use(pending)}
function add(r){if(!HOME[r])return say(`${r} screens come in the next pass`);held.push(r);say(r+' role added');use(r)}
/* money actions: review, sign, wait, result */
function ask(label,amt,to,next){const d=$('#modal');d.hidden=false;const close=btn('Close',"$('#modal').hidden=true",'btn');
d.innerHTML=`<div class="box"><h3>${esc(label)}</h3><div class="big">${esc(amt)} <small>USDC</small></div>${line('To',esc(to))}<div class="row" style="margin-top:14px">${close}<button class="btn blue" id="sign">Sign with passkey</button></div></div>`;
$('#sign').onclick=()=>{const bad=false;d.firstChild.innerHTML='<h3>Waiting for confirmation</h3><div class="spin"></div>';setTimeout(()=>{d.firstChild.innerHTML=bad?`<h3>Failed</h3><p>The transaction did not go through. Your money has not moved.</p><div class="row">${close}<button class="btn blue" id="again">Try again</button></div>`:`<div class="tick">✓</div><h3>Confirmed</h3><p>${esc(amt)} USDC, ${esc(to)}</p><div class="row">${tx}${close}</div>`;if(bad)$('#again').onclick=()=>ask(label,amt,to,next);else if(next)next()},1400)}}
function amount(label,to,max){const v=+val('amt');v>0&&v<=max?ask(label,v.toFixed(2),to):say(`Enter an amount from 0.01 to ${max}`)}
function preview(){const p=+val('price')||0;$('#pre').innerHTML=line('Fee',(p*.015).toFixed(2))+line('You receive',(p*.985).toFixed(2))+line('Bond reserved',(p*.2).toFixed(2))+line('Dispute window','7 days')+line('Cover',p>6300?'Not enough':'Available')}
function create(){const p=+val('price');if(!val('desc')||!val('ref')||!(p>0&&p<=6300))return say('Add a description, reference and a price up to 6300');
const link=`${location.origin}${location.pathname}#checkout?order=${encodeURIComponent(val('ref'))}`;
$('#made').innerHTML=card('Payment link',`<p>${esc(link)}</p><div class="row" style="justify-content:start;margin-top:16px"><button class="btn blue" onclick="copyText('${link}')">Copy link</button></div><pre style="margin-top:16px">${esc(`<a href="${link}">Pay with Rivelle</a>`)}</pre>`,'w12 pop')}
const buys=[['Ankara tote bag','Adire & Co','45.00','22 Dec','Protected','7 days'],['Desk lamp','Lumen Shop','80.00','18 Dec','Waiting for merchant','—'],['Sneakers','Kicks Hub','95.00','9 Dec','Completed','—']];
const V={
auth:()=>`<nav><button class="logo" onclick="location.hash='home'">${logo}Rivelle</button></nav><main><div class="head"><h2>Sign in</h2></div><div class="grid">${card('Continue as '+pending.toLowerCase(),`<div class="row" style="justify-content:start;margin-bottom:14px">${Object.keys(HOME).filter(r=>r!=='Admin').map(r=>btn(r,`pending='${r}';draw()`,'chip'+(r===pending?' on2':''))).join('')}</div><p>One passkey account can hold more than one role.</p><div class="row" style="justify-content:start;margin-top:14px">${btn('Sign in with passkey','finish()')}${btn('Create account','finish()','btn')}${pending==='Buyer'?'':btn('Use Stellar wallet','finish()','btn')}</div>`,'w12')}</div></main>`,
account:()=>shell('Account and funds',card('Your roles',['Buyer','Merchant','Arbiter','Vault manager','Depositor'].map(r=>`<div class="line"><span><b>${r}</b><br><span class="mute">${r===role?'Viewing now':held.includes(r)?'On this account':r==='Arbiter'?'Cases appear once a vault names you':'Not added'}</span></span>${r===role?'':held.includes(r)?btn('Switch',`use('${r}')`,'chip'):btn('Add',`add('${r}')`,'chip')}</div>`).join(''),'w12')+card('Balance',`<div class="big">212.50 <small>USDC</small></div>${line('Address','GABC…7K2Q')}${btn('Receive',"copyText('GABC7K2Q')",'btn full')}`)+card('Send',field('dest','Stellar or other chain address')+pick('net','Network',['Stellar','Another chain through Circle CCTP'])+field('amt','Amount (USDC)','','number')+btn('Review send',"val('dest')?amount('Send USDC',esc(val('dest')),212.5):say('Add a destination')",'btn blue full'))+card('Recovery','<p>Add a second way to recover your account.</p>'+btn('Add passkey',"say('Second passkey added')",'btn full'))+card('History',table(['Date','What','USDC'],[['22 Dec','Paid Adire & Co','-45.00'],['15 Dec','Deposit returned','+1.00'],['12 Dec','Received','+200.00']]),'w12')),
purchases:()=>shell('My purchases',card('Purchases',filters(['All','Protected','Waiting for merchant','Completed','Refunded'])+table(['Item','Merchant','USDC','Date','State','Time left'],buys.filter(b=>flt==='All'||b[4]===flt),9),'w12')),
purchase:()=>shell('Ankara tote bag',card('Purchase',line('State','Protected')+line('Paid','45.00 USDC to Adire & Co')+line('Time left',left('2026-12-29T14:00:00')+', until 29 Dec 2026, 14:00')+line('Arbiters','Arbiter A, backup Arbiter B')+line('Dispute deposit','2.25 USDC'),'w8')+card('History',`<p>22 Dec, 14:00: paid</p><p>${tx}</p>`+btn('Open a dispute','open_(10)','btn blue full'))),
dispute:()=>shell('Open dispute',card('Your claim',pick('why','Reason',['Goods never arrived','Not as described','Damaged'])+field('amt','Amount claimed (USDC, up to 45)','45','number')+field('what','What happened')+field('file','Evidence','','file')+btn('Review and submit',"const a=+val('amt');a>0&&a<=45&&val('what')?ask('Dispute deposit','2.25','held by the Rivelle contract',()=>setTimeout(()=>{$('#modal').hidden=true;open_(4)},1200)):say('Add what happened and an amount up to 45')",'btn blue full'),'w8')+card('Before you submit','<p>Deposit: 2.25 USDC. Returned if you win, lost if you lose, half returned on a partial refund.</p><p>The merchant has 3 days to answer. If they don’t, you win.</p>')),
case:()=>shell('Dispute case',`<div class="warn">Next: ${role==='Arbiter'?'arbiter rules by 27 Dec, 09:00 (5 days left)':'merchant answers by 24 Dec, 14:00 (2 days left)'}</div>`+card('Claim',line('Purchase','Desk lamp, 80.00 USDC')+line('Claimed','80.00 USDC')+line('Buyer deposit','4.00 USDC')+line('Merchant deposit',role==='Arbiter'?'4.00 USDC':'Not yet')+`<p style="margin-top:12px"><b>Buyer:</b> The lamp never arrived.</p>${role==='Arbiter'?'<p><b>Merchant:</b> The courier marked it delivered.</p>':''}<p class="mute">Evidence: tracking.png</p>`,'w8')+card(role==='Buyer'?'Your case':'Your action',(role==='Merchant'?field('reply','Your answer')+btn('Answer with 4.00 deposit',"val('reply')?ask('Matching deposit','4.00','held by the Rivelle contract'):say('Write your answer')",'btn blue full')+btn('Refund instead',"ask('Refund buyer','80.00','the buyer')",'btn full'):role==='Arbiter'?pick('rule','Ruling',['Full refund','Partial refund','Nothing'])+field('reason','Written reason')+btn('Submit ruling',"val('reason')?say('Ruling recorded: '+val('rule')):say('A written reason is required')",'btn blue full'):'<p>You are following this case. Nothing to do yet.</p>'))+card('History','<p>18 Dec: paid</p><p>21 Dec: dispute opened</p>','w12')),
queue:()=>shell('Case queue',stat('Waiting for you','2','cases',40,'var(--blue)')+stat('Fees to earn','6.00','USDC',60,'var(--green)')+card('Past rulings',dots([1,2,1,3,2,4,2]))+card('By deadline',table(['Order','Claimed','Fee','You are','Ruling due'],[['RC-1041','80.00','4.00','First arbiter','27 Dec, 09:00 (5 days)'],['RC-1015','40.00','2.00','Backup','29 Dec, 12:00 (7 days)']],4),'w12')),
setup:()=>shell('Setup and backing',card('Your shop',field('nm','Name')+field('sell','What you sell')+field('web','Website','','url')+field('pay','Payout account')+btn('Save profile',"val('nm')&&val('pay')?say('Profile saved'):say('Add a name and payout account')",'btn blue full'))+card('Vaults',table(['Vault','Status','Limit','Bond','Fee','Window','Arbiters'],[['Harbor Vault','Active','10,000','20%','1.5%','7 days','A, B'],['Palm Vault','Approved, starts 24 Dec','5,000','25%','1.2%','7 days','C, D'],['Delta Vault',btn('Apply',"this.outerHTML='Sent'",'chip'),'—','—','—','—','—']]),'w8'),true),
bond:()=>shell('Bond',card('Your bond',`<div class="big">2,000 <small>USDC</small></div>${line('Free','1,260')}${line('Reserved','740')}<p class="bar" style="width:37%"></p>`)+card('Move bond',field('amt','Amount (USDC)','','number')+btn('Deposit',"amount('Deposit bond','your merchant bond',100000)",'btn blue full')+btn('Withdraw free bond',"amount('Withdraw bond','your payout account',1260)",'btn full'))+card('Held by',table(['Order','USDC'],[['RC-1041','16'],['RC-1038','24'],['Other open orders','700']]))+card('History',table(['Date','What','USDC'],[['20 Dec','Released','+19'],['11 Dec','Loss','-24'],['1 Dec','Deposit','+2,000']]),'w12'),true),
neworder:()=>shell('New order',card('Order',field('desc','Description')+field('ref','Reference')+`<label class="f">Price (USDC)<input id="price" type="number" oninput="preview()"></label>`+field('exp','Expires','2026-12-24','date')+pick('vault','Vault',['Harbor Vault'])+btn('Create order','create()','btn blue full'),'w8')+card('Before you create','<div id="pre"><p class="mute">Enter a price to see the fee and bond.</p></div>')+'<div id="made" class="w12" style="grid-column:span 12"></div>',true),
orders:()=>shell('Orders',card('All orders',`<label class="f">Search<input oninput="const q=this.value.toLowerCase();document.querySelectorAll('.tr').forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(q))"></label>`+filters(['All','Unpaid','Expired','Protected','Completed'])+table(['Order','Item','USDC','Buyer','Date','State'],[['RC-1043','Scarf','30.00','—','22 Dec',btn('Cancel unpaid',"event.stopPropagation();this.outerHTML='Cancelled'",'chip')],['RC-1042','Ankara tote bag','45.00','GBUY…1','22 Dec','Protected'],['RC-1031','Sneakers','95.00','GBUY…2','9 Dec','Completed'],['RC-1020','Belt','22.00','—','1 Dec','Expired']].filter(r=>flt==='All'||r[5]===flt||flt==='Unpaid'&&r[5].includes('unpaid')),16),'w12'),true),
order:()=>shell('Order RC-1042',card('Order',line('Item','Ankara tote bag, 45.00 USDC')+line('State','Protected')+line('Cover','Bond 9.00, vault 36.00')+line('Window ends','29 Dec, 14:00 ('+left('2026-12-29T14:00:00')+')')+`<p>${tx}</p>`,'w8')+card('Refund',field('amt','Amount (up to 45)','45','number')+btn('Refund buyer',"amount('Refund buyer','the buyer',45)",'btn blue full')),true),
disputes:()=>shell('Disputes','<div class="warn">A case you don’t answer in time is lost automatically.</div>'+card('By deadline',table(['Order','USDC','State','Deadline'],[['RC-1041','80.00','Needs your answer','24 Dec, 14:00 (2 days)'],['RC-1038','120.00','With arbiter','27 Dec, 09:00 (5 days)'],['RC-1011','60.00','Claim rejected','Settled']],4),'w12'),true)};
Object.assign(R,{18:'createvault',19:'vault',20:'vmerchants',21:'terms',23:'vaults',24:'vaultdetail',25:'deposits',27:'pause'});
Object.assign(HOME,{'Vault manager':'vault',Depositor:'vaults',Admin:'pause'});
Object.assign(TABS,{'Vault manager':[[19,'Overview'],[20,'Merchants'],[18,'New vault'],[3,'Account']],Depositor:[[23,'Vaults'],[25,'My deposits'],[3,'Account']],Admin:[[27,'Emergency pause'],[3,'Account']]});
Object.assign(ALLOW,{'Vault manager':['account','createvault','vault','vmerchants','terms'],Depositor:['account','vaults','vaultdetail','deposits'],Admin:['account','pause']});
let paused=false,asking=false,log=[['2 Nov, 10:00','Resumed','Fix confirmed'],['2 Nov, 08:15','Paused','Payment fault under review']];
const rows_=a=>a.map(x=>line(x[0],x[1])).join('');
function shares(){$('#sh').textContent=((+val('amt')||0)/1.042).toFixed(2)}
function toggle(){const why=val('why');if(!why)return say('Give a reason');paused=!paused;asking=false;cs=paused?'paused':'ready';log.unshift(['22 Dec, now',paused?'Paused':'Resumed',esc(why)]);draw()}
Object.assign(V,{
createvault:()=>shell('Create vault',card('Your vault',field('vn','Vault name')+field('ap','How you choose merchants')+pick('a1','Arbiter',['Arbiter A','Arbiter C'])+pick('a2','Backup arbiter',['Arbiter B','Arbiter D'])+field('br','Default bond ratio (%)','20','number')+field('fee','Default fee (%)','1.5','number')+field('win','Default dispute window (days)','7','number')+btn('Create vault',"val('vn')&&val('ap')?say('Vault created'):say('Add a name and your approach')",'btn blue full'),'w8')+card('Depositors rely on this','<p>People add money based on the arbiters and terms you choose. Deposits can be lost when claims are paid.</p>')),
vault:()=>shell('Harbor Vault',card('Cover vault','<div id="live-reads"><p class="mute">Loading vault…</p></div>')+stat('Total','50,000','USDC',100,'var(--blue)')+stat('Free','42,600','USDC',85,'var(--green)')+stat('Reserved','7,400','USDC',15,'var(--pink)')+card('Share value over time','<svg viewBox="0 0 280 110" preserveAspectRatio="none" role="img" aria-label="Share value rising from 1.000 to 1.042"><path d="M0 100L40 90L80 84L120 70L160 74L200 48L240 34L280 18" fill="none" stroke="#1a6cff" stroke-width="3"/></svg><p class="mute">1.000 to 1.042 USDC</p>','w8')+card('Money',rows_([['Available for cover','41,400'],['Queued to leave','1,200'],['Fees earned','2,310'],['Claims paid','240']]))+card('Open cover by merchant',table(['Merchant','USDC'],[['Adire & Co','2,960'],['Lumen Shop','2,840'],['Kicks Hub','1,600']]),'w8')+card('Pending changes','<p>Adire & Co limit rises to 12,000 on 24 Dec, 14:00 (2 days).</p>')),
vmerchants:()=>shell('Merchants',card('Applications and backed merchants',table(['Merchant','Limit','Room left','Open cover','Losses','Sales','Disputes','Status'],[['Sunny Foods','—','—','—','—','—','—','Applied'],['Adire & Co','10,000','6,920','2,960','120','12,480','4','Active'],['Lumen Shop','8,000','5,040','2,840','120','9,100','3','Active'],['Kicks Hub','4,000','2,400','1,600','0','5,300','1','Active']],21),'w12')),
terms:()=>shell('Merchant terms',card('Adire & Co',rows_([['Sells','Bags and clothing'],['Sales','12,480 USDC'],['Disputes','4'],['Losses to vault','120 USDC'],['Status','Active']]))+card('Terms',field('lim','Limit (USDC)','10000','number')+field('br','Bond ratio (%)','20','number')+field('fee','Fee (%)','1.5','number')+field('win','Window (days)','7','number')+pick('arb','Arbiters',['A, backup B','C, backup D'])+'<p class="mute">A new approval or higher limit waits 48 hours. A lower limit or suspension takes effect at once. Purchases already made never change.</p><div class="row" style="margin-top:12px">'+btn('Approve terms',"say(+val('lim')>10000?'Saved. Higher limit starts in 48 hours':'Saved')")+btn('Decline',"say('Application declined')",'btn')+btn('Suspend',"say('Merchant suspended at once')",'btn')+'</div>','w8')),
vaults:()=>shell('Browse vaults',card('Past results do not promise future earnings',table(['Vault','Size','Free','Merchants','Past fees','Past claims','Manager'],[['Harbor Vault','50,000','85%','3','2,310','240','Harbor team'],['Palm Vault','18,000','64%','2','610','90','Palm team'],['Delta Vault','7,500','92%','1','120','0','Delta team']],24),'w12')),
vaultdetail:()=>shell('Harbor Vault',`<div class="warn">Your deposit can be lost, and you are trusting the manager’s choices.</div>`+card('About',rows_([['Manager','Harbor team'],['Arbiters','A, backup B'],['Past fees','2,310 USDC'],['Past losses','240 USDC'],['Largest merchant','40% of open cover'],['Pending','Adire limit 12,000, 24 Dec 14:00']]))+card('Backed merchants',table(['Merchant','Limit','Losses','Disputes'],[['Adire & Co','10,000','120','4'],['Lumen Shop','8,000','120','3'],['Kicks Hub','4,000','0','1']]))+card('Deposit',`<label class="f">Amount (USDC)<input id="amt" type="number" oninput="shares()"></label><p>You receive <b id="sh">0.00</b> shares at 1.042</p>`+btn('Review deposit',"amount('Deposit','Harbor Vault',100000)",'btn blue full'))),
deposits:()=>shell('My deposits',`<div class="warn">Harbor Vault: a merchant limit rises on 24 Dec, 14:00 (2 days left).</div>`+stat('Current value','1,042','USDC',100,'var(--blue)')+stat('Available now','887','USDC',85,'var(--green)')+stat('Reserved','155','USDC',15,'var(--pink)')+card('Harbor Vault',rows_([['Fees earned','47 USDC'],['Losses','5 USDC'],['Exit queue','Place 3 of 7'],['Released to collect','20 USDC']])+'<p class="bar" style="width:57%"></p>','w8')+card('Take money out',field('amt','Amount (USDC)','','number')+btn('Withdraw',"amount('Withdraw','your account',887)",'btn blue full')+btn('Join exit queue',"amount('Join exit queue','Harbor Vault queue',155)",'btn full')+btn('Collect 20 USDC',"ask('Collect released money','20.00','your account')",'btn full')+'<p class="mute">Queued money backs no new purchases but still shares losses until paid.</p>')),
pause:()=>shell('Emergency pause',card('Contract','<div id="live-reads"><p class="mute">Loading…</p></div>')+card('New payments',`<div class="big">${paused?'Paused':'Running'}</div><p>Disputes, refunds and withdrawals of free money carry on during a pause.</p>`+(asking?field('why','Reason')+btn(paused?'Confirm resume':'Confirm pause','toggle()','btn blue full')+btn('Cancel','asking=false;draw()','btn full'):btn(paused?'Resume payments':'Pause payments','asking=true;draw()','btn blue full')))+card('History',table(['When','Action','Reason'],log),'w8'))
});
draw=()=>{const h=location.hash.slice(1);if(Object.values(ALLOW).flat().includes(h)&&!ALLOW[role].includes(h)){$('#app').innerHTML=shell('Not for this role',card('Switch role',`<p>You are viewing as ${role.toLowerCase()}. Change role on your account page.</p>`+btn('Go to account','open_(3)'),'w12'));return}$('#app').innerHTML=V[h]?V[h]():({merchant:dash,checkout}[h]||home)()};
const enter=()=>{const a=$('#app');a.classList.remove('enter');void a.offsetWidth;a.classList.add('enter');$('#modal').hidden=true;reveal()};
const reveal=()=>{const els=document.querySelectorAll('#app .sec,#app .cta,#app footer,#app .tile,#app .role');if(matchMedia('(prefers-reduced-motion:reduce)').matches||!('IntersectionObserver'in window)){els.forEach(e=>e.classList.add('in'));return}const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12});els.forEach((e,i)=>{e.classList.add('rv');e.style.setProperty('--d',(i%4)*.09+'s');io.observe(e)})};
addEventListener('hashchange',()=>{flt='All';enter()});draw();enter();


const ring=(p,c,t,s)=>`<div class="ring"><svg viewBox="0 0 36 36"><circle r="15.9" cx="18" cy="18"/><circle class="v" r="15.9" cx="18" cy="18" style="stroke:var(--${c});stroke-dasharray:${p} 100"/></svg><b>${t}</b><span>${s}</span></div>`;
const rings=a=>`<div class="rings">${a.map(x=>ring(...x)).join('')}</div>`;
const bars=(a,c='blue')=>`<div class="bars">${a.map(([l,v])=>`<div title="${l}: ${v}"><b>${v}</b><i style="height:${v/Math.max(...a.map(x=>x[1]))*100}px;--c:var(--${c})"></i><span>${l}</span></div>`).join('')}</div>`;
const area=(a,c='blue')=>{const m=Math.max(...a),d=a.map((v,i)=>`${i*280/(a.length-1)} ${100-v/m*85}`).join('L');return `<svg class="area" viewBox="0 0 280 110" preserveAspectRatio="none"><path d="M0 110L${d}L280 110Z" style="fill:var(--${c});opacity:.15"/><path class="ln" pathLength="100" d="M${d}" style="fill:none;stroke:var(--${c});stroke-width:3"/></svg>`};
const tl=(a,n)=>`<ol class="tl">${a.map((x,i)=>`<li class="${i<n?'done':i===n?'now':''}">${x}</li>`).join('')}</ol>`;
const split=a=>`<div class="split2">${a.map(([l,v,c])=>`<i style="flex:${v};background:var(--${c})"></i>`).join('')}</div><div class="legend">${a.map(([l,v,c])=>`<span><i style="background:var(--${c})"></i>${l} ${v.toLocaleString('en-US')}</span>`).join('')}</div>`;
const C=card;
const VIS={
purchases:()=>exp('w8')+`<section class="card grad"><h3>Protected right now</h3><div class="big">45.00</div><p>Ankara tote bag. 7 days left to dispute.</p>${btn('View purchase','open_(9)','btn')}</section>`+C('Where your money is',rings([[62,'blue','212','Balance'],[13,'green','45','Protected'],[23,'pink','80','In dispute']]))+C('Your purchases',split([['Protected',1,'blue'],['In dispute',1,'pink'],['Completed',1,'green']]))+C('Needs attention',`<p>Desk lamp: waiting for the merchant to answer by 24 Dec, 14:00.</p>${btn('Follow case','open_(4)','btn blue full')}`),
purchase:()=>C('Protection timeline',tl(['Paid 22 Dec','Protected','Window closes 29 Dec','Completed'],1),'w12'),
case:()=>C('Case progress',tl(['Opened','Merchant answers','Arbiter rules','Money moves'],role==='Arbiter'?2:1),'w12'),
dispute:()=>C('What happens next',tl(['You submit','Merchant answers (3 days)','Arbiter rules','Outcome'],0),'w12'),
checkout:()=>C('Your protection',tl(['Review','Pay','7 day window','Released'],step?step>steps().length?2:1:0),'w12'),
account:()=>C('Balance, last 6 weeks',area([40,120,110,200,257,212]),'w8')+C('Money in and out',rings([[80,'green','243','In'],[20,'pink','45','Out']])),
auth:()=>C('How you stay safe',tl(['Passkey on your device','No password to steal','Add a second way back in'],3),'w12'),
setup:()=>C('Getting live',tl(['Profile','Vault approval','Post bond','First order'],4),'w8')+C('Harbor Vault terms',rings([[20,'pink','20%','Bond'],[50,'blue','7d','Window']])),
bond:()=>C('Free and reserved',split([['Free',1260,'green'],['Reserved',740,'pink']]),'w8')+C('Bond over time',area([800,1400,1350,2000,1976,2000],'green')),
neworder:()=>C('Room for a new order',rings([[91,'green','6,300','Largest order'],[63,'blue','1,260','Free bond'],[69,'pink','6,920','Vault room']]),'w12'),
orders:()=>C('Orders by week',bars([['W1',18],['W2',27],['W3',22],['W4',29]]),'w8')+C('Paid rate',rings([[84,'green','84%','81 of 96']])),
order:()=>C('Order timeline',tl(['Created','Paid','Protected','Completed'],2),'w8')+C('Cover split',split([['Bond',9,'pink'],['Vault',36,'blue']])),
disputes:()=>C('Disputes by week',bars([['W1',0],['W2',1],['W3',1],['W4',2]],'pink'),'w8')+C('Dispute rate',rings([[5,'pink','5%','4 of 81']])),
createvault:()=>C('Cover on each purchase',split([['Merchant bond %',20,'pink'],['Vault %',80,'blue']]),'w12'),
vmerchants:()=>C('Open cover (USDC)',bars([['Adire',2960],['Lumen',2840],['Kicks',1600]]),'w8')+C('Limit used',rings([[31,'blue','31%','Adire'],[37,'pink','37%','Lumen']])),
terms:()=>C('Sales, last 6 months',area([3,5,6,8,10,12]),'w8')+C('Limit used',rings([[31,'blue','31%','6,920 left']])),
vaults:()=>C('Fees earned (USDC)',bars([['Harbor',2310],['Palm',610],['Delta',120]],'green'),'w12'),
vaultdetail:()=>C('Vault money',split([['Free',42600,'green'],['Reserved',7400,'pink']]),'w8')+C('Share value',area([1,1.008,1.015,1.02,1.033,1.042])),
deposits:()=>C('Your value over time',area([1000,1008,1015,1020,1033,1042],'green'),'w12'),
pause:()=>C('System',rings([[100,paused?'pink':'green',paused?'Off':'On','New payments'],[100,'green','On','Refunds'],[100,'green','On','Withdrawals']]),'w12')};
const MN=['Jul','Aug','Sep','Oct','Nov','Dec'],FULL=['July','August','September','October','November','December'];
let selM=5,way='All';
/* each entry: day, what, amount (+ in, - out) */
const D={
Buyer:[[[2,'Received',100],[8,'Phone case',-60]],[[3,'Received',100],[11,'Blender',-110]],[[9,'Received',50],[20,'Books',-45]],[[1,'Received',200],[17,'Shoes',-150]],[[5,'Received',100],[24,'Backpack',-90]],[[9,'Sneakers',-95],[12,'Received',200],[15,'Deposit returned',1],[18,'Desk lamp',-80],[22,'Ankara tote bag',-45]]],
Merchant:[6200,7400,6900,9100,10300,12480].map((v,i)=>[[7,'Sales, week 1',v*.3],[14,'Sales, week 2',v*.3],[21,'Sales, later',v*.4],[21,'Fees',-v*.015],...(i>3?[[19,'Refunds',-v*.02]]:[])]),
Arbiter:[2,4,3,6,5,8].map(v=>[[10,'Ruling fee',v/2],[21,'Ruling fee',v/2]]),
'Vault manager':[210,290,330,410,520,550].map((v,i)=>[[8,'Fees earned',v*.4],[19,'Fees earned',v*.6],...(i%2?[[23,'Claim paid',-80]]:[])]),
Depositor:[[[2,'Deposit to Harbor Vault',-600],[28,'Fees earned',8]],[[28,'Fees earned',8]],[[4,'Deposit to Harbor Vault',-400],[28,'Fees earned',7]],[[28,'Fees earned',9],[29,'Loss',-5]],[[28,'Fees earned',7]],[[10,'Withdrawal',20],[20,'Fees earned',8]]]};
const sum=(a,s)=>a.reduce((t,x)=>t+(x[2]*s>0?Math.abs(x[2]):0),0),money=v=>v.toLocaleString('en-US',{maximumFractionDigits:2});
function exp(w='w12'){const d=D[role];if(!d)return '';const k=way==='Money in'?1:way==='Money out'?-1:(role==='Buyer'?-1:1),tot=d.map(m=>sum(m,k)),top=Math.max(...tot),rows=d[selM].filter(x=>x[2]*k>0);
return `<section class="card ${w}" id="exp"><h3>${k<0?(role==='Buyer'?'Spending':'Money out'):'Money in'}<span>···</span></h3><div class="big">${money(tot[selM])} <small>USDC in ${FULL[selM]}</small></div>
<div class="bars">${tot.map((v,i)=>`<div role="button" tabindex="0" aria-pressed="${i===selM}" class="${i===selM?'on':''}" onclick="pickM(${i})" onkeydown="if(event.key==='Enter')pickM(${i})"><b>${money(v)}</b><i style="height:${top?v/top*100:0}px;--c:var(--blue)"></i><span>${MN[i]}</span></div>`).join('')}</div>
<div class="row" style="justify-content:start;margin-top:12px">${[['Money out',-1],['Money in',1]].map(f=>`<button class="chip${k===f[1]?' on2':''}" onclick="way='${f[0]}';pickM(selM)">${f[0]}</button>`).join('')}</div>
<div class="scroll pop" style="margin-top:10px">${rows.length?`<table>${rows.map(x=>`<tr><td>${x[0]} ${MN[selM]}</td><td>${x[1]}</td><td style="text-align:right">${money(Math.abs(x[2]))} USDC</td></tr>`).join('')}</table>`:'<p class="mute">Nothing this month.</p>'}</div></section>`}
function pickM(k){selM=k;const e=$('#exp');e.outerHTML=exp(e.classList.contains('w8')?'w8':'w12')}
const top_=draw;draw=()=>{top_();const h=location.hash.slice(1),g=$('#app .grid');if(g&&['merchant','vault','queue','deposits'].includes(h)&&ALLOW[role].includes(h)){g.insertAdjacentHTML('beforeend',exp());}};
document.head.insertAdjacentHTML('beforeend',`<style>.bars div[role]{cursor:pointer}.bars .on i{background:var(--c)}.bars .on{font-weight:600}.bars div:hover i{--c:var(--amber)!important;background:var(--amber)}.ring:hover .v{stroke:var(--amber)!important}.ring circle{transition:stroke .2s}</style>`);
TABS.Buyer[0][1]='Dashboard';
function enhance(){document.querySelectorAll('#app input[type=number]').forEach(i=>{if(i.parentNode.className==='num')return;const w=document.createElement('span');w.className='num';i.replaceWith(w);const b=d=>{const e=document.createElement('button');e.type='button';e.textContent=d>0?'+':'−';e.setAttribute('aria-label',d>0?'Increase':'Decrease');e.onclick=ev=>{ev.preventDefault();i.value=Math.max(0,+(+i.value+d).toFixed(2));i.dispatchEvent(new Event('input'))};return e};w.append(b(-1),i,b(1))})}
const plain=draw;
draw=()=>{plain();const h=location.hash.slice(1),g=$('#app .grid')||$('#app .pay');if(VIS[h]&&g&&(ALLOW[role].includes(h)||['auth','checkout'].includes(h)))g.insertAdjacentHTML('afterbegin',VIS[h]());enhance()};
function count(){if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;document.querySelectorAll('#app .big').forEach(e=>{const t=e.firstChild;if(!t||t.nodeType!==3||!/^\$?[\d,]+ ?$/.test(t.textContent))return;const full=t.textContent,end=+full.replace(/\D/g,''),pre=full[0]==='$'?'$':'',s=performance.now();const f=now=>{const k=Math.min(1,(now-s)/700);t.textContent=k<1?pre+Math.round(end*k).toLocaleString('en-US')+' ':full;if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)})}
addEventListener('hashchange',count);
addEventListener('keydown',e=>{if(e.key==='Escape')$('#modal').hidden=true});
$('#modal').addEventListener('click',e=>{if(e.target===$('#modal'))$('#modal').hidden=true});

async function fillLive(){const e=document.querySelector('#live-reads');if(!e)return;const h=location.hash.slice(1);try{const c=await import('./api/client');const line2=(a,b)=>`<div class="line"><span class="mute">${a}</span><b>${b}</b></div>`;
if(h==='vault'){const [v,free,paused]=await Promise.all([c.readVault(),c.readAvailableCover(),c.readIsPaused()]);e.innerHTML=`<div class="big">${c.formatUnits(free)} <small>USDC available for cover</small></div>`+line2('Vault total',c.formatUnits(v.total_assets)+' USDC')+line2('Reserved',c.formatUnits(v.reserved)+' USDC')+line2('New payments',paused?'Paused':'Running')+`<p style="margin-top:16px"><a class="chip" href="${c.explorerTx(c.PROOF.exit)}" target="_blank" rel="noreferrer">View exit transaction</a></p>`}
else if(h==='merchant'){const [room,m]=await Promise.all([c.readMerchantRoom(),c.readMerchant()]);e.innerHTML=line2('Room on contract',c.formatUnits(room)+' USDC')+line2('Limit',c.formatUnits(m.limit)+' USDC')+line2('Free bond',c.formatUnits(m.free_bond)+' USDC')+line2('Losses counted',c.formatUnits(m.cumulative_losses)+' USDC')}
else if(h==='pause'){const [paused,token]=await Promise.all([c.readIsPaused(),c.readToken()]);e.innerHTML=line2('New payments',paused?'Paused':'Running')+line2('Token',c.shortAddress(token))+`<p style="margin-top:16px"><a class="chip" href="${c.explorerContract}" target="_blank" rel="noreferrer">View contract</a></p>`}
}catch(_){e.innerHTML='<p class="mute">Could not load right now.</p>'}}
const drawLive=draw;draw=()=>{drawLive();fillLive()};
draw();enter();count();

Object.defineProperty(window,'ALLOW',{configurable:true,get:()=>ALLOW});
Object.defineProperty(window,'C',{configurable:true,get:()=>C});
Object.defineProperty(window,'D',{configurable:true,get:()=>D});
Object.defineProperty(window,'HOME',{configurable:true,get:()=>HOME});
Object.defineProperty(window,'MN',{configurable:true,get:()=>MN});
window.$=$;
Object.defineProperty(window,'R',{configurable:true,get:()=>R});
Object.defineProperty(window,'TABS',{configurable:true,get:()=>TABS});
Object.defineProperty(window,'V',{configurable:true,get:()=>V});
Object.defineProperty(window,'VIS',{configurable:true,get:()=>VIS});
Object.defineProperty(window,'add',{configurable:true,get:()=>add,set:(v)=>{add=v}});
Object.defineProperty(window,'amount',{configurable:true,get:()=>amount,set:(v)=>{amount=v}});
Object.defineProperty(window,'area',{configurable:true,get:()=>area});
Object.defineProperty(window,'ask',{configurable:true,get:()=>ask,set:(v)=>{ask=v}});
Object.defineProperty(window,'bars',{configurable:true,get:()=>bars});
Object.defineProperty(window,'blocks',{configurable:true,get:()=>blocks});
Object.defineProperty(window,'btn',{configurable:true,get:()=>btn});
Object.defineProperty(window,'buys',{configurable:true,get:()=>buys});
Object.defineProperty(window,'card',{configurable:true,get:()=>card});
Object.defineProperty(window,'checkout',{configurable:true,get:()=>checkout,set:(v)=>{checkout=v}});
Object.defineProperty(window,'count',{configurable:true,get:()=>count,set:(v)=>{count=v}});
Object.defineProperty(window,'create',{configurable:true,get:()=>create,set:(v)=>{create=v}});
Object.defineProperty(window,'dash',{configurable:true,get:()=>dash,set:(v)=>{dash=v}});
Object.defineProperty(window,'dots',{configurable:true,get:()=>dots});
Object.defineProperty(window,'draw',{configurable:true,get:()=>draw,set:(v)=>{draw=v}});
Object.defineProperty(window,'enhance',{configurable:true,get:()=>enhance,set:(v)=>{enhance=v}});
Object.defineProperty(window,'enter',{configurable:true,get:()=>enter});
Object.defineProperty(window,'esc',{configurable:true,get:()=>esc});
Object.defineProperty(window,'exp',{configurable:true,get:()=>exp,set:(v)=>{exp=v}});
Object.defineProperty(window,'field',{configurable:true,get:()=>field});
Object.defineProperty(window,'filters',{configurable:true,get:()=>filters});
Object.defineProperty(window,'finish',{configurable:true,get:()=>finish,set:(v)=>{finish=v}});
Object.defineProperty(window,'flt',{configurable:true,get:()=>flt,set:(v)=>{flt=v}});
Object.defineProperty(window,'funnel',{configurable:true,get:()=>funnel});
Object.defineProperty(window,'go',{configurable:true,get:()=>go,set:(v)=>{go=v}});
Object.defineProperty(window,'go_',{configurable:true,get:()=>go_,set:(v)=>{go_=v}});
Object.defineProperty(window,'home',{configurable:true,get:()=>home,set:(v)=>{home=v}});
Object.defineProperty(window,'line',{configurable:true,get:()=>line});
Object.defineProperty(window,'logo',{configurable:true,get:()=>logo});
Object.defineProperty(window,'low',{configurable:true,get:()=>low});
Object.defineProperty(window,'nav',{configurable:true,get:()=>nav});
Object.defineProperty(window,'open_',{configurable:true,get:()=>open_,set:(v)=>{open_=v}});
Object.defineProperty(window,'paused',{configurable:true,get:()=>paused,set:(v)=>{paused=v}});
Object.defineProperty(window,'pending',{configurable:true,get:()=>pending,set:(v)=>{pending=v}});
Object.defineProperty(window,'pick',{configurable:true,get:()=>pick});
Object.defineProperty(window,'pickM',{configurable:true,get:()=>pickM,set:(v)=>{pickM=v}});
Object.defineProperty(window,'plain',{configurable:true,get:()=>plain});
Object.defineProperty(window,'preview',{configurable:true,get:()=>preview,set:(v)=>{preview=v}});
Object.defineProperty(window,'q',{configurable:true,get:()=>q});
Object.defineProperty(window,'ring',{configurable:true,get:()=>ring});
Object.defineProperty(window,'rings',{configurable:true,get:()=>rings});
Object.defineProperty(window,'rows_',{configurable:true,get:()=>rows_});
Object.defineProperty(window,'run',{configurable:true,get:()=>run,set:(v)=>{run=v}});
Object.defineProperty(window,'sales',{configurable:true,get:()=>sales});
Object.defineProperty(window,'say',{configurable:true,get:()=>say,set:(v)=>{say=v}});
Object.defineProperty(window,'selM',{configurable:true,get:()=>selM,set:(v)=>{selM=v}});
Object.defineProperty(window,'shares',{configurable:true,get:()=>shares,set:(v)=>{shares=v}});
Object.defineProperty(window,'shell',{configurable:true,get:()=>shell});
Object.defineProperty(window,'signIn',{configurable:true,get:()=>signIn,set:(v)=>{signIn=v}});
Object.defineProperty(window,'soon',{configurable:true,get:()=>soon});
Object.defineProperty(window,'split',{configurable:true,get:()=>split});
Object.defineProperty(window,'stat',{configurable:true,get:()=>stat});
Object.defineProperty(window,'state',{configurable:true,get:()=>state,set:(v)=>{state=v}});
Object.defineProperty(window,'step',{configurable:true,get:()=>step,set:(v)=>{step=v}});
Object.defineProperty(window,'steps',{configurable:true,get:()=>steps});
Object.defineProperty(window,'sum',{configurable:true,get:()=>sum});
Object.defineProperty(window,'table',{configurable:true,get:()=>table});
Object.defineProperty(window,'tl',{configurable:true,get:()=>tl});
Object.defineProperty(window,'toggle',{configurable:true,get:()=>toggle,set:(v)=>{toggle=v}});
Object.defineProperty(window,'top_',{configurable:true,get:()=>top_});
Object.defineProperty(window,'tx',{configurable:true,get:()=>tx});
Object.defineProperty(window,'use',{configurable:true,get:()=>use,set:(v)=>{use=v}});
Object.defineProperty(window,'val',{configurable:true,get:()=>val});
Object.defineProperty(window,'role',{configurable:true,get:()=>role,set:(v)=>{role=v}});
Object.defineProperty(window,'asking',{configurable:true,get:()=>asking,set:(v)=>{asking=v}});
window.copyText=copyText;window.left=left;window.txLink=txLink;window.PROOF=PROOF;
}
