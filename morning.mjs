import {repoPattern,normalize} from './core.mjs';
import {eligible} from './match.mjs';
import {tags} from './contributions.mjs';
import {sourceHints} from './source-signals.mjs';

export function repository(value){
  const key=String(value||'').trim().replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'').toLowerCase();
  if(!repoPattern.test(key)||['.','..'].includes(key.split('/')[1]))return '';
  return key;
}
export function watchList(value){
  return Array.isArray(value)?[...new Set(value.map(repository).filter(Boolean))].slice(0,6):[];
}
export function searchURL(repos){
  const keys=watchList(repos);
  const scope=keys.map(k=>'repo:'+k).join(' ');
  if(!scope||scope.length>180)throw Error('Use a shorter list of repository names.');
  return 'https://api.github.com/search/issues?q='+encodeURIComponent(scope+' is:issue is:open archived:false no:assignee -linked:pr')+'&sort=updated&order=desc&per_page=40';
}
export const fresh=(at,now=Date.now())=>Number.isFinite(at)&&at<=now+60000&&now-at<=26*3600000;
function valid(raw){
  if(!raw||!repository(raw.repo)||!Number.isInteger(raw.comments)||raw.comments<0)return null;
  try{
    const row=normalize(raw.repo,raw);
    if(!eligible(row,'')||raw.prs?.length||row.labels.some(t=>typeof t!=='string'))return null;
    const skills=Array.isArray(raw.skills)?raw.skills.filter(t=>typeof t==='string'):tags(row.title);
    return {...row,skills,change:String(raw.change||''),hints:raw.hints};
  }catch{return null}
}
export function fromSearch(data,repos){
  if(!Array.isArray(data?.items)||data.incomplete_results)throw Error('GitHub returned an incomplete search. Your previous results are still here.');
  const allowed=new Set(watchList(repos)),items=[];
  for(const x of data.items.slice(0,40)){
    if(!x||x.pull_request||x.assignee)continue;
    const repo=String(x.repository_url||'').replace('https://api.github.com/repos/','');
    if(!allowed.has(repo.toLowerCase()))continue;
    const row=valid({...x,repo,hints:sourceHints(x.body)});
    if(!row||x.html_url?.toLowerCase()!==row.source_url.toLowerCase())continue;
    items.push(row);
  }
  return items;
}
export function sources(board,feed,watch,now=Date.now()){
  const pools=[],status=[];
  for(const lang of ['Python','JavaScript','TypeScript','Go']){
    const part=board?.shards?.[lang];
    const ok=fresh(part?.at,now)&&Array.isArray(part.rows);
    if(ok)pools.push({name:lang,rows:part.rows,at:part.at});
    status.push({name:lang,at:part?.at,ok,count:ok?part.rows.length:0});
  }
  const at=Date.parse(feed?.refreshedAt),ok=feed?.status==='ready'&&Array.isArray(feed.issues)&&fresh(at,now);
  if(ok)pools.push({name:'Firecrawl',at,rows:feed.issues.filter(r=>r?.repo==='firecrawl/firecrawl')});
  status.push({name:'Firecrawl',at,ok,count:ok?feed.issues.length:0});
  if(fresh(watch?.at,now)&&Array.isArray(watch.rows)){
    pools.push({name:'Watching',at:watch.at,rows:watch.rows.filter(r=>watch.repos.includes(repository(r?.repo)))});
  }
  const unique=new Map();
  for(const p of pools)for(const raw of p.rows){
    const row=valid(raw);
    if(!row)continue;
    const key=row.key.toLowerCase(),old=unique.get(key);
    const channels=[...new Set([...(old?.channels||[]),p.name])];
    if(old&&old.at>p.at){old.channels=channels;continue}
    unique.set(key,{...row,at:p.at,channels});
  }
  return {status,items:[...unique.values()].sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at)||a.key.localeCompare(b.key))};
}
export function changeFor(row,seen){
  const time=Date.parse(row.updated_at);
  if(!Number.isFinite(seen?.at))return '';
  const before=seen.items?.[row.key.toLowerCase()];
  if(Number.isFinite(before))return time>before?'Updated':'';
  return row.at>seen.at?'First seen':'';
}
export function markRead(rows,now=Date.now()){
  return {at:now,items:Object.fromEntries(rows.map(r=>[r.key.toLowerCase(),Date.parse(r.updated_at)]))};
}
export function prioritize(rows,profile){
  const weights=new Set([...(profile?.skills||[]),...(profile?.langs||[]).slice(0,2).map(l=>l.lang)]);
  const rank=r=>r.channels.some(n=>weights.has(n))*2+r.skills.filter(t=>weights.has(t)).length*3;
  return rows.map(r=>({...r,why:[...r.channels,...r.skills].filter(n=>weights.has(n)).slice(0,3),rank:rank(r)}))
    .sort((a,b)=>b.rank-a.rank||Date.parse(b.updated_at)-Date.parse(a.updated_at));
}
