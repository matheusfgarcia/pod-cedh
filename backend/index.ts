const key=Deno.env.get('TOPDECK_API_KEY')?.trim()
async function get(payload:unknown){
const r=await fetch("https://topdeck.gg/api/v2/tournaments",{method:"POST",redirect:"error",headers:{Authorization:key!,"Content-Type":"application/json"},body:JSON.stringify(payload)})
if(!r.ok)return {status:r.status}
return await r.json()
}
const base=Deno.env.get('SUPABASE_URL')!, anon=Deno.env.get('SUPABASE_ANON_KEY')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const headers={'Access-Control-Allow-Origin':'https://pod-cedh-mg.grittypig2048.chatgpt.site','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers})
async function rpc(name:string,body:unknown,auth:string,apikey:string){
return fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{'Content-Type':'application/json',Authorization:auth,apikey},body:JSON.stringify(body)})
}
Deno.serve(async req=>{
if(req.method==='OPTIONS')return new Response(null,{headers})
try{
const auth=req.headers.get('authorization')||''
if(!auth.startsWith('Bearer '))return reply({error:'Sign in again.'},401)
const session=await fetch(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon}})
if(!session.ok)return reply({error:'Sign in again.'},401)
const account=(await session.json()).id
const body=await req.json()
const client_id=Deno.env.get('TOPDECK_CLIENT_ID'),client_secret=Deno.env.get('TOPDECK_CLIENT_SECRET')
if(body.action==='config')return reply({client:client_id&&client_secret?client_id:null})
if(body.action==='authorize'){
if(!client_id||!client_secret||typeof body.code!=='string'||typeof body.verifier!=='string'||body.user!==account)return reply({error:'Restart account linking.'})
const redirect_uri=headers['Access-Control-Allow-Origin']+'/topdeck'
const response=await fetch('https://topdeck.gg/oauth/token',{method:'POST',redirect:'error',body:new URLSearchParams({client_id,client_secret,redirect_uri,grant_type:'authorization_code',code:body.code,code_verifier:body.verifier})})
if(!response.ok)return reply({error:'Authorization expired. Try again.'})
const {access_token}=await response.json()
if(!access_token)throw Error('Missing access token')
const read=async(path:string)=>{
const res=await fetch('https://topdeck.gg/'+path,{headers:{Authorization:'Bearer '+access_token},redirect:'error'})
if(!res.ok)throw Error('TopDeck')
return res.json()
}
const user=await read('oauth/userinfo')
const list=await read('api/v2/player/registrations?game=Magic%3A%20The%20Gathering&format=EDH')
if(!user.sub||list.player!==user.sub||!Array.isArray(list.tournaments))throw Error('Check account')
const linked=await rpc('pod_verify_td',{account,external_id:user.sub,alias_name:(user.preferred_username||user.sub).replace(/^@/,'')},'Bearer '+service,service)
if(!linked.ok)return reply({error:'Account conflict. Your existing link was preserved.'})
return reply({ids:[...new Set(list.tournaments.filter(t=>t.status==='Complete'&&t.format==='EDH').map(t=>t.tid))]})
}
let ids=body.ids
const scan=body.action==='history'
let cursor=Math.floor(Date.now()/1000),since=cursor
if(scan){
  const first=Date.UTC(2019,0,1)/1000
  if(body.before!==undefined){
    if(!Number.isSafeInteger(body.before)||body.before<first||body.before>cursor)return reply({error:'Invalid date.'})
    cursor=body.before
  }
  since=Math.max(first,cursor-86400*(Number.isInteger(body.days)&&body.days>=1&&body.days<=30?body.days:30))
}
if(!scan){
if(!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(x=>typeof x!=='string'||!/^[a-zA-Z0-9_-]{2,180}$/.test(x)))return reply({error:'Choose up to 20 events.'})
}
let check=await rpc('pod_td_manage',{payload:{action:'reserve'}},auth,anon)
if(!check.ok)return reply({error:'Link your account or wait 15 seconds.'})
const {pid,tid}=await check.json()
const progress=scan?{from:since,through:cursor,next:since>Date.UTC(2019,0,1)/1000?since:null}:{}
const empty=(skipped=0)=>reply({...progress,added:0,existing:0,skipped,events:0})
if(scan){
  const data=await get({game:'Magic: The Gathering',format:'EDH',start:since-1,end:cursor+1,columns:['id']})
  if(!Array.isArray(data)||data.some(e=>!Array.isArray(e?.standings)))return reply({error:'Could not check the date range. Retry in a minute.'})
  ids=[...new Set(data.filter(e=>e.standings.some(s=>s.id===tid)).map(e=>e.TID))]
  if(!ids.length)return empty()
  if(ids.length>20)return reply({error:'Too many events. Try a smaller date interval.',split:Math.floor((cursor+since)/2)})
}
const events=await get({TID:[...new Set(ids)],columns:['name','id','metrics'],rounds:true,players:['name','id']})
if(!Array.isArray(events))return reply({error:'TopDeck unavailable. Try again later.'})
if((scan||body.action==='registered')&&ids.some(id=>!events.some(e=>e.TID===id)))return reply({error:'Incomplete event response. Retry in a minute.'})
let items=[],skipped=0
for(let e of events){
if(e.isTeamEvent||e.isLeague||e.format!=='EDH'||!e.TID||!e.startDate||!e.rounds)continue
for(let round of e.rounds)for(let b of round.tables||[]){
if(!b.players?.some(p=>p.id===tid))continue
const w=b.winner_id==='Draw'?-1:b.players.findIndex(p=>p.id===b.winner_id)
if(![3,4].includes(b.players.length)||b.status!=='Completed'||(w<0&&b.winner_id!=='Draw')||b.table==null||round.round==null||b.players.some(p=>!p.id)||new Set(b.players.map(p=>p.id)).size!==b.players.length){skipped++;continue}
items.push({event:e.TID,name:e.tournamentName,time:e.startDate*1000,round:round.round,table:b.table,w,seats:b.players.map(p=>({id:p.id,name:p.name,deck:(p.leader||'').replaceAll(' / ',' + ')}))})
}}
if((scan||body.action==='registered')&&!items.length)return empty(skipped)
if(!items.length)return reply({error:'No eligible EDH games in this batch.'})
const saved=await rpc('pod_td_load',{owner_id:pid,items},'Bearer '+service,service)
if(!saved.ok)return reply({error:'Table conflict. This batch was rolled back.'})
const results=events.flatMap(e=>{
const player=e.standings?.find(x=>x.id===tid)
if(!player)return []
let points=player.metrics?.MPTS
return [{tid:e.TID,participants:e.standings.length,points:typeof points==='number'?points:null,final_rank:Number.isInteger(player.placing)&&player.placing>0?player.placing:null}]
})
let statsSaved=true
if(results.length)statsSaved=await rpc('pod_set_events',{owner_id:pid,results},'Bearer '+service,service).then(r=>r.ok).catch(()=>false)
return reply({statsSaved,...progress,...await saved.json(),skipped,events:new Set(items.map(x=>x.event)).size})
}catch{return reply({error:'TopDeck request failed. Please retry.'})}
})
