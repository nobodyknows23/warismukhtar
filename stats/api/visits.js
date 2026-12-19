import {get, put} from '@vercel/blob';
import {randomBytes, scrypt, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';

const derive = promisify(scrypt);
const random = () => randomBytes(32).toString('hex');
const digest = token => createHash('sha256').update(token).digest('hex');
async function hash(password, salt = random()) {
  const key = await derive(password, salt, 64, {N:131072,maxmem:256*1024*1024});
  return salt + '.' + key.toString('hex');
}
async function read(path) {
  const obj = await get(path, {access:'private',useCache:false});
  if (!obj) return {data:{}};
  if (!obj.blob.etag) throw Error('Missing version');
  return {data:await new Response(obj.stream).json(),etag:obj.blob.etag};
}
async function update(path, change) {
  for (let attempt=0; attempt<5; attempt++) {
    const {data,etag} = await read(path);
    const result = await change(data);
    if (result.skip) return result;
    try {
      await put(path,JSON.stringify(data),{
        access:'private',addRandomSuffix:false,contentType:'application/json',
        ...(etag ? {allowOverwrite:true,ifMatch:etag} : {allowOverwrite:false})
      });
      return result;
    } catch(e) {
      if (attempt===4 || !/precondition|already exists|condition failed|etag/i.test(e.name+' '+e.message)) throw e;
      await new Promise(r=>setTimeout(r,50+Math.random()*150));
    }
  }
}
const origins = new Set(['https://darzz.in','https://www.darzz.in','https://warismukhtar.onrender.com']);
function recent(data) {
  const now=new Date(Date.now()+19800000);
  const start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-11,1)).toISOString().slice(0,7);
  for (const key of Object.keys(data)) if(key<start) delete data[key];
  return data;
}
const authFile='security.json', countFile='visits.json';
const ok = (a,t) => a.expires>Date.now() && typeof t==='string' && digest(t)===a.session;
const denied = {skip:true,status:401};
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Vary','Origin');
  try {
    if (req.method==='GET') {
      const ready = Boolean(process.env.INITIAL_HASH && process.env.BLOB_READ_WRITE_TOKEN);
      return res.status(ready ? 200 : 503).json({ready});
    }
    if (!origins.has(req.headers.origin)) return res.status(403).end();
    res.setHeader('Access-Control-Allow-Origin',req.headers.origin);
    res.setHeader('Access-Control-Allow-Headers','Content-Type');
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
    if (req.method==='OPTIONS') return res.status(204).end();
    if (req.method!=='POST') return res.status(405).end();
    if (req.body==='visit') {
      if (/bot|spider|crawler|preview/i.test(req.headers['user-agent']||'')) return res.status(204).end();
      const iso = new Date(Date.now()+19800000).toISOString();
      const month = iso.slice(0,7), hour=iso.slice(0,13);
      const code=req.headers['x-vercel-ip-country'];
      const country=/^[A-Z]{2}$/.test(code||'')?code:'Unknown';
      const region=req.headers['x-vercel-ip-country-region'];
      const area=country!=='Unknown' && typeof region==='string' && /^[A-Z0-9]{1,3}$/.test(region)
        ? country+'-'+region : null;
      const ua=req.headers['user-agent']||'';
      const device=/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)?'Tablet':/Mobile|iPhone/i.test(ua)?'Mobile':'Desktop';
      await update(countFile, data=>{
        const m=data[month]??={total:0,hours:{},countries:{},devices:{}};
        m.total++;
        if (area) {
          m.regions ??= {};
          m.regions[area]=(m.regions[area]||0)+1;
        }
        for (const [group,key] of [[m.hours,hour],[m.countries,country],[m.devices,device]]) group[key]=(group[key]||0)+1;
        recent(data);
        return {};
      });
      return res.status(204).end();
    }
    if (!req.headers['content-type']?.startsWith('application/json')) return res.status(400).end();
    const {action,password,token}=req.body||{};
    if (action==='stats') {
      if (!ok((await read(authFile)).data,token)) return res.status(401).end();
      const stats=recent((await read(countFile)).data);
      // Omit sparse groups before returning any data to the dashboard.
      for (const month of Object.values(stats)) {
        month.regions=Object.fromEntries(Object.entries(month.regions||{}).filter(([,n])=>n>=5));
      }
      return res.json(stats);
    }
    if (!['login','change','logout'].includes(action)) return res.status(400).end();
    if(action!=='logout' && (typeof password!=='string'||password.length>128||!password||(action==='change'&&password.length<12))) return res.status(400).end();
    const result=await update(authFile, async a=>{
      if (action==='login') {
        if (a.blocked>Date.now()) return {skip:true,status:429};
        const expected=a.hash||process.env.INITIAL_HASH;
        const supplied=await hash(password,expected.split('.')[0]);
        if (!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))) {
          a.failures=(a.failures||0)+1;
          if(a.failures>=5){a.blocked=Date.now()+900000;a.failures=0;}
          return {status:a.blocked>Date.now()?429:401};
        }
        a.failures=0;
        const session=random();
        a.session=digest(session);
        a.expires=Date.now()+3600000;
        return {token:session};
      }
      if (!ok(a,token)) return denied;
      if(action==='change') a.hash=await hash(password);
      delete a.session;
      delete a.expires;
      return {};
    });
    if(result.status) return res.status(result.status).end();
    return res.json(result);
  } catch(e) {
    console.error('Analytics unavailable',e.name);
    return res.status(503).json({ready:false});
  }
}
