import {repoPattern} from '../core.mjs';
import {guideFacts} from '../source-signals.mjs';
import {queue} from '../requests.mjs';

const hours=3600000;
const fc='firecrawl/firecrawl';
export function scheduleSources(board){
  const keys=Object.keys(board?.health||{}).filter(repo=>repoPattern.test(repo)&&!['.','..'].includes(repo.split('/')[1]));
  const pool=[...new Set([fc,'cnusrini/excipio','Aditya-galaxy/neuron-lab',...keys.slice(0,8)])];
  return [{repo:fc,url:'https://docs.firecrawl.dev/contributing/guide.md',kind:'Setup docs'},
    ...pool.map(repo=>({repo,kind:'Contribution guide',url:'https://raw.githubusercontent.com/'+repo+'/HEAD/CONTRIBUTING.md'}))];
}
export async function readGuide(source,send,outer){
  const res=await send(source.url,{signal:AbortSignal.any([AbortSignal.timeout(3800),outer]),redirect:'error'});
  if(!res.ok||!res.body)throw Error('No guide');
  const reader=res.body.getReader(),decoder=new TextDecoder();
  let body='';
  try{
    while(body.length<140000){
      const row=await reader.read();
      if(row.done)break;
      body+=decoder.decode(row.value,{stream:true});
    }
  }finally{await reader.cancel()}
  if(body.trim().length<40||/^\s*<(?:!doctype html|html)/i.test(body))throw Error('Invalid guide');
  const topics=guideFacts(body);
  const url=source.kind==='Setup docs'?'https://docs.firecrawl.dev/contributing/guide':'https://github.com/'+source.repo+'/blob/HEAD/CONTRIBUTING.md';
  return {repo:source.repo,kind:source.kind,url,topics};
}
export async function refreshContext({store,board,bootstrap=false,now=Date.now(),send=fetch}){
  const prior=await store.read(),day=new Date(now).toISOString().slice(0,10);
  if(prior&&(bootstrap||prior.value.day>=day))return prior.value.context;
  const prev=prior?.value.context||{guides:[],history:[]};
  const lock={day,paused:false,context:prev};
  const tag=await store.write(lock,prior?.etag);
  if(!tag)return prev;
  const sources=scheduleSources(board),run=queue(4),stop=AbortSignal.timeout(11500);
  const results=await Promise.allSettled(sources.map(s=>run(()=>readGuide(s,send,stop),stop)));
  const guides=[];
  let fresh=0;
  for(const [i,r] of results.entries()){
    const old=prev.guides.find(g=>g.repo===sources[i].repo&&g.kind===sources[i].kind);
    if(r.status==='fulfilled'){
      const changed=old&&old.topics.join(',')!==r.value.topics.join(',');
      guides.push({...r.value,at:now,changed:!!changed});fresh++;
    }else if(old&&now-old.at<72*hours)guides.push({...old,changed:false});
  }
  const report={at:now,attempts:sources.length,fresh,retained:guides.length-fresh};
  const context={guides,history:[report,...prev.history].slice(0,7)};
  if(!await store.write({...lock,context},tag))throw Error('Outdated context');
  return context;
}
