import {resources,guideMatches} from './source-signals.mjs';
import {workSample} from './work-sample.mjs';
import {brief,rulesFor} from './contributions.mjs';
import {normalize,repoPattern} from './core.mjs';
import {getJSON} from './requests.mjs';
import {username,profile,fit,eligible,screen,finalScore,languages,stats} from './match.mjs';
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
export const json=getJSON;
const list=data=>Array.isArray(data)?data.filter(item=>item&&typeof item==='object'):[];
const infoCache=new Map();
export async function discover({login='',language='',mode='all',now=Date.now(),progress=()=>{},load=json,signal}={}){
  signal?.throwIfAborted();
  const started=performance.now();
  let githubCalls=0;
  const fetchData=load;
  load=(url,opts)=>{
    if(url.startsWith('https://api.github.com/'))githubCalls++;
    return fetchData(url,opts);
  };
  if(login)login=username(login);
  if(!['all','starter','bounty','firecrawl'].includes(mode))throw Error('Unknown search type.');
  if(language&&!languages.includes(language))throw Error('Choose a language in the list.');
  const focused=mode==='firecrawl';
  if(!login&&!language&&!focused)throw Error('Enter a username or choose a language.');
  const cache=new Map(),notes=new Set(),counts={changed:0,unsubstantiated:0,overlap:0,interest:0,incomplete:0,withdrawn:0,checked:0,screened:0};
  let failed=false, limited=false;
  const request=async path=>{
    signal?.throwIfAborted();
    return load(path,{signal});
  };
  const gh=path=>{
    if(!cache.has(path))cache.set(path,request('https://api.github.com/'+path).catch(e=>{
      signal?.throwIfAborted();
      if(path.startsWith('users/')&&e.status===404)throw Error('GitHub could not find that username. Check the spelling and try again.');
      if(path.startsWith('users/')&&e.retryAt)throw e;
      if(e.status!==404||path.includes('/issues/'))failed=true;
      if(e.retryAt||e.status===429){
        notes.add(e.retryAt?e.message:'GitHub paused requests. Please try again later.');
        if(!path.startsWith('search/'))limited=true;
      }
      else if(e.status!==404)notes.add('Some GitHub requests failed. Partial results only.');
      return null;
    }));
    return cache.get(path);
  };
  const optional=(path,msg)=>request(path).catch(()=>{notes.add(msg);return null});
  progress('Reading public repositories and contributions…');
  const bounded=async (url,ms)=>{
    const timer=AbortSignal.timeout(ms);
    try{return await load(url,{signal:signal?AbortSignal.any([timer,signal]):timer})}catch{return null}
  };
  const [repos,prs,feed,dir,board,context]=await Promise.all([
    login?gh('users/'+login+'/repos?sort=pushed&per_page=60'):[],
    login?gh('search/issues?q='+encodeURIComponent('is:pr author:'+login)+'&sort=created&order=desc&per_page=40'):{items:[]},
    optional('/api/radar','Firecrawl feed unavailable.'),
    focused?null:optional('/api/directory','External directories unavailable.'),
    mode==='all'?bounded('/api/board',6000):null,
    bounded('/api/context',6000)
  ]);
  signal?.throwIfAborted();
  if(!Array.isArray(repos))throw Error('GitHub could not load public repositories. Try again later or browse the saved example.');
  if(feed?.status==='ready'&&(!Array.isArray(feed.issues)||!Number.isFinite(Date.parse(feed.refreshedAt))||Math.abs(now-Date.parse(feed.refreshedAt))>26*3600000)){
    notes.add('Firecrawl data unavailable or expired.');
  }
  if(feed?.status==='stale')notes.add('The Firecrawl sample is out of date and was excluded.');
  if(dir&&(!dir.community?.length||!dir.projects?.length||!dir.rewards?.length))notes.add('Some external sources were unavailable.');
  const person=profile(login,repos,list(prs?.items));
  const sample=await workSample(login,list(prs?.items),async path=>{
    const timeout=AbortSignal.timeout(3500);
    return load('https://api.github.com/'+path,{signal:signal?AbortSignal.any([timeout,signal]):timeout});
  },signal);
  person.files=sample.files;
  if(sample.checked<sample.requested)notes.add('Some merged PR files were unavailable. Using the available public history.');
  if(login&&!person.langs.length&&!language&&!person.prior.length)notes.add('No language or project history found. Showing general starter issues.');
  if(language)person.langs=[{lang:language,count:0}];
  const langs=person.langs.map(x=>x.lang), previous=person.prior.map(x=>lower(x.repo));
  const matches=l=>langs.some(x=>lower(x)===lower(l));
  const projects=list(dir?.projects).filter(x=>typeof x.repo==='string'&&repoPattern.test(x.repo)&&typeof x.lang==='string'&&matches(x.lang));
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
    if(focused&&match)match.score+=/bounty|proposal|reward/i.test(row.title)?-25:10;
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
    if(!Array.isArray(res?.items)){failed=true;notes.add('A GitHub search was unavailable.');return}
    if(res.incomplete_results){failed=true;notes.add('GitHub returned a partial search.')}
    for(const raw of list(res.items)){
      const repo=String(raw.repository_url).split('/repos/').pop();
      const project=known.find(x=>lower(x.repo)===lower(repo));
      add(raw,lang||project?.lang,project?.url?'Project guide':project?'Good First Issue':'GitHub',
        project?.url||(project?'https://goodfirstissue.dev/':''));
    }
  };
  const filter=mode==='bounty'?'label:"💎 Bounty",bounty,"💰 bounty","reward"':mode==='starter'?'label:"good first issue"':friendly;
  let indexed=0;
  if(!focused){
    for(const lang of targets){
      const slice=board?.shards?.[lang];
      if(slice&&Number.isFinite(slice.at)&&now>=slice.at-60000&&now-slice.at<26*3600000&&Array.isArray(slice.rows)&&slice.rows.length){
        indexed++;
        for(const raw of slice.rows)add(raw,lang,'GitHub daily index');
      }else tasks.push(query('language:"'+lang+'" '+filter,lang));
    }
    if(!targets.length)tasks.push(query(filter));
    if(scoped.length)tasks.push(query(scoped.map(r=>'repo:'+r).join(' ')+' '+filter));
    if(prior.length&&!language)tasks.push(query(prior.map(r=>'repo:'+r).join(' ')+' '+(mode==='all'?'':filter)));
    if(mode==='all'&&targets.length)tasks.push(query('language:"'+targets[0]+'" label:bounty,"💎 Bounty","reward"',targets[0]));
  }
  const external=[];
  if(dir){
    const rewards=list(dir.rewards).filter(r=>matches(r.lang)||previous.includes(lower(r.repo)));
    for(const r of rotate(rewards,mode==='bounty'?4:1,now))external.push({...r,source:'Bounty directory',via:'https://github.com/krishi-shah/dailybugbounties/blob/main/data/bounties.json'});
    const threads=list(dir.community).filter(r=>previous.includes(lower(r.repo))||projects.some(p=>lower(p.repo)===lower(r.repo)));
    for(const r of threads.slice(0,1))external.push({...r,lang:projects.find(p=>lower(p.repo)===lower(r.repo))?.lang,source:'Hacker News',via:'https://news.ycombinator.com/item?id='+r.thread});
  }
  const fresh=feed?.status==='ready'&&Array.isArray(feed.issues)&&Math.abs(now-Date.parse(feed.refreshedAt))<=26*3600000;
  if(fresh){
    let fc=list(feed.issues).filter(x=>x.repo==='firecrawl/firecrawl'&&typeof x.title==='string'&&Array.isArray(x.labels)&&x.labels.every(l=>typeof l==='string')&&eligible(x,login)).map(x=>({...x}));
    for(const r of fc){
      const explicit=languages.filter(l=>l.length>1&&lower(r.title).split(/[^a-z0-9#+]+/).includes(lower(l)));
      r.lang=explicit.find(matches)||(!explicit.length&&matches('TypeScript')?'TypeScript':null);
      if(!r.lang&&focused&&!langs.length)r.lang=explicit[0];
    }
    for(const r of fc){
      if(!focused&&!r.lang&&!previous.includes(lower(r.repo)))continue;
      if(!focused&&/bounty proposal|proposal|awaiting maintainer/i.test(r.title)&&mode!=='bounty')continue;
      if(focused&&langs.length&&!r.lang&&!previous.includes(lower(r.repo)))continue;
      const repo='firecrawl/firecrawl';
      add({...r,repository_url:'https://api.github.com/repos/'+repo,html_url:'https://github.com/'+repo+'/issues/'+r.number},r.lang,'Firecrawl Alexandria','daily.html');
    }
  }else if(focused)throw Error('A fresh Firecrawl feed is unavailable. Check the daily feed for the last sample.');
  for(const x of external){
    if(typeof x.repo!=='string'||!repoPattern.test(x.repo)||!Number.isSafeInteger(x.number)||x.number<1)continue;
    const path='repos/'+x.repo;
    tasks.push(Promise.all([gh(path+'/issues/'+x.number),gh(path)]).then(([raw,project])=>{
      if(!project||project.archived||project.disabled||project.fork)return;
      if(raw)add({...raw,repository_url:'https://api.github.com/'+path},typeof x.lang==='string'?x.lang:project.language,x.source,x.via);
    }));
  }
  await Promise.all(tasks);
  signal?.throwIfAborted();
  const ordered=[...pool.values()].sort((a,b)=>b.score-a.score||a.row.key.localeCompare(b.row.key));
  counts.screened=ordered.length;
  const chosen=[],seen=new Set();
  for(const o of ordered){
    const name=lower(o.row.repo);
    if(!focused&&seen.has(name))continue;
    seen.add(name);chosen.push(o);
  }
  const picks=[],exclusions=[];
  function exclude(row,result){
    counts[result.skip]++;
    if(!['interest','overlap'].includes(result.skip))return;
    const valid=/^https:\/\/github\.com\/[a-z0-9-]+\/[a-z0-9_.-]+\/(?:pull|issues)\/[1-9]\d*(?:#issuecomment-\d+)?$/i;
    exclusions.push({key:row.key,reason:result.skip,reference:valid.test(result.reference)?result.reference:row.html_url});
  }
  async function evaluate(o){
    const r=o.row,path='repos/'+r.repo;
    const [timeline,current]=await Promise.all([
      gh(path+'/issues/'+r.number+'/timeline?per_page=100'),
      gh(path+'/issues/'+r.number)
    ]);
    signal?.throwIfAborted();
    counts.checked++;
    // A search result can lag a close, transfer or assignment. Verify the current
    // issue independently before deriving claims and reward evidence.
    if(!current||lower(current.html_url)!==lower(r.html_url)||current.number!==r.number){
      counts.incomplete++;return;
    }
    let live;
    try{live={...current,...normalize(r.repo,current)}}catch{counts.incomplete++;return}
    const starter=live.labels.some(l=>/good first issue|beginner|first.timers.only/i.test(l));
    const match=fit(live,person,o.lang,now);
    if(!eligible(live,login)||!match||mode==='starter'&&!starter){counts.changed++;return}
    if(!Number.isInteger(live.comments)||live.comments<0){counts.incomplete++;return}
    const initial=screen(live,timeline,[]);
    if(initial.skip)return exclude(live,initial);
    const open=await gh(path+'/pulls?state=open&sort=updated&direction=desc&per_page=50');
    const result=screen(live,timeline,open);
    if(result.skip)return exclude(live,result);
    if((mode==='bounty'&&!result.reward)||(mode!=='bounty'&&result.reward?.level==='mention'&&brief(live).proposal)){counts.unsubstantiated++;return}
    const item={repo:r.repo,key:r.key,number:r.number,title:live.title.slice(0,240),updated:live.updated_at,
      proof:match.proof,brief:brief(live),lang:o.lang,source:o.source,via:o.via,starter,reasons:match.reasons,score:match.score,...result};
    const discussion=timeline.filter(c=>c.event==='commented');
    Object.assign(item,rulesFor(live,discussion));
    item.guides=guideMatches(context,r.repo,now);
    item.links=resources([live.body,...discussion.filter(d=>['OWNER','MEMBER','COLLABORATOR'].includes(d.author_association)).map(d=>d.body)].join('\n'));
    const priorStats=fetchData===json&&infoCache.get(path);
    const shared=board?.health?.[r.repo];
    if(Number.isFinite(shared?.at)&&now>=shared.at-60000&&now-shared.at<26*3600000&&
      ['closed','merged','teamThreads','threads'].every(k=>Number.isSafeInteger(shared[k])&&shared[k]>=0)&&
      shared.closed<=20&&shared.merged<=shared.closed&&shared.threads<=50&&shared.teamThreads<=shared.threads){
      item.health={...shared,replyHours:result.health.replyHours};
    }else if(priorStats&&now-priorStats.at<30*60000){
      item.health={...priorStats.health,replyHours:result.health.replyHours};
    }else{
      const [closed,comments]=await Promise.all([
        gh(path+'/pulls?state=closed&sort=updated&direction=desc&per_page=20'),
        gh(path+'/issues/comments?sort=created&direction=desc&per_page=50')
      ]);
      item.health=stats(closed,comments,live,discussion);
      if(!Array.isArray(closed)||!Array.isArray(comments)){failed=true;notes.add('Some project statistics were unavailable.')}
      else if(fetchData===json){
        if(infoCache.size>=40)infoCache.delete(infoCache.keys().next().value);
        infoCache.set(path,{health:item.health,at:now});
      }
    }
    picks.push(item);
  }
  // Limit network fanout. Never use a failed competition check as positive evidence.
  // Avoid filling the entire review budget with the same matching topic.
  const used=new Map(),deferred=[],diverse=[];
  for(const item of chosen){
    const name=item.proof?.name;
    if(name&&used.get(name)>=2)deferred.push(item);
    else{diverse.push(item);if(name)used.set(name,(used.get(name)||0)+1)}
  }
  const queue=[...diverse,...deferred].slice(0,9);
  while(!limited&&queue.length&&picks.length<5){
    progress('Checking pull requests, claims and project activity… '+counts.checked+' of '+Math.min(9,chosen.length));
    await Promise.all(queue.splice(0,Math.min(3,5-picks.length)).map(evaluate));
  }
  signal?.throwIfAborted();
  if(counts.incomplete)notes.add('Some issues were excluded because the evidence was incomplete.');
  if(!picks.length&&failed)throw Error([...notes].join(' ')||'The search could not be completed.');
  picks.sort((a,b)=>finalScore(b)-finalScore(a)||a.key.localeCompare(b.key));
  const scanned={indexed,projects:list(dir?.projects).length,rewards:list(dir?.rewards).length,community:list(dir?.community).length,firecrawl:fresh?feed.issues.length:0};
  return {version:4,metrics:{githubCalls,elapsedMs:Math.round(performance.now()-started)},exclusions:exclusions.sort((a,b)=>a.key.localeCompare(b.key)),checkedCurrent:true,partial:failed,person:{login,mergedChecked:sample.checked,fileCount:sample.files.length,skills:[...new Set(sample.files.flatMap(f=>[f.lang,...f.topics]).filter(Boolean))].slice(0,10),owned:person.owned,prCount:person.prCount,langs:person.langs},mode,counts,scanned,notes:[...notes],picks:picks.slice(0,5),at:new Date(now).toISOString()};
}
