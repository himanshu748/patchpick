import {run,publicFeed} from '../server/feed.mjs';
import {store} from '../server/storage.mjs';

export default async function radar(req,res) {
  if (req.method!=='GET') return res.status(405).end();
  res.setHeader('Cache-Control','public, max-age=60');
  res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=900, stale-while-revalidate=60');
  if (process.env.VERCEL_ENV!=='production' || !process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(503).json(publicFeed(null));
  }
  try {
    let state = await store.read();
    // Only an empty store can bootstrap. All later writes require the cron secret.
    if (!state && process.env.FIRECRAWL_API_KEY) {
      await run({store,key:process.env.FIRECRAWL_API_KEY,bootstrap:true});
      state = await store.read();
    }
    const data = publicFeed(state);
    return res.status(data.status==='unavailable'?503:200).json(data);
  } catch {
    return res.status(503).json(publicFeed(null));
  }
}
