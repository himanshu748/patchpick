import {refreshBoard} from '../server/board.mjs';
import {authorized,run} from '../server/feed.mjs';
import {refreshContext} from '../server/context.mjs';
import {store,boardStore,contextStore} from '../server/storage.mjs';

export default async function refresh(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (req.method!=='GET') return res.status(405).end();
  if (!authorized(req.headers.authorization,process.env.CRON_SECRET)) return res.status(401).end();
  if (process.env.VERCEL_ENV!=='production') return res.status(403).end();
  try {
    const indexing=refreshBoard(boardStore);
    const [refresh,board,context]=await Promise.allSettled([
      run({store,key:process.env.FIRECRAWL_API_KEY}),indexing,
      indexing.then(value=>refreshContext({store:contextStore,board:value}))
    ]);
    const status=refresh.status==='fulfilled'?refresh.value:'failed';
    const languages=Object.keys(board.value?.shards||{}).length;
    const guides=context.value?.history?.[0]?.fresh||0;
    const degraded=!languages||!guides||!['updated','cached','busy'].includes(status);
    const report={status,languages,guides,degraded};
    console.info('Patchpick daily refresh',report);
    return res.status(degraded?503:200).json(report);
  } catch {
    return res.status(503).json({status:'last-good-feed-retained'});
  }
}
