import app from './dist/server/index.js'
import {mkdir, writeFile} from 'node:fs/promises'
const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key}=process.env
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!/^sb_publishable_[\w-]+$/.test(key)) throw Error('Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY')
await mkdir('public',{recursive:true})
for (const path of ['','app','privacidade','atalhos','topdeck','logo.png','duelo.webp','sw.js','sdk.js','qr.js','catalog.json','manifest.webmanifest']){
 const response=await app.fetch(new Request('https://localhost/'+path))
 if(!response.ok) throw Error(path)
 const html=response.headers.get('content-type').startsWith('text/html')
 const name=html?(path||'index')+'.html':path
 const body=html?(await response.text()).replaceAll('https://example-project.supabase.co',url).replaceAll('sb_publishable_REPLACE_ME',key).replace('ChatGPT Sites hosts','Vercel hosts'):new Uint8Array(await response.arrayBuffer())
 await writeFile('public/'+name,body)
}
