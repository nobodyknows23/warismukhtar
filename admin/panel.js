'use strict';
const el = id => document.getElementById(id);
const show = msg => { el('status').textContent = msg; };
const today = () => new Date(Date.now()+19800000).toISOString();
let token, data, expiry;
function reset(message) {
  clearTimeout(expiry);
  token=null;
  data=null;
  el('dashboard').hidden=true;
  el('login').hidden=false;
  for(const id of ['totals','months','hours','devices','countries','regions','period']) el(id).replaceChildren();
  el('hourNote').textContent='';
  el('change').reset();
  el('login').reset();
  show(message);
}
async function call(action,password) {
  const res=await fetch('https://darzz-visitor-stats.vercel.app/api/visits',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,token,password}),cache:'no-store',credentials:'omit'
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
  const max=Math.max(1,...values.map(x=>x[1]));
  el(id).replaceChildren(...values.map(([label,count])=>{
    const col=node('div',undefined,'bar'),bar=node('i');
    bar.style.height=(count?Math.max(3,120*count/max):1)+'px';
    col.append(node('b',count),bar,node('div',label));
    return col;
  }));
}
function renderHours(){
  const day=el('day').value;
  const counts=data[day.slice(0,7)]?.hours||{};
  const values=Array.from({length:24},(_,i)=>{
    const h=String(i).padStart(2,'0');
    return [h,counts[day+'T'+h]||0];
  });
  bars('hours',values);
  el('hourNote').textContent=values.reduce((sum,v)=>sum+v[1],0)+' visits · 00–23 IST';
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
async function refresh(){
  const session=token;
  const stats=await call('stats');
  if(!session||token!==session)return;
  data=stats;
  const now=today(),day=now.slice(0,10),month=day.slice(0,7);
  const hours=data[month]?.hours||{};
  const daily=Object.entries(hours).reduce((n,[k,v])=>n+(k.startsWith(day)?v:0),0);
  const cards={'This hour':hours[now.slice(0,13)]||0,Today:daily,'This month':data[month]?.total||0,'Last 12 months':0};
  const previous=el('period').value;
  el('period').replaceChildren();
  const months=Array.from({length:12},(_,i)=>{
    const date=new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-12+i,1));
    const key=date.toISOString().slice(0,7),count=data[key]?.total||0;
    const label=date.toLocaleString('en-IN',{month:'short',year:'2-digit',timeZone:'UTC'});
    cards['Last 12 months']+=count;
    el('period').prepend(new Option(label,key));
    return [label,count];
  });
  el('period').value=previous||month;
  el('totals').replaceChildren(...Object.entries(cards).map(([title,value])=>{
    const box=node('div',undefined,'card');
    box.append(node('small',title.toUpperCase()),node('strong',value));
    return box;
  }));
  el('day').max=day;
  el('day').min=new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-12,1)).toISOString().slice(0,10);
  if(!el('day').value)el('day').value=day;
  bars('months',months);
  renderHours();details();
  el('login').hidden=true;
  el('dashboard').hidden=false;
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
  token=(await call('login',pass)).token;
  clearTimeout(expiry);
  expiry=setTimeout(()=>reset('Session ended.'),3600000);
  await refresh();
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
