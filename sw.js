const name='pod-shell-38'
const assets=['/app','/logo.png','/sdk.js','/qr.js','/catalog.json','/duelo.webp']
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pod-shell-')&&k!==name).map(k=>caches.delete(k))))])))
self.addEventListener('fetch',ev=>{
let u=new URL(ev.request.url)
if(u.origin!==location.origin||ev.request.method!=='GET'||u.search||ev.request.headers.has('authorization'))return
if(!assets.includes(u.pathname)&&u.pathname!=='/quick')return
let key=u.pathname==='/quick'?'/app':u.pathname
ev.respondWith(fetch(ev.request).catch(()=>caches.open(name).then(c=>c.match(key))))
})
