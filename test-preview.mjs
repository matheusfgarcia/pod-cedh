import fs from 'node:fs'
import assert from 'node:assert/strict'
const html=fs.readFileSync('public/home.html','utf8')
assert.ok(html.includes('const sandboxPreview=true'))
const elements={},pick=s=>elements[s]??={querySelector:pick,close(){},showModal(){}}
const store={getItem:()=>null,setItem(){},removeItem(){}}
const js=html.split('<script>')[1].split('</script>')[0]
const ui=new Function('document','location','localStorage','sessionStorage','fetch',js.split('start().catch')[0]+';return {start,go,profileSwitch,chooseProfilePanel,labelProfileTables,seatMatrix,save,selectWinner:v=>w=v,practiceGames,practiceTable,restoreSimulation,simulationRatings,sendSyncAlert,alertKey,installHelp,recordFinal,simRank,pairTables,recordRound,eventBody,makeEvent,eventScreen,versionRows,reviewLinks,deckGoals,blockSpread,personalRecords,seasonBounds,seasonCard,selectQuarter:q=>communityPeriod=q,compileCommunity,demoCommunity,rivalSummary,tableGroups,winningTurns,handReport,deckBlocks,setSize:n=>labSize=n,deckSample,deckOpponents,labResults,pickDeck:i=>labIndex=i,getGames:()=>games}')({querySelector:pick},{pathname:'/',hash:'',search:''},store,store,async url=>{
 assert.equal(url,'/catalog.json')
 return {json:async()=>JSON.parse(fs.readFileSync('catalog.json','utf8'))}
})
await ui.start()
const matches=ui.getGames()
assert.equal(matches.length,48)
assert.ok(pick('main').innerHTML.includes('Commander by seat'))
const matrix=ui.seatMatrix(matches.map(g=>g.find(s=>s.id==='demo')).map(x=>({commander:x.d,total:1,pos:x.pos,wins:+(x.w===x.pos)})))
assert.equal(matrix.length,3)
for(const group of matrix)assert.deepEqual(group.seats.map(s=>s.total),[4,4,4,4])
assert.equal(matrix.reduce((s,x)=>s+x.wins,0),matches.filter(g=>g.some(x=>x.id==='demo'&&x.w===x.pos)).length)
ui.go(1);ui.go(2)
assert.ok(pick('main').innerHTML.includes('Commander by seat'))
for(const name of ['deck','topdeck']){
 const mod=await import('./api/'+name+'.mjs')
 await mod.default({},{status(code){assert.equal(code,403);return {json(){}}}})
}
console.log('Preview: 48 games, 3 commanders, 4 seats, history, profile and API isolation passed')
const sample=ui.deckSample(matches,'')
assert.equal(sample.length,48)
for(let i=0;i<3;i++){
 ui.pickDeck(i)
 assert.match(ui.labResults(),/Opponent matchups/)
 assert.match(ui.labResults(),/16 games/)
}
const match=(foes,w,t)=>[{id:'demo',d:'Deck A',pos:0,w,t},...foes.map((d,i)=>({id:String(i),pos:i+1,d,w,t}))]
const cases=ui.deckSample([match(['B','B','C'],0,3),match(['C','D','E'],-1,1),match(['D','E',''],1,2)],'Deck A')
const b=ui.deckOpponents(cases).find(x=>x.name==='B')
assert.equal(b.yes.n,1)
assert.equal(b.yes.rate,1)
assert.equal(b.no.n,1)
assert.equal(b.no.rate,0)
assert.equal(ui.deckOpponents([cases[2]])[0].no.rate,null)
assert.equal(ui.deckSample(matches,'Absent').length,0)
console.log('Matchups: duplicate commanders, draws, missing opponents and empty comparisons passed')
assert.deepEqual(cases.map(x=>x.time),[1,2,3])
assert.deepEqual(ui.deckBlocks(cases,2),[
 {first:1,last:2,n:2,w:0,d:1,rate:0},
 {first:3,last:3,n:1,w:1,d:0,rate:1}
])
assert.deepEqual(ui.deckBlocks([],4),[])
for(const size of [4,10,20]){
 ui.setSize(size)
 for(let i=0;i<3;i++){
  ui.pickDeck(i)
  const html=ui.labResults()
  assert.equal((html.match(/class="labTrack"/g)||[]).length,Math.ceil(16/size))
  assert.equal(html.includes('Last block incomplete'),size!==4)
  assert.ok(html.includes('Opponent matchups'))
 }
}
console.log('Trends: chronology, draws, partial blocks, empty history and 3 block sizes passed')
const handHtml=ui.handReport([{m:null},{m:0,win:true,pos:2},{m:1,win:false,pos:1},{m:2,win:false,pos:3}])
assert.match(handHtml,/3\/4 recorded/)
assert.match(handHtml,/Mean mulligans: 1.00/)
assert.match(handHtml,/7 \(2nd\)/)
assert.match(ui.handReport([]),/No opening hands/)
console.log('Mulligans by seat and missing hands passed')
const turns=ui.winningTurns([...[0,3,4,5,7,null].map(turn=>({turn,win:true})),{turn:1,win:false}])
assert.deepEqual(turns,{wins:6,n:4,fastest:3,median:4.5,counts:[1,1,1,1]})
assert.equal(ui.winningTurns([]).median,null)
console.log('Winning turns: median, coverage, bins and non-wins passed')
const tables=ui.tableGroups(ui.deckSample([match(['A','B','B'],0,10),match(['B','A','B'],1,11),match(['B','A','A'],0,12),match(['B','A',''],0,13)],''))
assert.equal(tables.length,2)
assert.equal(tables[0].n,2)
assert.equal(tables[0].rate,0.5)
console.log('Lineups: order, duplicates and partial tables passed')
const headToHead=ui.rivalSummary(cases)
assert.equal(headToHead.length,3)
for(const x of headToHead)assert.equal(x.you+x.them+x.other+x.draws,x.n)
assert.equal(headToHead[0].draws,1)
assert.equal(headToHead.reduce((n,x)=>n+x.them,0),1)
assert.ok(ui.labResults().includes('Player comparison'))
console.log('Player comparisons separate shared wins, draws and third-party wins')
assert.deepEqual(ui.seasonBounds('2024-Q4'),{since:Date.UTC(2024,9,1),until:Date.UTC(2025,0,1)})
assert.equal(ui.seasonBounds('2024-Q5'),null)
const demo=ui.compileCommunity(ui.demoCommunity())
assert.equal(demo.player.find(x=>x.id==='demo').wins,matches.filter(g=>g.some(x=>x.id==='demo'&&x.w===x.pos&&new Date(x.t).getFullYear()===new Date().getFullYear())).length)
ui.selectQuarter('2024-Q1')
const tied={total:10,wins:4,points:28,draws:0}
assert.match(ui.seasonCard({player:[{...tied,name:'A'},{...tied,name:'B'}]}),/1\. B/)
assert.match(ui.seasonCard({player:[]}),/No games/)
console.log('Quarter boundaries, rotating seats, tied ranks and empty seasons passed')
assert.deepEqual(ui.personalRecords([]),{streak:0,low:null,best:null})
const r=ui.personalRecords([false,true,true,false,true,false,true,false,false,true,true].map((win,i)=>({win,m:i===4?4:null})))
assert.deepEqual(r,{streak:2,low:4,best:{wins:6,first:2,last:11}})
console.log('Personal records: streak, hand size and sliding window passed')
assert.equal(ui.blockSpread([],4),null)
assert.deepEqual(ui.blockSpread([true,true,false,false,true].map(win=>({win})),2),{n:2,sd:0.5,low:0,high:1})
assert.equal(ui.blockSpread([true,false,true,false].map(win=>({win})),2).sd,0)
console.log('Consistency: partial blocks, insufficient data and known spread passed')
const goals=ui.deckGoals([0,1,2,3,3].map((pos,i)=>({pos,turn:i+3,win:true,table:['A','B','C']})))
assert.deepEqual(goals.map(x=>x[1]),[4,1,1])
assert.deepEqual(ui.deckGoals([]).map(x=>x[1]),[0,0,0])
console.log('Deck challenges: unique seats, repeated lineups, speed and empty state passed')
const links=ui.reviewLinks(['https://moxfield.com/decks/trial1','https://www.moxfield.com/decks/trial1?x=2','moxfield.com/decks/trial2','missing'].join('\n'),[{code:'trial2'}])
assert.deepEqual(links.map(x=>x.status),['Ready','Duplicate','Already saved','Invalid link'])
assert.equal(ui.reviewLinks('invalid\n'.repeat(25),[]).length,20)
ui.go(3)
assert.match(pick('main').innerHTML,/Check Moxfield links/)
ui.go(2)
console.log('Moxfield link checks, duplicates and input limit passed')
const versions=ui.versionRows('manual_demo0')
assert.deepEqual(versions.map(x=>x.n),[8,8])
assert.equal(versions[0].title,'Revision')
assert.deepEqual(ui.versionRows('not-a-deck'),[])
console.log('Version history: exact list scope and chronological order passed')
const roster=Array.from({length:8},(_,i)=>'Player '+i).join('\n')
const sim=ui.makeEvent('Test',roster,3)
assert.equal(sim.names.length,8)
assert.throws(()=>ui.makeEvent('Test','A\na\nB\nC',3))
assert.throws(()=>ui.makeEvent('Test','A\nB\nC',1))
ui.eventScreen()
assert.match(pick('main').innerHTML,/Register players/)
console.log('Simulated registration, names, duplicates and pod sizes passed')
assert.equal(ui.recordRound(sim,[NaN,-1]),false)
assert.equal(ui.recordRound(sim,[7,-1]),false)
assert.match(ui.eventBody(sim),/Round 1/)
for(let i=0;i<3;i++){
 const pods=ui.pairTables(sim)
 assert.equal(new Set(pods.flatMap(x=>x.pod)).size,8)
 assert.equal(pods.length,2)
 assert.equal(ui.recordRound(sim,[pods[0].pod[0],-1]),true)
}
assert.equal(ui.recordRound(sim,[-1,-1]),false)
assert.match(ui.eventBody(sim),/All rounds complete/)
console.log('Pairings, full rounds, invalid winners and draws passed')
ui.eventScreen()
assert.equal(pick('main').innerHTML.split('<textarea')[1].split('</textarea>')[0].split('\n').length,8)
assert.equal(ui.simRank(sim).reduce((s,x)=>s+x.points,0),33)
assert.equal(ui.simRank(ui.makeEvent('A',roster,1))[0].id,0)
assert.match(ui.eventBody(sim),/Standings/)
console.log('Standings: scores, deterministic ties and prefilled roster passed')
assert.equal(ui.recordFinal(ui.makeEvent('A',roster,1),0),false)
assert.equal(ui.recordFinal(sim,ui.simRank(sim)[4].id),false)
assert.equal(ui.recordFinal(sim,-1),true)
assert.equal(sim.replays,1)
assert.ok(ui.recordFinal(sim,ui.simRank(sim)[0].id))
assert.equal(ui.recordFinal(sim,-1),false)
assert.match(ui.eventBody(sim),/Champion/)
console.log('Final: qualification, replay, champion and result lock passed')
assert.match(html,/section.crossSeats,section.deckLab,section.simFinal\{display:block/)
assert.match(ui.labResults(),/class="matrixScroll" tabindex="0"/)
console.log('Responsive panel rules and keyboard access passed')
const listeners={}
new Function('self','location','caches','fetch',fs.readFileSync('public/sw.js','utf8'))(
 {addEventListener:(name,fn)=>listeners[name]=fn},{origin:'https://test.invalid'},
 {open:async()=>({match:async path=>path})},async()=>{throw Error('offline')})
async function cached(path,options){
 let value
 listeners.fetch({request:new Request(new URL(path,'https://test.invalid'),options),respondWith:v=>value=v})
 return value
}
for(const path of ['/quick','/quick?repeat=1','/quick?stats=1','/quick?join=1'])assert.equal(await cached(path),'/app')
for(const path of ['/api','/quick?code=x','/app?code=x','https://other.invalid/app'])assert.equal(await cached(path),undefined)
assert.equal(await cached('/app',{headers:{authorization:'example'}}),undefined)
assert.equal(await cached('/app',{method:'POST'}),undefined)
console.log('Offline shell: shortcut fallback, callbacks, external URLs and private requests passed')
assert.match(html,/id="podInstall"/)
assert.match(ui.installHelp(),/Add to Home Screen/)
assert.match(ui.installHelp(),/href="\/atalhos"/)
console.log('PWA install control and fallback guide passed')
assert.equal(ui.alertKey(),'pod-sync-alert-demo')
await ui.sendSyncAlert()
assert.match(html,/Sync alerts/)
assert.doesNotMatch(html,/requestPermission\(\).*start\(\)/)
console.log('Sync alerts: per-profile preference and default-off path passed')
const practice=ui.makeEvent('Sim',roster,3)
const first=ui.pairTables(practice)[0].pod[0]
ui.recordRound(practice,[first,-1])
const scores=ui.simulationRatings(practice)
assert.ok(Math.abs(scores[first]-1516)<1e-8)
assert.ok(Math.abs(scores.reduce((x,y)=>x+y,0)-12000)<1e-8)
assert.deepEqual(scores.slice(4),[1500,1500,1500,1500])
const rankingBefore=ui.simRank(sim)
ui.simulationRatings(sim)
assert.deepEqual(ui.simRank(sim),rankingBefore)
console.log('Experimental Elo: draws, conserved points and separation from qualification passed')
const panes=pick('#profilePanels')
const switches=['overview','seats','decks'].map(tab=>({dataset:{tab},setAttribute(name,value){this[name]=value}}))
panes.dataset={}
panes.querySelectorAll=()=>switches
for(const button of switches){
 ui.chooseProfilePanel(button.dataset.tab)
 assert.equal(panes.dataset.view,button.dataset.tab)
 assert.equal(switches.filter(b=>b['aria-pressed']==='true').length,1)
 assert.equal(button['aria-pressed'],'true')
 assert.ok(ui.profileSwitch().includes('aria-controls="panel-'+button.dataset.tab+'" aria-pressed="true"'))
}
ui.chooseProfilePanel('other')
assert.equal(panes.dataset.view,'decks')
for(const columns of [2,3,4,5]){
 const cells=Array.from({length:columns+1},(_,cellIndex)=>({cellIndex,dataset:{},textContent:'Column '+cellIndex}))
 const table={tHead:{rows:[{cells}]},tBodies:[{rows:[{cells}]}],style:{setProperty(k,v){this[k]=v}}}
 ui.labelProfileTables({querySelectorAll:()=>[table]})
 assert.equal(table.style['--seatColumns'],String(columns))
 assert.equal(cells[columns].dataset.caption,'Column '+columns)
}
console.log('Mobile profile: section state, labels and variable table widths passed')
const wrapSimulation=event=>JSON.parse(JSON.stringify({format:'pod-sim-v1',event}))
for(const event of [practice,sim,ui.makeEvent('Empty',roster,1)]){
 const restored=ui.restoreSimulation(wrapSimulation(event))
 assert.deepEqual(restored,event)
 assert.deepEqual(ui.simRank(restored),ui.simRank(event))
}
for(const change of [
 x=>x.format='unknown',x=>x.event.history[0][0].pod.reverse(),
 x=>x.event.history[0][0].winner=99,x=>x.event.champion=-1,
 x=>x.event.replays=-5,x=>x.event.names[0]='A\nB'
]){
 const invalid=wrapSimulation(sim)
 change(invalid)
 assert.throws(()=>ui.restoreSimulation(invalid))
}
console.log('Tournament backups: 3 round trips and 6 invalid inputs passed')
const practiceRow=ui.practiceTable(matches[0],-1,{turn:4},100,'fixture')
assert.equal(practiceRow.length,4)
assert.ok(practiceRow.every((x,i)=>x.pos===i&&x.w===-1))
assert.throws(()=>ui.practiceTable(matches[0],4,{},100,'bad'))
assert.throws(()=>ui.practiceTable(matches[0],2,{turn:-1},100,'bad'))
const originalRead=store.getItem
store.getItem=k=>k==='pod-preview-games-v1'?JSON.stringify([practiceRow]):null
assert.deepEqual(ui.practiceGames(),[practiceRow])
store.getItem=originalRead
assert.equal(ui.practiceGames().length,0)
console.log('Practice games: storage round trip, draws, seat order and invalid outcomes passed')
const practiceStorage=new Map()
store.getItem=k=>practiceStorage.get(k)??null
store.setItem=(k,v)=>practiceStorage.set(k,v)
ui.selectWinner(0)
ui.save()
assert.equal(ui.getGames().length,49)
assert.match(pick('main').innerHTML,/Practice game saved/)
await ui.start()
assert.equal(ui.getGames().length,49)
assert.equal(ui.getGames()[0][0].w,0)
assert.equal(ui.getGames()[0][0].id,'demo')
assert.equal(ui.practiceGames().length,1)
assert.ok(![...practiceStorage.keys()].some(k=>k.endsWith('-outbox')))
console.log('Practice game save, history and reload passed without sync queue')
