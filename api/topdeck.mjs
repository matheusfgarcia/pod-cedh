export default async function handler(req,res) {
 if(process.env.VERCEL_ENV==='preview')return res.status(403).json({error:'Test data only'})
 res.setHeader('Cache-Control','no-store')
 if(req.method!=='POST'||!req.headers.authorization?.startsWith('Bearer '))return res.status(401).end()
 const upstream=await fetch(process.env.SUPABASE_URL+'/functions/v1/pod-topdeck',{
  method:'POST',redirect:'error',headers:{authorization:req.headers.authorization,apikey:process.env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},
  body:JSON.stringify(req.body),signal:AbortSignal.timeout(45000)
 })
 res.setHeader('Content-Type','application/json')
 res.status(upstream.status).end(Buffer.from(await upstream.arrayBuffer()))
}
