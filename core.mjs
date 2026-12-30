import {activeClaims,held} from './signals.mjs';
import {getJSON} from './requests.mjs';
// Shared by the browser, live GitHub checks and Node tests.
export const repoPattern=/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i;
export function normalize(repo,i){
 if(!repoPattern.test(repo)||['.','..'].includes(repo.split('/')[1])||!Number.isSafeInteger(i.number)||i.number<1||typeof i.title!=='string')throw Error('Invalid GitHub issue');
 if(i.labels?.some?.(l=>typeof l!=='string'&&typeof l?.name!=='string'))throw Error('Issue labels incomplete');
 const key=repo+'#'+i.number;
 const assignees=Array.isArray(i.assignees)?i.assignees.length:i.assignees;
 if(!Number.isInteger(assignees)||assignees<0||typeof i.locked!=='boolean'||!Array.isArray(i.labels)||!Number.isFinite(Date.parse(i.updated_at)))throw Error('Issue metadata incomplete');
 return {repo,key,number:i.number,title:i.title,state:i.state,locked:i.locked,assignees,labels:i.labels.map(l=>typeof l==='string'?l:l.name),comments:i.comments,updated_at:i.updated_at,source_url:'https://github.com/'+repo+'/issues/'+i.number};
}
export function unique(pages){
 const map=new Map();
 for(const p of pages)for(const i of p.issues){
  if(i.pull_request||i.is_pull_request||i.state!=='open')continue;
  const row=normalize(p.repo,i),id=row.key.toLowerCase();
  if(!map.has(id)||Date.parse(row.updated_at)>=Date.parse(map.get(id).updated_at))map.set(id,row);
 }
 return [...map.values()];
}
export function classify(i,ev){
 const bounty=/\bbount(?:y|ies)\b|\$\s*\d/i.test([i.title,...i.labels].join(' '));
 const hold=held(i.labels);
 const prs=ev?.prs||[],interest=ev?.interest||[];
 const status=i.state!=='open'?'Closed':i.locked?'Locked':i.assignees?'Assigned':prs.length?'PR overlap':bounty?'Verify funding':interest.length?'Interest':hold?'On hold':!ev||ev.partial?'Incomplete':'Review';
 return {...i,bounty,hold,status,prs,interest,ev};
}
export function references(text,repo,n){
 const lower=text.toLowerCase(),r=repo.toLowerCase().replaceAll('.','\\.');
 return new RegExp('(?:^|[^\\w./-])(?:'+r+')?#'+n+'(?!\\d)|https?://github\\.com/'+r+'/issues/'+n+'(?!\\d)','i').test(lower);
}
export function parseIssue(s){
 const m=s.trim().match(/^(?:https:\/\/github\.com\/)?([a-z0-9-]+\/[a-z0-9_.-]+)(?:\/issues\/|#)([1-9]\d{0,9})\/?(?:[?#].*)?$/i);
 if(!m||!repoPattern.test(m[1])||['.','..'].includes(m[1].split('/')[1]))throw Error('Use owner/repo#123 or a public GitHub issue URL.');
 return [m[1],Number(m[2])];
}
export async function inspect(value,get=async path=>{
 try{return await getJSON('https://api.github.com/'+path)}
 catch(e){if(e.retryAt)throw e;throw Error(e.status?'GitHub returned '+e.status+'. Check the URL or try again later.':'GitHub could not be reached. Try again later.')}
},{includeContext=false}={}){
 const [repo,n]=parseIssue(value),path='repos/'+repo+'/issues/'+n;
 const raw=await get(path);
 if(raw.pull_request||raw.number!==n||raw.html_url?.toLowerCase()!==('https://github.com/'+repo+'/issues/'+n).toLowerCase())throw Error('Enter a current issue link, not a pull request or moved issue.');
 const i=normalize(repo,raw);
 if(!['open','closed'].includes(i.state)||!Number.isSafeInteger(i.comments)||i.comments<0)throw Error('GitHub returned incomplete issue information.');
 const query='repo:'+repo+' is:pr is:open in:title,body "'+n+'"';
 const [p,c]=await Promise.allSettled([get('search/issues?per_page=100&q='+encodeURIComponent(query)),i.comments===0?[]:get(path+'/comments?per_page=100')]);
 const matches=p.value?.items,comments=c.value;
 const validPR=pr=>Number.isSafeInteger(pr?.number)&&pr.number>0&&(typeof pr.title==='string'||typeof pr.body==='string')&&
   (!pr.html_url||typeof pr.html_url==='string'&&pr.html_url.toLowerCase()==='https://github.com/'+repo.toLowerCase()+'/pull/'+pr.number);
 const ev={prs:[],interest:[],partial:!Array.isArray(matches)||!Array.isArray(comments)||!!p.value?.incomplete_results||p.value?.total_count!==matches.length||!matches.every(validPR)||comments.length!==i.comments||comments.some(c=>!Number.isSafeInteger(c?.id)||typeof c.body!=='string'),reviewed:new Date().toISOString().slice(0,10)};
 for(const pr of Array.isArray(matches)?matches:[])if(validPR(pr)&&references((pr.title||'')+' '+(pr.body||''),repo,n))ev.prs.push('https://github.com/'+repo+'/pull/'+pr.number);
 for(const cm of activeClaims([raw,...(Array.isArray(comments)?comments.filter(Boolean):[])]))if(cm===raw)ev.interest.push(i.source_url);else if(Number.isSafeInteger(cm.id))ev.interest.push(i.source_url+'#issuecomment-'+cm.id);
 const result=classify(i,ev);
 // The browser needs context to suggest first steps. Keep saved replays metadata-only.
 if(includeContext && result.status==='Review'){
   result.body=String(raw.body||'');
   result.teamComments=comments.filter(c=>c&&['OWNER','MEMBER','COLLABORATOR'].includes(c.author_association)&&c.user?.type==='User');
 }
 return result;
}
