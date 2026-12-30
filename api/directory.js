import {directory} from '../server/directory.mjs';
export default async function listings(req,res){
  if(req.method!=='GET')return res.status(405).end();
  const value=await directory();
  const ok=value.projects.length||value.community.length||value.rewards.length;
  res.setHeader('Cache-Control','public, max-age=900');
  res.setHeader('Vercel-CDN-Cache-Control',ok?'public, s-maxage=21600, stale-while-revalidate=3600':'public, s-maxage=300');
  return res.status(ok?200:503).json(value);
}
