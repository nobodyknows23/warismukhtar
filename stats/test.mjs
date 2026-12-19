import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const code=readFileSync('stats/api/visits.js','utf8').replace("import {get, put} from '@vercel/blob';",`
const db = new Map();
const get=async p=>db.get(p);
const put=async (p,stream,opt)=>{
  if(db.get(p)?.blob.etag!==opt.ifMatch)throw new Error('etag mismatch');
  db.set(p,{stream,blob:{etag:Math.random().toString()}});
};`);
const mod=await import('data:text/javascript;base64,'+Buffer.from(code+'\nexport {hash,recent};').toString('base64'));
assert.deepEqual(mod.recent({'2001-01':{}}),{});
process.env.INITIAL_HASH=await mod.hash('test-pass');
async function send(body,origin='https://darzz.in'){
 let res={code:200,setHeader(){},status(n){this.code=n;return this},json(x){this.data=x},end(){}};
 await mod.default({body,method:'POST',headers:{origin,'content-type':'application/json','x-vercel-ip-country':'IN','user-agent':'Mobile','x-vercel-ip-country-region':'JK','x-forwarded-for':'192.0.2.1'}},res);
 return res;
}
assert.equal((await send({action:'stats'})).code,401);
assert.equal((await send({action:'change',password:'testpassnew1234'})).code,401);
assert.equal((await send('visit','https://example.com')).code,403);
await Promise.all([send('visit'),send('visit')]);
const login=password=>send({action:'login',password});
const initial=(await send({action:'login',password:'test-pass',version:2})).data;
const {token}=initial;
assert.equal(initial.summary.visits,2);
assert.equal(initial.summary.browserStart,null);
assert.ok(initial.expires>initial.now);
let m=Object.values((await send({action:'stats',token})).data)[0];
assert.equal(m.total,2);assert.equal(m.devices.Mobile,2);assert.equal(m.countries.IN,2);
assert.deepEqual(m.regions,{});
for (let i=0;i<3;i++) await send('visit');
const report=(await send({action:'stats',token})).data;
assert.deepEqual(Object.values(report)[0].regions,{'IN-JK':5});
await send('first');
await send('return');
const result=(await send({action:'stats',token,version:2})).data;
assert.equal(result.summary.visits,7);
const buckets=Object.values(result.months).flatMap(m=>Object.values(m.minutes));
assert.equal(buckets.flatMap(b=>Object.values(b)).reduce((sum,n)=>sum+n,0),7);
assert.ok(buckets.every(b=>Object.keys(b).every(key=>/^[0-5][0-9]$/.test(key))));
assert.equal(result.summary.browsers,1);
assert.ok(!JSON.stringify(report).includes('192.0.2.1'));
assert.equal((await send({action:'change',password:'newpassword123',token})).code,200);
assert.equal((await send({action:'stats',token})).code,401);
assert.equal((await login('test-pass')).code,401);
assert.equal((await login('newpassword123')).code,200);
for(let i=1;i<=5;i++)assert.equal((await login('bad')).code,i===5?429:401);
console.log('Passed: counts, concurrency, origin, protected stats, password rotation, session invalidation and throttling');
