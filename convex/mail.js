import {anyApi,internalActionGeneric as action,internalQueryGeneric as query,internalMutationGeneric as mutation} from 'convex/server';
import {v} from 'convex/values';

const event={key:v.string(),at:v.number(),changes:v.array(v.object({message:v.string(),pr:v.optional(v.number())}))};
export const page=mutation({
  args:{...event,cursor:v.union(v.string(),v.null())},
  handler:async(ctx,{cursor,...notice})=>{
    const batch=await ctx.db.query('watches').withIndex('key',q=>q.eq('key',notice.key))
      .paginate({cursor,numItems:20});
    for(const row of batch.page){
      const user=await ctx.db.get(row.owner);
      if(row._creationTime>notice.at||!user?.alertsSince||user.alertsSince>notice.at)continue;
      await ctx.scheduler.runAfter(0,anyApi.mail.send,{...notice,watch:row._id});
    }
    if(!batch.isDone)await ctx.scheduler.runAfter(0,anyApi.mail.page,{...notice,cursor:batch.continueCursor});
    return null;
  }
});
export const recipient=query({
  args:{watch:v.id('watches'),key:v.string(),at:v.number()},
  handler:async(ctx,{watch,key,at})=>{
    const row=await ctx.db.get(watch);
    if(!row||row.key!==key||row._creationTime>at)return null;
    const user=await ctx.db.get(row.owner);
    return user?.alertsSince&&user.alertsSince<=at?user.verifiedEmail??null:null;
  }
});
export const send=action({
  args:{...event,watch:v.id('watches')},
  handler:async(ctx,{watch,key,at,changes})=>{
    if(!process.env.RESEND_API_KEY||!process.env.PATCHPICK_FROM)return null;
    const email=await ctx.runQuery(anyApi.mail.recipient,{watch,key,at});
    if(!email)return null;
    const notes=changes.map(c=>c.pr?'New PR reference #'+c.pr:c.message);
    const text=[key,...notes,'','View your tracker or turn off emails at https://patchpick.himanshu748.com/tracker.html'].join('\n');
    const response=await fetch('https://api.resend.com/emails',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json',
        'Idempotency-Key':'watch-'+watch+'-'+at},
      body:JSON.stringify({from:process.env.PATCHPICK_FROM,to:[email],subject:'Patchpick update for '+key,text})
    });
    if(!response.ok)throw Error('Notification provider returned '+response.status);
    return null;
  }
});
