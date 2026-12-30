import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspect} from '../core.mjs';
import {candidates,readFiles,workSample,fileMatch} from '../work-sample.mjs';
import {refreshContext,scheduleSources} from './context.mjs';
import {sourceHints,resources,guideMatches} from '../source-signals.mjs';
import {sources,changeFor,prioritize,markRead,repository,watchList,searchURL,fromSearch} from '../morning.mjs';
const at=Date.parse('2026-12-30T03:00:00Z'),hour=3600000;
const raw={title:'Extend the CLI',number:8,comments:0,assignees:[],labels:[],locked:false,state:'open',updated_at:new Date(at).toISOString(),
  repo:'co/tool',repository_url:'https://api.github.com/repos/co/tool',html_url:'https://github.com/co/tool/issues/8'};
const pr={number:12,repo:'co/tool',repository_url:raw.repository_url,html_url:'https://github.com/co/tool/pull/12',user:{login:'me'},pull_request:{merged_at:raw.updated_at}};
const file={filename:'src/run.py',status:'modified',additions:1,patch:'-import django\n+from fastapi import Request\n+  # unrelated MCP'};
test('only merged public PRs by this person outside their own projects qualify',()=>{
  assert.equal(candidates('me',[pr,pr]).length,1);
  for(const x of [{number:3},{user:{login:'other'}},{html_url:'https://example.com'},{pull_request:{merged_at:null}}])
    assert.deepEqual(candidates('me',[{...pr,...x}]),[]);
  assert.deepEqual(candidates('co',[{...pr,user:{login:'co'}}]),[]);
});
test('imports are additive evidence and never persisted as snippets',()=>{
  const result=readFiles({repo:'co/tool',number:12},[file,{...file,status:'removed'},{...file,filename:'vendor/tool.py'}]);
  assert.equal(result.length,1);assert.equal(result[0].lang,'Python');
  assert.deepEqual(result[0].topics,['FastAPI']);
  assert.equal(JSON.stringify(result).includes('Request'),false);
  assert.equal(fileMatch({...raw,title:'FastAPI example'},{files:result},'Python').name,'FastAPI');
});
test('repository file lookup supports degradation and cancellation',async()=>{
  const fail=async()=>{throw Error('unavailable')};
  assert.deepEqual(await workSample('me',[pr],fail),{files:[],checked:0,requested:1});
  await assert.rejects(workSample('me',[pr],fail,AbortSignal.abort()),{name:'AbortError'});
});
test('single issue check includes an author claim and honors a later release',async()=>{
  const load=comments=>async path=>path.includes('search/')?{items:[]}:path.includes('/comments')?comments:{...raw,body:'I would like to fix this.',user:pr.user,comments:comments.length};
  const result=await inspect('co/tool#8',load([]));
  assert.deepEqual(result.interest,[raw.html_url]);
  assert.equal((await inspect('co/tool#8',load([{id:22,user:pr.user,body:'/unclaim'}]))).interest.length,0);
});
test('watchlist accepts GitHub repository names and rejects URLs with extra components',()=>{
  assert.equal(repository('https://github.com/Co/tool/'),'co/tool');
  for(const name of ['co/..','co/.','co/repo#issue','https://invalid.test/repo','co/tool/issues/1'])assert.equal(repository(name),'');
  assert.deepEqual(watchList(['CO/tool','co/tool','bad']),['co/tool']);
  assert.equal(watchList(Array.from({length:15},(_,i)=>'co/tool'+i)).length,6);
  assert.throws(()=>searchURL([]));
  assert.match(decodeURIComponent(searchURL(['co/tool'])),/repo:co\/tool is:issue is:open/);
});
test('a watched result must match both repository and issue identity',()=>{
  const rows=fromSearch({items:[raw,{...raw,html_url:raw.html_url+'2'},{...raw,assignee:{}},{...raw,pull_request:{}}]},['co/tool']);
  assert.equal(rows.length,1);
  assert.equal(fromSearch({items:[raw]},['other/tool']).length,0);
  assert.throws(()=>fromSearch({items:[raw],incomplete_results:true},['co/tool']));
});
test('daily sources honor freshness, deduplicate and drop known competing work',()=>{
  const data={shards:{Python:{at,rows:[raw,{...raw,number:7,assignees:[{}]}]},Go:{at:at-27*hour,rows:[{...raw,number:6}]}}};
  const feed={status:'ready',refreshedAt:raw.updated_at,issues:[{...raw,repo:'firecrawl/firecrawl',prs:[24]}]};
  const result=sources(data,feed,{at,rows:[raw],repos:['co/tool']},at);
  assert.equal(result.items.length,1);
  assert.deepEqual(result.items[0].channels,['Python','Watching']);
  assert.equal(sources(data,feed,null,at+27*hour).items.length,0);
});
test('change labels distinguish later snapshots from new issues',()=>{
  const row={...raw,key:'co/tool#8',at};
  const prior=markRead([row],at);
  assert.equal(changeFor(row,null),'');
  assert.equal(changeFor({...row,at:at+hour},prior),'');
  assert.equal(changeFor({...row,updated_at:new Date(at+hour).toISOString()},prior),'Updated');
  assert.equal(changeFor({...row,key:'co/tool#9',at:at+hour},prior),'First seen');
});
test('local skills reorder same-language items',()=>{
  const items=['CLI','Django'].map(skill=>({...raw,channels:['Python'],skills:[skill]}));
  assert.deepEqual(prioritize(items,{skills:['Django']})[0].why,['Django']);
});
test('source hints include only approved destinations and omit URL parameters',()=>{
  const body='Wait for approval. https://github.com/org/p/discussions/54?foo=bar https://docs.firecrawl.dev/x#y https://algora.io/test https://example.org/x https://docs.firecrawl.dev.example.org/ph';
  assert.equal(sourceHints(body).wait,true);
  assert.deepEqual(resources(body).map(x=>x.kind),['Discussion','Docs','Reward listing']);
  assert.doesNotMatch(JSON.stringify(sourceHints(body)),/foo=bar|#y|example.org/);
  assert.deepEqual(resources('> https://docs.firecrawl.dev/test'),[]);
});
function memory(){
  let state,n=0;
  return {async read(){return state},async write(value,expected){
    if(state?.etag!==expected)return null;
    state={etag:String(++n),value};return state.etag;
  }};
}
const body='## Local setup\nPlease sign the CLA. Include regression tests. Keep sensitive local data private.';
test('only fixed guide hosts and validated project names are fetched',()=>{
  const list=scheduleSources({health:{'co/tool':{},'co/..':{},'other.site/invalid':{}}});
  assert.equal(list.length,5);
  assert.ok(list.every(s=>['raw.githubusercontent.com','docs.firecrawl.dev'].includes(new URL(s.url).hostname)));
});
test('many cold starts share one batch and never publish guide bodies',async()=>{
  const store=memory();let calls=0;
  const send=async()=>{calls++;return new Response(body)};
  await Promise.all(Array.from({length:60},()=>refreshContext({store,bootstrap:true,now:at,send})));
  assert.equal(calls,4);
  const result=await refreshContext({store,now:at,send});
  assert.equal(calls,4);
  assert.equal(result.history[0].fresh,4);
  assert.equal(guideMatches(result,'firecrawl/firecrawl',at).length,2);
  assert.deepEqual(result.guides[0].topics,['tests','setup','cla']);
  assert.doesNotMatch(JSON.stringify(result),/sensitive local data/);
});
test('guide failures retain dates, expire and roll off the history',async()=>{
  const store=memory();
  await refreshContext({store,now:at,send:async()=>new Response(body)});
  const send=async()=>new Response('missing',{status:404});
  const later=await refreshContext({store,now:at+hour*24,send});
  assert.equal(later.guides[0].at,at);assert.equal(later.history[0].retained,4);
  assert.equal(guideMatches(later,'firecrawl/firecrawl',at+hour*72).length,0);
  let current;
  for(let i=2;i<=8;i++)current=await refreshContext({store,now:at+hour*24*i,send});
  assert.equal(current.guides.length,0);assert.equal(current.history.length,7);
});
