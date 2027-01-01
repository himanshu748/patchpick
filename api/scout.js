import {get,put} from '@vercel/blob';
import {scout,valid} from '../server/scout.mjs';

const cache = {
  async read(path) {
    const found = await get(path,{access:'private',useCache:false});
    if (!found) return null;
    if (found.statusCode!==200) throw Error('Cache unavailable');
    return new Response(found.stream).json();
  },
  create(path,value) {
    return put(path,JSON.stringify(value),{access:'private',addRandomSuffix:false,
      allowOverwrite:false,contentType:'application/json'});
  }
};
export default async function handler(req,res) {
  if (req.method!=='GET') return res.status(405).end();
  const {mode,language} = req.query;
  if (!valid(mode,language)) return res.status(400).json({error:'Invalid filter'});
  let data;
  try {
    data = await scout({mode,language,cache,key:process.env.MINDCASE_API_KEY});
  } catch {
    // No second upstream request on conflicts, storage failures or timeouts.
  }
  res.setHeader('Cache-Control',data?'public, max-age=180, s-maxage=900':'no-store');
  return res.status(200).json(data||{source:'GitHub'});
}
