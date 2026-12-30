import {contextStore,boardStore} from '../server/storage.mjs';
import {refreshContext} from '../server/context.mjs';
export default async function context(req,res){
  if(req.method!=='GET')return res.status(405).end();
  let data;
  if(process.env.VERCEL_ENV==='production'&&process.env.BLOB_READ_WRITE_TOKEN){
    try{
      const record=await contextStore.read();
      data=record?record.value.context:await refreshContext({store:contextStore,bootstrap:true,board:(await boardStore.read())?.value.board});
    }catch{}
  }
  res.setHeader('Cache-Control','public, max-age=120');
  res.setHeader('Vercel-CDN-Cache-Control',data?.history?.length?'public, s-maxage=1800, stale-while-revalidate=90':'public, s-maxage=90');
  return res.status(data?200:503).json(data||{guides:[],history:[]});
}
