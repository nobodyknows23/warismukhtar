'use strict';
const el = id => document.getElementById(id);
const show = msg => { el('status').textContent = msg; };
const sessionKey='darz-admin-v1';
let now, startHour;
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
let token, data, expiry;
function reset(message) {
  clearTimeout(expiry);
  remember(null);
  token=null;
  data=null;
  el('dashboard').hidden=true;
  el('login').hidden=false;
  for(const id of ['totals','days','weeks','months','hours','devices','countries','regions','period']) el(id).replaceChildren();
  el('coverage').textContent=el('hourNote').textContent='';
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
    col.append(node('b',count===null?'—':count),bar,node('div',label));
    return col;
  }));
  if(current)chart.scrollLeft=current.offsetLeft-chart.offsetLeft-chart.clientWidth*.65;
  else chart.scrollLeft=chart.scrollWidth;
}
function renderHours(){
  const day=el('day').value;
  if(!day || !el('day').validity.valid){el('hours').replaceChildren();el('hourNote').textContent='Choose a date within the recorded period.';return;}
  const counts=data[day.slice(0,7)]?.hours||{};
  const values=Array.from({length:24},(_,i)=>{
    const label=String(i).padStart(2,'0'),hour=day+'T'+label;
    const available=startHour && hour>=startHour && hour<=now.slice(0,13);
    return [label,available?(counts[hour]||0):null,hour===now.slice(0,13)];
  });
  bars('hours',values);
  el('hourNote').textContent=values.some(v=>v[1]!==null)?
    values.reduce((sum,v)=>sum+(v[1]||0),0)+' visits · 00–23 IST':'No history available.';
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
  const days=Array.from({length:7},(_,i)=>[fmt(dateAt(i-6)).replace(' ','\n'),sum(i-6,i-6),i===6]);
  const weeks=Array.from({length:8},(_,i)=>{
    const d=monday+7*(i-7);
    return [fmt(dateAt(d)),sum(d,Math.min(d+6,0)),i===7];
  });
  return {days,weeks,week:sum(monday,0),today:sum(0,0)};
}
const india={
  AN:'Andaman and Nicobar Islands',AP:'Andhra Pradesh',AR:'Arunachal Pradesh',AS:'Assam',
  BR:'Bihar',CH:'Chandigarh',CT:'Chhattisgarh',CG:'Chhattisgarh',DL:'Delhi',
  DH:'Dadra and Nagar Haveli and Daman and Diu',GA:'Goa',GJ:'Gujarat',HR:'Haryana',
  HP:'Himachal Pradesh',JK:'Jammu and Kashmir',JH:'Jharkhand',KA:'Karnataka',KL:'Kerala',
  LA:'Ladakh',LD:'Lakshadweep',MP:'Madhya Pradesh',MH:'Maharashtra',MN:'Manipur',
  ML:'Meghalaya',MZ:'Mizoram',NL:'Nagaland',OD:'Odisha',OR:'Odisha',PY:'Puducherry',
  PB:'Punjab',RJ:'Rajasthan',SK:'Sikkim',TN:'Tamil Nadu',TG:'Telangana',TS:'Telangana',
  TR:'Tripura',UP:'Uttar Pradesh',UT:'Uttarakhand',UK:'Uttarakhand',WB:'West Bengal'
};
function details(){
  const month=data[el('period').value];
  for(const id of ['devices','countries','regions']){
    const items=Object.entries(month?.[id]||{}).sort((a,b)=>b[1]-a[1]);
    el(id).replaceChildren();
    if(!items.length) el(id).append(node('p',id==='regions'?'No regions meet the threshold yet.':'No visits recorded.'));
    for(const [key,count] of items){
      const row=node('div',undefined,'row');
      let label=key;
      if(id==='countries'&&key!=='Unknown'&&Intl.DisplayNames) label=new Intl.DisplayNames(['en'],{type:'region'}).of(key);
      if(id==='regions'){
        const [country,region]=key.split('-');
        if(country==='IN' && india[region]) label=india[region]+', India';
        else if(Intl.DisplayNames) label=new Intl.DisplayNames(['en'],{type:'region'}).of(country)+' · '+region;
      }
      row.append(node('div',label),node('b',count));
      el(id).append(row);
    }
  }
}
async function refresh(initial){
  const session=token;
  const stats=initial||await call('stats');
  if(!session||token!==session)return;
  data=stats.months;
  now=new Date(stats.now+19800000).toISOString();
  setDeadline(stats.expires-stats.now);
  const day=now.slice(0,10),month=day.slice(0,7),summary=stats.summary;
  startHour=summary.firstHour;
  const series=trends(data,now,startHour);
  const cards={'Total visitors · est.':summary.browserStart?summary.browsers:'—','Total visits':summary.visits,
    'This hour':data[month]?.hours[now.slice(0,13)]||0,Today:series.today??0,
    'This week':series.week??0,'This month':data[month]?.total||0};
  el('coverage').textContent=(startHour?'Visits since '+startHour.slice(0,10)+'. ':'No recorded visits yet. ')+
    (summary.browserStart?'Visitors count first-seen browsers since '+summary.browserStart.slice(0,10)+'. ':'Browser counts start with the first eligible visit. ')+
    'Clearing storage or switching devices can count someone again. A dash means no coverage. Current periods are incomplete.';
  const previous=el('period').value;
  el('period').replaceChildren();
  const months=Array.from({length:12},(_,i)=>{
    const date=new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-12+i,1));
    const key=date.toISOString().slice(0,7),count=data[key]?.total||0;
    const label=date.toLocaleString('en-IN',{month:'short',year:'2-digit',timeZone:'UTC'});

    if(startHour && key>=startHour.slice(0,7))el('period').prepend(new Option(label,key));
    return [label,startHour && key>=startHour.slice(0,7)?count:null,key===month];
  });
  el('period').value=data[previous]?previous:month;
  el('totals').replaceChildren(...Object.entries(cards).map(([title,value])=>{
    const box=node('div',undefined,'card');
    box.append(node('small',title.toUpperCase()),node('strong',value));
    return box;
  }));
  el('day').max=day;
  el('day').min=new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-12,1)).toISOString().slice(0,10);
  if(startHour && startHour.slice(0,10)>el('day').min)el('day').min=startHour.slice(0,10);
  if(!el('day').value || !el('day').validity.valid)el('day').value=day;
  el('login').hidden=true;
  el('dashboard').hidden=false;
  bars('days',series.days);
  bars('weeks',series.weeks);
  bars('months',months);
  renderHours();details();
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
el('day').onchange=renderHours;
el('period').onchange=details;

try { token=sessionStorage.getItem(sessionKey); } catch (_) {}
if(token){
  el('login').hidden=true;
  show('Restoring session…');
  refresh().catch(err=>{
    el('login').hidden=false;
    show(err.message);
  });
}
