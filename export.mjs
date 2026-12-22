import app from './dist/server/index.js'
import {mkdir, writeFile} from 'node:fs/promises'
const preview=process.env.VERCEL_ENV==='preview'
const url=preview?'https://offline.supabase.co':process.env.SUPABASE_URL
const key=preview?'sb_publishable_offline':process.env.SUPABASE_PUBLISHABLE_KEY
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!/^sb_publishable_[\w-]+$/.test(key)) throw Error('Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY')
const analytics=`<script>
if(!location.search && !location.hash){
 window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)}
 window.va('beforeSend',function(event){
  const u=new URL(event.url,location.origin)
  const path=['/','/app','/privacidade','/atalhos'].includes(u.pathname)?u.pathname:u.pathname.startsWith('/players/')?'/players/profile':'/app'
  return {...event,url:location.origin+path}
 })
 const tracker=document.createElement('script')
 tracker.src='/_vercel/insights/script.js'
 document.head.appendChild(tracker)
}
</script>`
await mkdir('public',{recursive:true})
for (const path of ['','app','privacidade','atalhos','topdeck','logo.png','duelo.webp','sw.js','sdk.js','qr.js','catalog.json','manifest.webmanifest']){
 const response=await app.fetch(new Request('https://localhost/'+path))
 if(!response.ok) throw Error(path)
 const html=response.headers.get('content-type').startsWith('text/html')
 const name=html?(path||'home')+'.html':path
 const body=html?(await response.text()).replaceAll('https://example-project.supabase.co',url).replaceAll('sb_publishable_REPLACE_ME',key).replace('ChatGPT Sites hosts','Vercel hosts'):new Uint8Array(await response.arrayBuffer())
 const output=preview&&path==='app'?body.replace('const sandboxPreview=false','const sandboxPreview=true').replace('<header>', '<div class="previewNote">TEST · Synthetic games · No production access</div><header>'):body
 if(preview&&path==='app'&&!output.includes('const sandboxPreview=true'))throw Error('Missing test mode')
 const track=process.env.VERCEL_ENV==='production'&&html&&path!=='topdeck'
 await writeFile('public/'+name,track?output+analytics:output)
 if(preview&&path==='app')await writeFile('public/home.html',output)
}
