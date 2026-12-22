let room=null,roomList=[],roomTimer,roomAction=false,roomRevision=0
async function rpcCall(name,q){
const {data,error}=await db.rpc(name,{q})
if(error)throw Error(error.message)
return data
}
async function rooms(){
if(me.id==='demo')return
roomList=(await rpcCall('pod_live',{action:'info'})).rooms
}
function lobby(){
if(sandboxPreview)return previewTable()
if(me.id==='demo')return demoMessage()
run(async()=>{await rooms()
let active=roomList.filter(r=>r.state!=='finished')
modal('<h2>Shared table</h2><p>Invite two or three players to Table. Your current commander and match notes carry over. Other seats are filled by QR. Your local lineup is restored when you leave. Each person chooses their own deck. The host sets the order and records one result.</p><button class=primary onclick="liveAction(\'create\')">Create table & QR</button>'+active.map((x,i)=>'<button onclick="liveAction(\'read\',{ticket:\''+x.ticket+'\'})">Resume table '+(i+1)+' · '+e(x.state)+'</button>').join('')+'<label>Join with an invite<input id=roomUrl type=url placeholder="Paste table link"></label><button id=joinRoom>Join table</button>')
$('#joinRoom').onclick=()=>{try{let url=new URL($('#roomUrl').value);if(url.origin!==location.origin||!/^#table=[a-f0-9-]{36}$/i.test(url.hash))throw Error();liveAction('join',{ticket:url.hash.slice(7)})}catch{alert('Paste a valid Pod table link.')}}})
}
function scheduleRoom(){
clearTimeout(roomTimer)
if(sandboxPreview||page!==0||!room||document.hidden||box.open||room.state==='finished')return
roomTimer=setTimeout(()=>liveAction('read',{},true),room.state==='open'?5000:15000)
}
if(typeof window!=='undefined'){
document.addEventListener('visibilitychange',scheduleRoom)
box.addEventListener('close',scheduleRoom)
}
async function liveAction(action,extra={},silent=false){
if(silent&&page!==0)return
if(roomAction)return
if(['cancel','leave'].includes(action)&&!confirm(action==='leave'?'Leave this table?':'Cancel for everyone and revoke the invitation?'))return
if(sandboxPreview)return previewAction(action,extra)
roomAction=true
let revision=++roomRevision
clearTimeout(roomTimer)
try{
let r=await rpcCall('pod_live',{action,ticket:room?.ticket,...extra})
if(action==='create'){
 const mine=p.find(x=>x.id===me.id)
 if(mine?.d){
  try{r=await rpcCall('pod_live',{action:'pick',ticket:r.ticket,...(mine.code?{code:mine.code,version:draft.version||null}:{cmd:mine.d})})}
  catch{alert('Select your commander again on Table.')}
 }
}
if(revision!==roomRevision||silent&&page!==0)return
if(!silent&&box.open)box.close()
if(['cancel','leave'].includes(action)){restoreLocalTable();page=0;draw();await rooms();return}
let changed=JSON.stringify(room)!==JSON.stringify(r)
let entering=!room||page!==0;syncTable(r,action);page=0
if(changed||!silent)draw();if(entering&&typeof window!=='undefined')window.scrollTo(0,0)
if(r.state==='finished'&&(changed||entering))await load()
if(['create','join'].includes(action)&&r.state==='open'&&!r.players.find(x=>x.id===me.id)?.d)roomPick()
}catch(err){
if(!silent)alert(err.message)
if($('#roomState'))$('#roomState').textContent=err.message
if(/closed|expired|Not seated|no rows/i.test(err.message)&&(!extra.ticket||room?.ticket===extra.ticket)){restoreLocalTable();page=0;draw()}
}finally{roomAction=false;scheduleRoom()}
}
function roomPick(){
modal('<h2>Choose your deck</h2>'+library.map((l,i)=>'<button class=gamerow onclick="liveAction(\'pick\',{code:library['+i+'].code})">'+art(l.commander)+'<span>'+e(l.title)+'<small>'+e(l.commander)+'</small></span></button>').join('')+'<label>Commander<input id=rc maxlength=180 list=rcards></label><datalist id=rcards>'+Object.keys(catalog).map(n=>'<option value="'+e(n)+'">').join('')+'</datalist><button class=primary id=rcsave>Use commander</button>')
$('#rcsave').onclick=()=>liveAction('pick',{cmd:$('#rc').value})
}
function roomInvite(){
if(sandboxPreview)return previewInvite()
let url=location.origin+'/app#table='+room.ticket
modal('<h2>Join my table</h2><div class=scan><img alt="Table invitation QR" src="'+inviteQR(url)+'"></div><p>Anyone with this link can take an open seat until '+new Date(room.expires).toLocaleTimeString('en-GB')+' or until the game starts. Cancelling revokes this link.</p><div id=inviteLink>'+e(url)+'</div><button class=primary id=sendInvite>Share</button><button id=copyInvite>Copy link</button>')
$('#sendInvite').hidden=!navigator.share
$('#sendInvite').onclick=()=>navigator.share({title:'Pod cEDH',url}).catch(()=>{})
$('#copyInvite').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('#copyInvite').textContent='Copied'}catch{selectInviteLink()}}
}
let localTable=null
function restoreLocalTable(){
 clearTimeout(roomTimer)
 if(localTable)({p,draft,w,undone}=localTable)
 localTable=null
 if(!sandboxPreview&&typeof sessionStorage!=='undefined')sessionStorage.removeItem(key+'-table')
 room=null
}
function syncTable(r,action){
 const fresh=room?.ticket!==r.ticket||!localTable
 if(fresh){
  if(room)restoreLocalTable()
  localTable={p,draft,w,undone}
  draft=action==='create'?{...draft,tracker:null,nonce:null}:{}
  w=null;undone=false
 }
 const old=p
 const mine=old.find(x=>x.id===me.id)
 p=r.players.map(x=>({...x,d:x.d||'',m:x.id===me.id&&(!fresh||action==='create')?mine?.m??null:null}))
 if(!fresh&&(old.some((x,i)=>p[i]?.id!==x.id)||old.length!==p.length)){
  delete draft.tracker
  w=null
 }
 room=r
 if(!sandboxPreview&&typeof sessionStorage!=='undefined'&&r.ticket)sessionStorage.setItem(key+'-table',r.ticket)
}
function finishRoom(i){
 if(!room||room.host!==me.id||room.state!=='playing'||!Number.isInteger(i)||i< -1||i>=p.length)return
 if(draft.turn&&(!Number.isInteger(+draft.turn)||+draft.turn<1||+draft.turn>999))return alert('Check the final turn.')
 const order=p.map(x=>x.id)
 if(confirm((i<0?'Draw':p[i].n+' wins')+' · Save for all '+p.length+' players?')){
  liveAction('finish',{winner:i,order,keep:p.find(x=>x.id===me.id).m,turn:draft.turn,reason:draft.reason,notes:draft.notes,
   meta:{session:draft.session||'',minutes:draft.minutes||'',notes:draft.private||''}})
 }
}
function releasePlayer(i){
 if(room?.host!==me.id||room.state!=='open'||!p[i]||p[i].id===me.id)return
 if(confirm('Remove '+p[i].n+' and free this seat?'))liveAction('remove',{player:p[i].id})
}
function sharedControls(){
 const host=room.host===me.id,open=room.state==='open',done=room.state==='finished'
 const ready=p.length>=3&&p.every(x=>x.d)
 const game=games.find(g=>g[0].game===room.game)
 if(done)return `<h2>${game?game[0].w===-1?'Draw':e(game.find(x=>x.pos===x.w)?.n)+' wins':'Result saved'}</h2><p>Disputes flag this game for review.</p><div class=tools><button onclick="liveAction('confirm')">Confirm</button><button onclick="liveAction('dispute')">Dispute</button></div><button onclick="restoreLocalTable();go(1)">History & keep</button><button onclick="restoreLocalTable();draw()">Back to local table</button>`
 const tools='<button onclick="gameTools()">Life & turns</button>'
 const rotate=`<div class=tools><button onclick="liveAction('rotate')">Rotate seats</button><button onclick="liveAction('undo')">Undo rotation</button></div>`
 const start=`<button class=primary ${ready?'':'disabled'} onclick="liveAction('begin',{order:p.map(x=>x.id)})">Start game · ${p.length} players</button>${ready?'':'<p>Seat 3 or 4 players and choose every deck.</p>'}`
 const result=host?`<footer><button class="${w===-1?'active':''}" onclick="w=-1;draw()">Draw</button><button class=primary ${w===null?'disabled':''} onclick="finishRoom(w)">Save game</button></footer>`:'The host will save the result.'
 return (open?(host?rotate+start:`<button onclick="liveAction('leave')">Leave table</button>`):tools+result)+
 (host?`<button class=danger onclick="liveAction('cancel')">Cancel table</button>`:'')
}
function reviewGame(g){
let r=roomList.find(x=>x.game===g[0].game)
return r?'<button onclick="liveAction(\'read\',{ticket:\''+r.ticket+'\'})">'+(Object.values(r.votes).includes('dispute')?'Disputed · ':'')+'Review result</button>':''
}
function exactChoices(){
let x=p.find(s=>s.id===me.id),lists=listsFor(x.d),versions=journal.versions.filter(v=>v.code===x.code)
if(!lists.length)return ''
return '<label>Deck list<select onchange="changeList(this.value)">'+opt('','Commander only',x.code)+lists.map(y=>opt(y.code,y.title,x.code)).join('')+'</select></label>'+(versions.length?'<label>Version<select onchange="draft.version=this.value;remember()">'+opt('','Unknown',draft.version)+versions.map(y=>opt(y.id,y.title,draft.version)).join('')+'</select></label>':'')
}
function changeList(code){
let x=p.find(s=>s.id===me.id);x.code=code||null;draft.version='';draw()
}
function bulkLink(i){
let l=library[i],candidates=orderedGames().filter(g=>!entry(g).code&&cardKey(selfSeat(g).d)===cardKey(l.commander))
modal('<h2>Assign past games</h2><p>'+e(l.title)+' · '+e(l.commander)+'</p><small>Select only the games played with this list. Versions will stay unknown.</small>'+(candidates.length?'<label><input id=allpast type=checkbox> Select all matching games ('+candidates.length+')</label>'+candidates.map((g,j)=>'<label class=checkgame><input class=past type=checkbox value="'+j+'">'+new Date(g[0].t).toLocaleDateString('en-GB')+' · '+e(tdInfo(g).event||'Manual')+' · '+e(tdInfo(g).round||'Seat '+(selfSeat(g).pos+1))+'</label>').join('')+'<button class=primary id=assignpast>Assign selected games</button>':'<p>No unassigned games with these commanders.</p>'))
if(!candidates.length)return
$('#allpast').onchange=a=>box.querySelectorAll('.past').forEach(el=>el.checked=a.target.checked)
$('#assignpast').onclick=()=>run(async()=>{
let selected=[...box.querySelectorAll('.past:checked')].map(el=>candidates[+el.value])
if(!selected.length)return
let b=$('#assignpast');b.disabled=true
try{for(let [n,g] of selected.entries()){
b.textContent='Saving '+(n+1)+' / '+selected.length
await book({action:'note',game:g[0].game,code:l.code,meta:entry(g).meta||{}})
}box.close()}finally{b.disabled=false;draw()}})
}
function compareDecks(){
 const picker=(id,label,index)=>'<label>'+label+'<select id="'+id+'">'+library.map((x,i)=>opt(i,x.title,index)).join('')+'</select></label>'
 modal('<h2>Compare lists</h2><div class="duelFilters">'+picker('first','List A',0)+picker('second','List B',1)+
 '<label>Period<select id="duelDays"><option value="0">All time</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last year</option></select></label>'+
 '</div>'+sourceTabs('all','','duelType')+'<div id="comparison" aria-live="polite"></div>')
 const update=()=>$('#comparison').innerHTML=compareLists(+$('#first').value,+$('#second').value,+$('#duelDays').value,box.querySelector('input[name=duelType]:checked').value)
 for(const input of box.querySelectorAll('input[name=duelType]'))input.onchange=update
 for(const id of ['first','second','duelDays'])$('#'+id).onchange=update
 update()
}
function listStats(list,days,source,now){
 const rows=deckSample(games.filter(g=>matchesList(g,list)&&bySource(g,source)&&(!days||g[0].t>=now-days*86400000)),'')
 const stats=deckNumbers(rows)
 const hands=rows.filter(x=>Number.isInteger(x.m)&&x.m>=0&&x.m<=8)
 return {...stats,list,...tournamentScore(rows),turn:winningTurns(rows).median,
  mean:hands.length?(hands.reduce((s,x)=>s+x.m,0)/hands.length).toFixed(2):'—',hands:hands.length,
  seats:[0,1,2,3].map(i=>deckNumbers(rows.filter(x=>x.pos===i))),
  foes:new Map(deckOpponents(rows).map(x=>[cardKey(x.name),x]))}
}
function compareLists(a,b,days,source,now=Date.now()){
 if(a===b)return '<p>Select two different lists.</p>'
 const pair=[a,b].map(i=>listStats(library[i],days,source,now))
 const [left,right]=pair
 const heading='<div class="duelPicks">'+pair.map((x,i)=>'<div>'+art(x.list.commander,true)+'<strong>'+(i?'B':'A')+' · '+e(x.list.title)+'</strong><small>'+e(x.list.commander)+'</small></div>').join('')+'</div>'
 if(!left.n&&!right.n)return heading+'<p>No games in this selection. Try another source or period.</p>'
 const row=(name,values)=>'<tr><th scope="row">'+e(name)+'</th>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>'
 const metric=(label,fn)=>row(label,pair.map(fn))
 const table=(title,body)=>'<table class="duelGrid"><thead><tr><th>'+title+'</th><th>A</th><th>B</th></tr></thead><tbody>'+body+'</tbody></table>'
 const cell=x=>!x?.n?'—':'<span class="'+(x.n<3?'lowSample':x.rate>.25?'positive':x.rate<.25?'negative':'')+'">'+percent(x.w,x.n)+'<small>'+x.w+'/'+x.n+'</small></span>'
 const delta=Math.round(100*(left.rate-right.rate))
 const summary=!left.n||!right.n?'One list has no games in this selection.':delta===0?'Same win rate to the nearest percentage point.':(delta>0?'A':'B')+' leads by '+Math.abs(delta)+' pp in win rate.'
 const overall=metric('Games',x=>x.n)+metric('Win rate',cell)+metric('W / D / L',x=>x.w+' / '+x.d+' / '+(x.n-x.w-x.d))+metric('Points',x=>x.points)+metric('Points per tournament game',x=>x.avg)+metric('Median winning turn',x=>x.turn??'—')+metric('Mean mulligans',x=>x.mean+'<small>'+x.hands+' recorded</small>')
 const seats=[0,1,2,3].map(i=>metric('Seat '+(i+1),x=>cell(x.seats[i]))).join('')
 const common=[...left.foes].filter(([id])=>right.foes.has(id)).map(([id,f])=>[f,right.foes.get(id)]).sort((a,b)=>Math.min(b[0].yes.n,b[1].yes.n)-Math.min(a[0].yes.n,a[1].yes.n))
 return heading+'<p>'+summary+'</p><small>Wins / games · draws count as games. Faded cells have fewer than 3 games. Green above 25%, amber below.</small>'+table('Results',overall)+table('By seat',seats)+'<h3>Shared opponents</h3>'+(common.length?table('Commander',common.map(([x,y])=>row(x.name,[cell(x.yes),cell(y.yes)])).join('')):'<p>No opposing commanders in common.</p>')+'<small>Includes games assigned to each list and unique commander matches when no list was recorded. Each opponent counts once per game.</small>'
}
function versionDiff(i){
let vs=journal.versions.filter(v=>v.code===library[i].code)
modal('<h2>Compare snapshots</h2>'+['Original','Updated'].map((l,j)=>'<label>'+l+'<select id=snap'+j+'>'+vs.map((v,k)=>opt(v.id,v.title,vs[1-j]?.id)).join('')+'</select></label>').join('')+'<button id=dodiff>Compare</button><div id=diff></div>')
$('#dodiff').onclick=()=>run(async()=>{
let data=await rpcCall('pod_journal',{action:'compare',version:$('#snap1').value,other:$('#snap0').value})
$('#diff').innerHTML=data.error?e(data.error):['added','removed'].map(k=>'<h2>'+data[k].length+' '+k+'</h2>'+data[k].map(e).join('<br>')).join('')})
}
function repeatLast(){
let last=orderedGames().find(g=>!tdInfo(g).topdeck&&[3,4].includes(g.length))
if(!last)return alert('No previous manual game.')
if((w!==null||draft.notes||draft.turn)&&!confirm('Replace the current draft?'))return
p=last.map(x=>({id:x.id,n:x.n,d:x.d,m:null,code:x.id===me.id?entry(last).code:null}))
w=null;draft={};undone=false;draw()
}
function tournamentStats(list){
 const groups=groupByEvents(list.filter(g=>tdInfo(g).topdeck&&selfSeat(g)).map(g=>({g})))
 const events=Array.from(groups.values(),items=>{
  const gs=items.map(x=>x.g),info=tdInfo(gs[0]),id=info.topdeck
  const rank=official[id]?.final_rank
  const rounds=gs.map(g=>String(tdInfo(g).round||'').trim())
  const final=rounds.some(x=>/^(finals?|top\s*4)$/i.test(x))
  const played=final||rounds.some(x=>/^top\s*\d+$/i.test(x))
  const storage=key+'-cut-'+id
  const manual=localStorage.getItem(storage)
  const cut=played?'yes':['yes','no','none'].includes(manual)?manual:'unknown'
  return {gs,info,id,rank,storage,played,cut,top4:rank>0?rank<=4:final,ranked:rank>0||final}
 }).sort((a,b)=>b.gs[0][0].t-a.gs[0][0].t)
 const count=f=>events.filter(f).length
 const cuts=count(x=>x.cut==='yes'),known=cuts+count(x=>x.cut==='no')
 return {events,cuts,known,unknown:count(x=>x.cut==='unknown'),top4:count(x=>x.top4),ranked:count(x=>x.ranked)}
}
function eventOverview(s){
 return '<div class="eventMetrics"><div>Events<b>'+s.events.length+'</b></div><div>Top 4<b>'+s.top4+'</b></div><div>Conversion<b>'+percent(s.cuts,s.known)+'</b></div></div>'+
 '<small>'+s.cuts+' cuts / '+s.known+' known · '+s.unknown+' unknown · '+s.ranked+'/'+s.events.length+' with placement or final</small>'
}
function profileEvents(matches,filter){
 const s=tournamentStats(matches.filter(g=>!filter||cardKey(selfSeat(g)?.d)===cardKey(filter)))
 if(!s.events.length)return ''
 return '<div class="insight tournamentPanel"><div class=formHead><h3>Tournaments</h3><button onclick="tournamentView(true)">Details ↗</button></div>'+eventOverview(s)+'</div>'
}
function listTools(id,label,options){
 return `<div class=listTools><input type=search aria-label="${label}" placeholder="${label}" oninput="filterEntries(this)" id="${id}Search">
 ${options.length?`<select aria-label="Filter ${label}" onchange="filterEntries(this)">${options.map(([value,name])=>`<option value="${value}">${name}</option>`).join('')}</select>`:''}
 <small role=status></small></div>`
}
function filterEntries(control){
 const bar=control.closest('.listTools')
 const query=norm(bar.querySelector('input').value),tag=bar.querySelector('select')?.value
 const rows=bar.nextElementSibling.querySelectorAll('[data-tags]')
 let count=0
 for(const row of rows){
  row.hidden=!norm(row.dataset.label).includes(query)||!!tag&&!row.dataset.tags.split(' ').includes(tag)
  if(!row.hidden)count++
 }
 bar.querySelector('small').textContent=count===rows.length?'':count?count+' / '+rows.length:'No matches'
}
function careerSummary(events){
 const r=roll(events.flatMap(x=>x.gs))
 if(!r.n)return ''
 const ranked=events.filter(x=>x.rank>0).sort((a,b)=>a.rank-b.rank)
 const best=ranked[0],titles=ranked.filter(x=>x.rank===1).length
 return `<aside class=careerSummary><section><b>${percent(r.wins,r.n)} WR</b><span>${r.wins} / ${r.draws} / ${r.n-r.wins-r.draws} W/D/L</span></section>
 ${best?`<small>Best finish · #${best.rank} · ${e(best.info.event||'Tournament')}</small><small>${titles} title${titles===1?'':'s'} · ${ranked.length} official result${ranked.length===1?'':'s'}</small>`:''}</aside>`
}
function tournamentView(filtered=false,previous=null){
 const list=orderedGames().filter(g=>!filtered||(periodMatches(g[0].t,periodBounds())&&(!profileDeck||cardKey(selfSeat(g)?.d)===cardKey(profileDeck))))
 const s=tournamentStats(list)
 modal('<h2>My tournaments</h2>'+eventOverview(s)+careerSummary(s.events)+
 '<details><summary>How it works</summary><p>Top 4 uses official places 1–4, or a recorded final when placement is missing. Conversion counts cuts made among events with a known cut result. Unknowns and events without a cut are excluded. Top rounds and finals count automatically. Manual results stay on this device.</p><small>Missing standings? Refresh your TopDeck history. A dash means no official value is available.</small></details>'+
 (s.events.length?'':'<p>No imported tournaments in this selection.</p>')+
 (s.events.length>1?listTools('event','Event or commander',[['','All'],['top4','Top 4'],['yes','Top cut'],['unknown','Cut unknown'],['missing','No placement']]):'')+
 '<div class=eventResults>'+s.events.map(({gs,info,id,rank,played,cut,top4},i)=>{
  const r=roll(gs)
  const label=[info.event,...gs.map(g=>selfSeat(g)?.d)].join(' ')
  return '<details class=eventItem data-label="'+e(label)+'" data-tags="'+[cut,top4?'top4':'',rank?'':'missing'].join(' ')+'"><summary>'+e(info.event||'Tournament')+' · '+(rank?'#'+rank:'—')+'</summary><small>'+e(new Date(gs[0][0].t).toLocaleDateString())+'</small><p>'+r.wins+' W · '+r.draws+' D · '+(r.n-r.wins-r.draws)+' L · '+percent(r.wins,r.n)+' win rate</p>'+officialLine(id)+
  (played?'<p>Top cut ✓</p>':'<label>Top cut<select data-cut="'+i+'">'+[['unknown','Unknown'],['yes','Made cut'],['no','Missed cut'],['none','No cut held']].map(([v,label])=>opt(v,label,cut)).join('')+'</select></label>')+
  '<a target="_blank" rel=noopener href="https://topdeck.gg/bracket/'+encodeURIComponent(id)+'">TopDeck.gg ↗</a>'+gs.slice().reverse().map(g=>'<small>Round '+e(tdInfo(g).round)+'</small>'+gameRows([g])).join('')+'</details>'
 }).join('')+'</div>')
 const search=box.querySelector?.('#eventSearch')
 const mode=search?.parentElement?.querySelector('select')
 if(search&&previous){
  search.value=previous.term;mode.value=previous.mode;filterEntries(search)
 }
 box.querySelectorAll?.('[data-cut]').forEach(input=>input.onchange=()=>{
  const idx=+input.dataset.cut,scroll=box.scrollTop
  localStorage.setItem(s.events[idx].storage,input.value)
  if(page===2)report()
  tournamentView(filtered,search?{term:search.value,mode:mode.value}:null)
  box.querySelectorAll('.eventItem')[idx].open=true
  box.scrollTop=scroll
 })
}
function queueKey(){return key+'-outbox'}
function outbox(){return JSON.parse(localStorage.getItem(queueKey())||'[]')}
function storeQueue(q){localStorage.setItem(queueKey(),JSON.stringify(q))}
async function sendGame(q){
let res=await rpcCall('pod_save',q)
storeQueue(outbox().filter(x=>x.nonce!==q.nonce));return res
}
let flushing=false
async function retryGames(){
if(!me||me.id==='demo'||!navigator.onLine||flushing||!outbox().length)return
flushing=true
try{for(let q of outbox())await sendGame(q);notice='Saved pending games';if(!outbox().length)void sendSyncAlert();await load()}
catch(err){notice=err.message;if($('#outbox'))$('#outbox').textContent=err.message+' · Review pending games'}
finally{flushing=false}
}
function pendingGames(){
modal('<h2>Pending games</h2>'+outbox().map((q,i)=>'<aside>'+new Date(q.date).toLocaleString('en-GB')+' · '+e(q.p[q.w]?.n||'Draw')+'<p>'+q.p.map(x=>e(x.n)).join(' · ')+'</p><button class=danger onclick="dropPending('+i+')">Discard local copy</button></aside>').join('')+'<button onclick="box.close();retryGames()">Retry</button>')
}
function dropPending(i){if(!flushing&&confirm('Remove this unsynced copy from this device?')){storeQueue(outbox().filter((x,j)=>i!==j));box.close();draw()}}
if(typeof window!=='undefined')window.addEventListener('online',retryGames)
let social={pins:{},groups:[]},dateFrom='',dateTo='',sessionFilter=''
async function communitySettings(q={}){
if(me.id!=='demo')social=await rpcCall('pod_social',q)
}
const trophies={firstWin:'First win',winStreak:'Three in a row',games100:'100 games',wins50:'50 wins',events10:'10 events',commanders10:'10 commanders',fourCardWin:'Four-card win',opponents50:'50 opponents'}
function badgeRow(id){return '<div class=trophies>'+(social.pins[id]||[]).map(k=>'<span>✦ '+e(trophies[k])+'</span>').join('')+'</div>'}
function pinBadge(k){
if(me.id==='demo')return demoMessage()
run(async()=>{let pins=social.pins[me.id]||[];pins=pins.includes(k)?pins.filter(x=>x!==k):[...pins,k]
if(pins.length>3)throw Error('Unpin a badge first. You can show three.')
await communitySettings({action:'pins',pins});pulse()})
}
function shareProfile(toggle){
if(me.id==='demo')return demoMessage()
run(async()=>{await communitySettings(toggle?{action:'share',enabled:!social.share}:{})
let link=location.origin+playerPath(me.id)
modal('<h2>Share profile</h2><p>Only signed-in Pod players can view your profile.</p><input id=linkcopy readonly value="'+e(link)+'"><button class=primary id=clip>Copy link</button>'+(navigator.share?'<button id=sendProfile>Share link</button>':'')+'<button onclick="shareCard()">Share performance card</button>'+(social.share?'<button onclick="shareProfile(true)">Revoke old invitation link</button>':''))
$('#clip').onclick=()=>copyText(link,$('#clip'))
if(navigator.share)$('#sendProfile').onclick=()=>navigator.share({title:me.name+' · Pod cEDH',url:link}).catch(err=>{if(err.name!=='AbortError')copyText(link,$('#clip'))})
})
}
async function copyText(s,b){try{await navigator.clipboard.writeText(s);b.textContent='Copied'}catch{prompt('Copy',s)}}
async function shareCard(){
let canvas=document.createElement('canvas');canvas.width=1080;canvas.height=640
let ctx=canvas.getContext('2d'),g=ctx.createLinearGradient(0,0,1080,640),r=roll(games.filter(g=>periodMatches(g[0].t,periodBounds())&&bySource(g,originFilter)&&(!profileDeck||cardKey(selfSeat(g).d)===cardKey(profileDeck))))
g.addColorStop(0,'#283e37');g.addColorStop(1,'#0d1114');ctx.fillStyle=g;ctx.fillRect(0,0,1080,640)
function line(s,y,size,color='#f5f6ef',x=72){ctx.font='bold '+size+'px system-ui';ctx.fillStyle=color;ctx.fillText(s,x,y,938)}
line('POD   /   cEDH                                    '+periodLabel(),92,30,'#c6f58b')
line(me.name,215,78)
line(rate(r.wins,r.n),380,104,'#c6f58b')
line('WIN RATE',425,24)
line(r.points+' PTS',350,50,'#fff',640)
line(r.n+' games',410,34,'#c2cdca',640)
line(r.wins+' wins   ·   '+r.draws+' draws   ·   '+(r.n-r.wins-r.draws)+' losses',550,35)
canvas.toBlob(async b=>{let file=new File([b],'pod-cedh.png',{type:'image/png'})
if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file]});return}catch(err){if(err.name==='AbortError')return}}
let a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)})
}
function groups(action='info',i=-1,j=-1){
if(me.id==='demo')return demoMessage()
run(async()=>{
let club=social.groups[i]
let data={action,club:club?.id,pid:club?.players[j]?.pid}
if(action==='create'){data.title=$('#groupName').value.trim();if(!data.title)return}
if(['remove','leave','revoke','renew'].includes(action)&&!confirm({remove:'Remove this player from the group?',leave:'Leave this group?',revoke:'Disable the current link?',renew:'Replace the current link?'}[action]))return
await communitySettings(data)
modal(`<h2>Private groups</h2><p>Rankings include past games with at least two members. Members see each other’s names and points. Invite links last seven days.</p>
<div class=tools><input id=groupName maxlength=60 placeholder="Group name"><button class=primary onclick="groups('create')">Create group</button></div>
${social.groups.map((c,i)=>`<aside><h2>${e(c.title)}</h2>${c.players.map((y,j)=>`<section><p>${j+1} · ${e(y.name)}<small>${y.games} games</small></p><em>${y.points} pts</em>${c.admin&&y.pid!==me.id?`<button onclick="groups('remove',${i},${j})">Remove</button>`:''}</section>`).join('')}
<div class=tools>${c.admin?`${c.invite?`<button onclick="copyGroup(${i},this)">Copy invite</button><button onclick="groups('revoke',${i})">Revoke</button>`:''}<button onclick="groups('renew',${i})">New link</button>`:`<button onclick="groups('leave',${i})">Leave</button>`}</div></aside>`).join('')}`)
})
}
function copyGroup(i,el){copyText(location.origin+'/app#group='+social.groups[i].invite,el)}
async function destination(){
let pending=sessionStorage.getItem('podDestination')
if(!pending)return
sessionStorage.removeItem('podDestination')
let [type,id]=pending.split('=')
if(type==='profile'){
let y=await rpcCall('pod_social',{action:'resolve',token:id})
if(y?.id)visitPlayer(y.id);else alert('Profile link revoked.')
}else{
let y=await rpcCall('pod_social',{action:'preview',invite:id})
if(!y?.name)return alert('Group link expired.')
modal('<h2>'+e(y.name)+'</h2><p>Joining shows your nickname and points for past games with other members.</p><button class=primary id=joinClub>Join group</button>')
$('#joinClub').onclick=async()=>{try{await communitySettings({action:'join',invite:id});groups()}catch{alert('Invite unavailable.')}}
}
}
function toggleFav(type,id){
let a=favs(type);localStorage.setItem(key+type,JSON.stringify(a.includes(id)?a.filter(x=>x!==id):[...a,id]));draw()
}
function favs(type){return JSON.parse(localStorage.getItem(key+type)||'[]')}
function globalSearch(){
modal('<h2>Search Pod</h2><input type=search placeholder="Player, list, tournament or commander" id=searchAll><button hidden id=searchAllImported onclick="statDirectory(document.getElementById(\'searchAll\').value)">TopDeck · Unclaimed</button><div id=hits></div>')
let input=$('#searchAll')
input.oninput=()=>{
$('#searchAllImported').hidden=!nameQuery(input.value)
let s=norm(input.value),match=t=>norm(t||'').includes(s)
$('#hits').innerHTML='<h3>Players</h3>'+players.filter(x=>match(x.name)).slice(0,8).map(x=>'<button onclick="box.close();visitPlayer(\''+x.id+'\')">'+e(x.name)+'</button>').join('')+'<h3>My decks</h3>'+library.map((x,i)=>match(x.title)||matchesName(x.commander,s)?'<button class=gamerow onclick="box.close();startPulse('+i+')">'+art(x.commander)+e(x.title)+'</button>':'').join('')+'<h3>Games</h3>'+gameRows(orderedGames().filter(g=>match(tdInfo(g).event)||g.some(x=>match(x.n)||matchesName(x.d||'',s))).slice(0,20))}
input.oninput();input.focus()
}
function recentMoving(rows){
return '<aside><h2>Rolling win rate</h2>'+[10,20,50].map(n=>{
let seq=rows.slice().reverse(),vals=[]
for(let j=n;j<=seq.length;j++)vals.push(roll(seq.slice(j-n,j)).wins/n)
return '<section><p>Last '+n+'</p><em>'+(vals.length?rate(vals.at(-1),1):'Need '+(n-rows.length)+' more')+'</em></section>'+(vals.length>1?'<svg class=curve viewBox="0 0 500 60" role=img aria-label="Rolling win rate over '+n+' games"><polyline fill="none" stroke="#c6f58b" stroke-width="3" points="'+vals.map((v,i)=>[i*500/(vals.length-1),56-v*52]).join(' ')+'"/></svg>':'')
}).join('')+'<small>25% is a theoretical reference for four equally matched players with no draws.</small></aside>'
}
async function topdeckConnect(client_id){
const encode=x=>btoa(String.fromCharCode(...new Uint8Array(x))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const verifier=encode(crypto.getRandomValues(new Uint8Array(48))),state=crypto.randomUUID()
const challenge=encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
let user=(await db.auth.getUser()).data.user?.id
if(!user)throw Error('Sign in again.')
sessionStorage.setItem('tdSession',JSON.stringify({user,state,verifier,expires:Date.now()+600000}))
location.assign('https://topdeck.gg/oauth/authorize?'+new URLSearchParams({response_type:'code',client_id,redirect_uri:location.origin+'/topdeck',scope:'openid profile events:read',state,code_challenge:challenge,code_challenge_method:'S256'}))
}
async function topdeckReturn(){
let temp=JSON.parse(sessionStorage.getItem('tdSession')||'null'),params=new URLSearchParams(sessionStorage.getItem('tdCallback')||'')
sessionStorage.removeItem('tdSession');sessionStorage.removeItem('tdCallback')
if(!temp||params.get('state')!==temp.state||temp.expires<Date.now()||!params.get('code'))return alert('TopDeck linking cancelled or expired.')
let {data,error}=await db.functions.invoke('pod-topdeck',{body:{action:'authorize',user:temp.user,verifier:temp.verifier,code:params.get('code')}})
if(error||data?.error)return alert(data?.error||error.message)
sessionStorage.setItem(key+'-registered',JSON.stringify(data.ids))
page=1;await load();tdPanel()
}
async function syncRegistered(){
if(syncing)return
syncing=true;stopSync=false
const owner=key
let ids=JSON.parse(sessionStorage.getItem(owner+'-registered')||'[]'),status=$('#tdStatus'),count=0,skip=0
let stop=$('#pauseSync');stop.hidden=false;stop.onclick=()=>stopSync=true
try{
while(ids.length&&box.open&&!stopSync&&owner===key&&status.isConnected){
status.textContent=ids.length+' events left · '+count+' new games'
let {data,error}=await db.functions.invoke('pod-topdeck',{body:{action:'registered',ids:ids.slice(0,20)}})
if(error||data?.error)throw Error(data?.error||error.message)
if(owner!==key)return
checkedImport(data)
ids.splice(0,20);sessionStorage.setItem(owner+'-registered',JSON.stringify(ids));count+=data.added;skip+=data.skipped
for(let n=16;n&&ids.length&&!stopSync&&box.open&&owner===key&&status.isConnected;n--){status.textContent=ids.length+' events left · Next batch in '+n+'s';await new Promise(r=>setTimeout(r,1000))}
}
status.textContent=(ids.length?'Paused':'Complete')+' · '+count+' new · '+skip+' skipped'
if(!ids.length)sessionStorage.removeItem(owner+'-registered')
}catch(err){status.textContent=err.message+' Resume after a minute.'}
finally{syncing=false;stop.hidden=true;if(owner===key)await load()}
}
let offlineMode=false
function cacheQuick(){
let x={me,library,journal:{deck:journal.deck,versions:journal.versions,notes:{}}}
try{localStorage.setItem('quick-cache-'+me.id,JSON.stringify(x))}catch{}
}
async function offlineQuick(uid){
let pid=localStorage.getItem('quick-uid-'+uid),x=JSON.parse(localStorage.getItem('quick-cache-'+pid)||'null')
if(!x||!pid||x.me.id!==pid)throw Error('Open Pod online once before using Quick Register offline.')
offlineMode=true;me=x.me;library=x.library;journal=x.journal;key='mesa-'+me.id
p=JSON.parse(localStorage.getItem(key)||'null')||Array.from({length:4},(_,i)=>({id:i?null:me.id,n:i?'Guest '+i:me.name,d:'',m:null}))
draft=JSON.parse(localStorage.getItem(key+'-draft')||'{}');w=draft.w??null
players=p.filter(y=>y.id).map(y=>({id:y.id,name:y.n}));catalog=await fetch('/catalog.json').then(r=>r.json()).catch(()=>({}))
$('#user').textContent=initials(me.name)
window.addEventListener('online',()=>location.reload(),{once:true});draw()
}
if(typeof window!=='undefined'&&'serviceWorker' in navigator&&location.pathname!=='/demo')navigator.serviceWorker.register('/sw.js').catch(()=>{})
function gameTools(){
if(!draft.tracker)draft.tracker={start:Date.now(),turn:1,players:p.map(x=>({life:40,poison:0,damage:p.map(()=>0)}))}
let t=draft.tracker
remember()
modal(`<h2>Table tools</h2><p>Local to this device · Started at ${new Date(t.start).toLocaleTimeString('en-GB')}</p>
<div class=tools><button onclick="track(-1,'turn',-1)">−</button><button onclick="track(-1,'turn',1)">Turn ${t.turn} +</button><button onclick="applyTime()">Use time & turn</button></div>
${t.players.map((y,i)=>`<aside><section><strong>${e(p[i].n)}</strong><b>${y.life}</b></section><div class=tools>${[-5,-1,1,5].map(delta=>`<button onclick="track(${i},'life',${delta})">${delta>0?'+':''}${delta}</button>`).join('')}</div>
<details><summary>Poison ${y.poison} · Commander damage</summary><label>Poison<input type=number min=0 value="${y.poison}" onchange="manualCount(${i},-1,this.value)"></label>${p.map((x,j)=>j===i?'':`<label>${e(x.n)}<input type=number min=0 value="${y.damage[j]}" onchange="manualCount(${i},${j},this.value)"></label>`).join('')}</details></aside>`).join('')}`)
}
function manualCount(i,j,value){
let x=draft.tracker.players[i],n=Math.max(0,Math.floor(+value||0))
if(j<0)x.poison=n;else x.damage[j]=n;remember()
}
function track(i,k,n){
let t=draft.tracker
if(i<0)t.turn=Math.max(1,t.turn+n);else t.players[i][k]+=n
let top=box.scrollTop;gameTools();box.scrollTop=top
}
function applyTime(){draft.turn=draft.tracker.turn;draft.minutes=Math.round((Date.now()-draft.tracker.start)/60000);draft.open=true;box.close();draw()}
function shuffleSeats(){
for(let i=p.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));swapSeats(i,j)}
undone=false;draw()
}
function swapSeats(i,j){
;[p[i],p[j]]=[p[j],p[i]];w=w===i?j:w===j?i:w
let t=draft.tracker?.players
if(t){[t[i],t[j]]=[t[j],t[i]];t.forEach(x=>{[x.damage[i],x.damage[j]]=[x.damage[j],x.damage[i]]})}
}
function achievementNotice(){
if(me.id==='demo'||!games.length)return
let r=roll(orderedGames()),foes=new Set(games.flat().filter(x=>x.id&&x.id!==me.id).map(x=>x.id))
let flags=[r.wins>0,r.best>=3,r.n>=100,r.wins>=50,new Set(games.map(g=>tdInfo(g).topdeck).filter(Boolean)).size>=10,new Set(games.map(g=>cardKey(selfSeat(g).d)).filter(Boolean)).size>=10,games.some(g=>selfSeat(g).m===4&&selfSeat(g).w===selfSeat(g).pos),foes.size>=50]
let old=JSON.parse(localStorage.getItem(key+'-awards')||'null')
localStorage.setItem(key+'-awards',JSON.stringify(flags))
if(!old)return
let unlocked=Object.values(trophies).filter((label,i)=>flags[i]&&!old[i])
if(!unlocked.length)return
let badge=document.createElement('div');badge.className='toast';badge.setAttribute('role','status');badge.textContent='✦ Unlocked · '+unlocked.join(' · ');document.body.appendChild(badge);setTimeout(()=>badge.remove(),5500)
}
async function emailLink(){
let input=$('input[type=email]')
if(!input.reportValidity())return
let button=$('#magic')
button.disabled=true
try{
let {error}=await db.auth.signInWithOtp({email:input.value.trim(),options:{shouldCreateUser:false,emailRedirectTo:location.origin+'/app'}})
$('#msg').textContent=error?.message||'Open the email link on this device. If needed, scan the table QR again after signing in.'
}finally{button.disabled=false}
}
let official={}
async function getOfficial(){
if(me.id==='demo'||!games.some(g=>tdInfo(g).topdeck))return
let {data,error}=await db.rpc('pod_event_results')
if(!error)official=data||{}
}
function officialLine(k){
let y=official[k]||{}
return '<p>Official points · '+e(y.points??'—')+'<br>Final place · '+e(y.final_rank??'—')+'<br>Players in standings · '+e(y.participants??'—')+'</p>'
}

function readTableIntent(){
let pending=JSON.parse(localStorage.getItem('tableIntent')||'null')
return pending?.until>Date.now()?pending.ticket:null
}
function splitHistory(){
if(typeof window==='undefined'||!matchMedia('(min-width:920px)').matches||!$('.historygrid'))return
const grid=$('.historygrid'),first=grid.querySelector('.match')
if(!first)return
const holder=document.createElement('div'),side=document.createElement('aside')
holder.className='historysplit';side.className='historydetail';grid.before(holder);holder.append(grid,side)
function preview(item){
grid.querySelector('.chosen')?.classList.remove('chosen');item.classList.add('chosen')
let g=games[Number(item.dataset.index)],info=tdInfo(g)
side.innerHTML='<small>'+e(info.event||'Casual game')+'</small><h2>'+e(info.topdeck?'Round '+info.round+' · Table '+info.table:new Date(g[0].t).toLocaleString('en-GB'))+'</h2><p>'+e(g.find(x=>x.pos===x.w)?.n?g.find(x=>x.pos===x.w).n+' wins':'Draw')+'</p>'
for(let child of [...item.children].slice(1))side.append(child.cloneNode(true))
}
first.closest('.tgroup')?.setAttribute('open','')
grid.addEventListener('click',ev=>{
let item=ev.target.closest('.match')
if(item&&matchMedia('(min-width:920px)').matches){ev.preventDefault();preview(item)}
else if(ev.target.closest('.tgroup>summary'))preview(ev.target.closest('.tgroup').querySelector('.match'))
})
preview(first)
}
async function copyMember(button){
 const url=location.origin+button.dataset.path
 try{await navigator.clipboard.writeText(url)}
 catch{modal('<h2>Copy link</h2><input readonly id=manualCopy value="'+e(url)+'">');$('#manualCopy').select();return}
 const note=$('#copyNotice')
 if(!note||!button.isConnected)return
 note.textContent='Link copied ✓'
 clearTimeout(note.timer);note.timer=setTimeout(()=>note.textContent='',1800)
}
function findMember(){
 modal('<h2>Find player</h2><input type=search id=memberTerm placeholder="Name or @handle" aria-label="Find player"><button hidden id=memberTermImported onclick="statDirectory(document.getElementById(\'memberTerm\').value)">TopDeck · Unclaimed</button><div id=memberResults></div>')
 const input=$('#memberTerm'),fav=new Set(favs('players'))
 const list=players.map(p=>({...p,term:norm(p.name+' '+(p.slug||''))})).sort((a,b)=>Number(fav.has(b.id))-Number(fav.has(a.id))||a.name.localeCompare(b.name))
 input.oninput=()=>{
 $('#memberTermImported').hidden=!nameQuery(input.value)
 const q=norm(input.value).replace(/^@/,'')
 const hits=list.filter(x=>x.term.includes(q))
 $('#memberResults').innerHTML=hits.slice(0,10).map(p=>`<a href="${playerPath(p.id)}" onclick="box.close();openPlayerLink(event,'${p.id}')"><b>${e(p.name)}</b><small>${fav.has(p.id)?'★ ':''}${p.slug?'@'+e(p.slug):''}</small></a>`).join('')+(hits.length>10?'<p>Showing 10 of '+hits.length+' · Type to narrow results</p>':hits.length?'':'<p>No players found</p>')
 }
 input.oninput();input.focus()
}
function headToHead(person){
 if(person.id===me.id)return ''
 let w=0,d=0,l=0,other=0
 const bounds=periodBounds()
 for(const game of games){
  if(!periodMatches(game[0].t,bounds))continue
  const you=game.find(x=>x.id===me.id),them=game.find(x=>x.id===person.id)
  if(!you||!them||profileDeck&&cardKey(them.d)!==cardKey(profileDeck))continue
  if(you.w===-1)d++
  else if(you.w===you.pos)w++
  else if(you.w===them.pos)l++
  else other++
 }
 const n=w+d+l+other
 if(!n)return '<div class=versus><small>HEAD-TO-HEAD</small><span>No shared games in this period</span></div>'
 return `<button class=versus onclick="startPulse(-1,true,selected)" title="See shared games in Pod Pulse"><small>HEAD-TO-HEAD · ${n} ${n===1?'GAME':'GAMES'} ↗</small><strong><em>${w} W</em> <span>${d} D</span> <b>${l} L</b></strong><span>You · Draw · Opponent${other?' · Others won '+other:''}</span></button>`
}
function moxLinks(lists){
 const codes=[...new Set(lists.filter(c=>typeof c==='string'&&!c.startsWith('manual_')&&/^[\w-]{5,80}$/.test(c)))].sort()
 if(!codes.length)return ''
 return '<div class=moxLinks>'+codes.map(c=>`<a target="_blank" rel="noopener noreferrer" href="https://moxfield.com/decks/${c}">Moxfield${codes.length>1?' · '+c.slice(-6):''} ↗</a>`).join('')+'</div>'
}
function scoreHelp(){
 return '<button type=button class=scoreHelp aria-label="How points work" onclick="modal(\'<h2>Tournament points</h2><p>Only TopDeck games earn profile points. Casual games still count toward win rate.</p><p>Win · 7 points</p><p>Draw · 1 point</p><p>Loss · 0 points</p>\')">?</button>'
}
function tdPath(member){
 if(member.tdProfileId)return encodeURIComponent(member.tdProfileId)
 return member.tdHandle?'@'+encodeURIComponent(member.tdHandle):''
}
function pendingLabel(handle){
 return /^[A-Za-z0-9]{28}$/.test(handle)?handle:'@'+handle
}
function historyProgress(job){
 if(!job)return '<p>Checking your history import…</p>'
 const date=new Date(job.until*1000).toLocaleDateString('en-GB')
 const info=job.finished?'Full history checked back to January 2019':job.retry?'Import paused · Automatic retry scheduled':'Importing full history · Checking back to January 2019'
 const progress=Math.max(0,Math.min(100,100*(Date.parse(job.started)/1000-job.until)/(Date.parse(job.started)/1000-1546300800)))
 return `<aside class=syncProgress><strong>${info}</strong>${job.finished?'':`<progress max="100" value="${progress.toFixed(2)}"></progress><small>Checked back to ${date}. You can close the app.</small>`}<p>${job.games} games matched · ${job.skipped} tables skipped</p><small>Completed EDH tables with 3–4 players. Team events and leagues excluded.</small></aside>`
}
async function watchHistory(node,owner){
 while(node.isConnected&&box.open&&owner===key){
 await new Promise(resolve=>setTimeout(resolve,20000))
 if(!node.isConnected||!box.open||owner!==key)return
 if(document.hidden)continue
 const {data}=await db.rpc('pod_history_status')
 if(!data||owner!==key||!node.isConnected||!box.open)continue
 node.innerHTML=historyProgress(data)
 if(data.finished){await load();if(box.open&&node.isConnected)tdPanel();return}
 }
}
let adminOwner='',adminRequest=0
function nameReview(members){
 const groups=new Map()
 for(const p of members){
  const name=norm(p.name||'').replace(/\s+/g,' ')
  if(!name)continue
  if(!groups.has(name))groups.set(name,new Map())
  groups.get(name).set(p.id,p)
 }
 const shared=[...groups.values()].filter(g=>g.size>1)
 if(!shared.length)return ''
 return `<details class=nameReview><summary>Shared names · ${shared.length}</summary>
 <p>These members have similar names. Check their profiles before approving a link.</p>
 ${shared.map(group=>'<aside>'+[...group.values()].map(p=>`<a class=statLink href="${e(playerPath(p.id))}"><b>${e(p.name)}</b><small>#${e(p.id.slice(-6))}</small><small>${e(p.slug?'@'+p.slug:'No handle')}</small></a>`).join('')+'</aside>').join('')}</details>`
}
function adminOverview(d){
 const max=Math.max(1,...d.activity.map(x=>x.games))
 let metrics=[['Players',d.players],['Active · 30 days',d.active],['Saved decks',d.decks],['Games',d.games],['Draws',d.draws],['TopDeck games',d.imported],['Tournaments',d.events],['Manual games',d.games-d.imported]]
 return `<div class="metrics adminMetrics">${metrics.map(([k,v])=>`<div class=metriccard><small>${k}</small><b>${v}</b></div>`).join('')}</div>
 <aside class=adminChart><h2>Games by month</h2><p><em>TopDeck</em> · Manual</p>${d.activity.map(x=>`<div><small>${e(x.month)}</small><span><i style="width:${100*x.td/max}%"></i><i style="width:${100*(x.games-x.td)/max}%"></i></span><b>${x.games}</b></div>`).join('')}</aside>
 <aside><h2>Data quality</h2>${nameReview(players)}<button onclick="statDirectory('',true)">Unclaimed profiles</button><p>${d.guests} guest seats · ${d.unknown} seats without a commander</p><small>Counts include historical tables. A guest may appear more than once.</small></aside>`
}
function importTags(x){
 return [x.pending?'pending':x.finished?'complete':x.issue?'retry':'running',x.skipped>0?'skipped':''].join(' ')
}
function adminLinks(d,requests){
 const list=d.links.filter(x=>x.pending===requests)
 return `<section><h2>${requests?'Link requests':'History imports'} · ${list.length}</h2>${requests&&list.length?'<button class=primary onclick="tdPanel()">Review & approve</button>':''}</section>`+
 (list.length?listTools('imports','Name or handle',requests?[]:[['','All'],['running','In progress'],['retry','Retry'],['skipped','Skipped games'],['complete','Complete']]):'')+
 '<div class=importResults>'+list.map(x=>{
 const id=d.links.indexOf(x)
 const state=x.pending?'Pending':x.finished?'Complete':x.issue?'Automatic retry':'In progress'
 const info=x.pending?e(pendingLabel(x.handle)):x.finished?'Checked back to January 2019':x.issue?e(x.issue)+' · Retry after '+new Date(x.due).toLocaleTimeString():x.until?'Checked back to '+new Date(x.until*1000).toLocaleDateString('en-GB'):'Queued'
 return `<aside class=adminEntry data-label="${e(x.name+' '+(x.handle||''))}" data-tags="${importTags(x)}"><div><a href="${playerPath(x.pid)}">${e(x.name)}</a><small>${info}</small></div><div><em>${state}</em>${x.pending?'':`<small>${x.games||0} matched · ${x.skipped||0} skipped</small>`}</div>${x.pending||x.finished?`<button data-admin="${id}">${x.pending?'Decline':'Run full scan'}</button>`:''}</aside>`
 }).join('')+(list.length?'':'<p>Nothing to review.</p>')+'</div>'
}
async function adminScreen(action={action:'overview'}){
 const request=++adminRequest,owner=me.id
 if(adminOwner!==owner){root.innerHTML='<h2>Administrator access required</h2><button onclick="go(2)">My profile</button>';return}
 root.innerHTML='<p role=status>Loading admin data…</p>'
 try{
 const d=await rpcCall('pod_admin',action)
 if(request!==adminRequest||me.id!==owner||page<7||page>10)return
 const running=d.links.filter(x=>!x.pending&&!x.finished).length
 const pending=d.links.filter(x=>x.pending).length
 root.innerHTML=`<section><h2>Pod admin</h2><button onclick="adminScreen()">Refresh</button></section>
 <div class=adminTabs>${['Overview','Imports · '+running,'Requests · '+pending,'Pods'].map((s,i)=>`<a href="${paths[7+i]}" aria-current="${page===7+i?'page':'false'}" onclick="event.preventDefault();go(${7+i})">${s}</a>`).join('')}</div>
 ${action.action==='rescan'?'<p role=status>Full scan queued.</p>':action.action==='decline'?'<p role=status>Request declined.</p>':''}
 ${page===10?'<form id=podFind><input id=podQuery type=search maxlength=100 aria-label="Find pods" placeholder="Pod ID, player, commander or event"><button class=primary>Find</button></form><div id=podResults></div>':page===7?adminOverview(d):adminLinks(d,page===9)}`
 if(page===10)return podSearch()
 root.querySelectorAll('[data-admin]').forEach(b=>b.onclick=()=>{
  const x=d.links[Number(b.dataset.admin)]
  if(!confirm(x.pending?'Decline the request from '+x.name+'? They can request again.':'Scan the full history for '+x.name+' again? Existing games will be preserved.'))return
  b.disabled=true
  adminScreen(x.pending?{action:'decline',pid:x.pid,handle:x.handle,requested:x.requested}:{action:'rescan',pid:x.pid,finished:x.finished})
 })
 }catch(err){if(request===adminRequest&&page>=7)root.innerHTML='<p>'+e(err.message)+'</p><button onclick="adminScreen()">Refresh</button>'}
}
let podTerm='',podOffset=0,podLookup=0
function podIdButton(id){
 return `<button class=podId title="Copy full Pod ID" onclick="copyText(this.dataset.id,this)" data-id="${e(id)}">Pod #${e(String(id).slice(0,8))} · Copy ID</button>`
}
async function adminPods(){
 const ticket=++podLookup
 const node=$('#podResults')
 if(!node||page!==10)return
 node.textContent='Loading pods…'
 try{
 const rows=await rpcCall('pod_admin_games',{action:'list',term:podTerm,offset:podOffset})
 if(ticket!==podLookup||!node.isConnected)return
 node.innerHTML=rows.slice(0,20).map((g,i)=>`<aside class=podEntry><div>${podIdButton(g.id)}<small>${new Date(g.t).toLocaleDateString('en-GB')} · ${g.event?e(g.event)+' · R'+e(g.round)+' / Table '+e(g.table_no):'Manual'}</small><p>${g.seats.map(s=>(s.pos===g.w?'♛ ':'')+e(s.name)).join(' · ')}${g.w===-1?' · Draw':''}</p></div><button data-editpod="${i}">Manage</button></aside>`).join('')+(rows.length?'':'<p>No pods found.</p>')+`<section><button id=prevPods ${podOffset?'':'disabled'}>Previous</button><small>Page ${1+podOffset/20}</small><button id=nextPods ${rows.length>20?'':'disabled'}>Next</button></section>`
 node.querySelectorAll('[data-editpod]').forEach(b=>b.onclick=()=>managePod(rows[+b.dataset.editpod]))
 $('#prevPods').onclick=()=>{podOffset=Math.max(0,podOffset-20);adminPods();window.scrollTo(0,0)}
 $('#nextPods').onclick=()=>{podOffset+=20;adminPods();window.scrollTo(0,0)}
 }catch(err){if(ticket===podLookup)node.textContent=err.message}
}
function managePod(g){
 modal(`<h2>Manage pod</h2>${podIdButton(g.id)}<small>${e(g.id)}</small><form id=adminEdit><label>Ending turn<input type=number min=1 max=999 id=adminTurn placeholder="Unknown" value="${e(g.turn_no||'')}"></label><label>Result<select id=podWinner>${opt(-1,'Draw',g.w)}${g.seats.map(s=>opt(s.pos,(s.pos+1)+' · '+s.name,g.w)).join('')}</select></label>
 ${g.seats.map(s=>`<fieldset><legend>Seat ${s.pos+1} · ${e(s.name)}</legend>${s.guest?`<label>Guest<input maxlength=40 id=guest${s.pos} value="${e(s.name)}"></label>`:''}<label>Commander<input id=cmd${s.pos} maxlength=180 value="${e(s.deck||'')}"></label><label>Keep<select id=hand${s.pos}>${opt('','Unknown',s.keep??'')}${keeps.map((v,i)=>opt(i,v,s.keep??'')).join('')}</select></label></fieldset>`).join('')}
 <p role=status id=podFeedback></p><button class=primary>Save for all players</button><button type=button class=danger id=podDelete>Delete pod</button></form>`)
 const submit=(action)=>run(async()=>{
 const deleting=action==='delete'
 if(!confirm(deleting?'Permanently delete pod #'+g.id.slice(0,8)+' for everyone, including linked notes? TopDeck will not restore this table.':'Apply these changes to every participant’s stats?'))return
 const seats=g.seats.map(s=>({pos:s.pos,deck:$('#cmd'+s.pos).value.trim(),name:s.guest?$('#guest'+s.pos).value:s.name,keep:$('#hand'+s.pos).value||null}))
 const feedback=$('#podFeedback')
 try{
 await rpcCall('pod_admin_games',{action,id:g.id,rev:g.rev,confirm:deleting?g.id:null,seats,turn:$('#adminTurn').value,winner:+$('#podWinner').value})
 box.close();communityData=null
 if(deleting&&podOffset>0)podOffset=0
 await load()
 }catch(err){if(feedback.isConnected)feedback.textContent=err.message;else throw err}
 })
 $('#adminEdit').onsubmit=ev=>{ev.preventDefault();submit('edit')}
 $('#podDelete').onclick=()=>submit('delete')
}
function podSearch(){
 $('#podQuery').value=podTerm
 $('#podFind').onsubmit=ev=>{ev.preventDefault();podTerm=$('#podQuery').value.trim().replace(/^(?:Pod )?#/i,'');podOffset=0;adminPods()}
 adminPods()
}
function recentCard(info){
 const results=info?.recent||[]
 if(!results.length)return '<p>Recent results unavailable</p>'
 const wins=results.filter(s=>s==='W').length
 const age=Math.max(0,Math.floor((Date.now()-info.last)/86400000))
 return `<div class=formHead><h3>Recent form</h3><small>${age===0?'Today':age===1?'Yesterday':age+' days ago'}</small></div>
 <div class=runTrack aria-label="Recent games, newest on the right">${results.slice().reverse().map(x=>`<b class="run${x}">${x}</b>`).join('')}</div>
 <p class=trailCaption>${wins} wins in last ${results.length} · Latest →</p>
 <div class=streaks><div><small>Current win streak</small><strong>${info.current}</strong></div><div><small>Best win streak</small><strong>${info.best}</strong></div></div>`
}
function profileInsights(rows,n,v,ties,decks,own,playerId){
 const bands=[v,ties,n-v-ties],colors=['#c9fa82','#85ccf6','#526268']
 let pos=0
 const segments=bands.map((count,i)=>{const a=pos;pos+=100*count/n;return colors[i]+' '+a+'% '+pos+'%'}).join(',')
 const seats=[0,1,2,3].map(i=>{
 const group=rows.filter(x=>x.pos===i)
 const total=group.reduce((a,x)=>a+x.total,0),wins=group.reduce((a,x)=>a+x.wins,0)
 return `<div><small>Seat ${i+1}</small><strong>${total?percent(wins,total):'—'}</strong><span><i style="width:${total?100*wins/total:0}%"></i></span><small>${total?wins+' / '+total:'No games'}</small></div>`
 }).join('')
 let form=''
 if(own){
 const ids=new Set(rows.map(x=>x.game)),ordered=orderedGames().filter(g=>playerId===me.id?ids.has(g[0].game):periodMatches(g[0].t,periodBounds())&&g.some(x=>x.id===playerId&&(!profileDeck||cardKey(x.d)===cardKey(profileDeck)))),r=roll(playerId===me.id?ordered:ordered.map(g=>g.map(x=>({...x,id:x.id===playerId?me.id:null}))))
 const lastLoss=r.trail.findLastIndex(x=>x.result!=='W')
 form=recentCard({recent:r.trail.slice(-10).reverse().map(x=>x.result),last:ordered[0]?.[0].t,current:r.n-1-lastLoss,best:r.best})
 }
 return `<div class=insightGrid><div class=insight><div class=formHead><h3>Results</h3><small>${n} games · ${decks.filter(d=>d.key!=='Sem deck').length} decks</small></div>
 <div class=outcomes><div class=resultRing style="background:conic-gradient(${segments})"><div><strong>${rate(v,n)}</strong><small>Win rate</small></div></div>
 <div>${bands.map((x,i)=>`<div class=outcomeRow><i style="background:${colors[i]}"></i>${['Wins','Draws','Losses'][i]}<b>${x}</b><small>${percent(x,n)}</small></div>`).join('')}</div></div></div>
 <div class=insight id=recentForm>${own?form:'<h3>Recent form</h3><small>Loading results…</small>'}</div>
 <div class="insight seatPanel"><h3>Win rate by seat</h3><div class=seatBands>${seats}</div></div></div>`
}
async function memberForm(id,rows){
 const target=$('#recentForm')
 if(!target)return
 const q={id,...periodBounds()}
 if(profileDeck)q.decks=[...new Set(rows.map(x=>x.commander||''))]
 const info=await rpcCall('pod_profile_form',q).catch(()=>null)
 if(target.isConnected)target.innerHTML=recentCard(info)
}
let profilePeriod=String(new Date().getFullYear()),periodCache=null
function periodBounds(period=profilePeriod,now=new Date()){
 if(period==='all')return {since:null,until:null}
 const month=period==='last',y=month?now.getFullYear():Number(period),m=month?now.getMonth()-1:0
 return {since:new Date(y,m,1).getTime(),until:new Date(y,m+(month?1:12),1).getTime()}
}
function periodMatches(t,bounds){
 return bounds.since===null||(t>=bounds.since&&t<bounds.until)
}
function periodLabel(){
 return profilePeriod==='last'?new Date(periodBounds().since).toLocaleDateString('en-GB',{month:'long',year:'numeric'}):profilePeriod==='all'?'All time':profilePeriod
}
function periodPicker(years){
 const y=new Date().getFullYear()
 const choices=[...new Set([y,...years])].sort((a,b)=>b-a)
 const buttons=[['last','Last month'],...choices.map(v=>[String(v),v]),['all','All']]
 return '<div class=profilePeriods role=group aria-label="Profile period">'+buttons.map(([k,label])=>`<button aria-pressed="${profilePeriod===k}" onclick="profilePeriod='${k}';report()">${label}</button>`).join('')+'</div>'
}
function fetchPeriod(id,bounds){
 const tag=JSON.stringify([id,bounds])
 if(periodCache?.tag===tag)return periodCache.data
 const request=periodCache={tag}
 rpcCall('pod_profile_period',{id,...bounds,zone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}).then(data=>{
 request.data=data
 if(periodCache===request&&page===2&&selected===id)report()
 }).catch(()=>{
 if(periodCache===request&&page===2&&selected===id)root.innerHTML='<p>Could not load this period.</p><button onclick="periodCache=null;report()">Retry</button>'
 })
 return null
}
function pulseDate(ms){
 const d=new Date(ms)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function metaName(x){return duo(x.name)?.[0]||x.name.split(' + ').map(p=>p.split(',')[0]).join(' + ')}
function metaRank(c,key,min=communityMin){
 return c.deck.filter(x=>key==='rate'?x.total>=min&&x.wins:key!=='wins'||x.wins).sort((a,b)=>b[key]-a[key]||b.total-a.total||a.name.localeCompare(b.name))
}
function metaSeats(list){
 return '<div class=seatBands>'+[0,1,2,3].map(i=>{
 const x=list.find(x=>Number(x.label)===i+1)
 return `<div><small>Seat ${i+1}</small><strong>${x?.total?rate(x.wins,x.total):'—'}</strong><span><i style="width:${x?.total?100*x.wins/x.total:0}%"></i></span><small>${x?.total?x.wins+' / '+x.total:'No games'}</small></div>`
 }).join('')+'</div>'
}
function metaDetails(index){
 const c=communityData,x=c.deck[index]
 if(!x)return
 const seats=[1,2,3,4].map(label=>({label,total:0,wins:0}))
 for(const s of c.splits||[])if(cardKey(s.deck)===cardKey(x.name)){
  const a=seats[s.pos];if(a){a.total+=s.total;a.wins+=s.wins}
 }
 modal(`<div class=metaDetail>${art(x.name,true)}<h2>${e(metaName(x))}</h2><p>${e(x.name)}</p><p><em>${rate(x.total,c.known)} meta</em> · ${x.total} appearances</p><p>${x.wins} W · ${x.draws} D · ${x.total-x.wins-x.draws} L</p><p>${rate(x.wins,x.total)} win rate · ${x.avg.toFixed(2)} pts/game</p><h3>Win rate by seat</h3>${metaSeats(seats)}</div>`)
}
function turnPanel(c){
 const turns=(c.turns||[]).slice().sort((a,b)=>a.turn_no-b.turn_no)
 const n=turns.reduce((a,x)=>a+x.wins,0),peak=Math.max(0,...turns.map(x=>x.wins))
 const avg=n?turns.reduce((a,x)=>a+x.turn_no*x.wins,0)/n:0
 return `<div class="insight winTurns"><div class=formHead><h3>Winning turn</h3><small>${n} of ${c.games-c.draws} wins recorded</small></div>${n?`<p>Most frequent · <em>${turns.filter(x=>x.wins===peak).map(x=>'T'+x.turn_no).join(', ')}</em> · Average ${avg.toFixed(2)}</p><div class=turnChart>${turns.map(x=>`<div><strong>T${x.turn_no}</strong><span><i style="width:${100*x.wins/peak}%"></i></span><small>${x.wins} · ${rate(x.wins,n)}</small></div>`).join('')}</div>`:'<p>No winning turns recorded for this selection.</p><small>When saving a game, open Optional details and enter the ending turn. Draws and missing turns are excluded.</small>'}</div>`
}
function metaBoard(c){
 c.known=c.deck.reduce((a,x)=>a+x.total,0)
 const cards=[['total','Most played','Meta share'],['wins','Most wins','Victories'],['rate','Best win rate','Min. '+communityMin+' games']]
 const blocks=cards.map(([key,title,subtitle])=>{
 const decks=metaRank(c,key).slice(0,5)
 const value=x=>key==='total'?rate(x.total,c.known):key==='wins'?x.wins:rate(x.wins,x.total)
 return `<div class=metaPanel><div class=formHead><h3>${title}</h3><button onclick="metaExplore('${key}')" aria-label="All decks by ${title}">View all ↓</button></div><small>${subtitle}</small>${decks.map((x,i)=>`<button class="${i?'metaLine':'metaLead'}" onclick="metaDetails(${c.deck.indexOf(x)})" title="${e(x.name)}">${art(x.name,!i)}<span><strong>${e(metaName(x))}</strong><small>${x.total} games · ${x.wins} wins</small></span><b>${value(x)}</b></button>`).join('')||'<p>No qualifying decks.</p>'}</div>`
 }).join('')
 return `<div class=metaSummary>${[[c.games,'Games'],[c.deck.length,'Decks'],[c.games-c.draws,'Decisive games'],[rate(c.draws,c.games),'Draw rate']].map(([v,k])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</div>
 <div class=metaPanels>${blocks}</div>
 <p class=metaNote>Meta share uses ${c.known} identified seats. ${c.missing} unknown seats excluded. Includes guests.</p>
 <div class=metaContext>${turnPanel(c)}<div class=insight><h3>Win rate by seat</h3>${metaSeats(c.seat)}</div></div>`
}
function metaExplore(sort){
 communityMode='deck';communitySort=sort;communityTerm='';communityLimit=15;communityScreen()
 $('#metaRanks').scrollIntoView({block:'start'})
}
function selectInviteLink(){
 const range=document.createRange(),selection=window.getSelection()
 range.selectNodeContents($('#inviteLink'))
 selection.removeAllRanges();selection.addRange(range)
 $('#copyInvite').textContent='Link selected · Copy manually'
}
function seasonBounds(value){
 const found=/^(\d{4})-Q([1-4])$/.exec(value)
 if(!found)return null
 const year=Number(found[1]),month=(Number(found[2])-1)*3
 return {since:Date.UTC(year,month,1),until:Date.UTC(year,month+3,1)}
}
function seasonCard(c){
 if(!seasonBounds(communityPeriod))return ''
 const sorted=c.player.filter(x=>x.total>0).sort((a,b)=>b.points-a.points||b.wins-a.wins||a.name.localeCompare(b.name))
 const rows=sorted.map((x,i)=>{
 const rank=sorted.findIndex(y=>y.points===x.points&&y.wins===x.wins)+1
 return '<tr><th scope="row">'+rank+'. '+e(x.name)+'</th><td>'+x.total+'</td><td>'+x.wins+'</td><td>'+x.draws+'</td><td class="above">'+x.points+'</td></tr>'
 })
 return '<section class="insight deckLab"><h3>Season '+e(communityPeriod)+'</h3><small>Calendar quarter · UTC · 7 per win, 1 per draw. Ties use wins, then share rank. All active players.</small>'+(rows.length?'<div class="matrixScroll" tabindex="0"><table><thead><tr><th>Player</th><th>Games</th><th>W</th><th>D</th><th>Pts</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':'<p>No games this quarter.</p>')+'</section>'
}
function communityBounds(){
 if(seasonBounds(communityPeriod))return seasonBounds(communityPeriod)
 if(['30','90','365'].includes(communityPeriod))return {since:Date.now()-Number(communityPeriod)*86400000,until:Date.now()+1}
 return periodBounds(communityPeriod)
}
function communityControls(c){
 const years=[...new Set([new Date().getFullYear(),...(c.years||[])])].sort((a,b)=>b-a)
 const quarters=years.flatMap(y=>[4,3,2,1].map(q=>y+'-Q'+q)).filter(k=>seasonBounds(k).since<=Date.now())
 const options=[['last','Last month'],...quarters.map(k=>[k,'Season '+k]),...years.map(y=>[String(y),String(y)]),['all','All time'],['30','Last 30 days'],['90','Last 90 days'],['365','Last 365 days']]
 return `<section class="intro metaHeader"><div><span class=eyebrow>Pod cEDH · Community</span><h2>Metagame</h2></div><div class=metaFilters><label>Period<select onchange="communityPeriod=this.value;communityLimit=15;requestCommunity()">${options.map(([k,label])=>opt(k,label,communityPeriod)).join('')}</select></label><label>Min. games<select onchange="communityMin=+this.value;communityScreen()">${[1,3,5,10,20].map(n=>opt(n,n,communityMin)).join('')}</select></label></div></section>`
}
function playerLeaders(c){
 const top=c.player.filter(x=>x.total>=communityMin).sort((a,b)=>b.avg-a.avg||b.total-a.total||a.name.localeCompare(b.name)).slice(0,3)
 return `<div class=playerLeaders><div class=formHead><h3>Best player</h3><button onclick="communityMode='player';communitySort='avg';communityLimit=15;communityTerm='';communityScreen();document.getElementById('metaRanks').scrollIntoView()">Player rankings ↓</button></div>
 <small>Points per game · Minimum ${communityMin} games · More games break ties</small>
 ${top.length?`<div class=leaderGrid>${top.map((x,i)=>`<a href="${playerPath(x.id)}" onclick="openPlayerLink(event,'${x.id}')"><span>${i===0?icon(4):'#'+(i+1)}</span><div><strong>${e(x.name)}</strong><small>${x.total} games · ${x.wins} W · ${x.draws} D · ${x.total-x.wins-x.draws} L</small></div><div><b>${x.avg.toFixed(2)}</b><small>pts/game</small></div></a>`).join('')}</div>`:'<p>No player meets the minimum. Try fewer games or a longer period.</p>'}</div>`
}

function seatMatrix(rows){
 const groups=new Map()
 for(const row of rows){
  if(!Number.isInteger(row.pos)||row.pos<0||row.pos>3)continue
  const name=canon(row.commander||'No deck')
  if(!groups.has(name))groups.set(name,{name,total:0,wins:0,seats:Array.from({length:4},()=>({total:0,wins:0}))})
  const group=groups.get(name)
  for(const item of [group,group.seats[row.pos]]){
   item.total+=Number(row.total)
   item.wins+=Number(row.wins)
  }
 }
 return [...groups.values()].sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name))
}
function seatComparison(rows){
 const groups=seatMatrix(rows)
 if(!groups.length)return ''
 const cell=x=>!x.total?'<td aria-label="No games">—</td>':'<td class="'+(x.total<3?'few':x.wins/x.total>.25?'above':'')+'"><b>'+percent(x.wins,x.total)+'</b><small>'+x.wins+'/'+x.total+'</small></td>'
 return '<section class="insight crossSeats"><h3>Commander by seat</h3><small>Win rate · wins / games · draws count as games</small><div class="matrixScroll" tabindex="0"><table aria-label="Commander win rates by seat"><thead><tr><th>Commander</th>'+[1,2,3,4].map(i=>'<th>Seat '+i+'</th>').join('')+'<th>All</th></tr></thead><tbody>'+groups.map(g=>'<tr><th scope="row">'+e(g.name)+'</th>'+g.seats.map(cell).join('')+cell(g)+'</tr>').join('')+'</tbody></table></div><small>Green: above 25% with 3+ games. Muted: fewer than 3 games. Dash: no games.</small></section>'
}

function deckSample(list,filter){
 const sample=[]
 for(const g of list){
  const you=selfSeat(g)
  if(!you?.d||filter&&cardKey(you.d)!==cardKey(filter))continue
  const opponents=new Map()
  for(const seat of g)if(seat!==you&&seat.d)opponents.set(cardKey(seat.d),canon(seat.d))
  sample.push({deck:cardKey(you.d),name:canon(you.d),pos:you.pos,m:you.m,rivals:g.filter(s=>s!==you&&s.id).map(s=>({id:s.id,name:s.n,win:s.pos===s.w})),table:g.filter(s=>s!==you).map(s=>s.d?canon(s.d):'').sort(),turn:Number(tdInfo(g).turn),time:you.t,tournament:!!tdInfo(g).topdeck,win:you.w===you.pos,draw:you.w===-1,opponents,known:g.every(x=>x===you||!!x.d)})
 }
 return sample.sort((a,b)=>a.time-b.time)
}
function deckNumbers(list){
 const n=list.length,w=list.filter(x=>x.win).length,d=list.filter(x=>x.draw).length
 return {n,w,d,rate:n?w/n:null}
}
function deckOpponents(list){
 const byName=new Map()
 const known=deckNumbers(list.filter(x=>x.known))
 for(const row of list)for(const [id,name] of row.opponents){
  if(!byName.has(id))byName.set(id,{name,with:[],complete:[]})
  const entry=byName.get(id)
  entry.with.push(row)
  if(row.known)entry.complete.push(row)
 }
 return [...byName.values()].map(item=>{
  const yes=deckNumbers(item.with),seen=deckNumbers(item.complete)
  const n=known.n-seen.n,w=known.w-seen.w
  return {name:item.name,yes,no:{n,w,rate:n?w/n:null}}
 }).sort((a,b)=>b.yes.n-a.yes.n||a.name.localeCompare(b.name))
}
function deckBlocks(list,size){
 const out=[]
 for(let i=0;i<list.length;i+=size){
  const batch=list.slice(i,i+size)
  out.push({...deckNumbers(batch),first:i+1,last:i+batch.length})
 }
 return out
}
let labRows=[],labDecks=[],labIndex=0,labSize=4
function deckLab(matches,filter){
 labRows=deckSample(matches,filter)
 if(!labRows.length)return ''
 labDecks=[...new Map(labRows.map(x=>[x.deck,x.name]))]
 labIndex=0
 return '<section class="insight deckLab"><h3>Deck performance</h3><label>Commander<select id="labPicker" onchange="labIndex=this.selectedIndex;refreshLab()">'+labDecks.map(([,name])=>'<option>'+e(name)+'</option>').join('')+'</select></label><div id="labResults">'+labResults()+'</div></section>'
}
function labelProfileTables(container){
 for(const table of container.querySelectorAll?.('table')||[]){
  const labels=Array.from(table.tHead?.rows[0]?.cells||[],cell=>cell.textContent)
  table.style.setProperty("--seatColumns",String(Math.max(1,labels.length-1)))
  if(!labels.length)continue
  for(const row of table.tBodies[0].rows){
   for(const cell of row.cells)if(cell.cellIndex)cell.dataset.caption=labels[cell.cellIndex]
  }
 }
}
function refreshLab(){
 const container=$('#labResults')
 const opened=Array.from(container.querySelectorAll('details'),x=>x.open)
 container.innerHTML=labResults()
 container.querySelectorAll('details').forEach((el,i)=>el.open=!!opened[i])
 labelProfileTables(container)
}
function labResults(){
 const list=labRows.filter(x=>x.deck===labDecks[labIndex][0]),stats=deckNumbers(list)
 const groups=deckBlocks(list,labSize),opponents=deckOpponents(list)
 const cell=x=>x.n?'<b>'+percent(x.w,x.n)+'</b><small>'+x.w+'/'+x.n+'</small>':'—'
 const bars=groups.slice(-10).map(x=>'<div><b>'+percent(x.w,x.n)+'</b><div class="labTrack"><i style="height:'+100*x.rate+'%"></i></div><small>'+x.first+'–'+x.last+'</small><small>'+x.w+'/'+x.n+'</small></div>').join('')
 const body=opponents.map(x=>{
  const diff=x.no.n?Math.round(100*(x.yes.rate-x.no.rate)):null
  const limited=x.yes.n<3||x.no.n<3
  return '<tr><th scope="row">'+e(x.name)+(limited?'<small>Small sample</small>':'')+'</th><td>'+cell(x.yes)+'</td><td>'+cell(x.no)+'</td><td class="'+(!limited&&diff>0?'above':'')+'">'+(diff===null?'—':(diff>0?'+':'')+diff+' pp')+'</td></tr>'
 }).join('')
 return '<p>'+stats.n+' games · '+stats.w+' wins · '+stats.d+' draws · '+percent(stats.w,stats.n)+' win rate</p>'+
 '<div class="labHead"><h3>Win rate over time</h3><select aria-label="Games per block" onchange="labSize=Number(this.value);refreshLab()">'+[4,10,20].map(n=>'<option value="'+n+'" '+(n===labSize?'selected':'')+'>'+n+' games</option>').join('')+'</select></div>'+
 '<div class="labBars">'+bars+'</div><small>Game numbers · oldest to newest · wins / games. '+(groups.length>10?'Last 10 blocks. ':'')+(stats.n%labSize?'Last block incomplete.':'')+'</small>'+
 matchupMap(list)+handReport(list)+turnReport(list)+tableReport(list)+rivalReport(list)+recordReport(list)+consistencyReport(list)+deckAchievements(list)+
 '<h3>Opponent matchups</h3>'+(body?'<div class="matrixScroll" tabindex="0"><table aria-label="Win rate with and without each opposing commander"><thead><tr><th>Opponent</th><th>With</th><th>Without</th><th>Change</th></tr></thead><tbody>'+body+'</tbody></table></div><small>Your win rate with or without this commander across the table. Each game counts once per commander. Unknown opponents excluded from “Without”. Draws count as games. Change in percentage points. Small sample: fewer than 3 games on either side.</small>':'<small>No known opponents in this selection.</small>')
}

function handReport(list){
 const known=list.filter(x=>Number.isInteger(x.m)&&x.m>=0&&x.m<=8)
 const groups=[...new Set(known.map(x=>x.m))].sort((a,b)=>a-b)
 const lines=groups.map(m=>{
  const set=known.filter(x=>x.m===m)
  const cells=[0,1,2,3,null].map(pos=>{
   const {w,n}=deckNumbers(pos===null?set:set.filter(x=>x.pos===pos))
   return '<td>'+(n?percent(w,n)+'<small>'+w+'/'+n+'</small>':'—')+'</td>'
  })
  return '<tr><th scope="row">'+e(keep(m))+'</th>'+cells.join('')+'</tr>'
 })
 const mean=known.length?(known.reduce((sum,x)=>sum+x.m,0)/known.length).toFixed(2):'—'
 return '<details><summary>Opening hands · '+known.length+'/'+list.length+' recorded</summary><p>Mean mulligans: '+mean+'</p>'+(lines.length?'<div class="matrixScroll" tabindex="0"><table><thead><tr><th>Keep</th><th>Seat 1</th><th>Seat 2</th><th>Seat 3</th><th>Seat 4</th><th>All</th></tr></thead><tbody>'+lines.join('')+'</tbody></table></div><small>Wins / games. The second seven includes a free mulligan. Missing hands excluded.</small>':'<small>No opening hands recorded.</small>')+'</details>'
}

function winningTurns(list){
 const won=list.filter(x=>x.win),turns=won.map(x=>x.turn).filter(x=>Number.isSafeInteger(x)&&x>0).sort((a,b)=>a-b)
 const n=turns.length
 return {wins:won.length,n,fastest:turns[0],median:n?(turns[Math.floor((n-1)/2)]+turns[Math.floor(n/2)])/2:null,
 counts:[turns.filter(t=>t<=3).length,turns.filter(t=>t===4).length,turns.filter(t=>t===5).length,turns.filter(t=>t>=6).length]}
}
function turnReport(list){
 const t=winningTurns(list)
 return '<details><summary>Winning turns · '+t.n+'/'+t.wins+' recorded</summary>'+(t.n?'<p>Fastest: turn '+t.fastest+' · Median: '+t.median+'</p>'+t.counts.map((count,i)=>'<div class="turnRow"><span>'+['T1–3','T4','T5','T6+'][i]+'</span><meter min="0" max="'+t.n+'" value="'+count+'"></meter><span>'+count+' · '+percent(count,t.n)+'</span></div>').join('')+'<small>Only your wins with a recorded final turn.</small>':'<small>No wins with a recorded turn.</small>')+'</details>'
}

function tableGroups(list){
 const groups=new Map()
 for(const row of list){
  if(row.table.length!==3||!row.table.every(Boolean))continue
  const key=JSON.stringify(row.table.map(cardKey).sort())
  if(!groups.has(key))groups.set(key,{names:row.table,rows:[]})
  groups.get(key).rows.push(row)
 }
 return [...groups.values()].map(g=>({names:g.names,...deckNumbers(g.rows)})).sort((a,b)=>b.n-a.n||b.rate-a.rate)
}
function tableReport(list){
 const groups=tableGroups(list),total=groups.reduce((n,x)=>n+x.n,0)
 const rows=groups.slice(0,10).map(x=>'<tr><th scope="row">'+x.names.map(e).join('<br>')+'</th><td>'+x.w+'/'+x.n+'</td><td>'+percent(x.w,x.n)+'</td></tr>').join('')
 return '<details><summary>Table lineups · '+total+'/'+list.length+' complete</summary>'+(rows?'<small>Up to 10 most frequent trios. Seat order ignored. Repeated commanders count separately.</small><div class="matrixScroll" tabindex="0"><table><thead><tr><th>Opposing commanders</th><th>Wins</th><th>Rate</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<small>No complete tables in this selection.</small>')+'</details>'
}

function rivalSummary(list){
 const totals=new Map()
 for(const row of list){
  for(const [id,rival] of new Map(row.rivals.map(s=>[s.id,s]))){
   if(!totals.has(id))totals.set(id,{name:rival.name,recent:[],n:0,you:0,them:0,draws:0,other:0})
   const a=totals.get(id)
   a.recent.push(row.draw?'D':row.win?'W':rival.win?'R':'O')
   if(a.recent.length>5)a.recent.shift()
   a.n++
   if(row.draw)a.draws++
   else if(row.win)a.you++
   else if(rival.win)a.them++
   else a.other++
  }
 }
 return [...totals.values()].sort((a,b)=>b.n-a.n||String(a.name).localeCompare(String(b.name)))
}
function rivalReport(list){
 const players=rivalSummary(list)
 const close=players.filter(x=>x.you&&x.them&&x.n>=3).sort((a,b)=>Math.abs(a.you-a.them)-Math.abs(b.you-b.them))[0]
 const spotlight=close?'<p>Closest rivalry · '+e(close.name)+' · '+close.you+'–'+close.them+'</p><small>At least 3 shared games and a win each. Smallest win gap, then most shared games.</small>':''
 const rows=players.map(x=>'<tr><th scope="row">'+e(x.name)+'<small>'+x.n+' games</small><small>'+x.recent.join(' ')+'</small></th><td>'+x.you+'<small>'+percent(x.you,x.n)+'</small></td><td>'+x.them+'<small>'+percent(x.them,x.n)+'</small></td><td>'+x.other+'</td><td>'+x.draws+'</td></tr>').join('')
 return '<details><summary>Player comparison</summary>'+(rows?spotlight+'<small>Last five, oldest first · W you · R rival · O other · D draw. Only shared games with this commander on your side. Guests without a player ID are excluded.</small><div class="matrixScroll" tabindex="0"><table><thead><tr><th>Player</th><th>You</th><th>Them</th><th>Others</th><th>Draws</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<small>No identified opponents.</small>')+'</details>'
}

function personalRecords(list){
 let run=0,streak=0,low=null,best=null,rolling=0
 for(const [i,x] of list.entries()){
  run=x.win?run+1:0
  streak=Math.max(streak,run)
  if(x.win&&Number.isInteger(x.m)&&x.m>=0&&x.m<=8){
   const cards=Math.min(7,8-x.m)
   low=low==null?cards:Math.min(low,cards)
  }
  rolling+=Number(x.win)
  if(i>=10)rolling-=Number(list[i-10].win)
  if(i>=9&&(!best||rolling>best.wins))best={wins:rolling,first:i-8,last:i+1}
 }
 return {streak,low,best}
}
function recordReport(list){
 const {streak,low,best}=personalRecords(list)
 return '<details><summary>Personal records</summary><small>Within the selected deck and filters</small><p>Longest winning run · '+streak+'</p><p>Smallest winning hand · '+(low==null?'—':low+' cards')+'</p><p>Best 10 games · '+(best?best.wins+' wins (games '+best.first+'–'+best.last+')':'Need 10 games')+'</p></details>'
}

function blockSpread(list,size){
 const blocks=deckBlocks(list,size).filter(x=>x.n===size)
 if(blocks.length<2)return null
 const rates=blocks.map(x=>x.rate)
 const mean=rates.reduce((a,b)=>a+b,0)/rates.length
 const sd=Math.sqrt(rates.reduce((s,x)=>s+(x-mean)**2,0)/rates.length)
 return {n:rates.length,sd,low:Math.min(...rates),high:Math.max(...rates)}
}
function consistencyReport(list){
 const spread=blockSpread(list,labSize)
 const label='<details><summary>Consistency · blocks of '+labSize+'</summary>'
 if(!spread)return label+'<p>Need at least '+(labSize*2)+' games. Select a smaller block above or expand the period.</p></details>'
 return label+'<p>Win rate range · '+percent(spread.low,1)+' to '+percent(spread.high,1)+'</p><p>Standard deviation · '+(100*spread.sd).toFixed(1)+' pp</p><small>'+spread.n+' complete blocks, oldest first. Lower values mean less variation, not necessarily more wins. Incomplete blocks excluded.</small></details>'
}

function deckGoals(list){
 const won=list.filter(x=>x.win)
 const seats=new Set(won.map(x=>x.pos).filter(pos=>Number.isInteger(pos)&&pos>=0&&pos<=3))
 const trios=tableGroups(won)
 return [['Win from every seat',seats.size,4],['Win against five different lineups',trios.length,5],['Win on turn three or earlier',won.filter(x=>Number.isInteger(x.turn)&&x.turn>0&&x.turn<=3).length,1]]
}
function deckAchievements(list){
 const goals=deckGoals(list)
 return '<details><summary>Deck challenges · '+goals.filter(([,a,b])=>a>=b).length+'/'+goals.length+'</summary><small>Based on the selected period and deck. These do not change your public badges.</small>'+goals.map(([title,value,goal])=>'<p>'+title+' · <em>'+(value>=goal?'✓ Complete':value+'/'+goal)+'</em></p>').join('')+'</details>'
}

function reviewLinks(value,saved){
 const seen=new Set(),existing=new Set(saved.map(x=>x.code))
 return value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,20).map((line,i)=>{
  const code=deckCode(line)
  const status=!code?'Invalid link':existing.has(code)?'Already saved':seen.has(code)?'Duplicate':'Ready'
  if(code)seen.add(code)
  return {code,status,line:i+1}
 })
}
function moxReview(){
 modal('<h2>Check Moxfield links</h2><p>Paste one deck per line. The first 20 non-empty lines are checked locally.</p><textarea id="moxText" aria-label="Moxfield links" rows="5"></textarea><button id="reviewLinks">Check links</button><div id="reviewList" aria-live="polite"></div>')
 $('#reviewLinks').onclick=()=>{
  const results=reviewLinks($('#moxText').value,library)
  $('#reviewList').innerHTML=results.map(x=>'<p>'+x.line+' · '+e(x.code||'—')+' · '+x.status+'</p>').join('')||'<p>Paste at least one link.</p>'
  if(me.id==='demo'){$('#reviewList').innerHTML+='<small>Preview only. No imports are saved.</small>';return}
  for(const item of results.filter(x=>x.status==='Ready')){
   const button=document.createElement('button')
   button.textContent='Review deck '+item.line
   button.onclick=()=>{box.close();deckForm(-1,item.code)}
   $('#reviewList').append(button)
  }
 }
}

function versionRows(code){
 const versions=journal.versions.filter(x=>x.code===code)
 const byId=new Map(versions.map(x=>[x.id,{title:x.title,n:0,w:0,draws:0,last:null}]))
 const unknown={title:'No matching snapshot',n:0,w:0,draws:0,last:null}
 for(const g of games){
  const note=entry(g),seat=selfSeat(g)
  if(note.code!==code||!seat)continue
  const row=byId.get(note.version)||unknown
  row.n++;row.w+=Number(seat.pos===seat.w);row.draws+=Number(seat.w===-1)
  row.last=Math.max(row.last||0,seat.t)
 }
 const rows=[...byId.values()].sort((a,b)=>(b.last||0)-(a.last||0))
 if(unknown.n)rows.push(unknown)
 return rows
}
function versionHistory(i){
 const deck=library[i],rows=versionRows(deck.code)
 modal('<h2>Version history</h2><p>'+e(deck.title)+'</p><small>By latest game · only games assigned to this list</small>'+ (rows.map(x=>'<aside><b>'+e(x.title)+'</b><p>'+x.n+' games · '+x.w+' wins · '+x.draws+' draws · '+percent(x.w,x.n)+'</p><small>'+(x.last?'Last played '+new Date(x.last).toLocaleDateString('en-GB'):'No games')+'</small></aside>').join('')||'<p>No snapshots or assigned games.</p>')+(me.id!=='demo'&&journal.versions.filter(x=>x.code===deck.code).length>=2?'<button onclick="versionDiff('+i+')">Compare cards</button>':''))
}

const simKey='pod-test-event-v1'
let simEvent=null
function makeEvent(title,text,rounds){
 const names=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 if(!title.trim()||title.length>64)throw Error('Enter a title up to 64 characters.')
 if(names.length<4||names.length>64||names.length%4)throw Error('Use 4 to 64 players in groups of four.')
 if(names.some(x=>x.length>40)||new Set(names.map(x=>x.toLowerCase())).size!==names.length)throw Error('Use unique names up to 40 characters.')
 if(!Number.isInteger(rounds)||rounds<1||rounds>6)throw Error('Select 1 to 6 rounds.')
 return {title:title.trim(),names,rounds,history:[]}
}
function saveEvent(){
 try{localStorage.setItem(simKey,JSON.stringify(simEvent))}catch{alert('Storage unavailable. This simulation is in memory only.')}
}
function eventScreen(){
 if(!sandboxPreview)return
 if(!simEvent)try{
 const saved=localStorage.getItem(simKey)
 if(saved&&saved!=='null')simEvent=restoreSimulation({format:'pod-sim-v1',event:JSON.parse(saved)})
 }catch{root.innerHTML='<p role="alert">Could not read the saved tournament. Your local copy has not been overwritten.</p>'+simulationFiles();return}
 const top='<button onclick="go(4)">← Community</button><h2>Tournament simulator</h2><p>Practice only · saved on this browser. Use fictional names.</p>'+simulationFiles()
 if(!simEvent){
  root.innerHTML=top+'<label>Name<input id="simTitle" maxlength="64" value="Pod Open"></label><label>Rounds<select id="simRounds">'+[1,2,3,4,5,6].map(n=>opt(n,n,3)).join('')+'</select></label><label>Players · one per line<textarea rows="9" id="simNames">'+Array.from({length:8},(_,i)=>'Player '+(i+1)).join('\n')+'</textarea></label><p role="status" id="simError"></p><button class="primary" onclick="registerEvent()">Register players</button>'
  return
 }
 const a=simEvent
 root.innerHTML=top+'<h2>'+e(a.title)+'</h2><small>'+a.names.length+' players · '+a.rounds+' rounds</small><details><summary>Registered players</summary><ol>'+a.names.map(n=>'<li>'+e(n)+'</li>').join('')+'</ol></details>'+eventBody(a)+'<button class="light" onclick="clearEvent()">Reset simulation</button>'
}
function registerEvent(){
 try{simEvent=makeEvent($('#simTitle').value,$('#simNames').value,Number($('#simRounds').value));saveEvent();eventScreen()}catch(err){$('#simError').textContent=err.message}
}
function clearEvent(){
 if(confirm('Clear only this local simulation?')){simEvent=null;saveEvent();eventScreen()}
}
function pairTables(a){
 const ids=a.names.map((_,i)=>i),past=ids.map(()=>new Map()),seats=ids.map(()=>[0,0,0,0])
 for(const round of a.history)for(const {pod} of round)pod.forEach((id,pos)=>{
  seats[id][pos]++
  for(const other of pod)past[id].set(other,(past[id].get(other)||0)+1)
 })
 const tables=[]
 while(ids.length){
  const pod=[]
  for(let s=0;s<4;s++){
   const cost=id=>seats[id][s]+pod.reduce((n,k)=>n+4*(past[id].get(k)||0),0)
   ids.sort((x,y)=>cost(x)-cost(y)||x-y)
   pod.push(ids.shift())
  }
  tables.push({pod,winner:null})
 }
 return tables
}
function eventBody(a){
 let out=simStandings(a)+eloPanel(a)+'<p>One winner or a draw per table. Pairing prioritises fewer repeat opponents, then seat rotation.</p>'
 for(const [i,round] of a.history.entries()){
  out+='<details><summary>Round '+(i+1)+' · results</summary>'+round.map((t,j)=>'<p>Table '+(j+1)+' · '+(t.winner===-1?'Draw':e(a.names[t.winner]))+'<br><small>'+t.pod.map(id=>e(a.names[id])).join(' · ')+'</small></p>').join('')+'</details>'
 }
 if(a.history.length===a.rounds)return out+'<p>All rounds complete.</p>'+finalTable(a)
 const current=pairTables(a)
 return out+'<h3>Round '+(a.history.length+1)+'</h3>'+current.map((t,j)=>'<aside><h3>Table '+(j+1)+'</h3><ol>'+t.pod.map(id=>'<li>'+e(a.names[id])+'</li>').join('')+'</ol><label>Result<select id="simPod'+j+'"><option value="">Select result</option>'+t.pod.map(id=>opt(id,a.names[id],null)).join('')+'<option value="-1">Draw</option></select></label></aside>').join('')+'<button class="primary" onclick="finishRound()">Confirm round</button>'
}
function recordRound(a,winners){
 if(a.history.length>=a.rounds)return false
 const round=pairTables(a)
 if(winners.length!==round.length||round.some((t,j)=>winners[j]!==-1&&!t.pod.includes(winners[j])))return false
 round.forEach((t,j)=>t.winner=winners[j])
 a.history.push(round)
 return true
}
function finishRound(){
 const winners=pairTables(simEvent).map((_,j)=>Number($('#simPod'+j).value||'NaN'))
 if(!recordRound(simEvent,winners))return alert('Choose a result at every table.')
 saveEvent();eventScreen()
}
function simRank(a){
 const all=a.names.map((name,id)=>({id,name,wins:0,draws:0,points:0}))
 for(const round of a.history)for(const {pod,winner} of round)for(const id of pod){
  if(winner===id)all[id].wins++
  if(winner===-1)all[id].draws++
 }
 for(const p of all)p.points=score(p.wins,p.draws)
 return all.sort((x,y)=>y.points-x.points||y.wins-x.wins||x.id-y.id)
}
function simStandings(a){
 return '<section class="deckLab insight"><h3>Standings</h3><small>7 per win, 1 per draw. Ties use wins, then registration order. Simulation rules only.</small><div class="matrixScroll" tabindex="0"><table><thead><tr><th>Player</th><th>W</th><th>D</th><th>Pts</th></tr></thead><tbody>'+simRank(a).map((x,i)=>'<tr><th scope="row">'+(i+1)+'. '+e(x.name)+'</th><td>'+x.wins+'</td><td>'+x.draws+'</td><td class="above">'+x.points+'</td></tr>').join('')+'</tbody></table></div></section>'
}
function finalTable(a){
 if(a.history.length!==a.rounds)return ''
 const top=simRank(a).slice(0,4)
 const seats=top.map(x=>'<li>'+e(x.name)+'</li>').join('')
 const result=Number.isInteger(a.champion)?'<p role="status">Champion · <em>'+e(a.names[a.champion])+'</em></p>':'<label>Final result<select id="simFinal"><option value="">Select winner</option>'+top.map(x=>opt(x.id,x.name,null)).join('')+'<option value="-1">Draw · replay final</option></select></label><button class="primary" onclick="finishFinal()">Confirm final</button>'
 return '<section class="insight simFinal"><h3>Final table</h3><small>Top four in seed order · draws replayed: '+(a.replays||0)+'</small><ol>'+seats+'</ol>'+result+'</section>'
}
function recordFinal(a,id){
 if(a.history.length!==a.rounds||Number.isInteger(a.champion))return false
 if(id===-1)a.replays=(a.replays||0)+1
 else if(simRank(a).slice(0,4).some(x=>x.id===id))a.champion=id
 else return false
 return true
}
function finishFinal(){
 const id=Number($('#simFinal').value||'NaN')
 if(!recordFinal(simEvent,id))return alert('Choose a finalist or draw.')
 saveEvent();eventScreen()
}

let installChoice=null
function installHelp(){
 return '<h2>Install Pod</h2><p>iPhone or iPad: in Safari, tap Share, then Add to Home Screen.</p><p>Android or desktop: open the browser menu and choose Install app or Add to Home screen when available.</p><a href="/atalhos">iPhone shortcuts</a>'
}
async function installPod(){
 const event=installChoice
 if(!event)return modal(installHelp())
 installChoice=null
 try{
  await event.prompt()
  const choice=await event.userChoice
  if(choice.outcome==='accepted')$('#podInstall').hidden=true
 }catch{modal(installHelp())}
}
if(typeof window!=='undefined'&&window.addEventListener){
 if(window.matchMedia?.('(display-mode: standalone)').matches||window.navigator?.standalone)$('#podInstall').hidden=true
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installChoice=event})
 window.addEventListener('appinstalled',()=>{installChoice=null;$('#podInstall').hidden=true})
}

function alertKey(){return 'pod-sync-alert-'+me.id}
function syncPreferences(){
 if(!me)return modal('<h2>Sync alerts</h2><p>Sign in first.</p>')
 const enabled=localStorage.getItem(alertKey())==='on'
 modal('<h2>Sync alerts</h2><p>Optional alert on this device when pending games finish syncing while Pod is open. No player or game details are shown.</p><button id="toggleSync">'+(enabled?'Disable alerts':'Enable alerts')+'</button><p id="syncFeedback" role="status"></p>')
 $('#toggleSync').onclick=async()=>{
  const status=$('#syncFeedback')
  try{
   if(enabled)localStorage.removeItem(alertKey())
   else{
    if(!window.Notification||!navigator.serviceWorker){status.textContent='Notifications are unavailable on this device.';return}
    const permission=await Notification.requestPermission()
    if(permission!=='granted'){status.textContent='Alerts remain off. Check browser settings.';return}
    localStorage.setItem(alertKey(),'on')
   }
   status.textContent=enabled?'Alerts are off.':'Alerts are on for this device.'
   $('#toggleSync').hidden=true
  }catch{status.textContent='Unable to update device preferences.'}
 }
}
async function sendSyncAlert(){
 try{
  if(!me||localStorage.getItem(alertKey())!=='on'||window.Notification?.permission!=='granted')return
  const reg=await navigator.serviceWorker?.getRegistration()
  await reg?.showNotification('Pod cEDH',{body:'Pending games synced.',tag:'pod-sync',icon:'/logo.png'})
 }catch{}
}

// Experimental multiplayer Elo. Regular rounds only. No official standings use it.
function simulationRatings(a){
 const scores=a.names.map(()=>1500)
 for(const round of a.history){
  const before=scores.slice()
  for(const {pod,winner} of round){
   for(const [i,left] of pod.entries())for(const right of pod.slice(i+1)){
    if(winner!==-1&&winner!==left&&winner!==right)continue
    const actual=winner===-1?0.5:winner===left?1:0
    const expected=1/(1+10**((before[right]-before[left])/400))
    const delta=32*(actual-expected)/(pod.length-1)
    scores[left]+=delta
    scores[right]-=delta
   }
  }
 }
 return scores
}
function eloPanel(a){
 const rows=simulationRatings(a).map((value,id)=>({value,id})).sort((x,y)=>y.value-x.value||x.id-y.id)
 return '<details class="insight"><summary>Experimental Elo · practice only</summary><p>Starts at 1500. Each winner is compared to the other three players. A draw compares all pairs. K = 32 divided by three per pair. Regular rounds only. No effect on qualification.</p><ol>'+rows.map(x=>'<li>'+e(a.names[x.id])+' · '+Math.round(x.value)+'</li>').join('')+'</ol></details>'
}

function simulationFiles(){
 return '<details class="simFiles"><summary>Save or restore a tournament</summary><p>Only confirmed rounds are included. Files stay on this device.</p>'+
 (simEvent?'<button onclick="downloadSimulation()">Download JSON</button>':'')+
 '<label>Restore JSON<input type="file" accept=".json,application/json" onchange="readSimulation(this)"></label><p id="fileStatus" role="status"></p></details>'
}
function restoreSimulation(file){
 const fail=()=>{throw Error('Invalid tournament backup')}
 if(file?.format!=='pod-sim-v1')fail()
 const a=file.event
 if(!a||typeof a.title!=='string'||!Array.isArray(a.names)||a.names.length>64||a.names.some(x=>typeof x!=='string'||!x.trim()||/[\r\n]/.test(x)))fail()
 const state=makeEvent(a.title,a.names.join('\n'),a.rounds)
 if(!Array.isArray(a.history)||a.history.length>a.rounds)fail()
 for(const round of a.history){
  const expected=pairTables(state)
  if(!Array.isArray(round)||round.length!==expected.length)fail()
  for(const [i,t] of round.entries()){
   if(!Array.isArray(t?.pod)||t.pod.length!==4||t.pod.some((id,j)=>id!==expected[i].pod[j]))fail()
  }
  if(!recordRound(state,round.map(t=>t.winner)))fail()
 }
 if(a.replays!==undefined){
  if(!Number.isSafeInteger(a.replays)||a.replays<0||state.history.length!==state.rounds)fail()
  state.replays=a.replays
 }
 if(a.champion!==undefined&&(a.champion===-1||!recordFinal(state,a.champion)))fail()
 return state
}
function downloadSimulation(){
 if(!sandboxPreview||!simEvent)return
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'pod-sim-v1',event:simEvent},null,2)],{type:'application/json'}))
 link.download='pod-tournament-'+new Date().toISOString().slice(0,10)+'.json'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
async function readSimulation(input){
 const file=input.files?.[0]
 if(!sandboxPreview||!file)return
 const message=$('#fileStatus')
 try{
  if(file.size>256*1024)throw Error()
  const restored=restoreSimulation(JSON.parse(await file.text()))
  if(!input.isConnected)return
  if(!confirm('Restore '+restored.title+' ('+restored.history.length+' completed rounds)? This replaces the current local simulation.'))return
  simEvent=restored
  saveEvent()
  eventScreen()
 }catch{message.textContent='Unable to restore. Choose a valid Pod tournament JSON up to 256 KB. Current data unchanged.'}
 finally{input.value=''}
}

const practiceKey='pod-preview-games-v1'
const recoveryKey=practiceKey+'-previous'
let unreadablePractice=false
function checkedPractice(raw){
 const rows=JSON.parse(raw??'[]')
 if(!Array.isArray(rows)||rows.length>500)throw Error('Invalid practice history')
 const ids=new Set()
 for(const g of rows){
  if(!Array.isArray(g)||![3,4].includes(g.length)||g.filter(x=>x.id==='demo').length!==1)throw Error('Invalid table')
  const {game,t,w,details}=g[0]
  if(typeof game!=='string'||!game.startsWith('practice-')||ids.has(game)||!Number.isSafeInteger(t)||!Number.isInteger(w)||w< -1||w>=g.length)throw Error('Invalid result')
  ids.add(game)
  const info=JSON.parse(details)
  if(!info||typeof info!=='object'||Array.isArray(info))throw Error('Invalid details')
  if(!g.every((x,i)=>x.pos===i&&x.game===game&&x.t===t&&x.w===w&&x.details===details&&typeof x.n==='string'&&typeof x.d==='string'))throw Error('Inconsistent table')
 }
 return rows
}
function practiceGames(){
 if(!sandboxPreview)return []
 try{
  const rows=checkedPractice(localStorage.getItem(practiceKey))
  unreadablePractice=false
  return rows
 }catch{unreadablePractice=true;return []}
}
function protectPractice(){
 const raw=localStorage.getItem(practiceKey)
 if(checkedPractice(raw).length)localStorage.setItem(recoveryKey,raw)
}
function practiceControls(){
 let previous=0
 try{previous=checkedPractice(localStorage.getItem(recoveryKey)).length}catch{}
 return (unreadablePractice?'<p role="alert">Saved practice games could not be read. Showing examples only. Saving is paused.</p>':'')+
 '<details class="simFiles"><summary>Manage practice history</summary><p>One previous copy is kept on this browser before each change. Reset leaves tournaments and examples untouched.</p>'+
 (previous?'<button onclick="recoverPractice()">Restore previous copy · '+previous+' games</button>':'<small>No previous copy yet.</small>')+
 '<button class="light" onclick="resetPractice()">Reset added games</button></details>'
}
function recoverPractice(){
 if(!sandboxPreview)return
 try{
  const raw=localStorage.getItem(recoveryKey),rows=checkedPractice(raw)
  if(!rows.length||!confirm('Replace added games with the previous '+rows.length+' games?'))return
  const current=localStorage.getItem(practiceKey)
  if(current&&unreadablePractice)localStorage.setItem(practiceKey+'-unreadable',current)
  localStorage.setItem(practiceKey,raw)
  if(current&&!unreadablePractice)try{localStorage.setItem(recoveryKey,current)}catch{alert('Restored. Not enough space to keep the previous copy.')}
  location.reload()
 }catch{alert('Could not restore the previous copy. Check device storage.')}
}
function practiceTable(seats,winner,info,timestamp,nonce){
 if(!Number.isInteger(winner)||winner< -1||winner>=seats.length||![3,4].includes(seats.length)||seats.filter(x=>x.id==='demo').length!==1)throw Error('Select a winner or draw for a three- or four-player table.')
 if(!Number.isFinite(timestamp)||timestamp>Date.now()+60000)throw Error('Check the game date.')
 if(info.turn&&(!Number.isInteger(+info.turn)||+info.turn<1||+info.turn>999))throw Error('Check the final turn.')
 const details=JSON.stringify({turn:info.turn,notes:info.notes,reason:info.reason})
 return seats.map(({id,n,d,m},pos)=>({id,n,d,m,pos,t:timestamp,w:winner,game:'practice-'+nonce,details}))
}
function savePracticeGame(){
 if(!sandboxPreview||me?.id!=='demo')return
 let added
 try{
  const row=practiceTable(p,w,draft,draft.date?new Date(draft.date).getTime():Date.now(),crypto.randomUUID())
  const previous=practiceGames()
  if(unreadablePractice)throw Error('Review practice history before saving.')
  if(previous.length>=500)return alert('Practice history is full. Export games before resetting.')
  added=[row,...previous]
  const serialized=JSON.stringify(added)
  checkedPractice(serialized)
  protectPractice()
  localStorage.setItem(practiceKey,serialized)
 }catch(err){alert('Game not saved. '+err.message);return}
 games=added.concat(games.filter(g=>!g[0].game.startsWith('practice-')))
 totals=games.flatMap(g=>g.map(x=>({owner:x.id,t:x.t,commander:x.d,pos:x.pos,total:1,wins:+(x.w===x.pos),draws:+(x.w===-1)})))
 communityData=null;notice='Practice game saved on this browser only.';draft={};w=null;tdFilter='all'
 p.forEach(x=>x.m=null)
 go(1)
}
function resetPractice(){
 if(!sandboxPreview||!confirm('Remove your added practice games? The 48 examples and tournament simulation will stay.'))return
 try{
  if(unreadablePractice)localStorage.setItem(practiceKey+'-unreadable',localStorage.getItem(practiceKey))
  else protectPractice()
 }catch{return alert('Could not save a backup. No games removed.')}
 localStorage.removeItem(practiceKey)
 location.reload()
}

let matchupMin=3,matchupOrder='games'
function matchupRows(list,min,sort){
 const groups=new Map()
 for(const game of list){
  for(const [id,name] of game.opponents){
   if(!groups.has(id))groups.set(id,{name,all:[],seats:[[],[],[],[]]})
   const group=groups.get(id)
   group.all.push(game)
   group.seats[game.pos]?.push(game)
  }
 }
 const rows=[...groups.values()].filter(g=>g.all.length>=min).map(g=>({name:g.name,...deckNumbers(g.all),seats:g.seats.map(deckNumbers)}))
 const direction=sort==='best'?-1:sort==='worst'?1:0
 return rows.sort((a,b)=>direction*(a.rate-b.rate)||b.n-a.n||a.name.localeCompare(b.name))
}
function matchupMap(list){
 const rows=matchupRows(list,matchupMin,matchupOrder)
 const cell=x=>{
  if(!x.n)return '<td aria-label="No games">—</td>'
  const tone=x.n<3?'muted':x.rate>.25?'high':x.rate<.25?'low':'even'
  return '<td><span class="heat '+tone+'">'+percent(x.w,x.n)+'<small>'+x.w+'/'+x.n+'</small></span></td>'
 }
 return '<details class="matchMap"><summary>Matchup heatmap · '+rows.length+' opponents</summary>'+
 '<div class="duelFilters"><label>Min. games<select onchange="matchupMin=Number(this.value);refreshLab()">'+[1,3,5,10,20].map(n=>opt(n,n,matchupMin)).join('')+'</select></label>'+
 '<label>Order<select onchange="matchupOrder=this.value;refreshLab()">'+[['games','Most played'],['best','Best first'],['worst','Worst first']].map(([k,v])=>opt(k,v,matchupOrder)).join('')+'</select></label></div>'+
 '<small>Your wins / games by starting seat against each commander. Minimum applies to the whole row. Draws count as games.</small>'+
 (rows.length?'<div class="matrixScroll" tabindex="0"><table aria-label="Matchups by starting seat"><thead><tr><th>Opponent</th><th>Seat 1</th><th>Seat 2</th><th>Seat 3</th><th>Seat 4</th><th>All</th></tr></thead><tbody>'+
 rows.map(x=>'<tr><th scope="row">'+e(x.name)+'</th>'+x.seats.map(cell).join('')+cell(x)+'</tr>').join('')+'</tbody></table></div><small>Green above 25% · amber below 25% · muted under 3 games · dash for no games. A repeated opponent counts once per table.</small>':'<p>No opponents meet this minimum. Try fewer games or a longer period.</p>')+'</details>'
}

function hallOfFame(players,min){
 const eligible=players.filter(x=>x.total>=min&&x.total>0)
 const awards=[
  ['Most wins',x=>x.wins,x=>String(x.wins)],
  ['Highest win rate',x=>x.wins/x.total,x=>percent(x.wins,x.total)],
  ['Most games',x=>x.total,x=>String(x.total)]
 ]
 const cards=awards.map(([label,score,display])=>{
  const best=eligible.reduce((n,x)=>Math.max(n,score(x)),0)
  if(!best)return ''
  const leaders=eligible.filter(x=>score(x)===best)
  return '<article><div class=recordHead><strong>'+label+'</strong><b>'+display(leaders[0])+'</b></div>'+
   leaders.map(x=>'<a href="'+e(playerPath(x.id))+'"><span>'+e(x.name)+'</span><span>'+x.wins+' / '+x.total+'</span></a>').join('')+'</article>'
 }).join('')
 return '<section class="insight hallRecords"><h3>Hall of Fame</h3><small>Selected period · Minimum '+min+' games · Shared records · Wins / games</small>'+
 (cards?'<div class="podHonors">'+cards+'</div>':'<p>No qualifying players in this period.</p>')+'</section>'
}

function monthlyRecap(rows){
 const months=new Map()
 for(const x of rows){
  if(x.t==null||!Number.isFinite(new Date(x.t).getTime()))continue
  const key=pulseDate(x.t).slice(0,7)
  if(!months.has(key))months.set(key,{n:0,w:0,d:0,pts:0,decks:new Map()})
  const m=months.get(key)
  m.n++
  m.w+=x.wins
  m.d+=x.draws
  if(x.tournament)m.pts+=score(x.wins,x.draws)
  if(x.commander){
   const name=canon(x.commander)
   m.decks.set(name,(m.decks.get(name)||0)+1)
  }
 }
 if(!months.size)return ''
 const entries=[...months.keys()].sort().reverse().map(key=>{
  const m=months.get(key),[year,month]=key.split('-').map(Number)
  const prev=months.get(pulseDate(new Date(year,month-2,1)).slice(0,7))
  const delta=prev?Math.round(100*(m.w/m.n-prev.w/prev.n)):null
  const most=[...m.decks].sort((a,b)=>b[1]-a[1])
  const names=most.filter(x=>x[1]===most[0][1]).map(x=>e(x[0])).join(' · ')
  const label=new Date(year,month-1,1).toLocaleDateString('en-GB',{month:'long',year:'numeric'})
  return '<article><strong>'+label+'</strong><b>'+percent(m.w,m.n)+'</b><small>'+m.n+' games · '+m.w+' W · '+(m.n-m.w-m.d)+' L · '+m.d+' D</small><p>'+m.pts+' pts'+(delta===null?'':' · '+(delta>0?'+':'')+delta+' pp vs previous month')+'</p>'+
   (names?'<small>Most played ('+most[0][1]+')</small>'+names:'')+'</article>'
 }).join('')
 return '<section class="insight deckLab"><details><summary>Monthly recap</summary><small>Local calendar · Current filters · TopDeck only for points · 7 points per win, 1 per draw. Win rate changes compare consecutive months only. Months may be partial.</small><div class="podHonors">'+entries+'</div></details></section>'
}

function gameImpact(game,history){
 const seat=selfSeat(game)
 if(!seat?.d)return '<p>No commander recorded for this game.</p>'
 const key=cardKey(seat.d)
 let n=0,wins=0,same=0,seatWins=0
 for(const table of history){
  const prev=selfSeat(table)
  if(!prev?.d||!(prev.t<seat.t)||cardKey(prev.d)!==key)continue
  n++
  wins+=Number(prev.pos===prev.w)
  if(prev.pos===seat.pos){same++;seatWins+=Number(prev.pos===prev.w)}
 }
 const win=Number(seat.pos===seat.w)
 const rate=(w,n)=>n?percent(w,n)+' ('+w+'/'+n+')':'First game'
 return '<p><strong>'+e(canon(seat.d))+'</strong> · '+(win?'Win':seat.w===-1?'Draw':'Loss')+(tdInfo(game).topdeck?' · +'+score(win,Number(seat.w===-1))+' pts':' · Casual')+'</p>'+
 '<p>Deck · '+rate(wins,n)+' → '+rate(wins+win,n+1)+'</p>'+
 '<p>Seat '+(seat.pos+1)+' · '+rate(seatWins,same)+' → '+rate(seatWins+win,same+1)+'</p>'+
 '<small>Win rate before and after this game. All sources, only earlier timestamps in your history.</small>'
}

function tournamentScore(rows){
 if(rows.some(x=>x.tournament==null&&x.total!=null))return {games:0,points:"—",avg:"—"}
 let games=0,points=0
 for(const x of rows)if(x.tournament){
  games+=x.total??1
  points+=score(x.wins??Number(x.win),x.draws??Number(x.draw))
 }
 return {games,points,avg:games?(points/games).toFixed(2):'—'}
}

function removeSeat(i){
 if(room||!Number.isInteger(i)||p.length!==4||!p[i]||p[i].id===me.id)return
 p.splice(i,1)
 if(w===i)w=null
 else if(w>i)w--
 const counters=draft.tracker?.players
 if(counters){counters.splice(i,1);for(const x of counters)x.damage.splice(i,1)}
 undone=false
 box.close()
 draw()
}
function restoreSeat(y){
 if(room||p.length!==3)return
 p.push({id:y.id,n:y.name,d:'',m:null})
 const counters=draft.tracker?.players
 if(counters){
  for(const x of counters)x.damage.push(0)
  counters.push({life:40,poison:0,damage:[0,0,0,0]})
 }
 undone=false
 draw()
 picker(3)
}

// Staging uses local fixtures only. No live invitations or network writes.
function previewTable(){
 const mine=p.find(x=>x.id===me.id)
 const others=p.filter(x=>x!==mine).map((x,i)=>({...x,id:x.id||'fixture'+i}))
 const seats=[mine,...others.slice(0,2)].map(x=>({...x,d:x.d||'Arcum Dagsson'}))
 syncTable({ticket:'preview',state:'open',host:me.id,players:seats,votes:{}},'create')
 draw()
}
function previewInvite(){
 if(p.length===4)return alert('Table full.')
 const next=localTable.p.find(x=>x.id&&!p.some(y=>y.id===x.id))||{id:'sample-'+crypto.randomUUID(),n:'Guest',d:'Arcum Dagsson'}
 syncTable({...room,players:[...p,{...next,d:next.d||'Arcum Dagsson'}]},'read')
 draw()
}
function previewAction(action,extra){
 let players=p.slice(),state=room.state
 if(action==='cancel'){restoreLocalTable();draw();return}
 if(action==='finish'){
  const previous=games
  savePracticeGame()
  if(games!==previous)restoreLocalTable()
  return
 }
 if(action==='remove')players=players.filter(x=>x.id!==extra.player)
 if(action==='rotate')players.push(players.shift())
 if(action==='undo')players.unshift(players.pop())
 if(action==='begin'&&players.length>=3&&players.every(x=>x.d))state='playing'
 if(action==='pick'){
  const d=library.find(l=>l.code===extra.code)?.commander||extra.cmd?.trim()
  if(!d)return alert('Choose a commander.')
  players=players.map(x=>x.id===me.id?{...x,d}:x)
  box.close()
 }
 syncTable({...room,players,state},action)
 draw()
}

function isStatId(id){return /^td-[a-f0-9]{32}$/.test(id)}
function nameQuery(value){return /[\p{L}\p{N}]/u.test(value||'')}
async function importedStats(q){
 if(!q.id&&!nameQuery(q.term)&&!(q.admin&&adminOwner===me.id))return []
 if(me.id!=='demo')return rpcCall('pod_stat_profiles',q)
 const sample={id:'td-'+'a'.repeat(32),name:'Example Pilot',total:5,wins:2,draws:1,
  decks:[{commander:'Kinnan, Bonder Prodigy',total:5,wins:2,draws:1}]}
 if(q.id)return q.id===sample.id?sample:null
 return !q.offset&&norm(sample.name).includes(norm(q.term||''))?[sample]:[]
}
function statDirectory(term='',admin=false){
 modal('<h2>TopDeck · Unclaimed</h2><input id=statTerm type=search maxlength=80 placeholder="Player name" aria-label="Player name"><div id=statHits aria-live=polite></div>')
 const input=$('#statTerm'),hits=$('#statHits')
 input.value=term
 let version=0,timer
 async function search(offset=0){
  const current=++version
  if(!nameQuery(input.value)&&!admin){hits.textContent='Type a player name';return}
  hits.textContent='Loading…'
  try{
   const rows=await importedStats({term:input.value,offset,admin})
   if(current!==version)return
   hits.innerHTML=rows.slice(0,20).map(p=>`<a class=statLink href="${playerPath(p.id)}" onclick="box.close();openPlayerLink(event,'${p.id}')"><b>${e(p.name)}</b><small>${p.total} games · ${percent(p.wins,p.total)}</small><small>#${p.id.slice(-6)}</small></a>`).join('')||'<p>No profiles found.</p>'
   if(offset||rows.length>20){
    hits.insertAdjacentHTML('beforeend','<section><button id=statPrev>Previous</button><button id=statNext>Next</button></section>')
    $('#statPrev').disabled=!offset;$('#statNext').disabled=rows.length<=20
    $('#statPrev').onclick=()=>search(offset-20);$('#statNext').onclick=()=>search(offset+20)
   }
  }catch{if(current===version)hits.innerHTML='<p>Imported profiles unavailable.</p><button onclick="statDirectory()">Retry</button>'}
 }
 input.oninput=()=>{version++;clearTimeout(timer);hits.textContent='';timer=setTimeout(()=>search(),300)}
 search()
}
function statRecord(p){return [p.wins,p.draws,p.total-p.wins-p.draws].join(' / ')}
let statRequest=0
async function statReport(id){
 const request=++statRequest,owner=me.id
 const active=()=>request===statRequest&&page===2&&selected===id&&me?.id===owner
 root.innerHTML='<p role=status>Loading profile…</p>'
 try{
  const p=await importedStats({id})
  if(!active())return
  if(p?.linked){
   if(!players.some(x=>x.id===p.linked)){
    root.innerHTML='<p>Profile linked. Refresh to see the player.</p><button onclick="location.reload()">Refresh</button>';return
   }
   selected=p.linked;profileDeck='';updatePath(true);return report()
  }
  if(!p){root.innerHTML='<p>Profile unavailable.</p><button onclick="statDirectory()">Find player</button>';return}
  root.innerHTML=`<aside class=statCard><small>TopDeck · #${id.slice(-6)}</small>
   <h1>${e(p.name)}</h1><div id=profileActivity></div><em>Unclaimed</em> · <small>Unsynced</small>
   <div class=quickStats><div>Win rate<b>${percent(p.wins,p.total)}</b><small>${p.total} games</small></div><div>W / D / L<b>${statRecord(p)}</b></div></div>
   <p>Only imported games are included. Full history has not been synced.</p>
   <section><button onclick="statDirectory()">Players</button>${me.id==='demo'?'<small>Preview only</small>':'<button class=primary onclick="explainClaim()">Claim profile</button>'}</section></aside>
   <h2>Commanders</h2>${p.decks.map(d=>`<aside class=statCard><b>${e(d.commander)}</b><section><small>${statRecord(d)} · W / D / L</small><em>${percent(d.wins,d.total)}</em></section></aside>`).join('')}`
  if(typeof window!=='undefined')paintActivity(id)
 }catch{if(active())root.innerHTML='<p>Could not load profile.</p><button onclick="report()">Retry</button>'}
}
function explainClaim(){
 modal('<h2>Claim profile</h2><p>Verify your own TopDeck account. Only games matching your verified TopDeck ID can be linked. If verification is unavailable, request an administrator review.</p><button class=primary onclick="box.close();tdPanel()">Continue to TopDeck</button>')
}

// Preview state stays in memory. Production identity is resolved only on the server.
let demoAlerts,followingDemo=new Set(),inboxOwner='',inboxEpoch=0,activityEpoch=0
function previewActivity(q){
 if(!demoAlerts){
  const g=games.find(g=>!g[0].mine&&g[0].game.startsWith('sample'))
  const actor=players.find(x=>x.id!==me.id)
  demoAlerts=actor?[{kind:'follow',actor:actor.id,name:actor.name,id:'f1',created:new Date().toISOString()}]:[]
  if(g)demoAlerts.push({kind:'game',id:'g1',game:g[0].game,name:actor?.name,t:g[0].t,deck:selfSeat(g)?.d,created:new Date().toISOString()})
 }
 if(q.profile){
  if(q.profile!==me.id&&q.action==='follow')followingDemo.add(q.profile)
  if(q.action==='unfollow')followingDemo.delete(q.profile)
  return {followers:2+Number(followingDemo.has(q.profile)),visits:12,following:followingDemo.has(q.profile)}
 }
 if(q.action==='read')demoAlerts=demoAlerts.filter(a=>!q.ids.includes(a.id))
 if(q.action==='decline'){
  const g=games.find(g=>g[0].game===q.game)
  if(!g||!leaveButton(g))throw Error('Seat unavailable')
  selfSeat(g).id=null
  games=games.filter(item=>item!==g)
  demoAlerts=demoAlerts.filter(a=>a.game!==q.game)
  return {removed:true}
 }
 return {items:demoAlerts,count:demoAlerts.length}
}
async function activityCall(q){
 return me.id==='demo'?previewActivity(q):rpcCall('pod_activity',q)
}
function activityMarkup(data,own){
 return `<div class=activityBar><span><b>${data.followers}</b> ${data.followers===1?'follower':'followers'}</span><span title="One visit per player per UTC day, excluding yourself"><b>${data.visits}</b> visits</span>
 ${own?'':`<button id=followProfile aria-pressed="${data.following}">${data.following?'Following':'+ Follow'}</button>`}</div>`
}
async function paintActivity(id,action='view'){
 const host=$('#profileActivity'),owner=me.id,epoch=++activityEpoch
 if(!host)return
 try{
  const data=await activityCall({action,profile:id})
  if(epoch!==activityEpoch||owner!==me?.id||host!==$('#profileActivity'))return
  host.innerHTML=activityMarkup(data,id===owner)
  const btn=host.querySelector('#followProfile')
  if(btn)btn.onclick=()=>{btn.disabled=true;paintActivity(id,data.following?'unfollow':'follow')}
 }catch{
  if(epoch!==activityEpoch||owner!==me?.id)return
  host.innerHTML='<button class=light>Retry profile stats</button>'
  host.querySelector('button').onclick=()=>paintActivity(id)
 }
}
function unreadCount(n){
 const badge=$('#unread')
 badge.hidden=!n
 badge.textContent=n>99?'99+':String(n||'')
 $('#bell').setAttribute('aria-label',n?'Notifications · '+n+' unread':'Notifications')
}
async function refreshCount(){
 if(!me||document.hidden)return
 const owner=me.id,epoch=++inboxEpoch
 try{
  const d=await activityCall({action:'count'})
  if(owner===me?.id&&epoch===inboxEpoch)unreadCount(d.count)
 }catch{}
}
function watchInbox(){
 $('#bell').hidden=false
 if(inboxOwner===me.id)return
 const first=!inboxOwner
 inboxOwner=me.id
 unreadCount(0);refreshCount()
 if(first){
  document.addEventListener('visibilitychange',refreshCount)
  setInterval(()=>{if(me?.id!=='demo'&&!box.open)refreshCount()},90000)
 }
}
function noticeCard(item,i){
 const game=item.kind==='game',name=e(item.name||'A player')
 const subtitle=game?[item.event||'Casual',item.deck,new Date(Number(item.t)).toLocaleDateString()].filter(Boolean).map(e).join(' · '):e(new Date(item.created).toLocaleDateString())
 return `<aside class=noticeCard><b>${name} ${game?'added you to a game':'followed you'}</b><small>${subtitle}</small>
 <section>${game||item.actor?`<button data-open-notice="${i}">${game?'Game':'Profile'}</button>`:''}
 ${game?`<button class=danger data-decline="${i}">Not my game</button>`:''}
 <button data-read="${i}" aria-label="Mark as read" title="Mark as read">✓</button></section></aside>`
}
async function showInbox(){
 closeAccount()
 modal('<h2>Notifications</h2><div id=inboxItems role=status>Loading…</div>')
 const host=$('#inboxItems'),owner=me.id
 function active(){return owner===me?.id&&host===$('#inboxItems')&&box.open}
 async function fetchItems(ids,open){
  if(!active()||host.dataset.pending)return
  host.dataset.pending='1'
  const epoch=++inboxEpoch
  try{
   const data=await activityCall(ids?{action:'read',ids}:{action:'inbox'})
   if(owner!==me?.id)return
   if(epoch===inboxEpoch)unreadCount(data.count)
   if(!active())return
   if(open){
    if(open.kind==='follow'){box.close();visitPlayer(open.actor);return}
    let idx=games.findIndex(g=>g[0].game===open.game)
    if(idx<0&&me.id!=='demo'){
     await load()
     if(!active())return
     idx=games.findIndex(g=>g[0].game===open.game)
    }
    if(idx>=0){matchDetail(idx);return}
   }
   const items=data.items
   host.innerHTML=items.length?`<button id=readVisible>${data.count>items.length?'Mark shown as read':'Mark all as read'}</button>`+items.map(noticeCard).join(''):'<p>All caught up.</p>'
   if(items.length)$('#readVisible').onclick=()=>fetchItems(items.map(x=>x.id))
   host.querySelectorAll('[data-read]').forEach(b=>b.onclick=()=>fetchItems([items[b.dataset.read].id]))
   host.querySelectorAll('[data-open-notice]').forEach(b=>b.onclick=()=>{
    const item=items[b.dataset.openNotice];fetchItems([item.id],item)
   })
   host.querySelectorAll('[data-decline]').forEach(b=>b.onclick=()=>leaveSeat(items[b.dataset.decline].game))
  }catch{
   if(active())host.innerHTML='<p>Notifications unavailable.</p><button onclick="showInbox()">Retry</button>'
  }finally{delete host.dataset.pending}
 }
 await fetchItems()
}
function leaveButton(g){
 if(g[0].mine||!selfSeat(g)||me.id==='demo'&&!g[0].game.startsWith('sample'))return ''
 return `<button class=danger data-game="${e(g[0].game)}" onclick="leaveSeat(this.dataset.game)">Not my game</button>`
}
async function leaveSeat(game){
 if(busy)return
 if(!confirm('Leave this game? Your seat will become a guest with the same name. The result stays for everyone else. This cannot be undone here.'))return
 await run(async()=>{
  const owner=me.id
  const result=await activityCall({action:'decline',game})
  if(owner!==me?.id||!result.removed)return
  box.close()
  communityData=null;communityRequest++;periodCache=null;official={}
  if(owner!=='demo'){
   games=games.filter(g=>g[0].game!==game)
   try{await load()}catch{location.reload();return}
  }else draw()
  refreshCount()
 })
}
