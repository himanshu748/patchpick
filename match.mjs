import {fileMatch} from './work-sample.mjs';
import {historyOf,evidence} from './contributions.mjs';
import {visibleText,activeClaims,held} from './signals.mjs';
import {repoPattern,references} from './core.mjs';

const day=86400000;
const lower=s=>String(s||'').toLowerCase();
const team=c=>['OWNER','MEMBER','COLLABORATOR'].includes(c.author_association)&&c.user?.type==='User';
const human=c=>c?.user?.type==='User'&&!/\[bot\]$/.test(c.user.login);
const amount=/(?:\$\s*[1-9][\d,.]*|\b[1-9][\d,.]*\s*(?:usd|usdc|eur)\b)/i;
const denied=/\b(?:cancelled|canceled|expired|rescinded|withdrawn|unfunded|not funded|no longer available|already paid|bounty paid|paid out|not approved|revoked)\b|\/(?:cancel|remove)\s*bounty/i;
const labels=/\b(good first issue|beginner|first.timers.only|help wanted|easy|starter)\b/i;
const botOffer=c=>c.user?.type==='Bot'&&/^(?:algora-pbc|algora|opire|issuehunt)\[bot\]$/i.test(c.user.login);
const tech=['Python','JavaScript','TypeScript','Rust','Go','Java','C++','C#','Ruby','PHP','Swift','Kotlin','C','Dart','Scala','Shell','HTML','CSS','Lua','Elixir','R','Haskell','Vue','Jupyter Notebook'];
export const languages=tech;
export function username(raw){
  const value=raw.trim().replace(/^@/,'');
  if(!/^(?!.*--)[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(value))throw Error('Enter a GitHub username, for example octocat.');
  return value;
}
function repoOf(row){
  const name=String(row.repository_url||'').replace('https://api.github.com/repos/','');
  return repoPattern.test(name)?name:'';
}
function safeLanguage(s){return typeof s==='string'&&/^[\w.+# -]{1,32}$/.test(s)}
export function profile(login,repos,prs) {
  const counts=new Map(),past=new Map(),topics=new Map();
  const owned=repos.filter(r=>r&&!r.fork&&!r.archived&&(!r.owner||lower(r.owner.login)===lower(login)));
  for(const r of owned){
    if(safeLanguage(r.language))counts.set(r.language,1+(counts.get(r.language)||0));
    for(const t of Array.isArray(r.topics)?r.topics:[])if(/^[a-z0-9-]{3,24}$/.test(t))topics.set(t,1+(topics.get(t)||0));
  }
  for(const p of prs){
    if(!p)continue;
    const repo=lower(repoOf(p));
    if(!repo||repo.startsWith(lower(login)+'/')||!p.pull_request)continue;
    const prev=past.get(repo)||{repo:repoOf(p),count:0,merged:0};
    prev.count++; if(p.pull_request.merged_at)prev.merged++;
    past.set(repo,prev);
  }
  const sorted=m=>[...m].sort((a,b)=>b[1]-a[1]);
  return {login,history:historyOf(login,owned,prs),owned:owned.length,prCount:prs.length,langs:sorted(counts).slice(0,4).map(([lang,count])=>({lang,count})),
    prior:[...past.values()].sort((a,b)=>b.merged-a.merged||b.count-a.count),topics:sorted(topics).slice(0,12).map(([word])=>word)};
}

// Check who made the offer, preserving an exact evidence link. No inference about escrow.
export function funding(row,comments){
  const all=[row,...comments];
  const link=c=>c===row?row.html_url:row.html_url+'#issuecomment-'+c.id;
  let proof=null,mention=null;
  for(const c of all){
    const text=visibleText(c.body);
    const title=c===row?[row.title,...row.labels.map(l=>l.name||l)].join(' '):'';
    const words=title+' '+text;
    const trusted=team(c)||botOffer(c);
    if(trusted&&denied.test(words)&&(/bounty|reward/i.test(words)||proof)){
      proof={level:'withdrawn',url:link(c),label:'Withdrawal or payout reported'};continue;
    }
    if(!/\bbount(?:y|ies)\b|algora\.io|opire\.dev|issuehunt\.io/i.test(words)&&!(/\breward\b/i.test(words)&&amount.test(words)))continue;
    mention??=link(c);
    if(!trusted||/proposal|unconfirmed|requesting|pending approval|awaiting|not approved|unverified|example|hypothetical|not (?:a )?bounty|no bounty|do not pay|would (?:pay|offer)/i.test(words))continue;
    const line=text.split('\n').find(s=>amount.test(s)&&!s.includes('?')&&(/^\s*\/bounty\s+/i.test(s)||botOffer(c)&&/\bbounty\b/i.test(s)||/\b(?:we (?:will pay|offer)|bounty (?:is )?(?:approved|funded|confirmed)|approved bounty)\b/i.test(s)));
    if(line&&proof?.level!=='withdrawn')proof={level:botOffer(c)?'platform':'maintainer',url:link(c),label:botOffer(c)?'Platform bot listing':'Project team offer',amount:line.match(amount)[0].slice(0,24)};
  }
  return proof||(mention?{level:'mention',label:'Unverified bounty mention',url:mention}:null);
}

export function stats(closed,comments,issue,discussion) {
  const decided=(Array.isArray(closed)?closed:[]).filter(p=>human(p)&&!team(p)&&p.state==='closed'&&'merged_at' in p)||[];
  const merges=decided.filter(p=>p.merged_at).length;
  const threads=new Set(),active=new Set();
  for(const c of Array.isArray(comments)?comments:[]){
    if(!human(c)||!c.issue_url)continue;
    threads.add(c.issue_url);
    if(team(c))active.add(c.issue_url);
  }
  const first=discussion.find(c=>team(c)&&c.user.login!==issue.user?.login);
  const ms=Date.parse(first?.created_at)-Date.parse(issue.created_at);
  return {closed:decided.length,merged:merges,threads:threads.size,teamThreads:active.size,replyHours:Number.isFinite(ms)&&ms>=0?Math.ceil(ms/36e5):null};
}

export function screen(row,timeline,open,closed,comments) {
  if(!Array.isArray(timeline)||!Array.isArray(open))return {skip:'incomplete'};
  const cross=timeline.find(e=>e?.source?.issue?.pull_request&&e.source.issue.state!=='closed')?.source.issue;
  if(cross)return {skip:'overlap',reference:cross.html_url};
  if(timeline.some(e=>!e||typeof e.event!=='string')||open.some(p=>!p||typeof p.title!=='string'&&typeof p.body!=='string'))return {skip:'incomplete'};
  const events=timeline.filter(c=>c.event==='commented');
  if(timeline.length>=100||events.length<row.comments)return {skip:'incomplete'};
  for(const [bad,good] of [['closed','reopened'],['locked','unlocked'],['assigned','unassigned']]){
    if(timeline.filter(e=>[bad,good].includes(e.event)).at(-1)?.event===bad)return {skip:'incomplete'};
  }
  const related=open.find(pr=>references((pr.title||'')+' '+(pr.body||''),row.repo,row.number));
  if(related)return {skip:'overlap',reference:related.html_url};
  const claim=activeClaims([row,...events])[0];
  if(claim)return {skip:'interest',reference:claim===row?row.html_url:row.html_url+'#issuecomment-'+claim.id};
  const reward=funding(row,events);
  if(reward?.level==='withdrawn')return {skip:'withdrawn'};
  return {reward,health:stats(closed,comments,row,events),prsChecked:open.length,discussion:events.length};
}
export function fit(row,profile,lang,now){
  const prior=profile.prior.find(p=>lower(p.repo)===lower(row.repo));
  const language=profile.langs.find(l=>lower(l.lang)===lower(lang));
  const text=lower([row.title,...row.labels].join(' '));
  const topic=profile.topics.find(t=>text.split(/[^a-z0-9-]/).includes(t)&&t!==lower(lang));
  const reasons=[];
  let score=0;
  if(prior){score+=32+(prior.merged?8:0);reasons.push('You opened '+prior.count+' recent '+(prior.count===1?'PR':'PRs')+' here'+(prior.merged?' ('+prior.merged+' merged)':'')+'.')}
  const term=evidence(row,profile),file=fileMatch(row,profile,lang);
  const proof=file&&((file.topic&&(file.name!=='documentation'||term?.name==='documentation'))||!term)?file:term;
  if(proof?.file){
    score+=proof.strength;
    reasons.unshift('Your merged PR '+proof.repo+'#'+proof.number+' changed '+proof.file+' ('+proof.name+').');
  }else if(proof){
    score+=proof.name==='documentation'?9:proof.merged?28:proof.number?21:14;
    reasons.unshift('This issue shares a topic with '+(proof.number?(proof.merged?'your merged PR ':'your PR ')+proof.repo+'#'+proof.number:'your project '+proof.repo)+' ('+proof.name+').');
  }
  if(language){
    score+=Math.max(9,25-5*profile.langs.indexOf(language));
    reasons.push(language.count?language.lang+' is the primary language of '+language.count+' of your sampled repositories.':'Matches your '+language.lang+' preference.');
  }
  if(topic&&lower(topic)!==lower(proof?.name)){score+=8;reasons.push('Your projects also use the “'+topic+'” topic.')}
  if(!reasons.length&&profile.langs.length)return null;
  if(/\b(?:translation|translate|locali[sz]ation|native speakers? only)\b|readme\.[a-z]{2}(?:-[a-z]{2})?\.md|(?:bengali|spanish|french|urdu|chinese|indonesian|vietnamese|bahasa|hindi|japanese|korean|portuguese|arabic)\b.{0,38}\b(?:readme|docs?|guide)/i.test(text))return null;
  if(!prior&&!topic&&/\b(?:real (?:board|hardware|device)|hardware required|physical device|on.device test|native speakers? only)\b/.test(text))return null;
  if(/\b(?:tests?|pytest|unit tests?|test coverage)\b/.test(text))reasons.push('The task focuses on automated tests.');
  else if(/\b(?:documentation|docs|readme)\b/.test(text))reasons.push('The task focuses on documentation.');
  if(now-Date.parse(row.updated_at)>180*day)return null;
  if(labels.test(row.labels.join(' '))){score+=10;reasons.push('The project invites outside contributions on this issue.')}
  if(!reasons.length&&!profile.langs.length)reasons.push('Open issue in the current project sample.');
  if(!reasons.length)return null;
  const age=Math.max(0,(now-Date.parse(row.updated_at))/day);
  score+=Math.max(0,10-Math.floor(age/5))+Math.max(0,8-row.comments*2);
  return {score,reasons,proof};
}
export function finalScore(item){
  const h=item.health;
  return item.score - (h.closed===0?12:h.closed<4?6:0) + (h.closed>=5?10*(h.merged+2)/(h.closed+4):0)+(h.threads>=3?6*h.teamThreads/h.threads:0)+
    (h.replyHours!==null&&h.replyHours<=72?4:0)+(item.reward?.amount?6:item.reward?-7:0);
}
export function eligible(row,login){
  return row.state==='open'&&!row.locked&&!row.assignee&&row.assignees===0&&!row.pull_request&&!row.is_pull_request&&
    !held(row.labels)&&!row.prs?.length&&row.comments<40&&
    !/^(?:.*\/)?(?:bounty-plaza|rustchain-bounties)$/i.test(row.repo)&&
    !/\[bounty \$0\]|\b(?:ctf|pentest|vulnerability|exploit|bug bounty program)\b/i.test(row.title)&&
    (!login||(!lower(row.repo).startsWith(lower(login)+'/')&&lower(row.user?.login)!==lower(login)));
}
