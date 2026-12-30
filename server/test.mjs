import test from 'node:test';
import assert from 'node:assert/strict';
import {run,collect,authorized,publicFeed,summarize,repo} from './feed.mjs';

const date=new Date('2026-12-30T06:00:00Z');
const later=new Date('2026-12-31T11:00:00Z');
const issue={title:'File paths',number:12,state:'open',updated_at:date.toISOString(),assignees:[],locked:false,is_pull_request:false,labels:[],comments:1,body:'private test field',user:{login:'omit'}};
function result(cost=5){
  const items=[issue,{...issue,number:42,is_pull_request:true,body:'Fixes #12'},{...issue,number:43,is_pull_request:true,body:'Fixes #123'}];
  return {success:true,data:{creditsCost:cost,alexandria:[{data:{repo,issues:items}}]}};
}
function setup(){
 let record,attempts=0,etag=0;
 const store={
   async read(){return record},
   async write(value,expected){
     if(record?.etag!==expected)return null;
     record={value,etag:String(++etag)};
     return record.etag;
   }
 };
 const send=async()=>{attempts++;return Response.json(result())};
 const go=(opts={})=>run({store,key:'test-only',now:date,send,...opts});
 return {store,go,calls:()=>attempts};
}
test('cron authentication denies missing or wrong inputs',()=>{
 const secret='a'.repeat(32);
 assert.equal(authorized('Bearer '+secret,secret),true);
 for(const header of [null,'','Bearer undefined','Bearer '+secret+'1','Bearer '+'b'.repeat(32)])assert.equal(authorized(header,secret),false);
 assert.equal(authorized('Bearer undefined',undefined),false);
});
test('the request is fixed and idempotent',async()=>{
 await collect('test','2026-12-30',async (url,req)=>{
  assert.equal(url,'https://api.firecrawl.dev/v2/scrape');
  assert.equal(req.headers['x-request-id'],'patchpick-radar-2026-12-30');
  assert.equal(req.redirect,'error');
  const call=JSON.parse(req.body).alexandria;
  assert.equal(call.options.repo,repo);
  assert.equal(call.options.per_page,60);
  assert.equal(call.capability,'repositories/issues');
  return Response.json(result());
 });
});
test('no credentials, no spending',async()=>{
 const f=setup();assert.equal(await f.go({key:''}),'disabled');assert.equal(f.calls(),0);
});
test('cold start race cannot spend twice',async()=>{
 const f=setup();await Promise.all(Array.from({length:80},()=>f.go({bootstrap:true})));
 assert.equal(f.calls(),1);assert.equal(await f.go(),'cached');
 assert.equal(f.calls(),1);
});
test('public access cannot trigger another day',async()=>{
 const f=setup();await f.go();
 assert.equal(await f.go({bootstrap:true,now:later}),'cached');
 assert.equal(f.calls(),1);assert.equal(await f.go({now:later}),'updated');assert.equal(f.calls(),2);
});
test('provider outage keeps the last good feed and blocks repeated attempts',async()=>{
 const f=setup();await f.go();
 await assert.rejects(f.go({now:later,send:async()=>Response.json({},{status:502})}));
 assert.equal(await f.go({now:later}),'cached');
 const value=publicFeed(await f.store.read(),later);
 assert.equal(value.status,'stale');assert.equal(value.issues.length,1);
});
test('missing and excessive receipts both stop subsequent refreshes',async()=>{
 for(const price of [null,6,-1]){
  const f=setup();
  assert.equal(await f.go({send:async()=>Response.json(result(price))}),'paused');
  assert.equal(await f.go({now:later}),'paused');assert.equal(f.calls(),0);
 }
});
test('metadata only, exact reference and no duplicate record',()=>{
 const doc=result();doc.data.alexandria[0].data.issues.push(issue);
 const f=summarize(doc,date.toISOString());
 assert.equal(f.issues.length,1);assert.deepEqual(f.issues[0].prs,[42]);
 assert.doesNotMatch(JSON.stringify(f),/private test field|login|creditsCost|omit/);
});
test('reject invalid or partial provider responses',()=>{
 for(const r of [{},{success:false}, {data:{alexandria:[{error:{code:'FAIL'}}]}}, {data:{alexandria:[{data:{repo,issues:[]}}]}}])assert.throws(()=>summarize(r,date.toISOString()));
});
test('no storage means no calls',async()=>{
 const f=setup();f.store.write=async()=>{throw Error('storage unavailable')};
 await assert.rejects(f.go());assert.equal(f.calls(),0);assert.equal(publicFeed(null).status,'unavailable');
});

test('public example is a separate sanitized fallback',async()=>{
 const {readFileSync}=await import('node:fs');
 const data=JSON.parse(readFileSync('daily-sample.json'));
 assert.equal(data.issues.length,27);
 assert.equal(data.issues.filter(issue=>issue.prs.length).length,8);
 assert.equal(data.pullRequestsScanned,33);
 assert.equal(data.status,undefined);
 for(const row of data.issues){
   assert.equal(row.repo,repo);
   assert.equal(row.source_url,'https://github.com/'+repo+'/issues/'+row.number);
   assert.equal('body' in row || 'user' in row,false);
 }
});
test('daily comparison distinguishes new references from unchanged samples',async()=>{
 const f=setup();
 await f.go();
 const send=async()=>{
   const doc=result();
   doc.data.alexandria[0].data.issues.push({...issue,number:99,title:'Fix MCP tests'}, {...issue,number:125,is_pull_request:true,body:'Resolves #12'});
   return Response.json(doc);
 };
 await f.go({now:later,send});
 const data=publicFeed(await f.store.read(),later);
 assert.equal(data.comparedTo,date.toISOString());
 assert.equal(data.issues[0].change,'New PR reference');
 assert.equal(data.issues[1].change,'First seen in sample');
 assert.deepEqual(data.issues[1].skills,['MCP','testing']);
});
