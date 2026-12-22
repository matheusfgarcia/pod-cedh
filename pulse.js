let journal={notes:{},versions:[]},undone=false,windowSize=20,statsDeck=-1,viewBy='list',rival='',against='',filterDeck='',filterSource='all',filterPeriod=0,filterVersion='',filterSeat='',statsRows=[],matchSort=false
const cardKey=s=>norm(canon(s||'')).split(' + ').sort().join(' + ')
const selfSeat=g=>g.find(s=>s.id===me.id)
const entry=g=>journal.notes[g[0].game]||{}
const listsFor=d=>library.filter(l=>cardKey(l.commander)===cardKey(d))
function matchesList(g,list){
 const code=entry(g).code
 if(code)return code===list.code
 const d=selfSeat(g)?.d
 return !!d&&cardKey(d)===cardKey(list.commander)&&listsFor(d).length===1
}
const rate=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—'
const opt=(v,label,selected)=>'<option value="'+e(v)+'" '+(String(v)===String(selected)?'selected':'')+'>'+e(label)+'</option>'
async function book(q={}){
if(me.id==='demo')return
let {data,error}=await db.rpc('pod_journal',{q})
if(error)throw Error(error.message)
if(q.action==='snapshot')return book()
journal=data
}
function rotate(back=false){
if(back&&!undone)return
if(back)p.unshift(p.pop());else p.push(p.shift())
if(w!==null&&w>=0)w=(w+(back?1:p.length-1))%p.length
if(draft.tracker){let t=draft.tracker.players;for(let a of [t,...t.map(x=>x.damage)]){if(back)a.unshift(a.pop());else a.push(a.shift())}}
undone=!back;draw()
}
function favorite(i){run(async()=>{await book({action:'default',code:journal.deck===library[i].code?null:library[i].code});cards()})}
function quick(){
const fav=library.find(l=>l.code===journal.deck)
if(fav){let x=p.find(x=>x.id===me.id);x.d=fav.commander;x.code=fav.code;draft.version=''}
go(0)
if(!fav)picker(p.findIndex(x=>x.id===me.id))
}
function newVersion(i){
modal('<h2>Save a version</h2><p>'+e(library[i].title)+'</p><input id=vername maxlength=80 placeholder="Version name"><textarea id=vercards rows=6 placeholder="Optional · Paste Moxfield export"></textarea><button class=primary id=savever>Save snapshot</button>')
$('#savever').onclick=()=>run(async()=>{if(!$('#vername').value.trim())throw Error('Name this version first.');await book({action:'snapshot',code:library[i].code,title:$('#vername').value,cards:$('#vercards').value||null});box.close();pulse()})
}
function notebook(i){
let g=games[i],x=selfSeat(g),j=entry(g),meta=j.meta||{},lists=listsFor(x.d)
modal('<h2>My game</h2><p>'+e(x.d||'Unknown commander')+'</p><label>Exact list<select id=exact>'+opt('','Unknown',j.code)+lists.map(l=>opt(l.code,l.title,j.code)).join('')+'</select></label><label>Version<select id=ver></select></label>'+['minutes','comboAttempts','keyInteraction','lossReason','video','notes'].map((k,i)=>'<label>'+['Duration (minutes)','Combo attempts','Key interaction','Reason for loss','Video link','Private notes'][i]+'<input '+(i<2?'type=number min=0':'')+' maxlength=500 id=field'+i+' value="'+e(meta[k])+'"></label>').join('')+'<button class=primary id=write>Save privately</button>')
let versions=()=>$('#ver').innerHTML=opt('','Unknown',j.version)+journal.versions.filter(v=>v.code===$('#exact').value).map(v=>opt(v.id,v.title,j.version)).join('')
$('#exact').onchange=versions;versions()
$('#write').onclick=()=>run(async()=>{
let meta={...(j.meta||{})};['minutes','comboAttempts','keyInteraction','lossReason','video','notes'].forEach((k,i)=>meta[k]=$('#field'+i).value)
await book({action:'note',game:g[0].game,code:$('#exact').value||null,version:$('#ver').value||null,meta});box.close();draw()})
}
let pulseReturn=null
function startPulse(i=-1,duel=false,opponent=''){
pulseReturn=opponent?{opponent,deck:profileDeck}:null
dateFrom=dateTo=sessionFilter='';statsDeck=i;viewBy=i<0?'all':listsFor(library[i].commander).length===1?'commander':'list';filterDeck=filterVersion=rival=against=filterSeat='';filterPeriod=reportRange;filterSource=i<0?originFilter:'all';windowSize=20
if(duel)rival=players.find(x=>x.id!==me.id&&games.some(g=>g.some(s=>s.id===x.id)))?.id||''
if(opponent){rival=opponent;windowSize=0;filterSource='all';filterPeriod=0;against=cardKey(profileDeck)}
if(page===2){
 const bounds=periodBounds()
 if(bounds.since!==null){dateFrom=pulseDate(bounds.since);dateTo=pulseDate(bounds.until-1)}
 windowSize=0
 if(!opponent&&profileDeck)filterDeck=cardKey(profileDeck)
}
page=5;draw();window.scrollTo(0,0)
}
function orderedGames(){
let order=g=>{let r=String(tdInfo(g).round||0);return /^Top /.test(r)?10000-parseInt(r.slice(4)):r==='Finals'?10001:Number(r)||0}
return games.slice().sort((a,b)=>b[0].t-a[0].t||order(b)-order(a))}
function roll(rows){
let points=0,events=0,wins=0,draws=0,streak=0,best=0,trail=[]
for(let g of rows.slice().reverse()){
let x=selfSeat(g),win=x.w===x.pos,draw=x.w===-1
if(tdInfo(g).topdeck){events++;points+=score(+win,+draw)}
wins+=+win;draws+=+draw;streak=win?streak+1:0;best=Math.max(best,streak)
trail.push({g,result:win?'W':draw?'D':'L',pct:wins/(trail.length+1),points,events})}
return {wins,draws,best,trail,n:rows.length,points,events}}
function matchDetail(i){
let g=games[i],a=tdInfo(g)
modal('<h2>'+new Date(g[0].t).toLocaleDateString('en-GB')+'</h2><small>'+e(a.topdeck?a.event+' · '+a.round:'Casual')+'</small>'+summary(g)+g.map(x=>'<div class=record>'+art(x.d)+'<div>'+e(x.n)+'<small>'+e(x.d||'Unknown')+'</small></div><em>'+(x.w===x.pos?'Win':x.w===-1?'Draw':'')+'</em></div>').join('')+(me.id==='demo'?'':'<button onclick="notebook('+i+')">List & private notes</button>')+leaveButton(g))
}
function splitStats(rows,key){
let groups=new Map()
rows.forEach(g=>{for(let k of new Set(key(g).filter(Boolean))){if(!groups.has(k))groups.set(k,[]);groups.get(k).push(g)}})
return Array.from(groups,([k,gs])=>({k,gs,...roll(gs)})).sort((a,b)=>b.n-a.n||b.wins-a.wins)}
function gameRows(gs){return gs.map(g=>{let x=selfSeat(g),a=tdInfo(g);return '<button class=gamerow onclick="matchDetail('+games.indexOf(g)+')">'+art(x.d)+'<span>'+e(x.d||'Unknown')+'<small>'+new Date(x.t).toLocaleDateString('en-GB')+' · '+e(a.event||'Casual')+'</small></span><em>'+(x.w===x.pos?'W +7':x.w===-1?'D +1':'L +0')+'</em></button>'}).join('')}
function splitCard(title,groups,images=false){
return '<aside><section><h2>'+title+'</h2>'+(images?'<button onclick="matchSort=!matchSort;pulse()">'+(matchSort?'By games':'By win rate')+'</button>':'')+'</section>'+groups.map(x=>'<details><summary>'+(images?art(x.k):'')+e(x.k)+' · <em>'+rate(x.wins,x.n)+'</em> · '+x.wins+'/'+x.n+'</summary>'+gameRows(x.gs)+'</details>').join('')+'</aside>'}
function pulse(){
let deck=library[statsDeck],mine=g=>selfSeat(g).d,others=g=>g.filter(x=>x.id!==me.id&&(!rival||x.id===rival)),available=orderedGames()
let names=new Map(),foes=new Map()
for(let g of available){let d=mine(g);if(d)names.set(cardKey(d),d);for(let x of others(g))if(x.d)foes.set(cardKey(x.d),x.d)}
let choices=(name,id,choices,selected,extra='')=>'<label>'+name+'<select onchange="'+id+'=this.value;'+extra+'pulse()">'+choices.map(([v,t])=>opt(v,t,selected)).join('')+'</select></label>'
let all=available.filter(g=>
(!dateFrom||g[0].t>=new Date(dateFrom+'T00:00:00').getTime())&&(!dateTo||g[0].t<=new Date(dateTo+'T23:59:59.999').getTime())&&(!sessionFilter||entry(g).meta?.session===sessionFilter)&&bySource(g,filterSource)&&(!+filterPeriod||g[0].t>=Date.now()-86400000*filterPeriod)&&(!filterSeat||selfSeat(g).pos===+filterSeat-1)&&
(!deck|| (viewBy==='list'?entry(g).code===deck.code:cardKey(mine(g))===cardKey(deck.commander)))&&
(!filterVersion||entry(g).version===filterVersion)&&(!filterDeck||cardKey(mine(g))===filterDeck)&&
(!rival||others(g).length)&&(!against||others(g).some(x=>cardKey(x.d)===against)))
let rows=windowSize?all.slice(0,windowSize):all;statsRows=rows
let {n,wins,draws,points,events,trail,best}=roll(rows),base=roll(all)
let rivalWins=rival?rows.filter(g=>g.some(x=>x.id===rival&&x.pos===x.w)).length:0
let segments=[[wins,rival?'You':'Wins'],[draws,'Draws'],...(rival?[[rivalWins,'Opponent']]:[]),[n-wins-draws-rivalWins,rival?'Others':'Losses']]
let kpi=(title,val,sub)=>'<div class=metriccard><small>'+title+'</small><b>'+val+'</b><small>'+sub+'</small></div>'
let seats=splitStats(rows,g=>['Seat '+(selfSeat(g).pos+1)]),kept=rows.filter(g=>selfSeat(g).m!=null),turns=rows.filter(g=>+tdInfo(g).turn>0)
let strongest=seats.filter(x=>x.n>=3&&x.wins).sort((a,b)=>b.wins/b.n-a.wins/a.n)[0]
let matchups=splitStats(rows,g=>others(g).map(x=>x.d&&cardKey(x.d)))
matchups.forEach(x=>x.k=foes.get(x.k)||x.k)
if(matchSort)matchups.sort((a,b)=>b.wins/b.n-a.wins/a.n)
let avg=(gs,fn)=>gs.length?(gs.reduce((a,g)=>a+fn(g),0)/gs.length).toFixed(1):'—'
let delta=n?100*(wins/n-base.wins/base.n):0
let curve=trail.map((x,i)=>[5+i*490/Math.max(1,n-1),105-x.pct*100])
let personal=players.filter(x=>x.id!==me.id&&games.some(g=>g.some(s=>s.id===x.id)))
let badge=roll(available),ach=[['First win',badge.wins,1],['Win streak',badge.best,3],['Games',available.length,100],['Victories',badge.wins,50],['Tournaments',new Set(games.map(g=>tdInfo(g).topdeck).filter(Boolean)).size,10],['Commanders',names.size,10],['Four-card win',+games.some(g=>selfSeat(g).m===4&&selfSeat(g).pos===g[0].w),1],['Opponents',new Set(games.flat().filter(x=>x.id&&x.id!==me.id).map(x=>x.id)).size,50]]
root.innerHTML=`<section><button onclick="pulseReturn?visitPlayer(pulseReturn.opponent,pulseReturn.deck):go(${deck?3:2})">Back</button>${scoreHelp()}</section>
<aside class="portrait pulsehero">${deck?art(deck.commander,true):'<span class="art wide"><img src="/duelo.webp" alt=""></span>'}<div class=signature><small>${e(deck?.title||me.name)}</small><h1>${deck?'Deck':'Pod'} Pulse</h1><span>${n} of ${all.length} games · newest first</span></div></aside>
${deck?moxLinks([deck.code]):''}
<div class=filters>
${deck?choices('Scope','viewBy',[['list','Exact list'],['commander','All lists with these commanders']],viewBy,"filterVersion='';"):choices('My commanders','filterDeck',[['','All'],...names],filterDeck)}
${deck&&viewBy==='list'?choices('Version','filterVersion',[['','All versions'],...journal.versions.filter(v=>v.code===deck.code).map(v=>[v.id,v.title])],filterVersion):''}
${sourceTabs(filterSource,"filterSource='KEY';pulse()")}
${choices('Period','filterPeriod',[[0,'All time'],[30,'30 days'],[90,'90 days'],[365,'1 year']],filterPeriod)}
${choices('Seat','filterSeat',[['','All seats'],...[1,2,3,4].map(i=>[i,'Seat '+i])],filterSeat)}
${choices('Head to head','rival',[['','All players'],...personal.map(x=>[x.id,x.name])],rival,"against='';")}
${choices('Opponent deck','against',[['','All commanders'],...foes],against)}</div>
<details ${dateFrom||dateTo||sessionFilter?'open':''}><summary>Custom dates & sessions</summary><div class=filters><label>From<input type=date value="${e(dateFrom)}" onchange="dateFrom=this.value;filterPeriod=0;pulse()"></label><label>Through<input type=date value="${e(dateTo)}" onchange="dateTo=this.value;filterPeriod=0;pulse()"></label>${choices('Session','sessionFilter',[['','All sessions'],...new Set(games.map(g=>entry(g).meta?.session).filter(Boolean))].map(x=>typeof x==='string'?[x,x]:x),sessionFilter)}<button onclick="dateFrom=dateTo=sessionFilter='';pulse()">Reset dates & session</button></div></details>
<div class=chips>${[10,20,30,50,0].map(t=>'<button class="'+(windowSize===t?'active':'')+'" onclick="windowSize='+t+';pulse()">'+(t||'All')+'</button>').join('')}</div>
${deck?'<button onclick="newVersion('+statsDeck+')">Save version</button><button onclick="bulkLink('+statsDeck+')">Assign past games</button>'+(journal.versions.filter(v=>v.code===deck.code).length>=2?'<button onclick="versionDiff('+statsDeck+')">Compare versions</button>':'')+'<p>Only confirmed lists count toward exact stats. Assign a list in History or switch scope to see all games with these commanders.</p>':''}
${n?`<div class=metrics>
${kpi('Victory rate',rate(wins,n),(delta>0?'+':'')+delta.toFixed(1)+' pp vs filtered history')}
${kpi('Tournament pts/game',events?(points/events).toFixed(2):'—',points+' points / '+events+' event games')}
${kpi('Unbeaten',rate(wins+draws,n),rate(draws,n)+' draws')}
${kpi('Best win streak',best,'Consecutive wins')}
${rival?kpi('Opponent wins',rivalWins,rate(rivalWins,n)):''}
</div><div class=panels><aside><h2>Result breakdown</h2><div class=stripe>${segments.map(([k],i)=>'<i style="flex:'+k+';background:'+['#c6f58b','#84cfe9','#e7ad77','#747e8f'][i]+'"></i>').join('')}</div>
${segments.map(([k,l])=>'<section><p>'+l+'</p><em>'+k+' · '+rate(k,n)+'</em></section>').join('')}
</aside><aside><h2>Form curve</h2><small>Cumulative win rate · oldest to newest</small><svg class=curve viewBox="0 0 500 110" role=img aria-label="Win rate over ${n} games ending at ${rate(wins,n)}"><path d="M5 5H495M5 55H495M5 105H495" stroke="#354341"/><polyline fill="none" stroke="#c6f58b" stroke-width="3" points="${curve.join(' ')}"/><circle fill="#c6f58b" cx="${curve.at(-1)[0]}" cy="${curve.at(-1)[1]}" r="4"/></svg><div class=trail>${trail.map(x=>'<button class="'+x.result+'" onclick="matchDetail('+games.indexOf(x.g)+')">'+x.result+'</button>').join('')}</div></aside>
<aside><h2>Game pace</h2><p>Mean final turn · ${avg(turns,g=>+tdInfo(g).turn)} · ${turns.length}/${n} known</p><p>Winning turn · ${avg(turns.filter(g=>selfSeat(g).w===selfSeat(g).pos),g=>+tdInfo(g).turn)}</p><p>Mean opening hand · ${avg(kept,g=>Math.max(0,Math.min(7,8-selfSeat(g).m)))} · ${kept.length}/${n} known</p><p>Mean mulligans · ${avg(kept,g=>selfSeat(g).m)}</p><small>Strongest seat · ${strongest?strongest.k+' · '+rate(strongest.wins,strongest.n):'Requires 3 games and a win'}</small></aside>
${recentMoving(all)}${splitCard('Position',seats)}${kept.length?splitCard('Opening hand',splitStats(kept,g=>[keep(selfSeat(g).m)])):''}
</div><div class=panels>${matchups.length?splitCard('Matchups',matchups,true):''}<aside><section><h2>Match trail</h2><button onclick="csv()">CSV</button></section>${gameRows(rows)}</aside></div>`:'<aside>No games match these filters. Try a wider period or a different deck.</aside>'}
${deck?'<h2>Deck milestones</h2><div class=metrics>'+kpi('First victory',base.wins?'✓':'0/1','Filtered history')+kpi('Win streak',base.best,'Best run')+kpi('Veteran',Math.min(100,base.n)+'/100','Games')+'</div>':''}
${!deck?'<h2>Career milestones</h2><div class=metrics>'+ach.map(([label,val,goal],i)=>{let id=Object.keys(trophies)[i],tier=['Common','Rare','Epic','Legendary','Rare','Rare','Legendary','Epic'][i];return '<div class="award tier'+tier+'">'+kpi(label,val>=goal?'✓':val+'/'+goal,tier)+(val>=goal?'<button onclick="pinBadge(Object.keys(trophies)['+i+'])">'+(social.pins[me.id]?.includes(id)?'Unpin':'Pin to profile')+'</button>':'')+'</div>'}).join('')+'</div>':''}`
}
function csv(){
let esc=x=>'"'+String(x??'').replace(/^[=+@\-\s]/,s=>"'"+s).replaceAll('"','""')+'"'
let data=[['Date','Source','Commander','Seat','Keep','Points'],...statsRows.map(g=>{let s=selfSeat(g);return [new Date(s.t).toISOString(),tdInfo(g).topdeck?'TopDeck':'Manual',s.d,s.pos+1,s.m==null?'':keep(s.m),!tdInfo(g).topdeck?'':s.w===-1?1:s.w===s.pos?7:0]})]
let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data.map(row=>row.map(esc).join(',')).join('\r\n')],{type:'text/csv'}));a.download='pod-pulse.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
let syncing=false,stopSync=false
function checkedImport(data){
 if(!data||!['added','existing','skipped'].every(k=>Number.isSafeInteger(data[k])&&data[k]>=0))throw Error('Incomplete import response.')
 if(data.statsSaved===false)throw Error('Games saved, but standings are incomplete. Retry this batch.')
 return data
}
function checkedCursor(data,before){
 checkedImport(data)
 if(data.next!==null&&(!Number.isSafeInteger(data.next)||data.next<1546300800||data.next>=before))throw Error('History date did not advance.')
 return data.next
}
async function syncProfile(full){
if(syncing)return
syncing=true;stopSync=false
let owner=key,btn=$('#tdRun')
btn.disabled=true
if(full&&!localStorage.getItem(owner+'-cursor'))localStorage.setItem(owner+'-started',String(Math.floor(Date.now()/1000)))
let status=$('#tdStatus'),cursorKey=key+'-cursor',stamp=key+'-lastSync',start=Math.floor(Date.now()/1000),before=full?Number(localStorage.getItem(cursorKey))||start:start,until=full?0:Number(localStorage.getItem(stamp))||start-30*86400,added=0,existing=0,skipped=0,days=30
let stop=$('#pauseSync');stop.hidden=false;stop.onclick=()=>{stopSync=true;stop.textContent='Pausing…'}
try{
while(!stopSync&&box.open&&owner===key&&status.isConnected){
status.textContent='Checking through '+new Date(before*1000).toLocaleDateString('en-GB')+' · '+added+' new · '+existing+' already saved · '+skipped+' skipped'
const requested=Math.min(before,Math.floor(Date.now()/1000)-1)
let {data,error}=await db.functions.invoke('pod-topdeck',{body:{action:'history',before:requested,days}})
if(owner!==key)return
if(error||data?.error){
if(data?.split&&days>1)days=Math.floor(days/2)
else throw Error(data?.error||error.message)
}else{
const next=checkedCursor(data,requested)
added+=data.added;existing+=data.existing;skipped+=data.skipped
before=next
if(full){if(before)localStorage.setItem(cursorKey,String(before));else localStorage.removeItem(cursorKey)}
if(!before||before<=until){if(full){
localStorage.setItem(owner+'-fullDone','1')
if(!localStorage.getItem(stamp))localStorage.setItem(stamp,localStorage.getItem(owner+'-started')||String(Date.UTC(2019,0,1)/1000))
}else localStorage.setItem(stamp,String(start));status.textContent='Finished · '+added+' new · '+existing+' already saved · '+skipped+' skipped';break}
}
for(let i=16;i&&box.open&&owner===key&&status.isConnected&&!stopSync;i--){status.textContent='Next batch in '+i+'s · '+added+' new · '+existing+' already saved · '+skipped+' skipped';await new Promise(r=>setTimeout(r,1000))}
}
if(stopSync&&owner===key)status.textContent='Paused · '+added+' new games saved.'
}catch(err){status.textContent=err.message+' Progress saved. Retry after a minute.'}
finally{syncing=false;stop.hidden=true;stop.textContent='Pause';btn.disabled=false;btn.textContent=localStorage.getItem(cursorKey)?'Resume full history':localStorage.getItem(owner+'-fullDone')?'Update history':'Import full history';if(owner===key&&(added||existing))await load()}
}
function groupByEvents(filtered){
let events=new Map()
for(let x of filtered){const event=tdInfo(x.g).topdeck,name=entry(x.g).meta?.session?.trim();let k=event?'event:'+event:name?'session:'+name:'manual:'+x.j;if(!events.has(k))events.set(k,[]);events.get(k).push(x)}
return events
}

const sessionGap=3*3600000
let offeredSession=null,sessionVisit='',sessionSaving=false
function suggestSession(history,now=Date.now()){
 const ordered=history.filter(g=>g[0]?.game&&Number.isFinite(g[0].t)&&selfSeat(g)).sort((a,b)=>b[0].t-a[0].t)
 if(!ordered.length||!sessionDelay()||now-ordered[0][0].t<sessionDelay())return []
 let batch=[]
 for(const g of ordered){
  const meta=entry(g).meta
  const skip=tdInfo(g).topdeck||meta?.session?.trim()||meta?.skipSession
  if(skip||batch.length&&batch.at(-1)[0].t-g[0].t>sessionGap){
   if(batch.length>=2)return batch
   batch=[]
  }
  if(!skip)batch.push(g)
 }
 return batch.length>=2?batch:[]
}
function sessionTitle(batch){
 const date=new Date(batch.at(-1)[0].t)
 const used=new Set(games.map(g=>entry(g).meta?.session))
 const base=pulseDate(date)+' · '+date.toTimeString().slice(0,5)
 let title=base
 for(let i=2;used.has(title);i++)title=base+' ('+i+')'
 return title
}
function offerSession(){
 if(sessionVisit===key||!key||room||offlineMode||sessionStorage.getItem('pendingTable')||sessionStorage.getItem('pendingGuest'))return
 sessionVisit=key
 const batch=suggestSession(games)
 offeredSession=batch.length?{batch,title:sessionTitle(batch),owner:key}:null
 renderSessionOffer()
}
function renderSessionOffer(){
 const node=$('#sessionOffer')
 if(!node)return
 if(offeredSession&&!sessionSaving&&games.some(g=>g[0].t>Date.now()-sessionDelay()))offeredSession=null
 const offer=offeredSession
 node.hidden=!offer||offer.owner!==key||!!room||![0,1,2].includes(page)||page===2&&selected&&selected!==me.id
 if(node.hidden)return
 const {batch,title}=offer
 const time=g=>new Date(g[0].t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
 node.innerHTML='<section class="insight deckLab"><h3>Group '+batch.length+' casual games?</h3><small>'+e(time(batch.at(-1)))+' – '+e(time(batch[0]))+' · Private session</small>'+
 '<details><summary>Review games</summary>'+batch.map(g=>'<p>'+e(time(g))+' · '+e(selfSeat(g).d||'No commander')+'</p>').join('')+'</details>'+
 '<div class=tools><button class=primary onclick="decideSession(true)">Group games</button><button onclick="decideSession(null)">Later</button><button onclick="decideSession(false)">Never ask for these games</button></div><small role=status>'+e(offer.status||title)+'</small></section>'
 node.querySelectorAll?.('button').forEach(b=>b.disabled=sessionSaving)
}
const previewSessionsKey='pod-preview-sessions-v1'
function restorePreviewSessions(){
 if(!sandboxPreview)return
 try{
  const saved=JSON.parse(localStorage.getItem(previewSessionsKey)||'{}')
  for(const g of games){
   const id=g[0].game,value=saved[id]
   if(value===false||typeof value==='string'){
    const note=journal.notes[id]??={}
    note.meta=value===false?{skipSession:true}:{session:value}
   }
  }
 }catch{}
}
async function decideSession(choice){
 const offer=offeredSession
 if(!offer||offer.owner!==key||sessionSaving)return
 if(choice===null){offeredSession=null;renderSessionOffer();return}
 sessionSaving=true
 offer.status='Saving…'
 renderSessionOffer()
 try{
  if(!sandboxPreview)await book()
  if(offer.owner!==key)throw Error('Profile changed')
  const pending=offer.batch.filter(g=>games.some(x=>x[0].game===g[0].game)&&!entry(g).meta?.session?.trim()&&!entry(g).meta?.skipSession)
  if(sandboxPreview){
   const saved=JSON.parse(localStorage.getItem(previewSessionsKey)||'{}')
   for(const g of pending)saved[g[0].game]=choice?offer.title:false
   localStorage.setItem(previewSessionsKey,JSON.stringify(saved))
  }
  for(const g of pending){
   if(key!==offer.owner)throw Error('Profile changed')
   const game=g[0].game,note=entry(g)
   const meta={...note.meta,...(choice?{session:offer.title}:{skipSession:true})}
   if(sandboxPreview)journal.notes[game]={...note,meta}
   else await book({action:'note',game,code:note.code??null,version:note.version??null,meta})
  }
  offeredSession=null
  if(page===1)historyPage()
 }catch{
  offer.status='Could not finish saving. Retry to save the remaining games.'
 }finally{sessionSaving=false;renderSessionOffer()}
}

function sessionGroups(){
 const groups=new Map()
 for(const g of orderedGames()){
  if(tdInfo(g).topdeck||!selfSeat(g))continue
  const name=entry(g).meta?.session?.trim()||''
  if(!groups.has(name))groups.set(name,[])
  groups.get(name).push(g)
 }
 return [...groups].sort(([a],[b])=>Number(!a)-Number(!b))
}
function mySessions(message=''){
 const groups=sessionGroups()
 modal('<h2>My sessions</h2><small>Private · Casual games only</small><p role=status>'+e(message)+'</p><div class=sessionList>'+
 (groups.map(([name,list],i)=>{
  const x=roll(list)
  return '<button data-session="'+i+'"><strong>'+e(name||'Ungrouped')+'</strong><span>'+percent(x.wins,x.n)+'</span><small>'+x.n+' games · '+x.wins+' W · '+x.draws+' D · '+(x.n-x.wins-x.draws)+' L</small></button>'
 }).join('')||'<p>No casual games yet.</p>')+'</div>')
 box.querySelectorAll?.('[data-session]').forEach(btn=>btn.onclick=()=>editSession(...groups[+btn.dataset.session]))
}
function editSession(name,list){
 modal('<h2>'+e(name||'Ungrouped')+'</h2><label>Session name<input id=sessionName maxlength=80 value="'+e(name)+'"></label>'+
 '<small>Select all to rename or choose games to move into another session. An existing name merges them.</small>'+
 '<div class=sessionGames>'+list.map((g,i)=>'<label><input type=checkbox data-game="'+i+'" '+(name?'checked':'')+'><span>'+e(selfSeat(g).d||'No commander')+'<small>'+e(new Date(g[0].t).toLocaleString())+'</small></span></label>').join('')+'</div>'+
 (name?'<details id="sessionRecap"><summary>Session recap</summary><div id="recapBody"></div></details>':'')+
 '<div class=tools><button id=sessionSave class=primary>Save</button>'+(name?'<button id=sessionRemove>Ungroup</button>':'')+'<button onclick="mySessions()">Back</button></div><small role=status id=sessionStatus></small>')
 if(name)$('#sessionRecap').ontoggle=ev=>{
  if(ev.currentTarget.open)showSessionRecap(list,$('#recapBody'))
 }
 const submit=async remove=>{
  if(sessionSaving)return
  const chosen=Array.from(box.querySelectorAll('[data-game]:checked'),x=>list[+x.dataset.game])
  const title=remove?'':$('#sessionName').value.trim()
  const status=$('#sessionStatus')
  if(!chosen.length||!remove&&!title){status.textContent='Select games and enter a name.';return}
  if(title===name){status.textContent='Enter a different name.';return}
  if(title&&sessionGroups().some(([k])=>k===title)&&!confirm('Move selected games into this existing session?'))return
  sessionSaving=true
  status.textContent='Saving…'
  try{
   await changeSession(chosen,name,title)
   if(box.open&&status.isConnected)mySessions('Saved')
  }catch{status.textContent='Could not finish. Reopen Sessions to check saved games.'}
  finally{
   sessionSaving=false
   if(page===1)historyPage()
   if(page===5){sessionFilter='';pulse()}
  }
 }
 $('#sessionSave').onclick=()=>submit(false)
 if(name)$('#sessionRemove').onclick=()=>submit(true)
}
async function changeSession(list,from,to){
 const owner=key
 if(!sandboxPreview)await book()
 if(owner!==key||!list.length||to.length>80||list.some(g=>!games.includes(g)||tdInfo(g).topdeck||!selfSeat(g)||(entry(g).meta?.session?.trim()||'')!==from))throw Error('Refresh sessions')
 if(sandboxPreview){
  const saved=JSON.parse(localStorage.getItem(previewSessionsKey)||'{}')
  for(const g of list)saved[g[0].game]=to||false
  localStorage.setItem(previewSessionsKey,JSON.stringify(saved))
 }
 for(const g of list){
  if(owner!==key)throw Error('Profile changed')
  const game=g[0].game,note=entry(g),meta={...note.meta}
  if(to){meta.session=to;delete meta.skipSession}
  else{delete meta.session;meta.skipSession=true}
  if(sandboxPreview)journal.notes[game]={...note,meta}
  else await book({action:'note',game,code:note.code??null,version:note.version??null,meta})
 }
 if(offeredSession?.batch.some(g=>list.includes(g))){offeredSession=null;renderSessionOffer()}
}

function sessionDelay(){
 if(typeof localStorage==="undefined")return sessionGap
 const hours=Number(localStorage.getItem(key+'-sessionHours')??3)
 return [0,1,2,3,6,12].includes(hours)?hours*3600000:3*3600000
}
function deviceAvatar(){
 const mark=localStorage.getItem(key+'-avatar')||''
 const color=localStorage.getItem(key+'-accent')
 return {mark:mark||initials(me.name),color:['lime','sky','gold','lilac'].includes(color)?color:'lime'}
}
function paintAvatar(){
 const a=deviceAvatar()
 $('#user').textContent=a.mark
 $('#user').setAttribute?.('data-accent',a.color)
}
function deviceOptions(){
 const a=deviceAvatar()
 return '<label>Initials<input id="avatarMark" maxlength="2" placeholder="'+e(initials(me.name))+'" value="'+e(localStorage.getItem(key+'-avatar')||'')+'" onchange="setMark(this.value)"></label>'+
 '<label>Avatar<select onchange="localStorage.setItem(key+\\x27-accent\\x27,this.value);paintAvatar()">'+['lime','sky','gold','lilac'].map(c=>opt(c,c[0].toUpperCase()+c.slice(1),a.color)).join('')+'</select></label>'+
 '<label>Session suggestions<select onchange="setSessionDelay(+this.value)">'+[0,1,2,3,6,12].map(h=>opt(h,h?'After '+h+' h':'Off',sessionDelay()/3600000)).join('')+'</select></label><small>On this device only</small>'
}
function setMark(value){
 const mark=Array.from(value.trim().toUpperCase()).filter(x=>/[\p{L}\p{N}]/u.test(x)).slice(0,2).join('')
 localStorage.setItem(key+'-avatar',mark)
 $('#avatarMark').value=mark
 paintAvatar()
}
function setSessionDelay(hours){
 if(![0,1,2,3,6,12].includes(hours)||sessionSaving)return
 localStorage.setItem(key+'-sessionHours',String(hours))
 offeredSession=null
 sessionVisit=''
 renderSessionOffer()
 if(hours)offerSession()
}

function recapStats(list){
 const rows=list.filter(g=>selfSeat(g)&&!tdInfo(g).topdeck).sort((a,b)=>b[0].t-a[0].t)
 if(!rows.length)return null
 const {n,wins,draws,trail}=roll(rows)
 const decks=new Map()
 for(const g of rows){
  const seat=selfSeat(g),name=seat.d?canon(seat.d):'Unknown commander'
  const k=cardKey(name),d=decks.get(k)||{name,n:0,w:0}
  d.n++;d.w+=Number(seat.pos===seat.w);decks.set(k,d)
 }
 return {n,wins,draws,losses:n-wins-draws,results:trail.slice(-10).map(x=>x.result),
  decks:[...decks.values()].sort((a,b)=>b.n-a.n||b.w-a.w||a.name.localeCompare(b.name))}
}
function paintSessionCard(ctx,s){
 const ink='#f2f7f5',lime='#c9fa82',gray='#b3c5c6'
 function block(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
 function line(value,x,y,size,color=ink,width=940,align='left'){
  ctx.font='bold '+size+'px system-ui, sans-serif'
  ctx.fillStyle=color;ctx.textAlign=align
  let str=String(value)
  if(ctx.measureText(str).width>width){
   const chars=Array.from(str)
   while(chars.length&&ctx.measureText(chars.join('')+'…').width>width)chars.pop()
   str=chars.join('')+'…'
  }
  ctx.fillText(str,x,y,width)
 }
 block(0,0,1080,1350,'#10181b')
 block(0,0,1080,12,lime)
 line('POD   /   cEDH',66,94,38,lime)
 line('SESSION RECAP',1014,94,31,gray,460,'right')
 line(percent(s.wins,s.n),60,313,184,lime,925)
 line('WIN RATE   ·   '+s.n+' GAMES',68,381,36)
 const metrics=[[s.wins,'WINS',lime],[s.draws,'DRAWS','#84cfe9'],[s.losses,'LOSSES',gray]]
 metrics.forEach(([n,label,color],i)=>{
  const x=66+i*322
  block(x,435,304,168,'#203033')
  line(n,x+26,523,68,color,254)
  line(label,x+26,575,28,ink)
 })
 line('LAST '+s.results.length+'   /   OLDEST TO NEWEST',66,684,29,gray)
 s.results.forEach((v,i)=>{
  const x=66+i*96
  block(x,719,84,82,{W:lime,D:'#84cfe9',L:gray}[v])
  line(v,x+42,775,41,'#10181b',75,'center')
 })
 line(s.decks.length>3?'TOP 3 COMMANDERS':'COMMANDERS',66,900,31,gray)
 line('WINS / GAMES',1014,900,26,gray,275,'right')
 s.decks.slice(0,3).forEach((d,i)=>{
  const y=935+i*92
  block(66,y,948,2,'#32464b')
  line(d.name,66,y+59,35,ink,710)
  line(d.w+' / '+d.n,1014,y+59,35,lime,218,'right')
 })
 line('podcedh.vercel.app',66,1290,30,gray)
}
function showSessionRecap(list,node){
 const stats=recapStats(list)
 if(!stats){node.textContent='No casual games.';return}
 node.innerHTML='<small>Full session · Your results only</small><canvas width="1080" height="1350" style="display:block;width:100%;height:auto;margin:12px auto;border-radius:14px" role="img"></canvas><div class=tools><button data-download disabled>PNG ↓</button><button data-share hidden>Share</button></div><small role=status></small>'
 const canvas=node.querySelector('canvas'),status=node.querySelector('[role=status]')
 canvas.setAttribute('aria-label',stats.wins+' wins, '+stats.draws+' draws, '+stats.losses+' losses. '+stats.decks.slice(0,3).map(d=>d.name).join(', '))
 paintSessionCard(canvas.getContext('2d'),stats)
 canvas.toBlob(blob=>{
  if(!blob){status.textContent='Image unavailable.';return}
  const download=node.querySelector('[data-download]'),share=node.querySelector('[data-share]')
  const filename='pod-session.png'
  download.disabled=false
  download.onclick=()=>{
   const a=document.createElement('a'),url=URL.createObjectURL(blob)
   a.href=url;a.download=filename;a.click()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  if(navigator.share&&navigator.canShare&&typeof File!=='undefined'){
   const files=[new File([blob],filename,{type:'image/png'})]
   if(!navigator.canShare({files}))return
   share.hidden=false
   share.onclick=async()=>{try{await navigator.share({files})}catch(err){if(err.name!=='AbortError')status.textContent='Download the PNG instead.'}}
  }
 },'image/png')
}
