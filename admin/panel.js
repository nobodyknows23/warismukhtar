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
  clearDetail();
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
function openDetail(title,total,note,rows=[],back=null) {
  const dialog=el('inspector');
  const body=el('breakdown');
  el('detailTitle').textContent=title;
  el('detailCount').textContent=total;
  el('detailNote').textContent=note;
  const prev=el('previous');
  prev.hidden=!back;
  prev.onclick=back;
  body.replaceChildren();
  for(const [label,n,go] of rows){
    const row=node(go?'button':'div',undefined,'row');
    row.append(node('span',label),node('b',n+(go?'  ›':'')));
    if(go)row.onclick=go;
    body.append(row);
  }
  if(!dialog.open)dialog.showModal();
  body.scrollTop=0;
  el('detailTitle').focus();
}
function clearDetail(){
  const dialog=el('inspector');
  if(dialog.open)dialog.close();
  el('previous').onclick=null;
  for(const key of ['detailTitle','detailCount','detailNote','breakdown'])el(key).replaceChildren();
}
el('dismiss').onclick=clearDetail;
el('inspector').addEventListener('cancel',clearDetail);
const visits=n=>n.toLocaleString('en-IN')+(n===1?' visit':' visits');
function dateLabel(day){
  return new Date(day+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
}
function hourDetail(hour,back){
  const m=data[hour.slice(0,7)];
  const total=m?.hours[hour]||0;
  const minutes=Object.entries(m?.minutes?.[hour]||{}).sort(([a],[b])=>a.localeCompare(b));
  const older=total-minutes.reduce((sum,[,n])=>sum+n,0);
  const rows=minutes.map(([min,n])=>[hour.slice(11)+':'+min+' IST',visits(n)]);
  if(older>0)rows.push(['Minute unavailable',visits(older)]);
  const end=hour===now.slice(0,13)?now.slice(11,16):hour.slice(11)+':59';
  openDetail(dateLabel(hour.slice(0,10)),visits(total),
    hour.slice(11)+':00 – '+end+' IST · '+(total?'Grouped by the minute the server received each visit.':'No visits recorded in this hour.'),rows,back);
}
function rangeDetail(title,total,from,to,back,level='days'){
  const single=level==='hours';
  const again=()=>rangeDetail(title,total,from,to,back,level);
  const grouped={};
  for(const m of Object.values(data)){
    for(const [hour,n] of Object.entries(m.hours)){
      const d=hour.slice(0,10);
      if(d<from||d>to)continue;
      const key=single?hour:d;
      grouped[key]=(grouped[key]||0)+n;
    }
  }
  const rows=Object.entries(grouped).sort(([a],[b])=>b.localeCompare(a)).map(([key,n])=>
    single?[key.slice(11)+':00 IST',visits(n),()=>hourDetail(key,again)]:
    [dateLabel(key),visits(n),()=>rangeDetail(dateLabel(key),n,key,key,again,'hours')]);
  const range=single?'':dateLabel(from)+' – '+dateLabel(to)+' · ';
  openDetail(title,visits(total),range+(rows.length?'Select an active '+(single?'hour':'day')+' for details. Times in IST.':'No visits recorded.'),rows,back);
}
function monthDetail(month,back){
  const first=month+'-01';
  const last=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
  const title=new Date(first+'T00:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  rangeDetail(title,data[month]?.total||0,first,last<now.slice(0,10)?last:now.slice(0,10),back);
}
function overview(summary,visitor){
  if(visitor){
    openDetail('Estimated visitors',summary.browserStart?summary.browsers+' browsers':'No data yet',
      summary.browserStart?'First-seen browsers since '+dateLabel(summary.browserStart.slice(0,10))+'. A browser is counted again if its storage is cleared. Individual identities and visit times are not linked to this estimate.':'No eligible browser has been recorded.');
    return;
  }
  const rows=Object.keys(data).sort().reverse().map(key=>[key,visits(data[key].total),()=>monthDetail(key,()=>overview(summary,false))]);
  openDetail('Total visits',visits(summary.visits),'Select a month to explore its days and hours. Details cover up to 12 months.',rows);
}

function bars(id,values) {
  const max=Math.max(1,...values.map(v=>v[1]||0));
  const chart=el(id);
  let current;
  chart.replaceChildren(...values.map(([label,count,active,from,to])=>{
    const col=node('button',undefined,'bar'),bar=node('i');
    if(count===null){
      col.disabled=true;
      col.classList.add('missing');
    } else {
      col.onclick=()=>{
        if(id==='hours')hourDetail(from);
        else if(id==='months')monthDetail(from);
        else rangeDetail(id==='days'?dateLabel(from):'Week of '+dateLabel(from),count,from,to,null,id==='days'?'hours':'days');
      };
    }
    if(active){current=col;col.classList.add('current');}
    bar.style.height=(count?120*count/max:0)+'px';
    col.append(node('b',count===null?'—':count),bar,node('span',label));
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
    return [label,available?(counts[hour]||0):null,hour===now.slice(0,13),hour];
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
  const days=Array.from({length:7},(_,i)=>[fmt(dateAt(i-6)).replace(' ','\n'),sum(i-6,i-6),i===6,dateAt(i-6),dateAt(i-6)]);
  const weeks=Array.from({length:8},(_,i)=>{
    const d=monday+7*(i-7);
    return [fmt(dateAt(d)),sum(d,Math.min(d+6,0)),i===7,dateAt(d),dateAt(Math.min(d+6,0))];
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
      const row=node('button',undefined,'row');
      let label=key;
      if(id==='countries'&&key!=='Unknown'&&Intl.DisplayNames) label=new Intl.DisplayNames(['en'],{type:'region'}).of(key);
      if(id==='regions'){
        const [country,region]=key.split('-');
        if(country==='IN' && india[region]) label=india[region]+', India';
        else if(Intl.DisplayNames) label=new Intl.DisplayNames(['en'],{type:'region'}).of(country)+' · '+region;
      }
      row.append(node('span',label),node('b',count+'  ›'));
      row.onclick=()=>openDetail(label,visits(count),el('period').value+' · '+(100*count/month.total).toFixed(1)+'% of monthly visits. This category is counted separately from visit times.');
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
    return [label,startHour && key>=startHour.slice(0,7)?count:null,key===month,key];
  });
  el('period').value=data[previous]?previous:month;
  el('totals').replaceChildren(...Object.entries(cards).map(([title,value])=>{
    const box=node('button',undefined,'card');
    box.onclick=()=>{
      if(title.startsWith('Total'))overview(summary,title.startsWith('Total visitors'));
      else if(title==='This hour')hourDetail(now.slice(0,13));
      else if(title==='Today')rangeDetail(dateLabel(day),value,day,day,null,'hours');
      else if(title==='This week')rangeDetail(title,value,series.weeks.at(-1)[3],day);
      else monthDetail(month);
    };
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
