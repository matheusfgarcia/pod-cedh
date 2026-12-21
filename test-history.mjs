import fs from 'node:fs'
import assert from 'node:assert/strict'
const code=fs.readFileSync('pulse.js','utf8')
const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)}
const box={open:true},status={isConnected:true},calls=[]
const db={functions:{invoke:async(_,q)=>{
calls.push(q.body)
if(calls.length===1)box.open=false
return {data:{added:1,existing:0,skipped:0,next:calls.length===1?1500000000+100000000:null}}
}}}
const sync=new Function('localStorage','box','$','key','db','load',code.slice(code.indexOf('let syncing='),code.indexOf('function groupByEvents'))+';return syncProfile')(storage,box,()=>status,'friend',db,async()=>{})
await sync(true)
assert.equal(mem.get('friend-cursor'),'1600000000')
assert.ok(!mem.has('friend-fullDone'))
box.open=true
await sync(true)
assert.equal(calls[1].before,1600000000)
assert.equal(mem.get('friend-fullDone'),'1')
assert.ok(!mem.has('friend-cursor'))
assert.equal(status.textContent,'Update history')
console.log('Full scan, pause, resume and update passed')
