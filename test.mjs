import fs from 'node:fs'
import assert from 'node:assert/strict'
import app from './dist/server/index.js'
let req=path=>app.fetch(new Request('https://pod.test/'+path))
assert.match(await (await req('')).text(),/Know your game/)
assert.match(await (await req('privacidade')).text(),/Supabase Auth/)
assert.equal((await (await req('logo.png')).arrayBuffer()).byteLength,fs.statSync('logo.png').size)
let html=await (await req('app')).text(),js=html.split('<script>')[1].split('</script>')[0]
let cat=await (await req('catalog.json')).json()
assert.ok(cat['Arcum Dagsson'])
assert.equal((await req('api?deck=sample')).status,401)
assert.ok((await (await req('sdk.js')).text()).length>100000)
const fields={},pick=s=>fields[s]??={value:'',showModal(){},querySelector:pick,close(){}}
let data={me:{id:'a',name:'A'},players:[{id:'a',name:'A'},{id:'b',name:'B'}],rows:[],owned:[{owner:'b',commander:'Tymna the Weaver'}],totals:[{owner:'b',commander:'Arcum Dagsson',total:3,wins:1,draws:0,pos:1}],decks:[]}
const db={rpc:async()=>({data})}
let ui=new Function('document','supabase','localStorage','location','cat',js.split('start().catch')[0]+';catalog=cat;return {nameReview,adminLinks,filterEntries,careerSummary,tournamentStats,setOfficial:v=>official=v,tournamentView,rotate,pulse,roll,cardKey,compileCommunity,assignDeck,score,load,draw,ranked,deckCode,picker,who,go,quickKeep,report,collection,historyPage,seat}')({querySelector:pick},{createClient:()=>db},{getItem:()=>null,setItem(){}},{search:''},cat)
await ui.load()
assert.equal(ui.ranked('b','')[0].n,'Tymna the Weaver')
assert.equal(ui.ranked('b','')[1].n,'Arcum Dagsson')
assert.equal(ui.ranked(null,'arcum dag')[0].n,'Arcum Dagsson')
ui.quickKeep(1);assert.ok(pick('main').innerHTML.includes('7 (2nd)'))
ui.picker(1);ui.who(1);ui.report();ui.collection()
data.rows=[0,1,2,3].map(pos=>({id:pos?null:'a',pos,t:Date.now(),w:1,game:'g',details:'{}',n:'Guest',d:'Arcum Dagsson',m:null}))
await ui.load();ui.historyPage()
assert.ok(!pick('main').innerHTML.includes('Delete game'))
data.rows[0].mine=true;ui.historyPage();assert.ok(pick('main').innerHTML.includes('Delete game'))
ui.report()
console.log('OK',Object.keys(cat).length)
for(const [query,match] of [['RogSi','Silas Renn'],['rogragh silas','Silas Renn'],['rog silas','Silas Renn'],['TnT','Thrasios'],['Blue Farm','Kraum'],['blood pod','Tana'],['rog thras','Thrasios'],['dargo thras','Thrasios']]){
let n=ui.ranked(null,query)[0].n
assert.ok(n.includes(match),query+' '+n)
}
assert.equal(ui.score(2,3),17)
ui.picker(1);ui.assignDeck('Arcum Dagsson');ui.who(1)
pick('#people').onclick({target:{dataset:{j:'1'}}})
assert.match(pick("main").innerHTML,/class=seatName onclick="who\(1\)"><strong>B<.*?class=seatDeck title="Arcum Dagsson"/s)
ui.historyPage()
assert.ok(pick('main').innerHTML.includes('Invite'))
assert.ok(pick('main').innerHTML.includes('Casual'))
data.rows[0].details='{"topdeck":"test"}';data.rows[0].w=-1;ui.historyPage();assert.ok(pick('main').innerHTML.includes('+1 pts'))
data.rows[0].w=0;ui.historyPage();assert.ok(pick('main').innerHTML.includes('+7 pts'))
console.log('aliases, seat, score and guest links passed')
data.rows=Array.from({length:5},(_,i)=>[0,1,2].map(pos=>({id:pos?null:'a',pos,t:Date.now(),w:i===0?0:1,game:'td'+i,details:JSON.stringify({topdeck:'event',round:1,event:'Test',table:i}),n:'A',d:'Ishai, Ojutai Dragonspeaker + Rograkh, Son of Rohgahh',m:null}))).flat()
await ui.load();ui.report()
assert.ok(pick('main').innerHTML.includes('BEST DECK · Ishai + Rograkh'))
assert.ok(pick('main').innerHTML.includes(cat['Ishai, Ojutai Dragonspeaker']))
assert.ok(pick('main').innerHTML.includes(cat['Rograkh, Son of Rohgahh']))
ui.historyPage()
assert.ok(pick('main').innerHTML.includes('topdeck.gg/bracket/event'))
ui.setOfficial({event:{final_rank:3}})
ui.tournamentView()
assert.match(pick('dialog').innerHTML,/Final place · 3/)
assert.match(pick('dialog').innerHTML,/href="https:\/\/topdeck\.gg\/bracket\/event"/)
assert.doesNotMatch(pick('dialog').innerHTML,/event%3A/i)
assert.ok(!pick('main').innerHTML.includes('Invite'))
data.rows=[];await ui.load();ui.report()
assert.ok(pick('main').innerHTML.includes('/duelo.webp'))
console.log('profile, partner artwork, fallback and TopDeck UI passed')
let community=ui.compileCommunity({players:data.players,games:2,draws:1,rows:[
{kind:'player',label:'a',wins:1,total:2,draws:1},
{kind:'deck',label:'Tymna the Weaver + Kraum, Ludevic\'s Opus',wins:1,total:1,draws:0},
{kind:'deck',label:'Kraum, Ludevic\'s Opus + Tymna the Weaver',wins:0,total:1,draws:1},
{kind:'deck',label:'',total:6,wins:0,draws:3}]})
assert.equal(community.deck.length,1);assert.equal(community.deck[0].avg,4)
assert.equal(community.player[0].points,8);assert.equal(community.player[1].total,0)
assert.equal(community.missing,6);assert.equal(community.games,2)
console.log('community stats passed')
assert.equal(ui.cardKey('A + B'),ui.cardKey('B + A'))
let rows=[0,0,1,-1].map((w,i)=>[{id:'a',pos:0,w,t:Date.now()+i,game:'g'+i,d:'Tymna the Weaver',details:'{}',m:null}])
assert.equal(ui.roll(rows).points,0)
assert.equal(ui.roll(rows).best,2)
data.rows=rows.flat()
await ui.load();ui.pulse()
assert.match(pick('main').innerHTML,/50.0%/)
assert.match(pick('main').innerHTML,/0 points \/ 0 event games/)
ui.go(0);let before=pick('main').innerHTML
ui.rotate();ui.rotate(true);assert.equal(pick('main').innerHTML,before)
console.log('Pulse, partner order and rotation passed')
ui.report()
assert.match(pick('main').innerHTML,/class=cmdgrid/)
assert.match(pick('main').innerHTML,/2 W<\/span><span>1 D<\/span><span>1 L/)
assert.match(pick("main").innerHTML,/W \/ D \/ L.*Wins 2, draws 1, losses 1/)
assert.doesNotMatch(pick("main").innerHTML,/Pts\/event game/)
assert.match(pick("main").innerHTML,/<details class=eventScore>/)
assert.match(pick('main').innerHTML,/0 pts/)
const roomTest=new Function('document','supabase','localStorage','location','cat',js.split('start().catch')[0]+`;
catalog=cat;me={id:'a',name:'A'};players=[me];key='test';library=[{code:'a1',commander:'Arcum Dagsson',title:'Version one'}]
p=[{id:'a',d:'Arcum Dagsson',n:'A',code:'a1'},...['b','c','d'].map(n=>({n,id:n,d:'Arcum Dagsson'}))]
syncTable({ticket:'test',players:p,host:'a',state:'open',votes:{}},'create');page=0;draw();if(!root.innerHTML.includes('Show QR'))throw Error('Missing QR')
p.pop();draw();if(root.innerHTML.includes('disabled onclick="liveAction(')||!root.innerHTML.includes('releasePlayer('))throw Error('Three-player controls');p.push({id:'d',n:'D',d:'Arcum Dagsson'})
room.state='playing';draw();if(!root.innerHTML.includes('finishRoom(w)'))throw Error('Missing result buttons')
room.state='finished';room.game='new';draw();if(!root.innerHTML.includes('Dispute'))throw Error('Missing review')
restoreLocalTable();page=0;draw();if(!root.innerHTML.includes('Version one'))throw Error('Missing list')
choice=0;assignDeck('Arcum Dagsson');if(p[0].code!=='a1')throw Error('Lost code')
assignDeck('Tymna the Weaver');if(p[0].code)throw Error('Wrong code')
`)
roomTest({querySelector:pick},{createClient:()=>db},{getItem:()=>null,setItem(){}},{search:''},cat)
console.log('Shared table states and list retention passed')
assert.match(await (await req('sw.js')).text(),/pod-shell-/)
assert.equal((await (await req('manifest.webmanifest')).json()).start_url,'/quick')
assert.match(await (await req('topdeck')).text(),/tdCallback/)
assert.match(html,/Shared table/)
assert.match(html,/Rolling win rate/)
assert.match(html,/Email me a sign-in link/)
assert.match(html,/Assign past games/)
const routeLocation={pathname:'/players/old/b',search:''}
const mockHistory={replaceState(_,__,url){routeLocation.pathname=url.split('?')[0]},pushState(_,__,url){throw Error(url)}}
const routeUI=new Function('document','supabase','localStorage','location','cat','history',js.split('start().catch')[0]+';catalog=cat;return {load,draw,readPath,playerPath}')({querySelector:pick},{createClient:()=>db},{getItem:()=>null,setItem(){}},routeLocation,cat,mockHistory)
data.owned=[{owner:"b",commander:"Tymna the Weaver"}]
data.players=[data.me,{id:'b',name:'Cárlos',slug:'carlos',tdHandle:'CarlosTD'},{id:'c',name:'Carlos',slug:'carlos-2'}]
data.totals=[{owner:'b',commander:'Arcum Dagsson',total:3,wins:1,draws:0,pos:1},{owner:'b',commander:'Tymna the Weaver',total:9,wins:6,draws:1,pos:3}]
await routeUI.load()
routeUI.readPath();routeUI.draw()
assert.equal(routeLocation.pathname,'/players/carlos')
routeLocation.pathname='/players/Carlos'
routeUI.readPath();routeUI.draw()
assert.equal(routeLocation.pathname,'/players/carlos')
assert.equal(routeUI.playerPath('c'),'/players/carlos-2')
assert.notEqual(routeUI.playerPath('b'),routeUI.playerPath('c'))
assert.ok(pick('main').innerHTML.includes('Saved decks'))
assert.ok(pick('main').innerHTML.includes('Tymna the Weaver'))
routeLocation.search='?deck=Arcum%20Dagsson'
routeUI.readPath();routeUI.draw()
assert.ok(pick('main').innerHTML.includes('33%'))
assert.ok(!pick('main').innerHTML.includes('Tymna the Weaver'))
routeLocation.pathname='/players/carlos/unknown'
routeUI.readPath();routeUI.draw()
assert.match(pick('main').innerHTML,/Player unavailable/)
assert.equal((await req('players/carlos/b')).status,200)
console.log('Player links, name collisions, renamed profiles, missing players and deck filters passed')
routeLocation.pathname='/players/carlos';routeLocation.search=''
routeUI.readPath();routeUI.draw()
assert.match(pick('main').innerHTML,/topdeck.gg\/profile\/@CarlosTD/)
assert.match(pick('main').innerHTML,/data-path="\/players\/carlos"/)
assert.doesNotMatch(pick('main').innerHTML,/<select/)
routeLocation.pathname='/players/carlos-2'
routeUI.readPath();routeUI.draw()
assert.doesNotMatch(pick('main').innerHTML,/topdeck.gg\/profile\//)
data.rows=[0,-1,1,2,3].flatMap((w,j)=>['a','b','c','d'].map((id,pos)=>({id,pos,w,game:'h'+j,n:id,d:'Arcum Dagsson',t:Date.now()+j,details:'{}'})))
data.owned=['manual_demo','abc123','second_123'].map(mox=>({owner:'b',commander:'Arcum Dagsson',mox}))
routeLocation.pathname='/players/carlos';routeLocation.search='?deck=Arcum%20Dagsson'
routeUI.readPath()
await routeUI.load()
routeUI.readPath();routeUI.draw()
const duelHtml=pick('main').innerHTML
assert.match(duelHtml,/HEAD-TO-HEAD · 5 GAMES/)
assert.match(duelHtml,/1 W.*1 D.*1 L.*Others won 2/)
assert.match(duelHtml,/moxfield.com\/decks\/abc123/)
assert.match(duelHtml,/moxfield.com\/decks\/second_123/)
assert.doesNotMatch(duelHtml,/moxfield.com\/decks\/manual_/)
routeLocation.pathname='/players/a';routeLocation.search=''
routeUI.readPath();routeUI.draw()
assert.doesNotMatch(pick('main').innerHTML,/HEAD-TO-HEAD/)
const pair='Dargo, the Shipwrecker + Tymna the Weaver',reversePair=pair.split(' + ').reverse().join(' + ')
data.owned=[{owner:'b',commander:pair,mox:'dargo123'}]
data.totals=[pair,reversePair].map(commander=>({owner:'b',commander,total:2,wins:1,draws:0,pos:2}))
data.decks=[{commander:pair,code:'dargo456',title:'Dargo'}]
data.rows.forEach(x=>x.d=reversePair)
routeLocation.pathname='/players/carlos'
routeUI.readPath();await routeUI.load()
assert.match(pick('main').innerHTML,/Saved · 4 games · 50%/)
assert.doesNotMatch(pick('main').innerHTML,/No games yet/)
routeLocation.search='?deck='+encodeURIComponent(reversePair)
routeUI.readPath();routeUI.draw()
assert.match(pick('main').innerHTML,/moxfield.com\/decks\/dargo123/)
assert.match(pick('main').innerHTML,/<small>4 games?</i)
await ui.load();ui.collection()
assert.match(pick('#cards').innerHTML,/20%/)
console.log('Dargo + Tymna and Tymna + Dargo combined in profile, old URLs and collection')
data.players[1].tdProfileId='3CFVLnrGERcays9YeOiKDALdKph2'
routeUI.draw()
assert.match(pick('main').innerHTML,/profile\/3CFVLnrGERcays9YeOiKDALdKph2"/)
assert.doesNotMatch(pick('main').innerHTML,/profile\/@|Win 7 \/ Draw 1/)
assert.match(pick('main').innerHTML,/How points work/)
routeLocation.pathname='/admin'
routeLocation.search=''
routeUI.readPath();routeUI.draw()
assert.match(pick('main').innerHTML,/Administrator access required/)
data.isAdmin=true
pick('main').querySelectorAll=()=>[]
const userRpc=db.rpc
db.rpc=async(name,q)=>name==='pod_admin'?{data:{activity:[{month:'Jan',games:3,td:2}],links:[{pid:'b',name:'Carlos',pending:false,finished:'2026-01-01',games:5},{pid:'c',name:'Pending',pending:true,handle:'test'}]}}:userRpc()
await routeUI.load()
for(const [path,pattern] of [['/admin',/Games by month/],['/admin/imports',/Run full scan/],['/admin/requests',/Review &amp; approve|Review & approve/]]){
 routeLocation.pathname=path;routeUI.readPath();await routeUI.draw()
 assert.match(pick('main').innerHTML,pattern)
}
console.log('Member denied, admin overview, imports and requests passed')
ui.report()
assert.match(pick('main').innerHTML,/class=resultRing/)
assert.match(pick('main').innerHTML,/Win rate by seat/)
assert.match(pick('main').innerHTML,/Recent form/)
assert.match(pick('main').innerHTML,/Best win streak<\/small><strong>1/)
ui.historyPage()
assert.match(pick('main').innerHTML,/Copy ID/)
routeLocation.pathname='/admin/pods'
routeUI.readPath();await routeUI.draw()
assert.match(pick('main').innerHTML,/podFind/)
console.log('Profile insights, Pod IDs and admin search passed')
const periods=new Function('document','supabase','localStorage','location','cat',js.split('start().catch')[0]+';catalog=cat;return {load,periodBounds,periodMatches,report,select:p=>{profilePeriod=p;report()}}')({querySelector:pick},{createClient:()=>db},{getItem:()=>null,setItem(){}},{search:''},cat)
const january=periods.periodBounds('last',new Date(2026,0,9))
assert.equal(january.since,+new Date(2025,11,1))
assert.equal(january.until,+new Date(2026,0,1))
assert.equal(periods.periodMatches(january.until,january),false)
assert.equal(periods.periodMatches(+new Date(2024,1,29),periods.periodBounds('last',new Date(2024,2,1))),true)
let year=new Date().getFullYear()
data.rows=[year,year-1,year-1].map((y,i)=>({id:'a',pos:0,w:i===0?0:-1,t:+new Date(y,0,1),game:'p'+i,d:'Tymna the Weaver',details:'{}'}))
await periods.load();periods.report()
assert.match(pick('main').innerHTML,/<small>1 games?</)
periods.select(String(year-1))
assert.match(pick('main').innerHTML,/<small>2 games?</)
periods.select('all')
assert.match(pick('main').innerHTML,/<small>3 games?</)
console.log('Calendar years, previous month, January, leap day and all time passed')
const metaTest=new Function('document','supabase','localStorage','location','cat',js.split('start().catch')[0]+`;
catalog=cat;me={id:'demo',name:'Demo'};players=[me];page=4
communityData=compileCommunity({games:25,draws:4,players,rows:[
 {kind:'deck',label:'Arcum Dagsson',total:20,wins:4,draws:1},
 {kind:'deck',label:'Tymna the Weaver',total:10,wins:5,draws:0},
 {kind:'deck',label:'Unknown',total:1,wins:1,draws:0},
 {kind:'deck',label:'',total:4,wins:1,draws:0}
],turns:[{turn_no:4,wins:3},{turn_no:5,wins:1}]})
draw()
return [metaRank(communityData,'total')[0].name,metaRank(communityData,'rate')[0].name,communityData.known,turnPanel({games:2,draws:1})]`)
const stats=metaTest({querySelector:pick},{createClient:()=>db},{getItem:()=>null,setItem(){}},{search:''},cat)
assert.deepEqual(stats.slice(0,3),['Arcum Dagsson','Tymna the Weaver',31])
assert.match(stats[3],/No winning turns/)
assert.match(pick('main').innerHTML,/T4<\/em> · Average 4.25/)
assert.match(pick('nav').innerHTML,/Community/)
assert.doesNotMatch(html,/<input readonly id=inviteLink/)
assert.match(html,/initial-scale=1,viewport-fit=cover/)
console.log('Metagame, sample size, turn coverage, QR link and navigation passed')
const shortcutPage=await (await req('atalhos')).text()
for(const path of ['/quick','/quick?repeat=1','/quick?join=1','/quick?stats=1','shortcuts://create-shortcut'])assert.ok(shortcutPage.includes(path))
assert.ok(html.includes("if(params.has('stats'))go(2)"))
new Function(shortcutPage.split('<script>')[1].split('</script>')[0])
console.log('iPhone setup page and four destinations passed')
assert.match(pick('main').innerHTML,/Best player/)
assert.doesNotMatch(pick('main').innerHTML,/communityOrigin|>TopDeck<|>Manual</)
const generateLeaders=new Function('document','supabase','localStorage','location','cat',js.split('start().catch')[0]+`;catalog=cat;players=[];return playerLeaders`)({querySelector:pick},{createClient:()=>db},{getItem:()=>null,setItem(){}},{search:''},cat)
const result=generateLeaders({player:[{id:'a',name:'First',total:20,avg:2,wins:5,draws:5},{id:'b',name:'Second',total:10,avg:2,wins:2,draws:6},{id:'c',name:'Excluded',total:2,avg:7,wins:2,draws:0}]})
assert.match(result,/First.*Second/s)
assert.doesNotMatch(result,/Excluded/)
console.log('Best player, tie breaker, minimum and source filter removal passed')
const qrApi=new Function('document','supabase','localStorage','location','cat',js.split('start().catch')[0]+`;
catalog=cat;me={id:'a',name:'A'};players=[me];key='qr-test'
p=[{id:'a',n:'A',d:'Arcum Dagsson'}];page=1
return {liveAction,go,state:()=>({page,p})}`)
const qrCalls=[]
const qrSeats=['host','a','c'].map(id=>({id,n:id,d:'Arcum Dagsson'}))
const qrUi=qrApi({hidden:true,querySelector:pick},{createClient:()=>({rpc:async(name,{q})=>{
 qrCalls.push([name,q.action,q.ticket])
 return {data:{players:qrSeats,host:'host',state:'open',ticket:q.ticket,votes:{}}}
}})},{getItem:()=>null,setItem(){}},{search:''},cat)
await qrUi.liveAction('join',{ticket:'qr-fixture'})
assert.equal(qrUi.state().page,0)
assert.deepEqual(qrUi.state().p.map(s=>s.id),['host','a','c'])
assert.deepEqual(qrCalls,[['pod_live','join','qr-fixture']])
assert.match(pick('main').innerHTML,/Leave table/)
assert.doesNotMatch(pick('main').innerHTML,/releasePlayer|Start game|saveGame/)
console.log('QR join uses active Table and keeps host-only actions hidden')
const sessionNotes={notes:{g0:{code:'deck',version:'v',meta:{notes:'preserve'}},g1:{meta:{minutes:35}}},versions:[]}
const sessionCalls=[]
let interrupt=true
const noteDb={rpc:async(name,{q})=>{
 assert.equal(name,'pod_journal')
 if(q.action==='note'){
  if(interrupt&&sessionCalls.length===1){interrupt=false;throw Error('offline')}
  sessionCalls.push(q.game)
  sessionNotes.notes[q.game]={code:q.code,version:q.version,meta:q.meta}
 }
 return {data:structuredClone(sessionNotes)}
}}
const signedIn=new Function('document','supabase','sessionStorage',js.split('start().catch')[0]+`;
me={id:'a'};key='mesa-a';games=[0,1].map(i=>[{game:'g'+i,id:'a',t:Date.now()-(5+i)*3600000,d:'A'}])
return {book,offerSession,decideSession,get:()=>offeredSession}`)({querySelector:pick},{createClient:()=>noteDb},{getItem:()=>null})
await signedIn.book()
signedIn.offerSession()
await signedIn.decideSession(true)
assert.match(signedIn.get().status,/Retry/)
await signedIn.decideSession(true)
assert.deepEqual(sessionCalls,['g0','g1'])
assert.equal(signedIn.get(),null)
assert.equal(sessionNotes.notes.g0.meta.session,sessionNotes.notes.g1.meta.session)
assert.equal(sessionNotes.notes.g0.meta.notes,'preserve')
assert.equal(sessionNotes.notes.g0.version,'v')
assert.equal(sessionNotes.notes.g1.meta.minutes,35)
console.log('Signed-in session grouping retries only unfinished notes')
const eventRound=(topdeck,round)=>[{id:'a',t:100,details:JSON.stringify({topdeck,round})}]
ui.setOfficial({first:{final_rank:2},second:{final_rank:7}})
const standings=ui.tournamentStats([eventRound('first','Finals'),eventRound('first',2),eventRound('second','Top 16'),eventRound('third',1)])
assert.equal(standings.events.length,3)
assert.equal(standings.top4,1)
assert.equal(standings.cuts,2)
assert.equal(standings.unknown,1)
assert.equal(standings.known,2)
assert.equal(ui.tournamentStats([eventRound('second',1)]).known,0)
const career=ui.careerSummary([{rank:1,info:{event:'<Final>'},gs:[0,-1,1].map(w=>[{id:'a',pos:0,w,details:'{}'}])}])
assert.match(career,/33% WR/)
assert.match(career,/1 \/ 1 \/ 1 W\/D\/L/)
assert.match(career,/1 title · 1 official result/)
assert.match(career,/&lt;Final>/)
assert.equal(ui.careerSummary([]),'')
assert.doesNotMatch(ui.careerSummary([{info:{},gs:[eventRound('third',1)]}]),/Best finish/)
const repeated=[{id:'a',name:'João  Silva'},{id:'b',name:'JOAO Silva'}]
assert.equal(ui.nameReview([repeated[0],repeated[0]]),'')
assert.match(ui.nameReview(repeated),/Shared names · 1/)
assert.match(ui.nameReview(repeated),/players\/carlos/)
const queue=ui.adminLinks({links:[{pending:true},{pid:'a',pending:false,name:'João',handle:'A',finished:'done',skipped:2}]},false)
assert.match(queue,/data-tags="complete skipped"/)
assert.match(queue,/data-admin="1"/)
const sampleRows=['João','Kai'].map((label,i)=>({dataset:{label,tags:i?'complete skipped':'retry'}}))
const fieldsForFilter={input:{value:'joao'},select:{value:'retry'},small:{}}
const control={closest:()=>({querySelector:k=>fieldsForFilter[k],nextElementSibling:{querySelectorAll:()=>sampleRows}})}
ui.filterEntries(control)
assert.deepEqual(sampleRows.map(x=>x.hidden),[false,true])
fieldsForFilter.select.value='skipped'
ui.filterEntries(control)
assert.equal(fieldsForFilter.small.textContent,'No matches')
fieldsForFilter.input.value=''
ui.filterEntries(control)
assert.deepEqual(sampleRows.map(x=>x.hidden),[true,false])
console.log('Career records, namesakes, filter intersection and original admin action passed')
console.log('Tournament placements, unique events and cut coverage passed')
const bindBackdrop=new Function(js.slice(js.indexOf('function enableBackdropClose'),js.indexOf('if(box.addEventListener)enableBackdropClose'))+';return enableBackdropClose')()
const listeners={}
const popup={open:true,addEventListener:(k,fn)=>listeners[k]=fn,close(){this.open=false},getBoundingClientRect:()=>({left:0,right:360,top:140,bottom:740})}
bindBackdrop(popup)
const tap=(type,y,extra={})=>listeners[type]({clientX:120,clientY:y,isPrimary:true,isTrusted:true,target:popup,button:0,...extra})
for(const [start,end] of [[145,135],[130,145],[160,160],[20,110]]){
 tap('pointerdown',start);tap('click',end);assert.ok(popup.open)
}
tap('pointerdown',35);tap('pointercancel',35);tap('click',35);assert.ok(popup.open)
tap('pointerdown',40);tap('click',42);assert.equal(popup.open,false)
popup.open=true
tap('pointerdown',40,{button:2});tap('click',40);assert.ok(popup.open)
tap('pointerdown',40);tap('click',40);assert.equal(popup.open,false)
console.log('Dialog backdrop taps, inside clicks, drags and cancellation passed')
