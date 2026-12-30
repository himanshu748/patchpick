import {owner,charge} from './account.js';
import {anyApi} from 'convex/server';
import {queryGeneric as query,mutationGeneric as mutation,internalMutationGeneric as internalMutation} from 'convex/server';
import {ConvexError,v} from 'convex/values';
import {parseIssue} from '../core.mjs';
import {stage,observation} from './schema.js';

const example='firecrawl/firecrawl#6774';
function normalize(key){
  try {
    if(key.length>250)throw Error();
    const [repo,n]=parseIssue(key);
    return repo.toLowerCase()+'#'+n;
  } catch {throw new ConvexError('Use a GitHub issue URL or owner/repo#123.')}
}
const check=(ctx,key)=>ctx.db.query('checks').withIndex('key',q=>q.eq('key',key)).unique();
const personal=(ctx,user,key)=>ctx.db.query('watches').withIndex('owner_key',q=>q.eq('owner',user).eq('key',key)).unique();
async function ensure(ctx,key){
  if(!await check(ctx,key))await ctx.db.insert('checks',{key,due:0,events:[]});
}
function summary(info){
  return {checked:info?.checked??null, failed:!!info?.failed, snapshot:info?.snapshot??null};
}
// Public readers can see only the one fixed project example.
export const exampleCheck=query({args:{},handler:async ctx=>({key:example,...summary(await check(ctx,example))})});
export const mine=query({args:{},handler:async ctx=>{
  const user=await owner(ctx);
  const rows=await ctx.db.query('watches').withIndex('owner_key',q=>q.eq('owner',user)).take(12);
  return Promise.all(rows.map(async row=>{
    const info=await check(ctx,row.key);
    return {key:row.key,stage:row.stage,history:row.history,seen:row.seen,...summary(info),
      alerts:(info?.events??[]).filter(e=>e.at>row._creationTime)};
  }));
}});
export const add=mutation({args:{key:v.string()},handler:async(ctx,args)=>{
  const user=await owner(ctx),key=normalize(args.key);
  if(await personal(ctx,user,key))return false;
  const list=await ctx.db.query('watches').withIndex('owner_key',q=>q.eq('owner',user)).take(12);
  if(list.length>=12)throw new ConvexError('Remove an issue before tracking another. The limit is 12.');
  const now=Date.now();
  await charge(ctx,user);
  await ensure(ctx,key);
  await ctx.db.insert('watches',{key,owner:user,stage:'Saved',seen:now,history:[{at:now,message:'Saved'}]});
  return true;
}});
export const change=mutation({args:{key:v.string(),action:v.union(stage,v.literal('Read'),v.literal('Remove'))},handler:async(ctx,{key,action})=>{
  const user=await owner(ctx);
  key=normalize(key);
  const row=await personal(ctx,user,key);
  if(!row)throw new ConvexError('This issue is no longer in your tracker.');
  await charge(ctx,user);
  if(action==='Remove'){
    await ctx.db.delete(row._id);
    if(key!==example && !await ctx.db.query('watches').withIndex('key',q=>q.eq('key',key)).first()){
      const info=await check(ctx,key);
      if(info)await ctx.db.delete(info._id);
    }
  }else if(action==='Read')await ctx.db.patch(row._id,{seen:Date.now()});
  else if(action!==row.stage)await ctx.db.patch(row._id,{stage:action,history:[{at:Date.now(),message:action},...row.history].slice(0,24)});
  return null;
}});
// A single indexed queue keeps GitHub traffic bounded, even for popular issues.
export const reserve=internalMutation({args:{},handler:async ctx=>{
  await ensure(ctx,example);
  const now=Date.now();
  const due=await ctx.db.query('checks').withIndex('due',q=>q.lte('due',now)).take(4);
  const jobs=[];
  for(const row of due){
    await ctx.db.patch(row._id,{attempt:now,due:now+15*60000});
    jobs.push({id:row._id,key:row.key,attempt:now,before:row.snapshot??null});
  }
  return jobs;
}});
export const finish=internalMutation({args:{id:v.id('checks'),attempt:v.number(),next:v.optional(observation),
  changes:v.optional(v.array(v.object({message:v.string(),pr:v.optional(v.number())})))},handler:async(ctx,{id,attempt,next,changes=[]})=>{
  const row=await ctx.db.get(id);
  if(!row||row.attempt!==attempt)return false;
  const now=Date.now();
  if(!next)await ctx.db.patch(id,{attempt:undefined,failed:true,due:now+3600000});
  else await ctx.db.patch(id,{
    attempt:undefined,checked:now,failed:false,snapshot:next,due:now+(next.state==='closed'?24:3)*3600000,
    events:[...changes.map(change=>({...change,at:now})),...row.events].slice(0,24)
  });
  const notices=changes.filter(c=>c.message==='Assignee added'||c.pr!==undefined);
  if(next&&notices.length&&process.env.RESEND_API_KEY&&process.env.PATCHPICK_FROM){
    await ctx.scheduler.runAfter(0,anyApi.mail.page,{key:row.key,at:now,changes:notices.slice(0,24),cursor:null});
  }
  return true;
}});
