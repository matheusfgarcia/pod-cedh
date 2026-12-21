const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
async function rpc(name:string,args:unknown){
 const r=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args)})
 if(!r.ok)throw Error(name+' '+r.status)
 return r.status===204?true:r.json()
}
let lastRequest=0
async function get(payload:unknown){
 const wait=lastRequest+13000-Date.now()
 if(wait>0)await new Promise(r=>setTimeout(r,wait))
 lastRequest=Date.now()
 const r=await fetch('https://topdeck.gg/api/v2/tournaments',{method:'POST',redirect:'error',headers:{Authorization:Deno.env.get('TOPDECK_API_KEY')!.trim(),'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(24000)})
 if(!r.ok){const a=await r.json().catch(()=>({}));throw Object.assign(Error('TopDeck '+r.status),{delay:Number(a.retryAfterSeconds)||60})}
 const data=await r.json()
 if(!Array.isArray(data)||data.some(e=>!e.TID||!Array.isArray(e.standings)))throw Error('Incomplete standings')
 return data
}
const first=1546300800
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405})
 const ticket=(await req.json().catch(()=>null))?.ticket
 if(typeof ticket!=='string'||!/^([a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12})$/.test(ticket))return new Response(null,{status:403})
 const jobs=await rpc('pod_history_claim',{k:ticket})
 if(!jobs?.length)return new Response(null,{status:403})
 const start=Date.now()
 try{
 for(let i=0;i<3;i++){
 const stop=jobs[0].stop,from=Math.max(first,stop-(stop<1672531200?240:90)*86400)
 const list=await get({game:'Magic: The Gathering',format:'EDH',start:from-1,end:stop,columns:['id']})
 const ids=[...new Set(list.filter(e=>e.standings.some((s:any)=>jobs.some((j:any)=>j.tid===s.id))).map(e=>e.TID))]
 const events=[]
 for(let a=0;a<ids.length;a+=20){
 const chunk=ids.slice(a,a+20)
 const batch=await get({TID:chunk,columns:['name','id','metrics'],rounds:true,players:['name','id']})
 if(chunk.some(id=>!batch.some(e=>e.TID===id&&Array.isArray(e.rounds)&&e.startDate)))throw Error('Missing event')
 events.push(...batch)
 }
 const release=from===first||i===2||Date.now()-start>42000
 for(const j of jobs){
 const {pid,tid}=j
let items=[],skipped=0
for(let e of events){
if(e.isTeamEvent||e.isLeague||e.format!=='EDH'||!e.TID||!e.startDate||!e.rounds)continue
for(let round of e.rounds)for(let b of round.tables||[]){
if(!b.players?.some(p=>p.id===tid))continue
const w=b.winner_id==='Draw'?-1:b.players.findIndex(p=>p.id===b.winner_id)
if(![3,4].includes(b.players.length)||b.status!=='Completed'||(w<0&&b.winner_id!=='Draw')||b.table==null||round.round==null||b.players.some(p=>!p.id)||new Set(b.players.map(p=>p.id)).size!==b.players.length){skipped++;continue}
items.push({event:e.TID,name:e.tournamentName,time:e.startDate*1000,round:round.round,table:b.table,w,seats:b.players.map(p=>({id:p.id,name:p.name,deck:(p.leader||'').replaceAll(' / ',' + ')}))})
}}
 if(items.length){
 await rpc('pod_td_load',{owner_id:pid,items})
const results=events.flatMap(e=>{
const player=e.standings?.find(x=>x.id===tid)
if(!player)return []
let points=player.metrics?.MPTS
return [{tid:e.TID,participants:e.standings.length,points:typeof points==='number'?points:null,final_rank:Number.isInteger(player.placing)&&player.placing>0?player.placing:null}]
})
 if(results.length)await rpc('pod_set_events',{owner_id:pid,results})
 }
 if(!await rpc('pod_history_step',{k:j.lease,edge_s:from,matched:items.length,ignored:skipped,problem:null,delay_s:0,release_job:release}))throw Error('Expired job')
 j.stop=from
 }
 if(release)break
 }
 return Response.json({ok:true})
 }catch(e:any){
 const issue=/^(TopDeck |pod_|Missing event|Incomplete standings)/.test(e.message)?e.message.slice(0,40):'Request failed'
 for(const j of jobs)await rpc('pod_history_step',{k:j.lease,edge_s:null,matched:0,ignored:0,problem:issue,delay_s:Math.ceil(e.delay||30),release_job:true})
 return Response.json({ok:false,issue})
 }
})
