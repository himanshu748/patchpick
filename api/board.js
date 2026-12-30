import {boardStore} from '../server/storage.mjs';
import {refreshBoard} from '../server/board.mjs';
export default async function board(req,res){
  if(req.method!=='GET')return res.status(405).end();
  let value={};
  if(process.env.VERCEL_ENV==='production'&&process.env.BLOB_READ_WRITE_TOKEN){
    try{value=await refreshBoard(boardStore,{bootstrap:true})}catch{}
  }
  const ready=Object.keys(value?.shards||{}).length>0;
  res.setHeader('Cache-Control','public, max-age=120');
  res.setHeader('Vercel-CDN-Cache-Control',ready?'public, s-maxage=1800, stale-while-revalidate=120':'public, s-maxage=120');
  return res.status(200).json(value||{});
}
