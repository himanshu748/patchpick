import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildBoard,refreshBoard,compact} from './board.mjs';
import {profile,fit,stats,screen} from '../match.mjs';
import {brief,rulesFor,pathsFrom} from '../contributions.mjs';
import {card,copyText,comparison} from '../pick-card.mjs';
import {discover} from '../discover.mjs';
import {parseKey} from '../shortlist.mjs';

const date='2026-12-30T01:00:00.000Z',now=Date.parse(date);
const raw={title:'Improve CLI output',number:42,updated_at:date,comments:0,assignees:[],locked:false,state:'open',labels:['good first issue'],html_url:'https://github.com/ref/project/issues/42',repository_url:'https://api.github.com/repos/ref/project',user:{type:'User',login:'person'},body:'DO NOT PERSIST'};
const issue=compact(raw);
const url='https://api.github.com/';
const response=async path=>path.includes('search/')?Response.json({items:[raw]}):Response.json([]);
const pr=(number,title,merged_at=null)=>({number,title,html_url:'https://github.com/abc/app/pull/'+number,repository_url:url+'repos/abc/app',pull_request:{merged_at}});
test('shared index stores compact public metadata without personal fields or bodies',async()=>{
  const board=await buildBoard({send:response,now});
  assert.equal(Object.keys(board.shards).length,4);
  assert.equal(board.shards.Python.rows[0].key,'ref/project#42');
  assert.doesNotMatch(JSON.stringify(board),/DO NOT PERSIST|person|login/);
  for(const x of [{assignee:{}},{pull_request:{}},{title:null},{html_url:'https://other.com'}])assert.equal(compact({...raw,...x}),null);
});
test('a failed shard keeps the old timestamp and expires after 26 hours',async()=>{
  const previous=await buildBoard({send:response,now});
  const send=async()=>Response.json({incomplete_results:true,items:[raw]});
  assert.equal((await buildBoard({previous,send,now:now+1e4})).shards.Go.at,now);
  assert.deepEqual((await buildBoard({previous,send,now:now+27*3600000})).shards,{});
});
test('concurrent index bootstraps reserve a single refresh',async()=>{
  let record,n=0,queries=0;
  const store={async read(){return record},async write(value,etag){
    if(record?.etag!==etag)return null;
    record={value,etag:String(++n)};return record.etag;
  }};
  const send=async path=>{if(path.includes('search/'))queries++;return response(path)};
  await Promise.all(Array.from({length:40},()=>refreshBoard(store,{now,send,bootstrap:true})));
  await refreshBoard(store,{now,send});
  assert.equal(queries,4);
  assert.equal(n,2);
});
test('historical evidence prefers a merged PR and requires a valid URL',()=>{
  const p=profile('author',[],[pr(1,'add CLI support'),pr(2,'CLI syntax',date),{...pr(3,'CLI',date),html_url:'https://evil.invalid'}]);
  assert.equal(fit(issue,p,'Python',now).proof.number,2);
  assert.equal(fit(issue,p,'Python',now).proof.merged,true);
});
test('specialized project topics outrank generic docs',()=>{
  const p=profile('author',[{language:'Python',full_name:'author/myproject',topics:['mcp']}],[pr(1,'docs',date)]);
  assert.equal(fit({...issue,title:'Docs for MCP'},p,'Python',now).proof.name,'MCP');
  assert.equal(fit({...issue,title:'Spanish (es) contributing guide'},p,'Python',now),null);
});
test('a statement by the issue author can flag active work and later be released',()=>{
  const row={...raw,repo:issue.repo,body:"I'd like to fix both pages."};
  assert.equal(screen(row,[],[]).skip,'interest');
  assert.equal(screen(row,[{event:'commented',body:'/unclaim',user:row.user}],[]).skip,undefined);
  assert.equal(screen({...row,body:'> I will fix this'},[],[]).skip,undefined);
});
test('guide and discussion checks distinguish project team from unaffiliated posters',()=>{
  const msg={body:'Please comment before you begin.',user:raw.user,id:63};
  assert.equal(rulesFor(issue,[msg]).rules.length,0);
  assert.equal(rulesFor(issue,[{...msg,author_association:'OWNER'}]).rules[0].comment,63);
  assert.ok(rulesFor({...issue,body:'Wait to be assigned.'}).rules.length);
  assert.match(rulesFor({...issue,repo:'cnusrini/excipio'}).note.url,/blob\/dev/);
});
test('path hints preserve workflow paths and omit remote URLs and duplicates',()=>{
  assert.deepEqual(pathsFrom('See .github/workflows/go.yml and src/entry.ts and src/entry.ts'),['.github/workflows/go.yml','src/entry.ts']);
  assert.deepEqual(pathsFrom('https://invalid.test/test.py'),[]);
  assert.equal(brief({...issue,title:'Test the setup guide'}).kind,'Setup guide');
});
test('team pull requests stay out of the outside merge denominator',()=>{
  const p={state:'closed',user:raw.user,merged_at:date};
  assert.equal(stats([p,{...p,author_association:'OWNER'},{...p,author_association:'MEMBER'}],[],issue,[]).closed,1);
});
test('comparison escapes text, avoids tiny percentages and copies no raw bodies',()=>{
  const o={...issue,health:{closed:1,merged:1,threads:0,teamThreads:0,replyHours:null},title:'<img> CLI',reasons:[],brief:brief({...raw,repo:issue.repo}),proof:{repo:'https://evil.invalid'}};
  assert.doesNotMatch(card(o,1)+comparison([o],0),/100%|<img>|evil.invalid/);
  assert.match(card(o,1),/Small sample/);
  assert.doesNotMatch(copyText(o),/DO NOT PERSIST/);
});
const repo='firecrawl/firecrawl';
const feed={status:'ready',refreshedAt:date,issues:[{...issue,repo,key:repo+'#42',prs:[]}]};
function mockFC(changes={}){
  return async path=>{
    if(path==='/api/radar')return feed;
    if(path.endsWith('issues/42'))return {...raw,html_url:'https://github.com/'+repo+'/issues/42',...changes};
    if(path.includes('/search/')||path==='/api/directory')throw Error('unexpected');
    return [];
  };
}
test('repository mode uses Firecrawl as the sole candidate source and still checks GitHub',async()=>{
  const args=parseKey('mode=firecrawl');
  const out=await discover({...args,now,load:mockFC()});
  assert.equal(out.picks[0].source,'Firecrawl Alexandria');
  assert.equal(out.picks[0].key,repo+'#42');
  for(const changes of [{assignees:[raw.user]},{state:'closed'},{body:'I will fix this'},{title:'Bounty proposal for $50'}]){
    assert.equal((await discover({...args,now,load:mockFC(changes)})).picks.length,0);
  }
  await assert.rejects(discover({...args,now:now+30*3600000,load:mockFC()}),/unavailable/);
});
test('warm board avoids redundant language and health lookups but always verifies issue state',async()=>{
  const board=await buildBoard({send:response,now}),calls=[];
  const load=async path=>{
    calls.push(path);
    if(path==='/api/board')return board;
    if(path.endsWith('/issues/42'))return raw;
    if(path.includes('search/'))return {items:[]};
    return [];
  };
  const out=await discover({language:'Python',load,now});
  assert.equal(out.picks.length,1);
  assert.equal(out.scanned.indexed,1);
  assert.ok(calls.some(x=>x.endsWith('/issues/42')));
  assert.ok(!calls.some(x=>x.includes('state=closed')||x.includes('/issues/comments')||decodeURIComponent(x).includes('language:"Python" label:"good first issue"')));
});
test('the public Firecrawl replay reconciles to eight distinct source links and one remaining pick',async()=>{
  const {readFileSync}=await import('node:fs');
  const {validBatch}=await import('../shortlist.mjs');
  const sample=JSON.parse(readFileSync('firecrawl-example.json'));
  assert.ok(validBatch(sample));
  assert.equal(sample.mode,'firecrawl');
  assert.equal(sample.counts.checked,9);
  assert.equal(sample.picks.length,1);
  assert.equal(sample.picks[0].source,'Firecrawl Alexandria');
  assert.equal(sample.exclusions.length+sample.picks.length,sample.counts.checked);
  assert.equal(new Set(sample.exclusions.map(x=>x.reference)).size,8);
  for(const reason of ['overlap','interest']){
    const group=sample.exclusions.filter(x=>x.reason===reason);
    assert.equal(group.length,4);
    assert.equal(group.length,sample.counts[reason]);
    for(const row of group)assert.match(row.reference,reason==='overlap'?/\/pull\/\d+$/:/#issuecomment-\d+$/);
  }
});
test('the same four Python issues rerank when prior work changes',()=>{
  const tasks=['MCP example','CLI output','Accessibility for keyboard focus','PostgreSQL query'];
  for(const past of tasks){
    const p=profile('author',[{language:'Python'}],[pr(8,past,date)]);
    const ordered=tasks.map(title=>({title,score:fit({...issue,title},p,'Python',now).score})).sort((a,b)=>b.score-a.score);
    assert.equal(ordered[0].title,past);
    assert.ok(ordered[0].score>ordered[1].score);
  }
});

import {sharedDirectory} from './shared.mjs';
import {profileName,pullHistory,progress} from '../tracker/activity.js';
test('public directory coalesces bursts, serves bounded stale data and expires',async()=>{
  let now=0,calls=0;
  const read=sharedDirectory(async()=>({projects:++calls===1?[{repo:'a/b'}]:[]}),()=>now);
  const results=await Promise.all(Array.from({length:100},()=>read()));
  assert.equal(calls,1);assert.ok(results.every(r=>r.projects.length===1));
  now=16*60000;assert.equal((await read()).projects.length,1);assert.equal(calls,2);
  await read();assert.equal(calls,2);
  now=7*3600000;assert.equal((await read()).projects.length,0);
});
test('progress totals and public PR history keep stage and author distinct',()=>{
  assert.deepEqual(progress([{stage:'Merged'},{stage:'Saved'}]).map(x=>x.count),[1,0,0,1]);
  assert.equal(profileName('@himanshu748'),'himanshu748');
  assert.equal(profileName('abc repo:test'),'');
  const pr={title:'Improve setup',user:{login:'test'},html_url:'https://github.com/a/b/pull/27',pull_request:{merged_at:'2026-12-20'}};
  const data={items:[pr,{...pr,user:{login:'other'}},{...pr,html_url:'https://example.com'}]};
  const history=pullHistory(data,'Test');assert.equal(history.length,1);assert.equal(history[0].state,'Merged');
  assert.throws(()=>pullHistory({...data,incomplete_results:true},'Test'));
});
