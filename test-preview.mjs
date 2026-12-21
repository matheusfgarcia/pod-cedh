import fs from 'node:fs'
import assert from 'node:assert/strict'
const html=fs.readFileSync('public/home.html','utf8')
assert.ok(html.includes('const sandboxPreview=true'))
const elements={},pick=s=>elements[s]??={querySelector:pick,close(){},showModal(){}}
const store={getItem:()=>null,setItem(){},removeItem(){}}
const js=html.split('<script>')[1].split('</script>')[0]
const ui=new Function('document','location','localStorage','sessionStorage','fetch',js.split('start().catch')[0]+';return {start,go,seatMatrix,deckGoals,blockSpread,personalRecords,seasonBounds,seasonCard,selectQuarter:q=>communityPeriod=q,compileCommunity,demoCommunity,rivalSummary,tableGroups,winningTurns,handReport,deckBlocks,setSize:n=>labSize=n,deckSample,deckOpponents,labResults,pickDeck:i=>labIndex=i,getGames:()=>games}')({querySelector:pick},{pathname:'/',hash:'',search:''},store,store,async url=>{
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
