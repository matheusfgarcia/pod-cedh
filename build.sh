set -eu
mkdir -p dist/server dist/.openai
cp .openai/hosting.json dist/.openai/
node -e 'let fs=require("fs");fs.writeFileSync("dist/server/index.js",fs.readFileSync("worker/index.js","utf8")+["verified.json","ui.html","catalog.json","sdk.js","qr.js"].map((f,i)=>"\nconst "+["verified","html","catalog","sdk","qr"][i]+"="+JSON.stringify(f==="verified.json"&&!fs.existsSync(f)?"{}":f==="ui.html"?require("./localize.cjs")(fs.readFileSync(f,"utf8")).replace("/*PULSE_JS*/",()=>fs.readFileSync("pulse.js","utf8")+"\n"+fs.readFileSync("live.js","utf8")).replace("/*PULSE_CSS*/",()=>fs.readFileSync("pulse.css","utf8")):fs.readFileSync(f,"utf8"))).join(""))'
node <<'JS'
const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8'),wrap=f=>read('public.html').replace('<!--CONTENT-->',read(f))
fs.appendFileSync('dist/server/index.js','\nconst pages='+JSON.stringify({shortcuts:read('atalhos.html'),sw:read('sw.js'),home:wrap('home.html'),privacy:wrap('privacy.html').replace('Pod cEDH · Commander game journal','Privacy policy · Pod cEDH'),duel:fs.readFileSync('duelo.webp').toString('base64'),logo:fs.readFileSync('logo.png').toString('base64')}))
JS
