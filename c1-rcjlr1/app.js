'use strict';
const NS=document.documentElement.dataset.site, app=document.getElementById('app');
const ls=(k,v)=>{const K=NS+':'+k;try{if(v===undefined)return JSON.parse(localStorage.getItem(K));if(v===null)localStorage.removeItem(K);else localStorage.setItem(K,JSON.stringify(v))}catch(e){return null}};
let DATA=null, done=ls('done')||{};
const el=h=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstChild};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const theme=d=>{document.documentElement.classList.toggle('dark',d);document.querySelector('meta[name=theme-color]').content=d?'#0e1013':'#ffffff'};
theme(!!ls('dark'));

async function box(){return (await fetch('data.enc.json')).json()}
async function open_(raw,B){const k=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(B.iv)},k,b64(B.ct));return JSON.parse(new TextDecoder().decode(pt))}
async function derive(pw,B){const m=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:b64(B.salt),iterations:B.iter},m,256))}
async function start(){
  let B;try{B=await box()}catch(e){app.innerHTML='<div class="lock"><h1>Could not load</h1><p>Open the page once with a signal, then it works offline.</p></div>';return}
  const saved=ls('key');
  if(saved){try{DATA=await open_(b64(saved),B);return route()}catch(e){ls('key',null)}}
  app.innerHTML='';const f=el(`<form class="lock"><h1>${esc(document.title)}</h1><p>Enter the passcode. This phone will remember it.</p>
  <input type="password" autocomplete="current-password" autocapitalize="none" placeholder="Passcode" aria-label="Passcode"><button>Unlock</button><div class="err" role="alert"></div></form>`);
  app.append(f);
  f.onsubmit=async e=>{e.preventDefault();const err=f.querySelector('.err');err.textContent='Checking...';
    try{const raw=await derive(f.querySelector('input').value.trim().toLowerCase(),B);DATA=await open_(raw,B);ls('key',btoa(String.fromCharCode(...raw)));route()}
    catch(x){err.textContent='Wrong passcode.'}};
}

/* routing: history entries so the iOS back swipe works */
let S=null;
function go(hash){history.pushState({n:1},'','#'+hash);route()}
function back(){if(history.state&&history.state.n)history.back();else{history.replaceState(null,'',location.pathname);route()}}
addEventListener('popstate',()=>DATA&&route());
function route(){stopAudio();stopTimer();const h=location.hash.slice(1);const d=DATA.decks.find(x=>x.id===h);
  if(!d)return home(); if(d.type==='glossary')return glossary(d); openDeck(d)}
const count=d=>d.cards.filter(c=>done[c.id]).length;

function home(){S=null;app.innerHTML='';
  const head=el(`<header><h1>${esc(DATA.title)}</h1><button class="ib" aria-label="Light or dark">${ls('dark')?'Light':'Dark'}</button></header>`);
  head.querySelector('button').onclick=()=>{const d=!ls('dark');ls('dark',d);theme(d);home()};
  const sc=el('<div class="scroll"></div>');let g='';
  const chips=el('<div class="chips"></div>');
  const groups=[...new Set(DATA.decks.map(d=>d.group))];
  groups.forEach((name,n)=>{const b=el(`<button>${esc(name.replace(/,.*| and US facts/,''))}</button>`);b.onclick=()=>{const t=sc.querySelectorAll('.grp')[n];sc.scrollTo({top:t.offsetTop-sc.offsetTop-4,behavior:'smooth'})};chips.append(b)});
  for(const d of DATA.decks){if(d.group!==g){g=d.group;sc.append(el(`<div class="grp">${esc(g)}</div>`))}
    const n=d.type==='glossary'?d.terms.length:d.cards.length, m=d.cards?count(d):0;
    const b=el(`<button class="deck"><span class="t"><b>${esc(d.title)}</b>${d.sub?`<small>${esc(d.sub)}</small>`:''}${d.cards?`<div class="bar"><i style="width:${100*m/n}%"></i></div>`:''}</span><span class="n">${d.cards?m+' / '+n:n}</span></button>`);
    b.onclick=()=>go(d.id);sc.append(b)}
  const r=el('<button class="deck"><span class="t"><small>Reset all progress on this phone</small></span></button>');
  r.onclick=()=>{if(confirm('Reset all progress?')){done={};ls('done',null);ls('pos',null);home()}};
  sc.append(el('<div class="grp">Tip: Share, then Add to Home Screen, for full screen and offline use.</div>'),r);
  app.append(head,chips,sc);sc.scrollTop=ls('top')||0;sc.onscroll=()=>ls('top',sc.scrollTop);
}

function openDeck(d){
  let q=d.cards.slice();
  if(d.type!=='case'){const a=q.filter(c=>!done[c.id]);q=a.length?a.concat(q.filter(c=>done[c.id])):q}
  S={d,q,i:0,flip:false};
  const p=(ls('pos')||{})[d.id]; if(d.type==='case'&&p<q.length)S.i=p;
  app.innerHTML='';
  app.append(el(`<header><button class="ib" id="bk" aria-label="All sets">&#8249; Sets</button><h1></h1><button class="ib" id="tm" aria-label="Answer timer">Timer</button><button class="ib" id="pl" aria-label="Play this card">Play</button><button class="ib" id="hf" aria-label="Hands-free play">Auto</button></header>`),
    el('<div class="prog"><i></i></div>'),el('<div id="stage"></div>'),el('<nav></nav>'));
  app.querySelector('h1').textContent=d.title;
  app.querySelector('#bk').onclick=back;
  app.querySelector('#tm').onclick=timer;
  app.querySelector('#pl').onclick=()=>audio(false);
  app.querySelector('#hf').onclick=()=>audio(true);
  swipe(app.querySelector('#stage'));render();
}
function render(){
  const {d,q,i,flip}=S,st=app.querySelector('#stage'),nv=app.querySelector('nav');
  app.querySelector('.prog i').style.width=(100*i/q.length)+'%';st.innerHTML='';nv.innerHTML='';
  const btn=(t,cls,fn,lab)=>{const b=el(`<button class="${cls}"${lab?` aria-label="${lab}"`:''}>${t}</button>`);b.onclick=fn;nv.append(b)};
  if(i>=q.length){st.append(el(`<div class="card"><div class="end"><div class="q">End of set</div><p class="sub">${count(d)} of ${d.cards.length} marked Got it.</p></div></div>`));
    btn('Again from start','',()=>openDeck(d));btn('All sets','on',back);return}
  const c=q[i], fig=c.fig?`<div class="fig">${c.fig}</div>`:'';
  const inner=flip?`<p class="qs">${c.q}</p>${c.figtop||''}${c.a&&c.a.length?`<ul>${c.a.map(x=>`<li>${x}</li>`).join('')}</ul>`:''}${c.figb?`<div class="fig">${c.figb}</div>`:''}${c.tip?`<div class="tip"><b>${c.tiplabel||"Tip"}.</b> ${c.tip}</div>`:''}${c.src?`<p class="src">${c.src}</p>`:''}`
    :`<div class="wrap">${c.k?`<div class="kicker">${c.k}</div>`:''}<div class="q">${c.q}</div>${c.sub?`<p class="sub">${c.sub}</p>`:''}${fig}</div>`;
  const card=el(`<div class="card ${flip?'back':'front'}"><div class="body">${inner}</div><div class="foot"><span>${i+1} of ${q.length}${done[c.id]?' · Got it':''}</span>${flip&&c.full?'<button class="more">Full answer</button>':(flip?'':'<span>Tap to flip</span>')}</div></div>`);
  st.append(card);
  card.onclick=e=>{if(e.target.closest('.more'))return sheet(c);if(moved)return;stopAudio();S.flip=!S.flip;render()};
  btn('&#8249;','arrow',()=>step(-1),'Previous card');
  if(flip){btn('Again','again',()=>mark(false));btn('Got it','got',()=>mark(true))}
  else btn('Show answer','on',()=>{stopAudio();S.flip=true;render()});
  btn('&#8250;','arrow',()=>step(1),'Next card');
  fit(card);
}
/* shrink type until the card fits; scroll only as a last resort */
function fit(card){const b=card.querySelector('.body');let s=innerWidth>=700&&innerHeight>=600?23:19;card.style.fontSize=s+'px';
  const qs=b.querySelector('.qs');if(qs&&b.scrollHeight>b.clientHeight+1)qs.remove();
  const over=()=>b.scrollHeight>b.clientHeight+1,svgs=[...b.querySelectorAll('.fig svg')];
  const shrink=min=>{if(!svgs.length)return;min/=svgs.length>1?1.6:1;let h=Math.max(...svgs.map(v=>v.getBoundingClientRect().height));while(over()&&h>min){h-=10;svgs.forEach(v=>v.style.maxHeight=h+'px')}};
  shrink(220);while(over()&&s>15){s-=.5;card.style.fontSize=s+'px'}shrink(150);
  if(b.scrollHeight>b.clientHeight+1){card.classList.add('scrolls');const w=b.querySelector('.wrap');if(w)w.style.margin='0'}
  card.dataset.size=s}
function step(n){stopAudio();stopTimer();const j=S.i+n;if(j<0||j>S.q.length)return;S.i=j;S.flip=false;keep();render()}
function keep(){if(S.d.type==='case'){const p=ls('pos')||{};p[S.d.id]=S.i<S.q.length?S.i:0;ls('pos',p)}}
function mark(ok){const c=S.q[S.i];if(ok)done[c.id]=1;else{delete done[c.id];if(S.d.type!=='case'){S.q.splice(Math.min(S.i+4,S.q.length),0,c);S.q.splice(S.i,1);ls('done',done);stopAudio();S.flip=false;if(S.q[S.i]===c)S.i++;return render()}}ls('done',done);step(1)}
let moved=false;
function swipe(n){let x,y;n.addEventListener('touchstart',e=>{x=e.touches[0].clientX;y=e.touches[0].clientY;moved=false},{passive:true});
  n.addEventListener('touchmove',e=>{if(Math.abs(e.touches[0].clientX-x)>12||Math.abs(e.touches[0].clientY-y)>12)moved=true},{passive:true});
  n.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;if(Math.abs(dx)>60&&Math.abs(dx)>1.5*Math.abs(dy))step(dx<0?1:-1);setTimeout(()=>moved=false,50)},{passive:true})}
addEventListener('keydown',e=>{const sh=document.querySelector('.sheet');if(sh){if(e.key==='Escape')sh.querySelector('button').click();return}if(!S||!app.querySelector('#stage'))return;if(e.key==='ArrowRight')step(1);else if(e.key==='ArrowLeft')step(-1);else if(e.key===' '){e.preventDefault();S.flip=!S.flip;render()}});
addEventListener('resize',()=>S&&app.querySelector('#stage')&&render());
function sheet(c){stopAudio();const s=el(`<div class="sheet"><header><h1>Full answer</h1><button class="ib on">Close</button></header><div class="scroll"><h2>${c.q}</h2>${c.full}</div></div>`);
  s.querySelector('button').onclick=()=>s.remove();app.append(s)}

/* answer timer: counts up, marks 2:00 */
let T=null;
function timer(){if(T)return stopTimer();const b=app.querySelector('#tm'),t0=Date.now();b.classList.add('on');
  const tick=()=>{const s=Math.floor((Date.now()-t0)/1000);b.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');if(s===120&&navigator.vibrate)navigator.vibrate(300)};tick();T=setInterval(tick,500)}
function stopTimer(){if(!T)return;clearInterval(T);T=null;const b=app.querySelector('#tm');if(b){b.classList.remove('on');b.textContent='Timer'}}

/* listening mode */
let A=0,wake=null;
const plain=h=>{const d=document.createElement('div');d.innerHTML=String(h||'').replace(/<svg[\s\S]*?<\/svg>/g,'').replace(/<\/(li|p|div|tr|b|h3)>/g,'. $&').replace(/×/g,' times ').replace(/≈/g,' about ').replace(/−/g,' minus ').replace(/÷/g,' divided by ');return d.textContent.replace(/\$([\d,.]+)\s?([kMBT])\b/g,(m,n,u)=>n+' '+{k:'thousand',M:'million',B:'billion',T:'trillion'}[u]+' dollars').replace(/\.\s*\./g,'.')};
function say(t,run){return new Promise(res=>{if(run!==A)return res();const parts=t.match(/[^.!?;]+[.!?;]*(?=\s|$)|\S[\s\S]*?(?=\s|$)/g)||[t];let i=0;
  const next=()=>{if(run!==A||i>=parts.length)return res();const u=new SpeechSynthesisUtterance(parts[i++]);u.lang='en-US';u.rate=1;u.onend=next;u.onerror=()=>res();window._u=u;speechSynthesis.speak(u)};next()})}
const pause=(ms,run)=>new Promise(r=>run===A?setTimeout(r,ms):r());
async function audio(auto){
  const pl=app.querySelector('#pl'),hf=app.querySelector('#hf'),wasOn=(auto?hf:pl).classList.contains('on');
  stopAudio();if(wasOn||!('speechSynthesis'in window))return;
  const run=A;(auto?hf:pl).classList.add('on');(auto?hf:pl).textContent='Stop';
  if(auto&&navigator.wakeLock)navigator.wakeLock.request('screen').then(w=>wake=w).catch(()=>{});
  speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  while(run===A&&S&&S.i<S.q.length){const c=S.q[S.i];if(S.flip){S.flip=false;render()}
    await say(plain(`<p>${c.q}</p><p>${c.sub||''}</p>`),run);await pause(auto?6000:4000,run);if(run!==A)return;
    S.flip=true;render();await say(plain((c.figtop||'')+(c.a||[]).map(x=>`<li>${x}</li>`).join('')+(c.figb||'')+(c.tip?`<p>Tip. ${c.tip}</p>`:'')),run);
    if(!auto)break;await pause(2500,run);if(run!==A)return;S.i++;S.flip=false;keep();render()}
  if(run===A)stopAudio();
}
function stopAudio(){A++;if('speechSynthesis'in window)speechSynthesis.cancel();if(wake){wake.release().catch(()=>{});wake=null}
  const pl=app.querySelector('#pl'),hf=app.querySelector('#hf');if(pl){pl.classList.remove('on');pl.textContent='Play'}if(hf){hf.classList.remove('on');hf.textContent='Auto'}}

function glossary(d){S=null;app.innerHTML='';
  const head=el(`<header><button class="ib">&#8249; Sets</button><h1>${esc(d.title)}</h1></header>`);head.querySelector('button').onclick=back;
  const box=el('<div style="padding:0 14px 8px"><input type="search" placeholder="Search a short form, word or Chinese" autocapitalize="none" autocorrect="off" aria-label="Search"></div>');
  const sc=el('<div class="scroll"></div>');
  const draw=v=>{v=v.trim().toLowerCase();const hit=d.terms.filter(t=>!v||t.join(' ').toLowerCase().includes(v));
    if(v)hit.sort((a,b)=>(b[0].toLowerCase().startsWith(v))-(a[0].toLowerCase().startsWith(v)));
    sc.innerHTML=hit.map(t=>`<div class="term"><b>${t[0]}</b>${t[2]?' · '+t[2]:''}<div>${t[1]}</div>${t[3]?`<div><i>${t[3]}</i></div>`:''}</div>`).join('')||'<p class="sub">No match.</p>';sc.scrollTop=0};
  box.firstChild.oninput=e=>draw(e.target.value);app.append(head,box,sc);draw('')}

if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
start();
