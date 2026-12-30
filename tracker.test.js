process.env.CONVEX_CLOUD_URL='https://some-deployment.convex.cloud';
import {defineTestApp} from 'convex-test';
import {it,expect} from 'vitest';
import schema from './convex/schema.js';
import * as board from './convex/board.js';
import {monitor} from './monitor.mjs';

import * as auth from './convex/auth.js';
import {registerCore,sessionIdentity} from '@convex-dev/auth/test';
import {registerPassword} from '@convex-dev/auth/components/password/test';
import {registerUsername} from '@convex-dev/auth/components/username/test';
const {createTest:instance,api,internal}=defineTestApp({schema}).defineModules({board,auth,account,mail});
function createTest(){
  const t=instance();
  registerCore(t);registerPassword(t);registerUsername(t);
  return t;
}
const key='example/alpha#52';
const snapshot={title:'A title',assigned:false,state:'open',prs:[],partial:false};
async function identity(t,username='reader',existing=false){
  const method=existing?api.auth.signInWithUsernamePassword:api.auth.signUpWithUsernamePassword;
  const result=await t.mutation(method,{username,password:'Unit tests use synthetic passwords 4721'});
  expect(result.status).toBe('complete');
  return t.withIdentity(sessionIdentity(result.tokens));
}
it('requires an identity before reading or changing a tracker',async()=>{
  const t=createTest();
  await expect(t.query(api.board.mine,{})).rejects.toThrow(/Sign in/);
  await expect(t.mutation(api.board.add,{key})).rejects.toThrow(/Sign in/);
});
it('keeps progress private across users and syncs across devices',async()=>{
  const t=createTest(),a=await identity(t),b=await identity(t,'bob');
  expect(await a.mutation(api.board.add,{key})).toBe(true);
  expect(await a.mutation(api.board.add,{key:key.toUpperCase()})).toBe(false);
  await a.mutation(api.board.change,{key,action:'Working'});
  expect((await (await identity(t,"reader",true)).query(api.board.mine,{}))[0].history.map(e=>e.message)).toEqual(['Working','Saved']);
  expect(await b.query(api.board.mine,{})).toEqual([]);
  await expect(b.mutation(api.board.change,{key,action:'Remove'})).rejects.toThrow(/no longer/);
  expect((await t.query(api.board.exampleCheck,{})).key).toEqual('firecrawl/firecrawl#6774');
});
it('validates keys and caps the work per user and per tick',async()=>{
  const t=createTest(),a=await identity(t);
  await expect(a.mutation(api.board.add,{key:'demo/..#42'})).rejects.toThrow(/issue URL/);
  for(let i=1;i<=12;i++)await a.mutation(api.board.add,{key:'org/app#'+i});
  await expect(a.mutation(api.board.add,{key})).rejects.toThrow(/limit/);
  expect(await t.mutation(internal.board.reserve,{})).toHaveLength(4);
});
it('checks an issue once for two users, ignores late results and removes orphan checks',async()=>{
  const t=createTest(),a=await identity(t),b=await identity(t,'bob');
  for(const u of [a,b])await u.mutation(api.board.add,{key});
  const jobs=await t.mutation(internal.board.reserve,{});
  expect(jobs).toHaveLength(2);
  const {id,attempt}=jobs.find(r=>r.key===key);
  expect(await t.mutation(internal.board.reserve,{})).toHaveLength(0);
  expect(await t.mutation(internal.board.finish,{id,attempt,next:snapshot})).toBe(true);
  expect(await t.mutation(internal.board.finish,{id,attempt})).toBe(false);
  await a.mutation(api.board.change,{key,action:'Remove'});
  expect((await b.query(api.board.mine,{}))[0].snapshot).toEqual(snapshot);
  await b.mutation(api.board.change,{key,action:'Remove'});
  expect(await t.run(ctx=>ctx.db.get(id))).toBeNull();
});
it('keeps last evidence through outages and allows alerts to be read',async()=>{
  const t=createTest(),a=await identity(t);
  await a.mutation(api.board.add,{key});
  const {id,attempt}=(await t.mutation(internal.board.reserve,{})).find(r=>r.key===key);
  await new Promise(resolve=>setTimeout(resolve,10));
  await t.mutation(internal.board.finish,{id,attempt,next:snapshot,changes:[{message:'Assignee added'}]});
  let [row]=await a.query(api.board.mine,{});
  expect(row.alerts[0].at).toBeGreaterThan(row.seen);
  await a.mutation(api.board.change,{key,action:'Read'});
  await t.run(ctx=>ctx.db.patch(id,{due:0}));
  const retry=(await t.mutation(internal.board.reserve,{}))[0];
  await t.mutation(internal.board.finish,{id,attempt:retry.attempt});
  [row]=await a.query(api.board.mine,{});
  expect(row.failed).toBe(true);
  expect(row.alerts[0].at).toBeLessThanOrEqual(row.seen);
  expect(row.snapshot).toEqual(snapshot);
});
async function detect(before,prs){
  const workflow=monitor(async path=>path.startsWith('repos')?{title:'Hello',number:52,html_url:'https://github.com/example/alpha/issues/52',state:'open',assignees:[]}:
    {items:prs,total_count:prs.length,incomplete_results:!prs.length});
  const run=await workflow.createRun();
  const result=await run.start({inputData:{key,before}});
  expect(result.status).toBe('success');
  return result.result;
}
const pr={number:11,html_url:'https://github.com/example/alpha/pull/11',body:'Closes #52'};
it('Mastra flags new exact mentions only and suppresses repeats',async()=>{
  const result=await detect(snapshot,[pr,{...pr,body:'Ref #521',number:12,html_url:'https://github.com/example/alpha/pull/12'}]);
  expect(result.changes.map(c=>c.pr)).toEqual([11]);
  expect((await detect(result.next,[pr])).changes).toEqual([]);
  expect((await detect(null,[pr])).changes).toEqual([]);
});
it('partial searches keep earlier evidence without inventing alerts',async()=>{
  const result=await detect({...snapshot,prs:[11]},[]);
  expect(result.changes).toEqual([]);
  expect(result.next.partial).toBe(true);
  expect(result.next.prs).toEqual([11]);
});

import {needsCheck,latest,verifyNow,transport} from './tracker/recovery.js';
const exampleRow={key,checked:Date.now(),snapshot:{...snapshot,prs:[17]}};
const githubIssue={title:'Fix rendering',state:'open',assignees:[{}],number:52,html_url:'https://github.com/Example/Alpha/issues/52'};
it('checks stale or partial evidence sooner than a recently verified issue',()=>{
 const time=exampleRow.checked;
 expect(needsCheck(exampleRow,time)).toBe(false);
 expect(needsCheck({...exampleRow,failed:true},time)).toBe(true);
 expect(needsCheck({...exampleRow,snapshot:{...snapshot,partial:true}},time)).toBe(true);
 expect(needsCheck(exampleRow,time+5*3600000)).toBe(true);
 expect(needsCheck({...exampleRow,snapshot:{...snapshot,state:'closed'}},time+5*3600000)).toBe(false);
});
it('does not erase prior references if the live PR search is truncated or unavailable',async()=>{
 for(const data of [null,{items:[],total_count:3,incomplete_results:false},{items:[],total_count:0,incomplete_results:true},
   {items:[{...pr,title:'Other',html_url:'https://github.com/a/b/pull/11'}],total_count:1,incomplete_results:false}]){
   const next=await verifyNow(exampleRow,async p=>{
     if(p.startsWith('repos/'))return githubIssue;
     if(!data)throw Error('Unavailable');
     return data;
   });
   expect(next.snapshot).toMatchObject({partial:true,prs:[17],assigned:true});
 }
});
it('a complete direct search replaces stale references and ignores partial numbers',async()=>{
 const items=[{...pr,title:'Patch'},{...pr,number:12,html_url:'https://github.com/example/alpha/pull/12',body:'Fixes #520',title:'Work'}];
 const next=await verifyNow(exampleRow,async p=>p.startsWith('repos/')?githubIssue:{items,total_count:2,incomplete_results:false});
 expect(next.snapshot).toMatchObject({partial:false,prs:[11],assigned:true});
 expect(exampleRow.snapshot.prs).toEqual([17]);
});
it('refuses moved issues, PRs and invalid metadata on refresh',async()=>{
 for(const props of [{pull_request:{}},{number:13},{state:'unknown'},{assignees:null},{html_url:'https://github.com/b/c/issues/52'}])
  await expect(verifyNow(exampleRow,async()=>({...githubIssue,...props}))).rejects.toThrow('Issue unavailable');
});
it('keeps the newer result only for the same issue',()=>{
 const direct={...exampleRow,checked:exampleRow.checked+1,direct:true};
 expect(latest(exampleRow,direct)).toBe(direct);
 expect(latest(exampleRow,{...direct,key:'a/b#1'})).toBe(exampleRow);
 const later={...exampleRow,checked:direct.checked+1};
 expect(latest(later,direct)).toBe(later);
});
it('retries a transient read once and respects rate limits and server delays',async()=>{
 for(const [status,expected,headers] of [[502,2],[503,2],[504,2],[403,1],[429,1],[503,1,{'Retry-After':'10'}]]){
   let calls=0;
   const read=transport(async()=>{calls++;return new Response(null,{status,headers})},async()=>{});
   await read('https://example.convex.cloud/api/query');
   expect(calls).toBe(expected);
 }
});
it('never replays a mutation after a dropped response',async()=>{
 let calls=0;
 const send=transport(async()=>{calls++;throw new TypeError('Connection lost')},async()=>{});
 await expect(send('https://example.convex.cloud/api/mutation')).rejects.toThrow('Connection lost');
 expect(calls).toBe(1);
});
it('recovers from a dropped read without retrying cancellations',async()=>{
 let calls=0;
 const read=transport(async()=>{if(!calls++)throw new TypeError('Offline');return new Response('ok')},async()=>{});
 expect(await (await read('https://example.convex.cloud/api/query')).text()).toBe('ok');
 expect(calls).toBe(2);
 const control=new AbortController();
 const stop=transport(async()=>{control.abort();throw new TypeError('Offline')},async()=>{throw Error('unexpected retry')});
 await expect(stop('https://example.convex.cloud/api/query',{signal:control.signal})).rejects.toThrow('Offline');
});

import * as account from './convex/account.js';
import * as mail from './convex/mail.js';
import {vi} from 'vitest';
it('keeps remembered public handles private and removable, with no email by default',async()=>{
  const t=createTest(),a=await identity(t),b=await identity(t,'guest');
  await a.mutation(api.account.remember,{handle:'pioneer'});
  expect((await a.query(api.account.profile,{})).publicHandle).toBe('pioneer');
  expect((await b.query(api.account.profile,{})).publicHandle).toBeNull();
  await expect(a.mutation(api.account.alerts,{enabled:true})).rejects.toThrow(/unavailable/);
  await a.mutation(api.account.remember,{handle:''});
  expect((await a.query(api.account.profile,{})).publicHandle).toBeNull();
});
it('enforces a per-account write window and recovers after one minute',async()=>{
  const t=createTest(),a=await identity(t),b=await identity(t,'guest');
  vi.useFakeTimers({toFake:['Date']});
  try{
    for(let i=0;i<30;i++)await a.mutation(api.account.remember,{handle:'user'+i});
    await expect(a.mutation(api.board.add,{key})).rejects.toThrow(/paused/);
    expect(await b.mutation(api.board.add,{key})).toBe(true);
    vi.setSystemTime(Date.now()+61000);
    expect(await a.mutation(api.board.add,{key})).toBe(true);
  }finally{vi.useRealTimers()}
});
it('requires opt-in and a verified, unchanged address at delivery time',async()=>{
  vi.stubEnv('RESEND_API_KEY','fixture');
  vi.stubEnv('PATCHPICK_FROM','test@example.org');
  try{
    const t=createTest(),a=await identity(t);
    const userId=(await t.run(ctx=>ctx.db.query('users').first()))._id;
    const sync=(email,emailVerified)=>t.mutation(internal.auth.syncGithubUser,{userId,method:{name:'github',profile:{id:'22',login:'reader',email,emailVerified}}});
    await sync('first@example.org',false);
    await expect(a.mutation(api.account.alerts,{enabled:true})).rejects.toThrow(/unavailable/);
    await sync('first@example.org',true);
    await a.mutation(api.board.add,{key});
    const watch=(await t.run(ctx=>ctx.db.query('watches').first()))._id;
    const recipient=()=>t.query(internal.mail.recipient,{watch,key,at:Date.now()+10});
    expect(await recipient()).toBeNull();
    await a.mutation(api.account.alerts,{enabled:true});
    expect(await recipient()).toBe('first@example.org');
    const profile=await a.query(api.account.profile,{});
    expect(JSON.stringify(profile)).not.toContain('@');
    expect(profile.enabled).toBe(true);
    await sync('second@example.org',true);
    expect(await recipient()).toBeNull();
    await a.mutation(api.account.alerts,{enabled:true});
    await a.mutation(api.account.alerts,{enabled:false});
    expect(await recipient()).toBeNull();
    await a.mutation(api.account.alerts,{enabled:true});
    await a.mutation(api.board.change,{key,action:'Remove'});
    expect(await recipient()).toBeNull();
  }finally{vi.unstubAllEnvs()}
});
it('sends one private notice with a stable deduplication key and stops after opt-out',async()=>{
  const http=vi.fn(async()=>new Response('{}',{status:200}));
  vi.stubEnv('RESEND_API_KEY','testing-only');
  vi.stubEnv('PATCHPICK_FROM','Patchpick <alerts@example.org>');
  vi.stubGlobal('fetch',http);
  try{
    const t=createTest(),a=await identity(t);
    const userId=(await t.run(ctx=>ctx.db.query('users').first()))._id;
    await t.mutation(internal.auth.syncGithubUser,{userId,method:{name:'github',profile:{id:'83',login:'reader',email:'reader@example.org',emailVerified:true}}});
    await a.mutation(api.board.add,{key});
    await a.mutation(api.account.alerts,{enabled:true});
    const watch=(await t.run(ctx=>ctx.db.query('watches').first()))._id;
    const notice={key,watch,at:Date.now()+10,changes:[{message:'Assignee added'},{message:'Newly spotted PR reference',pr:74}]};
    await t.action(internal.mail.send,notice);
    expect(http).toHaveBeenCalledTimes(1);
    const [endpoint,request]=http.mock.calls[0];
    expect(endpoint).toBe('https://api.resend.com/emails');
    expect(request.headers['Idempotency-Key']).toBe('watch-'+watch+'-'+notice.at);
    const body=JSON.parse(request.body);
    expect(body.to).toEqual(['reader@example.org']);
    expect(body.text).toContain('Assignee added');
    expect(body.text).toContain('#74');
    expect(body.text).toContain('https://patchpick.himanshu748.com/tracker.html');
    await a.mutation(api.account.alerts,{enabled:false});
    await t.action(internal.mail.send,notice);
    expect(http).toHaveBeenCalledTimes(1);
  }finally{vi.unstubAllGlobals();vi.unstubAllEnvs()}
});
