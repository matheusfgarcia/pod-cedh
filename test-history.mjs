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
const importSource=code.slice(code.indexOf('let syncing='),code.indexOf('function groupByEvents'))
const testState=new Map([['A-cursor','1700000000']])
const local={getItem:k=>testState.get(k),setItem:(k,v)=>testState.set(k,v),removeItem:k=>testState.delete(k)}
const nodes={'#tdStatus':{isConnected:true},'#tdRun':{},'#pauseSync':{}}
let response,callCount=0
const historyApi={functions:{invoke:async()=>{callCount++;if(callCount>1)throw Error('Unexpected extra request');return {data:response}}}}
const fixture=new Function('localStorage','box','$','key','db','load',importSource+';return {syncProfile,checkedCursor,checkedImport}')(
 local,{open:true},k=>nodes[k],'A',historyApi,async()=>{})
const ok={added:1,existing:2,skipped:0,next:1699999900}
assert.equal(fixture.checkedCursor(ok,1700000000),ok.next)
assert.equal(fixture.checkedCursor({...ok,next:null},1700000000),null)
for(const patch of [{next:1700000000},{next:1800000000},{next:0},{next:undefined},{next:'bad'},{added:-1},{existing:null},{statsSaved:false}]){
 response={...ok,...patch}
 callCount=0
 await fixture.syncProfile(true)
 assert.equal(callCount,1)
 assert.equal(testState.get('A-cursor'),'1700000000')
 assert.equal(testState.has('A-fullDone'),false)
 assert.equal(nodes['#tdRun'].disabled,false)
 assert.match(nodes['#tdStatus'].textContent,/Progress saved/)
}
console.log('TopDeck retries: 8 bad batches stopped with original cursor intact')
const live=fs.readFileSync('live.js','utf8')
const registrations=live.slice(live.indexOf('async function syncRegistered'),live.indexOf('let offlineMode'))
const queue=new Map([['A-registered','["one","two"]'],['B-registered','["other"]']])
const queueStorage={getItem:k=>queue.get(k),setItem:(k,v)=>queue.set(k,v),removeItem:k=>queue.delete(k)}
let changeOwner=false
const controls=new Function('sessionStorage','box','$','key','db','load',importSource+registrations+';return {syncRegistered,setOwner:id=>key=id}')(
 queueStorage,{open:true},k=>nodes[k],'A',{functions:{invoke:async()=>{if(changeOwner)controls.setOwner('B');return {data:response}}}},async()=>{})
response={...ok,statsSaved:false}
await controls.syncRegistered()
assert.equal(queue.get('A-registered'),'["one","two"]')
changeOwner=true
response=ok
await controls.syncRegistered()
assert.equal(queue.get('B-registered'),'["other"]')
assert.equal(queue.get('A-registered'),'["one","two"]')
controls.setOwner('A')
changeOwner=false
await controls.syncRegistered()
assert.equal(queue.has('A-registered'),false)
console.log('Registration queue: failure, changed user and successful retry passed')
