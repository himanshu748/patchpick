import {parseIssue,references} from '../core.mjs';
import {getJSON} from '../requests.mjs';

const hour=3600000;
export function needsCheck(row,now=Date.now()){
  if(!row?.snapshot||row.failed||row.snapshot.partial||!Number.isFinite(row.checked))return true;
  return now-row.checked>(row.snapshot.state==='closed'?25:4)*hour;
}

// Only reads can be retried. A lost mutation response may still mean a committed write.
export function transport(send=fetch,pause=ms=>new Promise(done=>setTimeout(done,ms))){
  return async (url,options={})=>{
    const query=new URL(url).pathname==='/api/query';
    for(let attempt=0;;attempt++){
      const timeout=AbortSignal.timeout(query?6500:18000);
      const signal=options.signal?AbortSignal.any([timeout,options.signal]):timeout;
      try{
        const response=await send(url,{...options,signal});
        if(!query||attempt||![502,503,504].includes(response.status)||response.headers.has('retry-after'))return response;
        await response.body?.cancel();
      }catch(error){
        if(!query||attempt||options.signal?.aborted||!(error instanceof TypeError||error.name==='TimeoutError'))throw error;
      }
      await pause(400);
      options.signal?.throwIfAborted();
    }
  };
}

// A browser verification never creates an alert, writes to Convex or changes a stage.
export async function verifyNow(row,get=path=>getJSON('https://api.github.com/'+path)){
  const [repo,n]=parseIssue(row.key);
  const issue=await get('repos/'+repo+'/issues/'+n);
  const origin='https://github.com/'+repo.toLowerCase();
  if(issue?.number!==n||issue.pull_request||issue.html_url?.toLowerCase()!==origin+'/issues/'+n||
    !Array.isArray(issue.assignees)||!['open','closed'].includes(issue.state)||typeof issue.title!=='string')
    throw Error('Issue unavailable');
  const checked=Date.now();
  const snapshot={title:issue.title.slice(0,280),assigned:issue.assignees.length>0,state:issue.state,
    partial:true,prs:row.snapshot?.prs??[]};
  const query='repo:'+repo+' is:pr is:open in:title,body "'+n+'"';
  try{
    const data=await get('search/issues?per_page=100&q='+encodeURIComponent(query));
    if(Array.isArray(data.items)&&data.incomplete_results===false&&data.total_count===data.items.length&&
       data.items.every(pr=>Number.isSafeInteger(pr?.number)&&pr.number>0&&pr.html_url?.toLowerCase()===origin+'/pull/'+pr.number&&
        typeof pr.title==='string'&&(pr.body===null||typeof pr.body==='string'))){
      snapshot.prs=[...new Set(data.items.filter(pr=>references(pr.title+' '+(pr.body||''),repo,n)).map(pr=>pr.number))];
      snapshot.partial=false;
    }
  }catch{ /* The issue itself is still verified. Keep earlier PR evidence marked incomplete. */ }
  return {key:row.key,checked,failed:false,snapshot,direct:true};
}

export function latest(row,local){
  return local?.key===row.key&&local.checked>(row.checked??0)?local:row;
}
