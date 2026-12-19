const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const js=fs.readFileSync('admin/panel.js','utf8');
const trends=vm.runInNewContext(js.slice(js.indexOf('function trends'),js.indexOf('const india='))+';trends');
const test=trends({'2026-12':{hours:{'2026-12-27T10':7,'2026-12-31T22':4}},'2027-01':{hours:{'2027-01-01T00':3,'2027-01-01T02':1}}},'2027-01-01T02:30:00','2026-12-27T10');
assert.equal(test.week,8);
assert.equal(test.today,4);
assert.equal(test.weeks.at(-2)[1],7);
assert.equal(test.days[0][1],null);
assert.equal(test.days[3][1],0);
assert.equal(test.weeks.at(-1)[1],8);
assert.equal(trends({},'2027-01-04T00:00:00',null).week,null);
const saved=new Map(),calls=[];
const sessionStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
const fake=()=>({classList:{add(){}},style:{},value:'',validity:{valid:true},append(){},prepend(){},replaceChildren(){},reset(){},addEventListener(t,f){this[t]=f},querySelector(){},scrollIntoView(){}});
const mount=()=>{
 const els={};
 const doc={getElementById:id=>els[id]??=fake(),createElement:fake};
 const ctx={document:doc,Option:function(){},setTimeout(){},clearTimeout(){},sessionStorage,fetch:async(url,opts)=>{
 const {action,token}=JSON.parse(opts.body);calls.push(action);
 if(action!=='login')assert.equal(token,'test');
 return {ok:true,status:200,json:async()=>({token:'test',now:Date.now(),expires:Date.now()+3600000,months:{},summary:{visits:0}})};
 }};
 vm.runInNewContext(js,ctx);
 return els;
};
(async()=>{
 const submit=el=>el.submit({preventDefault(){},currentTarget:el});
 const one=mount();
 await submit(one.login);
 assert.equal(one.dashboard.hidden,false);
 const two=mount();await new Promise(setImmediate);
 assert.equal(two.dashboard.hidden,false);
 assert.deepEqual(calls,['login','stats']);
 await two.exit.click({preventDefault(){},currentTarget:two.exit});
 assert.equal(saved.size,0);
 console.log('Calendar boundary, empty history, one-request login, reload and sign-out passed');
})();
