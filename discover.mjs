import {normalize,repoPattern} from './core.mjs';
import {username,profile,fit,eligible,screen,finalScore,languages} from './match.mjs';
export const dayKey=(now=Date.now())=>new Date(now).toISOString().slice(0,10);
const lower=x=>String(x||'').toLowerCase();
const base='is:issue is:open archived:false no:assignee -linked:pr';
const friendly='label:"good first issue","help wanted"';
const search=q=>'search/issues?q='+encodeURIComponent(q)+'&sort=updated&order=desc&per_page=40';
const guide=[
  {repo:'python/cpython',lang:'Python',url:'https://www.python.org/dev/core-mentorship/'},
  {repo:'vuejs/core',lang:'TypeScript',url:'https://vuejs.org/about/community-guide.html'},
  {repo:'nodejs/node',lang:'JavaScript',url:'https://nodejs.org/en/get-involved/contribute'}
];
function rotate(pool,n,now){
  if(!pool.length)return [];
  const offset=Math.floor(now/86400000)*n%pool.length;
  return [...pool.slice(offset),...pool.slice(0,offset)].slice(0,n);
}
export async function json(url) {
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Object.assign(Error('Request failed'),{status:r.status});
  return r.json();
}
export async function discover({login='',language='',mode='all',now=Date.now(),progress=()=>{},load=json}={}){
  if(login)login=username(login);
  if(!['all','starter','bounty'].includes(mode))throw Error('Unknown search type.');
  if(language&&!languages.includes(language))throw Error('Choose a language in the list.');
  if(!login&&!language)throw Error('Enter a username or choose a language.');
  const cache=new Map(),notes=new Set(),counts={overlap:0,interest:0,incomplete:0,withdrawn:0,checked:0,screened:0};
  const gh=path=>{
    if(!cache.has(path))cache.set(path,load('https://api.github.com/'+path).catch(e=>{
      if(path.startsWith('users/')&&e.status===404)throw Error('GitHub could not find that username. Check the spelling and try again.');
      if(e.status===403||e.status===429)notes.add('GitHub limited requests. Some results may be missing.');
      else if(e.status!==404)notes.add('Some GitHub requests failed. Partial results only.');
      return null;
    }));
    return cache.get(path);
  };
  const optional=(path,msg)=>load(path).catch(()=>{notes.add(msg);return null});
  progress('Reading public repositories and contributions…');
  const [repos,prs,feed,dir]=await Promise.all([
    login?gh('users/'+login+'/repos?sort=pushed&per_page=60'):[],
    login?gh('search/issues?q='+encodeURIComponent('is:pr author:'+login)+'&sort=created&order=desc&per_page=40'):{items:[]},
    optional('/api/radar','Firecrawl feed unavailable.'),
    optional('/api/directory','External directories unavailable.')
  ]);
  if(!Array.isArray(repos))throw Error('GitHub could not load public repositories. Try again later or browse the saved example.');
  if(feed?.status==='stale')notes.add('The Firecrawl sample is out of date and was excluded.');
  if(dir&&(!dir.community?.length||!dir.projects?.length||!dir.rewards?.length))notes.add('Some external sources were unavailable.');
  const person=profile(login,repos,prs?.items||[]);
  if(language)person.langs=[{lang:language,count:0}];
  const langs=person.langs.map(x=>x.lang), previous=person.prior.map(x=>lower(x.repo));
  const matches=l=>langs.some(x=>lower(x)===lower(l));
  const projects=(dir?.projects||[]).filter(x=>repoPattern.test(x.repo)&&matches(x.lang));
  const known=[...guide.filter(x=>matches(x.lang)),...rotate(projects,6,now)];
  const prior=person.prior.slice(0,4).map(x=>x.repo);
  while(prior.join(' ').length>145)prior.pop();
  const scoped=[...new Set(known.map(x=>x.repo))].slice(0,8);
  while(scoped.join(' ').length>138)scoped.pop();
  const targets=langs.slice(0,2);
  const pool=new Map();
  function add(raw,lang,source,via=''){
    if(!raw?.html_url||raw.pull_request||raw.state!=='open'||raw.assignee)return;
    const repo=String(raw.repository_url||'').replace('https://api.github.com/repos/','');
    if(!repoPattern.test(repo)||lower(raw.html_url)!==lower('https://github.com/'+repo+'/issues/'+raw.number))return;
    let row;
    try{row={...raw,...normalize(repo,raw)}}catch{return}
    if(!eligible(row,login)||!Number.isInteger(row.comments)||(language&&lower(lang)!==lower(language)))return;
    const match=fit(row,person,lang,now);
    if(!match)return;
    const id=lower(row.key);
    if(source==='Good First Issue'||source==='Project guide')match.score+=12;
    if(source==='Firecrawl Alexandria')match.score+=6;
    const old=pool.get(id);
    if(old&&old.score>=match.score){
      if(via&&!old.via){old.via=via;old.source=source}
      return;
    }
    const bounty=/bounty|reward|algora\.io|opire\.dev/i.test(row.title+' '+row.labels.join(' ')+' '+row.body)||source==='Bounty directory';
    const starter=row.labels.some(l=>/good first issue|beginner|first.timers.only/i.test(l));
    if(mode==='starter'&&!starter)return;
    if(mode==='bounty'&&!bounty)return;
    pool.set(id,{row,lang,source,via,bounty,starter,...match});
  }
  progress('Searching across projects for open, unassigned issues…');
  const tasks=[];
  const query=async (q,lang)=>{
    const res=await gh(search(base+' '+q));
    if(res?.incomplete_results)notes.add('GitHub returned a partial search.');
    for(const raw of res?.items||[]){
      const repo=String(raw.repository_url).split('/repos/').pop();
      const project=known.find(x=>lower(x.repo)===lower(repo));
      add(raw,lang||project?.lang,project?.url?'Project guide':project?'Good First Issue':'GitHub',
        project?.url||(project?'https://goodfirstissue.dev/':''));
    }
  };
  const filter=mode==='bounty'?'label:"💎 Bounty",bounty,"💰 bounty","reward"':mode==='starter'?'label:"good first issue"':friendly;
  for(const lang of targets)tasks.push(query('language:"'+lang+'" '+filter,lang));
  if(!targets.length)tasks.push(query(filter));
  if(scoped.length)tasks.push(query(scoped.map(r=>'repo:'+r).join(' ')+' '+filter));
  if(prior.length&&!language)tasks.push(query(prior.map(r=>'repo:'+r).join(' ')+' '+(mode==='all'?'':filter)));
  if(mode==='all'&&targets.length)tasks.push(query('language:"'+targets[0]+'" label:bounty,"💎 Bounty","reward"',targets[0]));
  const external=[];
  if(dir){
    const rewards=(dir.rewards||[]).filter(r=>matches(r.lang)||previous.includes(lower(r.repo)));
    for(const r of rotate(rewards,mode==='bounty'?4:1,now))external.push({...r,source:'Bounty directory',via:'https://github.com/krishi-shah/dailybugbounties/blob/main/data/bounties.json'});
    const threads=(dir.community||[]).filter(r=>previous.includes(lower(r.repo))||projects.some(p=>lower(p.repo)===lower(r.repo)));
    for(const r of threads.slice(0,1))external.push({...r,lang:projects.find(p=>lower(p.repo)===lower(r.repo))?.lang,source:'Hacker News',via:'https://news.ycombinator.com/item?id='+r.thread});
  }
  if(feed?.status==='ready'){
    let fc=feed.issues.filter(x=>x.repo==='firecrawl/firecrawl'&&eligible(x,login));
    for(const r of fc){
      const explicit=languages.filter(l=>l.length>1&&lower(r.title).split(/[^a-z0-9#+]+/).includes(lower(l)));
      r.lang=explicit.find(matches)||(!explicit.length&&matches('TypeScript')?'TypeScript':null);
    }
    fc=fc.filter(x=>x.lang||previous.includes(lower(x.repo)));
    for(const r of fc.slice(0,2))external.push({...r,source:'Firecrawl Alexandria',via:'daily.html'});
  }
  for(const x of external){
    if(!repoPattern.test(x.repo)||!Number.isSafeInteger(x.number))continue;
    const path='repos/'+x.repo;
    tasks.push(Promise.all([gh(path+'/issues/'+x.number),gh(path)]).then(([raw,project])=>{
      if(!project||project.archived||project.disabled||project.fork)return;
      if(raw)add({...raw,repository_url:'https://api.github.com/'+path},x.lang||project.language,x.source,x.via);
    }));
  }
  await Promise.all(tasks);
  const ordered=[...pool.values()].sort((a,b)=>b.score-a.score||a.row.key.localeCompare(b.row.key));
  counts.screened=ordered.length;
  const chosen=[],seen=new Set();
  for(const o of ordered){
    const name=lower(o.row.repo);
    if(seen.has(name))continue;
    seen.add(name);chosen.push(o);
  }
  const picks=[];
  async function evaluate(o){
    const r=o.row,path='repos/'+r.repo;
    const [timeline,open,closed,comments]=await Promise.all([
      gh(path+'/issues/'+r.number+'/timeline?per_page=100'),
      gh(path+'/pulls?state=open&sort=updated&direction=desc&per_page=50'),
      gh(path+'/pulls?state=closed&sort=updated&direction=desc&per_page=20'),
      gh(path+'/issues/comments?sort=created&direction=desc&per_page=50')
    ]);
    counts.checked++;
    const result=screen(r,timeline,open,closed,comments);
    if(result.skip){counts[result.skip]++;return}
    if(!closed||!comments)notes.add('Some project statistics were unavailable.');
    if(mode==='bounty'&&!result.reward){counts.incomplete++;return}
    const item={repo:r.repo,key:r.key,number:r.number,title:r.title.slice(0,240),updated:r.updated_at,
      lang:o.lang,source:o.source,via:o.via,starter:o.starter,reasons:o.reasons,score:o.score,...result};
    picks.push(item);
  }
  // Limit network fanout. Never use a failed competition check as positive evidence.
  const queue=chosen.slice(0,9);
  while(queue.length&&picks.length<7){
    progress('Checking pull requests, claims and project activity… '+counts.checked+' of '+Math.min(9,chosen.length));
    await Promise.all(queue.splice(0,Math.min(3,Math.max(1,7-picks.length))).map(evaluate));
  }
  picks.sort((a,b)=>finalScore(b)-finalScore(a)||a.key.localeCompare(b.key));
  const scanned={projects:dir?.projects?.length||0,rewards:dir?.rewards?.length||0,community:dir?.community?.length||0,firecrawl:feed?.status==='ready'?feed.issues.length:0};
  return {person:{login,owned:person.owned,prCount:person.prCount,langs:person.langs},mode,counts,scanned,notes:[...notes],picks:picks.slice(0,5),at:new Date(now).toISOString()};
}
