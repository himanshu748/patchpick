import {sharedDirectory} from '../server/shared.mjs';
import {directory} from '../server/directory.mjs';
const read=sharedDirectory(directory);
export default async function listings(req,res){
  if(req.method!=='GET')return res.status(405).end();
  const value=await read();
  const ok=value.projects.length||value.community.length||value.rewards.length;
  const stale=Date.now()-Date.parse(value.checked)>900000;
  res.setHeader('Cache-Control',ok&&!stale?'public, max-age=900':'public, max-age=60');
  res.setHeader('Vercel-CDN-Cache-Control',ok&&!stale?'public, s-maxage=21600, stale-while-revalidate=3600':'public, s-maxage=300');
  return res.status(ok?200:503).json(value);
}
