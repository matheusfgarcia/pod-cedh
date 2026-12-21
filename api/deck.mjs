import app from '../worker/index.js'
export default async function handler(req,res) {
 if(process.env.VERCEL_ENV==='preview')return res.status(403).json({error:'Test data only'})
 const url=new URL('/api','https://localhost')
 url.search=new URL(req.url,url).search
 const response=await app.fetch(new Request(url,{headers:{authorization:req.headers.authorization||''}}))
 res.statusCode=response.status
 response.headers.forEach((value,key)=>res.setHeader(key,value))
 res.end(Buffer.from(await response.arrayBuffer()))
}
