import {stripTypeScriptTypes} from 'node:module'
import fs from 'node:fs'
import assert from 'node:assert/strict'
let src=stripTypeScriptTypes(fs.readFileSync('backend/history.ts','utf8')),run
let steps=[],saves=[],mode='ok'
const first=1546300800
async function fake(url,o){
 const x=JSON.parse(o.body),reply=Response.json.bind(Response)
 if(url.endsWith('pod_history_claim'))return reply(['a','b'].map(tid=>({tid,lease:tid,pid:tid,stop:first+300})))
 if(url.endsWith('pod_history_step')){steps.push(x);return reply(true)}
 if(url.endsWith('pod_td_load')){saves.push(x);return reply({added:1})}
 if(url.endsWith('pod_set_events'))return new Response(null,{status:204})
 if(mode==='retry')return reply({retryAfterSeconds:90},{status:429})
 const e={TID:'one',format:'EDH',startDate:first+100,standings:[{id:'a'},{id:'b'}]}
 if(x.TID&&mode==='partial')return reply([])
 if(x.TID)e.rounds=[{round:1,tables:[{table:1,status:'Completed',winner_id:'a',players:['a','b','c','d'].map(id=>({id,name:id}))}]}]
 return reply([e])
}
new Function('fetch','Deno','setTimeout',src)(fake,{env:{get:()=> 'mock'},serve:x=>run=x},f=>f())
const call=ticket=>run({method:'POST',json:async()=>({ticket})})
assert.equal((await call('invalid')).status,403)
const id='11111111-1111-1111-1111-111111111111'
assert.equal((await (await call(id)).json()).ok,true)
assert.equal(saves.length,2)
assert.deepEqual(saves[0].items,saves[1].items)
assert.equal(steps.length,2)
assert.ok(steps.every(s=>s.edge_s===first&&s.release_job&&s.matched===1))
for(mode of ['retry','partial']){
 steps=[]
 assert.equal((await (await call(id)).json()).ok,false)
 assert.ok(steps.length===2&&steps.every(s=>s.edge_s===null&&s.problem&&s.release_job))
}
console.log('Backfill tests passed')
