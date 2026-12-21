const fs=require('fs')
const dict=fs.readFileSync('english.txt','utf8').trim().split('\n').map(l=>l.split('|')).sort((a,b)=>b[0].length-a[0].length)
module.exports=source=>dict.reduce((s,[from,to])=>s.replaceAll(from,to),source)
