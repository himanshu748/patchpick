import {repoPattern} from './core.mjs';
import {tags} from './contributions.mjs';

const extensions={py:'Python',ts:'TypeScript',tsx:'TypeScript',js:'JavaScript',jsx:'JavaScript',go:'Go',rs:'Rust',rb:'Ruby',java:'Java',sh:'Shell',swift:'Swift',kt:'Kotlin',php:'PHP',cs:'C#',cpp:'C++',css:'CSS',vue:'Vue'};
const same=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase();
export function candidates(login,prs){
  const result=[],seen=new Set();
  for(const pr of prs){
    const repo=String(pr?.repository_url||'').replace('https://api.github.com/repos/','');
    if(!pr?.pull_request?.merged_at||!Number.isFinite(Date.parse(pr.pull_request.merged_at))||
       !Number.isSafeInteger(pr.number)||pr.number<1||!repoPattern.test(repo)||['.','..'].includes(repo.split('/')[1])||
       same(repo.split('/')[0],login)||!same(pr.user?.login,login)||seen.has(repo.toLowerCase())||
       !same(pr.html_url,'https://github.com/'+repo+'/pull/'+pr.number))continue;
    seen.add(repo.toLowerCase());
    result.push({repo,number:pr.number});
    if(result.length===3)break;
  }
  return result;
}
// Only a file name, technical categories and PR identity leave this function.
// Restrict imported packages to code lines actually added by the contributor.
export function readFiles(pr,files){
  const results=[];
  if(!Array.isArray(files))return results;
  for(const file of files.slice(0,30)){
    const name=file?.filename;
    if(typeof name!=='string'||name.length>180||/[\x00-\x1f]/.test(name)||!['added','modified','renamed'].includes(file.status)||
      !Number.isSafeInteger(file.additions)||file.additions<=0||/(?:^|\/)(?:dist|vendor|build|node_modules|generated)\/|\.min\.|\.lock$|lock\.json$/.test(name))continue;
    const lang=extensions[name.split('.').pop().toLowerCase()];
    const names=new Set();
    if(typeof lang==='string'){
      if(/(?:^|[./_-])(?:spec|tests?|testcases)(?:[./_-]|$)/i.test(name))names.add('testing');
      const lines=String(file.patch||'').slice(0,20000).split('\n');
      for(const line of lines)if(/^\+\s*(?:import |from |(?:const|let|var) .{1,100}require\(|use )/.test(line)){
        for(const t of tags(line.slice(1,280).replaceAll('_',' ')))names.add(t);
      }
    }else if(/^\.github\/workflows\/.*\.ya?ml$|^\.gitlab-ci\.yml$/.test(name))names.add('CI');
    else if(/\.mdx?$/.test(name))names.add('documentation');
    else if(/(^|\/)Dockerfile\b/.test(name))names.add('Docker');
    if(names.size||typeof lang==='string')results.push({...pr,file:name,lang:typeof lang==='string'?lang:null,topics:[...names]});
  }
  return results;
}
export async function workSample(login,prs,load,signal){
  const sample=candidates(login,prs);
  const data=await Promise.all(sample.map(async pr=>{
    try{
      const files=await load('repos/'+pr.repo+'/pulls/'+pr.number+'/files?per_page=30');
      return Array.isArray(files)?readFiles(pr,files):null;
    }catch{signal?.throwIfAborted();return null}
  }));
  signal?.throwIfAborted();
  return {files:data.flat().filter(Boolean),checked:data.filter(Boolean).length,requested:sample.length};
}
export function fileMatch(row,person,lang){
  const terms=tags([row.title,...row.labels].join(' '));
  const hits=[];
  for(const f of person.files||[]){
    const topic=f.topics.find(t=>terms.includes(t)&&!(t==='testing'&&/setup guide|installation guide|getting started guide/i.test(row.title)));
    const language=lang&&f.lang&&same(f.lang,lang);
    if(!topic&&!language)continue;
    const strength=topic?(topic==='documentation'?8:25)+(language?5:0):6;
    hits.push({repo:f.repo,number:f.number,merged:true,file:f.file,name:topic||lang,strength,topic:!!topic});
  }
  return hits.sort((a,b)=>b.strength-a.strength)[0];
}
