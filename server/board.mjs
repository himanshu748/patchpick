import {sourceHints} from '../source-signals.mjs';
import {tags} from '../contributions.mjs';
import {normalize} from '../core.mjs';
import {eligible,fit,stats} from '../match.mjs';
import {queue} from '../requests.mjs';

const common=['Python','JavaScript','TypeScript','Go'];
export const queryFor=lang=>'search/issues?q='+encodeURIComponent('is:issue is:open archived:false no:assignee -linked:pr language:"'+lang+'" label:"good first issue","help wanted"')+'&sort=updated&order=desc&per_page=40';
export function compact(raw){
  if(!raw||raw.pull_request||raw.assignee)return null;
  const repo=String(raw.repository_url||'').replace('https://api.github.com/repos/','');
  try{
    const row=normalize(repo,raw);
    if(raw.html_url!==row.source_url||!eligible(row,'')||!Number.isInteger(row.comments))return null;
    return {...row,hints:sourceHints(raw.body),skills:tags(row.title+' '+String(raw.body||'').slice(0,1000)),html_url:row.source_url,repository_url:raw.repository_url,title:row.title.slice(0,300)};
  }catch{return null}
}
// Fixed, public lookups only. A failed shard keeps its own original timestamp.
export async function buildBoard({send=fetch,now=Date.now(),previous={}}={}){
  const schedule=queue(3),until=AbortSignal.timeout(18000);
  const read=path=>schedule(async()=>{
    const response=await send('https://api.github.com/'+path,{signal:AbortSignal.any([until,AbortSignal.timeout(5200)]),redirect:'error',headers:{'User-Agent':'Patchpick-daily-index'}});
    if(!response.ok)throw Error('Index input unavailable');
    return response.json();
  },until);
  const shards={},health={},top=new Set();
  await Promise.all(common.map(async lang=>{
    const prev=previous.shards?.[lang];
    try{
      const data=await read(queryFor(lang));
      if(data.incomplete_results||!Array.isArray(data.items))throw Error();
      const rows=data.items.slice(0,40).map(compact).filter(Boolean);
      if(!rows.length)throw Error();
      if(prev?.rows){
        const last=new Map(prev.rows.map(row=>[row.key,row]));
        for(const r of rows){
          const before=last.get(r.key);
          r.change=!before?'First seen in sample':r.updated_at!==before.updated_at?'Updated':'';
        }
      }
      shards[lang]={at:now,rows};
      const profile={langs:[{lang,count:1}],prior:[],topics:[]};
      const ranked=rows.map(r=>[r.repo,fit(r,profile,lang,now)?.score||0]).sort((a,b)=>b[1]-a[1]);
      for(const repo of [...new Set(ranked.map(r=>r[0]))].slice(0,2))top.add(repo);
    }catch{if(prev&&now-prev.at<26*3600000)shards[lang]=prev}
  }));
  await Promise.all([...top].map(async repo=>{
    const path='repos/'+repo;
    try{
      const [closed,comments]=await Promise.all([read(path+'/pulls?state=closed&sort=updated&direction=desc&per_page=20'),read(path+'/issues/comments?sort=created&direction=desc&per_page=50')]);
      if(Array.isArray(closed)&&Array.isArray(comments))health[repo]={...stats(closed,comments,{},[]),at:now};
    }catch{ /* live statistics are the fallback */ }
  }));
  const sample={at:now,projects:Object.keys(health).length,rows:Object.values(shards).reduce((n,s)=>n+s.rows.length,0),
    fresh:Object.values(shards).filter(s=>s.at===now).length};
  return {shards,health,history:[sample,...(previous.history||[])].slice(0,7)};
}
export async function refreshBoard(store,{bootstrap=false,now=Date.now(),send}={}){
  const current=await store.read(),day=new Date(now).toISOString().slice(0,10);
  if(current&&(bootstrap||current.value.day>=day))return current.value.board;
  const previous=current?.value.board||{};
  const reservation={day,paused:false,board:previous};
  const tag=await store.write(reservation,current?.etag);
  if(!tag)return previous;
  const board=await buildBoard({send,previous,now});
  if(!await store.write({...reservation,board},tag))throw Error('Index reservation changed');
  return board;
}
