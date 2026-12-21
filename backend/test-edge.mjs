import {stripTypeScriptTypes} from 'node:module'
import fs from 'node:fs'
import assert from 'node:assert/strict'
let src=stripTypeScriptTypes(fs.readFileSync('backend/index.ts','utf8')),run,linked=0,mode='ok',saved=0
let fetch=async(url,opt)=>{
let result={}
if(url.endsWith('/user'))result={id:'pod'}
if(url.endsWith('/token'))result={access_token:'mock'}
if(url.endsWith('/userinfo'))result={sub:'verified'}
if(url.includes('registrations'))result={player:mode==='ok'?'verified':'other',tournaments:[{format:'EDH',status:'Complete',tid:'abc'}]}
if(url.endsWith('pod_verify_td'))linked++
if(url.endsWith('pod_td_manage'))result={pid:'p',tid:'verified'}
if(url.endsWith('tournaments'))result=JSON.parse(opt.body).TID?[{TID:'abc',format:'EDH',startDate:123,rounds:[{round:1,tables:[{table:1,status:'Completed',winner_id:'verified',players:['verified','b','c','d'].map(id=>({id,name:id}))}]}]}]:[{TID:'abc',standings:[{id:'verified'}]}]
if(url.endsWith('pod_td_load')){saved++;result={added:1}}
return {ok:true,json:async()=>result}
}
new Function('fetch','Deno',src)(fetch,{env:{get:()=> 'mock'},serve:x=>run=x})
let call=async(body,login=true)=>await (await run({headers:{get:()=>login?'Bearer test':''},json:async()=>body})).json()
let auth={action:'authorize',user:'pod',code:'mock',verifier:'mock'}
assert.ok((await call(auth,false)).error)
assert.ok((await call({...auth,user:'other'})).error)
mode='bad';assert.ok((await call(auth)).error);assert.equal(linked,0)
mode='ok';assert.deepEqual((await call(auth)).ids,['abc']);assert.equal(linked,1)
for(let body of [{action:'history'},{ids:['abc']},{action:'registered',ids:['abc']}])assert.equal((await call(body)).added,1)
assert.equal(saved,3)
console.log('OAuth identity checks and 3 import paths passed with mocks')
