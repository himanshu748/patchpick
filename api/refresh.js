import {refreshBoard} from '../server/board.mjs';
import {authorized,run} from '../server/feed.mjs';
import {store,boardStore} from '../server/storage.mjs';

export default async function refresh(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (req.method!=='GET') return res.status(405).end();
  if (!authorized(req.headers.authorization,process.env.CRON_SECRET)) return res.status(401).end();
  if (process.env.VERCEL_ENV!=='production') return res.status(403).end();
  try {
    const [refresh,board] = await Promise.allSettled([run({store,key:process.env.FIRECRAWL_API_KEY}),refreshBoard(boardStore)]);
    if(refresh.status==='rejected')throw refresh.reason;
    const status=refresh.value, languages=Object.keys(board.value?.shards||{}).length;
    return res.status(['paused','disabled'].includes(status)?503:200).json({status,languages});
  } catch {
    return res.status(503).json({status:'last-good-feed-retained'});
  }
}
