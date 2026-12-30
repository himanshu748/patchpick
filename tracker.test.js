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
const {createTest:instance,api,internal}=defineTestApp({schema}).defineModules({board,auth});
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

import {authKitProviders,authKitOwner} from './convex/workos.js';
import {vi} from 'vitest';
it('requires a public AuthKit client ID and scopes verification to the configured issuer',()=>{
 const id='client_01TEST';
 expect(authKitProviders(undefined)).toEqual([]);
 expect(authKitProviders('disabled')).toEqual([]);
 expect(()=>authKitProviders('not-an-id')).toThrow();
 const [app,user]=authKitProviders(id);
 expect(app.applicationID).toBe(id);
 expect(app.jwks).toBe('https://api.workos.com/sso/jwks/'+id);
 expect(user.issuer).toBe('https://api.workos.com/user_management/'+id);
 expect(authKitOwner({issuer:app.issuer,subject:'user_1'},id)).toBe('workos:'+id+':user_1');
 expect(authKitOwner({issuer:user.issuer,subject:'user_1'},'client_02OTHER')).toBeNull();
 expect(()=>authKitOwner({issuer:user.issuer,subject:'other'},id)).toThrow();
});
it('separates AuthKit shortlists from password accounts and from each other',async()=>{
 const id='client_01TEST';
 vi.stubEnv('PATCHPICK_AUTHKIT_CLIENT',id);
 try{
  const t=createTest(),local=await identity(t);
  const login=subject=>t.withIdentity({issuer:'https://api.workos.com/user_management/'+id,subject,name:'reader'});
  const a=login('user_1'),b=login('user_2');
  await a.mutation(api.board.add,{key});
  await a.mutation(api.board.change,{key,action:'Working'});
  expect((await login('user_1').query(api.board.mine,{}))[0].stage).toBe('Working');
  expect(await b.query(api.board.mine,{})).toEqual([]);
  expect(await local.query(api.board.mine,{})).toEqual([]);
  await expect(b.mutation(api.board.change,{key,action:'Remove'})).rejects.toThrow(/no longer/);
  await local.mutation(api.board.add,{key});
  await a.mutation(api.board.change,{key,action:'Remove'});
  expect((await local.query(api.board.mine,{}))[0].stage).toBe('Saved');
 }finally{vi.unstubAllEnvs()}
});
