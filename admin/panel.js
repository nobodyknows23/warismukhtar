'use strict';
const el = id => document.getElementById(id);
const show = msg => { el('status').textContent = msg; };
const sessionKey='darz-admin-v1';

function remember(value){
  try {
    if(value) sessionStorage.setItem(sessionKey,value);
    else sessionStorage.removeItem(sessionKey);
  } catch (_) {}
}
function setDeadline(ms){
  clearTimeout(expiry);
  expiry=setTimeout(()=>reset('Session ended. Sign in again.'),Math.max(0,ms));
}
let token, expiry;
function reset(message) {
  clearTimeout(expiry);
  remember(null);
  token=null;
  el('dashboard').hidden=true;
  el('login').hidden=false;
  for(const id of ['totals','weeks','months','hours','coverage']) el(id).replaceChildren();
  el('change').reset();
  el('login').reset();
  show(message);
}
async function call(action,password) {
  const res=await fetch('https://darzz-visitor-stats.vercel.app/api/visits',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,token,password,version:2}),cache:'no-store',credentials:'omit'
  });
  if(res.status===401) {
    if(action!=='login') reset('');
    throw Error(action==='login'?'Incorrect password.':'Session ended. Please sign in again.');
  }
  if(res.status===429) throw Error('Too many attempts. Try again in 15 minutes.');
  if(!res.ok) throw Error('Service unavailable. Try again shortly.');
  return res.json();
}
function node(tag,text,cls) {
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function bars(id,values) {
  const max=Math.max(1,...values.map(v=>v[1]||0));
  const chart=el(id);
  let current;
  chart.replaceChildren(...values.map(([label,count,active])=>{
    const col=node('div',undefined,'bar'),bar=node('i');
    if(count===null)col.classList.add('missing');
    if(active){current=col;col.classList.add('current');}
    bar.style.height=(count?120*count/max:0)+'px';
    col.append(node('b',count===null?'—':count),bar,node('span',label));
    return col;
  }));
  if(current)chart.scrollLeft=current.offsetLeft-chart.offsetLeft-chart.clientWidth*.65;
  else chart.scrollLeft=chart.scrollWidth;
}
function trends(months,iso,first){
  const day=iso.slice(0,10);
  const base=new Date(day+'T00:00:00Z');
  const dateAt=i=>new Date(+base+86400000*i).toISOString().slice(0,10);
  const fmt=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  const byDay={};
  for(const m of Object.values(months))for(const [h,n] of Object.entries(m.hours)){
    const d=h.slice(0,10);
    byDay[d]=(byDay[d]||0)+n;
  }
  function sum(from,to){
    if(!first||dateAt(to)<first.slice(0,10))return null;
    let n=0;
    for(let i=from;i<=to;i++)n+=byDay[dateAt(i)]||0;
    return n;
  }
  const monday=-((base.getUTCDay()+6)%7);
  const weeks=Array.from({length:8},(_,i)=>{
    const d=monday+7*(i-7);
    return [fmt(dateAt(d)).replace(' ','\n'),sum(d,Math.min(d+6,0)),i===7];
  });
  return weeks;
}
async function refresh(initial){
  const session=token;
  const stats=initial||await call('stats');
  if(!session||token!==session)return;
  const data=stats.months, summary=stats.summary;
  const now=new Date(stats.now+19800000).toISOString();
  setDeadline(stats.expires-stats.now);
  const day=now.slice(0,10),month=day.slice(0,7),startHour=summary.firstHour;
  const hours=Array.from({length:24},(_,i)=>{
    const label=String(i).padStart(2,'0'),key=day+'T'+label;
    const covered=startHour && key>=startHour && key<=now.slice(0,13);
    return [label,covered?(data[month]?.hours[key]||0):null,key===now.slice(0,13)];
  });
  const months=Array.from({length:12},(_,i)=>{
    const date=new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-12+i,1));
    const key=date.toISOString().slice(0,7),count=data[key]?.total||0;
    const label=date.toLocaleString('en-IN',{month:'short',year:'2-digit',timeZone:'UTC'});

    return [label.replace(' ','\n'),startHour && key>=startHour.slice(0,7)?count:null,key===month];
  });
  el('totals').replaceChildren(
    node('strong',summary.browserStart?summary.browsers.toLocaleString('en-IN'):'—'),
    node('span','estimated visitors'),node('strong',summary.visits.toLocaleString('en-IN')),node('span','total visits')
  );
  el('coverage').textContent='Visitors are estimated by browser. A dash means no data.';
  el('login').hidden=true;
  el('dashboard').hidden=false;
  bars('hours',hours);
  bars('weeks',trends(data,now,startHour));
  bars('months',months);
  show('Updated '+now.slice(11,16)+' IST');
}
function bind(id,event,fn){
  el(id).addEventListener(event,async e=>{
    e.preventDefault();
    const btn=e.currentTarget.querySelector('button')||e.currentTarget;
    btn.disabled=true;
    try {await fn();} catch(err){show(err.message);el('status').scrollIntoView();}
    finally {btn.disabled=false;}
  });
}
bind('login','submit',async()=>{
  show('Signing in…');
  const pass=el('password').value;
  el('login').reset();
  const first=await call('login',pass);
  token=first.token;
  remember(token);
  await refresh(first);
});
bind('change','submit',async()=>{
  if(el('newpass').value!==el('repeat').value)throw Error('Passwords must match.');
  await call('change',el('newpass').value);
  reset('Password updated. Sign in with your new password.');
  window.scrollTo(0,0);
});
bind('exit','click',async()=>{
  try{await call('logout');} finally{reset('Signed out.');}
});
bind('reload','click',refresh);
try { token=sessionStorage.getItem(sessionKey); } catch (_) {}
if(token){
  el('login').hidden=true;
  show('Restoring session…');
  refresh().catch(err=>{
    el('login').hidden=false;
    show(err.message);
  });
}
