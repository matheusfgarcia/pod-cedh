import fs from 'node:fs'
import assert from 'node:assert/strict'
const html=fs.readFileSync('public/home.html','utf8')
assert.ok(html.includes('const sandboxPreview=true'))
const elements={},pick=s=>elements[s]??={querySelector:pick,close(){},showModal(){}}
const store={getItem:()=>null,setItem(){},removeItem(){}}
const js=html.split('<script>')[1].split('</script>')[0]
const ui=new Function('document','location','localStorage','sessionStorage','fetch',js.split('start().catch')[0]+';return {start,go,seatMatrix,getGames:()=>games}')({querySelector:pick},{pathname:'/',hash:'',search:''},store,store,async url=>{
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
