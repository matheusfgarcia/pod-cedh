import app from '../worker/index.js'
export default async function handler(req,res) {
 const url=new URL('/api','https://localhost')
 url.search=new URL(req.url,url).search
 const response=await app.fetch(new Request(url,{headers:{authorization:req.headers.authorization||''}}))
 res.statusCode=response.status
 response.headers.forEach((value,key)=>res.setHeader(key,value))
 res.end(Buffer.from(await response.arrayBuffer()))
}
