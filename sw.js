const name='pod-shell-40'
const assets=['/app','/logo.png','/sdk.js','/qr.js','/catalog.json','/duelo.webp','/manifest.webmanifest','/atalhos']
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pod-shell-')&&k!==name).map(k=>caches.delete(k))))])))
self.addEventListener('fetch',ev=>{
let u=new URL(ev.request.url)
if(u.origin!==location.origin||ev.request.method!=='GET'||ev.request.headers.has('authorization'))return
const quick=u.pathname==='/quick'
if(!quick&&!assets.includes(u.pathname))return
if(u.search&&(!quick||![...u.searchParams].every(([k,v])=>['stats','repeat','join'].includes(k)&&v==='1')))return
const key=quick?'/app':u.pathname
ev.respondWith(fetch(ev.request).catch(async()=>{
 const hit=await caches.open(name).then(c=>c.match(key))
 return hit||new Response('Offline. Reconnect and open Pod once to refresh this device.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}})
}))
})
