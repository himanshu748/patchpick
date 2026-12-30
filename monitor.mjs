import {createStep,createWorkflow} from '@mastra/core/workflows';
import {z} from 'zod';
import {parseIssue,references} from './core.mjs';

const snapshot=z.object({title:z.string(),state:z.enum(['open','closed']),assigned:z.boolean(),
  prs:z.array(z.number().int().positive()),partial:z.boolean()});
const input=z.object({key:z.string(),before:snapshot.nullable()});
const pair=z.object({before:snapshot.nullable(),next:snapshot});
const output=z.object({next:snapshot,changes:z.array(z.object({message:z.string(),pr:z.number().optional()}))});

async function github(path){
  const res=await fetch('https://api.github.com/'+path,{redirect:'error',signal:AbortSignal.timeout(9000),
    headers:{Accept:'application/vnd.github+json','User-Agent':'patchpick-issue-tracker'}});
  if(!res.ok)throw Error('GitHub check unavailable');
  return res.json();
}
export function monitor(get=github){
  const look=createStep({id:'verify-public-issue',inputSchema:input,outputSchema:pair,
    execute:async({inputData:{key,before}})=>{
      const [repo,n]=parseIssue(key);
      const item=await get('repos/'+repo+'/issues/'+n);
      if(item.pull_request||item.number!==n||item.html_url?.toLowerCase()!=='https://github.com/'+repo.toLowerCase()+'/issues/'+n||
        typeof item.title!=='string'||!Array.isArray(item.assignees))throw Error('Issue not verified');
      const next={title:item.title.slice(0,280),state:item.state,assigned:!!item.assignees.length,prs:before?.prs??[],partial:true};
      try{
        const query='repo:'+repo+' is:pr is:open in:title,body "'+n+'"';
        const data=await get('search/issues?per_page=100&q='+encodeURIComponent(query));
        if(Array.isArray(data.items)&&!data.incomplete_results&&data.total_count===data.items.length){
          next.prs=[...new Set(data.items.filter(pr=>Number.isSafeInteger(pr.number)&&pr.number>0&&
            pr.html_url?.toLowerCase()==='https://github.com/'+repo.toLowerCase()+'/pull/'+pr.number&&
            references((pr.title||'')+' '+(pr.body||''),repo,n)).map(p=>p.number))].sort((a,b)=>a-b);
          next.partial=false;
        }
      }catch{ /* Keep previous evidence until a complete search succeeds. */ }
      return {before,next};
    }});
  const compare=createStep({id:'detect-changes',inputSchema:pair,outputSchema:output,
    execute:async({inputData:{before,next}})=>{
      const changes=[];
      if(before){
        if(next.state!==before.state)changes.push({message:next.state==='closed'?'Issue closed':'Issue reopened'});
        if(next.assigned!==before.assigned)changes.push({message:next.assigned?'Assignee added':'Now unassigned'});
        if(!next.partial)for(const pr of next.prs)if(!before.prs.includes(pr))
          changes.push({pr,message:'Newly spotted PR reference'});
      }
      return {next,changes};
    }});
  return createWorkflow({id:'patchpick-watch',inputSchema:input,outputSchema:output})
    .then(look).then(compare).commit();
}
