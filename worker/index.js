export default {async fetch(req){
let u=new URL(req.url),code=u.searchParams.get('deck')
const send=(text,type)=>new Response(text,{headers:{'Content-Type':type+';charset=utf-8','Cache-Control':type==='text/html'?'no-store':'public,max-age=86400'}})
if(u.pathname==='/atalhos'||u.pathname==='/atalhos/')return send(pages.shortcuts,'text/html')
if(u.pathname==='/sw.js')return new Response(pages.sw,{headers:{'Content-Type':'text/javascript','Cache-Control':'no-cache'}})
if(u.pathname==='/manifest.webmanifest')return send(JSON.stringify({name:'Pod cEDH',short_name:'Pod',start_url:'/quick',scope:'/',shortcuts:[{name:'New game',url:'/quick'},{name:'Repeat last table',url:'/quick?repeat=1'},{name:'Shared table',url:'/quick?join=1'}],display:'standalone',background_color:'#0d1114',theme_color:'#101416',icons:[{src:'/logo.png',sizes:'any',type:'image/png'}]}),'application/manifest+json')
if(u.pathname==='/duelo.webp')return send(Uint8Array.from(atob(pages.duel),c=>c.charCodeAt(0)),'image/webp')
if(u.pathname==='/topdeck')return send(`<!doctype html><meta name="referrer" content="no-referrer"><title>TopDeck · Pod</title><script>sessionStorage.setItem('tdCallback',location.search);location.replace('/app')</script>`,'text/html')
if(u.pathname==='/logo.png')return send(Uint8Array.from(atob(pages.logo),c=>c.charCodeAt(0)),'image/png')
if(/^\/privacidade\/?$/.test(u.pathname))return send(pages.privacy,'text/html')
if(u.pathname==='/'&&!u.searchParams.has('import')&&!u.searchParams.has('code'))return send(pages.home,'text/html')
if(u.pathname==='/catalog.json')return send(catalog,'application/json')
if(u.pathname==='/qr.js')return send(qr,'text/javascript')
if(u.pathname==='/sdk.js')return send(sdk,'text/javascript')
if(u.pathname!=='/api')return send(html,'text/html')
const out=data=>Response.json(data,{headers:{'Cache-Control':'no-store'}}),clean=x=>String(x||'').slice(0,60)
if(!code||!/^[a-zA-Z0-9_-]{5,80}$/.test(code))return out({manual:true})
const authorization=req.headers.get('authorization')
if(!authorization||!(await fetch((globalThis.process?.env?.SUPABASE_URL||'https://example-project.supabase.co')+'/auth/v1/user',{headers:{authorization,apikey:globalThis.process?.env?.SUPABASE_PUBLISHABLE_KEY||'sb_publishable_REPLACE_ME'}})).ok)return new Response(null,{status:401})
const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000)
let reason='network'
try{
let r=await fetch('https://api2.moxfield.com/v3/decks/all/'+code,{redirect:'manual',headers:{Accept:'application/json','User-Agent':'Pod-cEDH/1.0'},signal:controller.signal})
if(r.ok){
reason='format'
let json=await r.json(),board=json.boards?.commanders??json.commanders
let names=Object.values(board?.cards??board??{}).map(x=>x.card?.name||x.name).filter(Boolean)
if(names.length)return out({title:clean(json.name),commander:names.join(' + ').slice(0,180)})
}
else {reason='http_'+r.status;console.warn('Moxfield HTTP',r.status)}
}catch(err){
if(controller.signal.aborted)reason='timeout'
console.warn('Moxfield request failed',err.name,String(err.message).replaceAll(code,'[deck]').slice(0,160))
}finally{clearTimeout(timer)}
if(typeof verified!=='undefined'&&Object.hasOwn(JSON.parse(verified),code))return out({...JSON.parse(verified)[code],cached:true})
return out({manual:true,reason})
}
}