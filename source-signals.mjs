import {visibleText} from './signals.mjs';

export const guideTopics={
  tests:'Test instructions',setup:'Local setup',cla:'Contributor agreement',signoff:'Commit sign-off',
  discuss:'Discuss first',checks:'Formatting checks',offline:'Offline tests',evidence:'Review evidence'
};
const patterns={
  tests:/\b(?:pytest|vitest|jest|test:core|npm test|pnpm test|unit tests?|regression tests?|test suite)\b/i,
  setup:/\b(?:local development|development environment|running locally|run locally|local setup|development setup|install dependencies)\b/i,
  cla:/\b(?:contributor licen[cs]e agreement|sign (?:a |the |our )?CLA)\b/i,
  signoff:/signed-off-by|\bgit commit -s\b|\bdeveloper certificate of origin\b/i,
  discuss:/\b(?:open|file|create) (?:an? )?(?:issue|discussion|proposal) (?:first|before)|discuss .{0,35}before/i,
  checks:/\b(?:prettier|ruff|eslint|rustfmt|pre-commit|formatting checks?)\b/i,
  offline:/\b(?:offline tests?|tests? (?:and queries )?offline)\b/i,
  evidence:/\b(?:screenshots?|evidence|before and after)\b/i
};
export function guideFacts(text){
  const clean=String(text).slice(0,140000).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'').replace(/<!--[\s\S]*?-->/g,'');
  return Object.keys(patterns).filter(k=>patterns[k].test(clean));
}
// Keep only explicitly public destinations, without query strings or fragments.
// Links are displayed for human review, never fetched as instructions.
export function resources(body){
  const refs=[];
  for(const m of visibleText(String(body||'').slice(0,14000)).matchAll(/https:\/\/[^\s<>"'\x60)\]]+/g)){
    let u;
    try{u=new URL(m[0])}catch{continue}
    if(u.username||u.password||u.port||u.protocol!=='https:'||u.pathname.length>200)continue;
    const path=u.pathname.replace(/[.,;:]+$/,'');
    const kind=u.hostname==='docs.firecrawl.dev'?'Docs':
      u.hostname==='github.com'&&/^\/[\w.-]+\/[\w.-]+\/discussions\/\d+$/.test(path)?'Discussion':
      u.hostname==='github.com'&&/^\/[\w.-]+\/[\w.-]+\/blob\/[\w./-]+\/contributing(?:\.md)?$/i.test(path)?'Guide':
      ['algora.io','www.algora.io','opire.dev','app.opire.dev','issuehunt.io'].includes(u.hostname)?'Reward listing':null;
    if(kind&&!refs.some(x=>x.kind===kind))refs.push({kind,url:u.origin+path});
    if(refs.length===4)break;
  }
  return refs;
}
export function sourceHints(body){
  const text=visibleText(body);
  return {links:resources(text),wait:/\bwait (?:to be assigned|for (?:assignment|approval|confirmation))\b/i.test(text),
    proposal:/\b(?:bounty proposal|proposed bounty|pending approval|awaiting maintainer)\b/i.test(text)};
}

export function guideMatches(data,repo,now){
  const list=Array.isArray(data?.guides)?data.guides:[];
  return list.filter(g=>typeof g?.repo==='string'&&g.repo.toLowerCase()===repo.toLowerCase()&&
    Number.isFinite(g.at)&&now-g.at<72*3600000&&g.at<=now+60000&&
    Array.isArray(g.topics)&&g.topics.every(k=>Object.hasOwn(guideTopics,k))&&(
      g.kind==='Contribution guide'&&g.url==='https://github.com/'+g.repo+'/blob/HEAD/CONTRIBUTING.md'||
      g.kind==='Setup docs'&&g.repo==='firecrawl/firecrawl'&&g.url==='https://docs.firecrawl.dev/contributing/guide'
    )).slice(0,2);
}
