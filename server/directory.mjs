// Fixed public sources only. Keep references and language metadata, never page content.
import {repoPattern} from '../core.mjs';
export const sources = {
  projects:'https://goodfirstissue.dev/',
  community:'https://hn.algolia.com/api/v1/search_by_date?query=github.com%2Fissues&tags=comment&hitsPerPage=100',
  rewards:'https://raw.githubusercontent.com/krishi-shah/dailybugbounties/main/data/bounties.json'
};
export function extract(kind,text) {
  const result=[], unique = new Set();
  function add(url,lang,thread) {
    const m=/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/([1-9]\d{0,9})\/?$/i.exec(url);
    if(!m || !repoPattern.test(m[1]) || unique.has(url))return;
    unique.add(url);
    result.push({repo:m[1],number:+m[2],lang,thread});
  }
  if(kind==='projects'){
    for(const match of text.matchAll(/href="https:\/\/github\.com\/([\w.-]+\/[\w.-]+)"[^>]{0,200}class="[^"]*group-hover:text-juniper[^"]*"[\s\S]{1,1400}?lang: <\/span>([^<]{1,30})</g)){
      if(repoPattern.test(match[1]))result.push({repo:match[1],lang:match[2].replace('&#39;',"'")});
    }
  }else if(kind==='rewards'){
    for(const r of JSON.parse(text).bounties){
      if(r.kind!=='issue'||r.archived||r.locked||r.state!=='OPEN'||r.claims||r.open_prs||r.assignees?.length||r.amount_usd<=0)continue;
      add(r.url,String(r.language||'').slice(0,30));
    }
  }else if(kind==='community'){
    for(const h of JSON.parse(text).hits){
      if(!/^\d+$/.test(h.objectID))continue;
      for(const match of String(h.comment_text).replaceAll('&#x2F;', '/').matchAll(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+\b/g))add(match[0],null,h.objectID);
    }
  }
  return result.slice(0,450);
}
export async function directory(send=fetch) {
  const entries=await Promise.all(Object.entries(sources).map(async([kind,url])=>{
    try{
      const response=await send(url,{signal:AbortSignal.timeout(7500),redirect:'error'});
      if(!response.ok)throw Error();
      return [kind,extract(kind,await response.text())];
    }catch{return [kind,[]]}
  }));
  return {...Object.fromEntries(entries),checked:new Date().toISOString()};
}
