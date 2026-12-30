import {getAuthUserId} from '@convex-dev/auth/server';
import {queryGeneric as query,mutationGeneric as mutation} from 'convex/server';
import {ConvexError,v} from 'convex/values';

const mailEnabled=()=>Boolean(process.env.RESEND_API_KEY&&process.env.PATCHPICK_FROM);
export const options=query({args:{},handler:async()=>({
  github:Boolean(process.env.AUTH_GITHUB_CLIENT_ID&&process.env.AUTH_GITHUB_CLIENT_SECRET)
})});

export async function owner(ctx){
  const id=await getAuthUserId(ctx);
  if(!id)throw new ConvexError('Sign in to open your tracker.');
  return id;
}

// Convex commits the allowance and the corresponding change together.
export async function charge(ctx,id){
  const user=await ctx.db.get(id), now=Date.now();
  if(!user)throw new ConvexError('Sign in to open your tracker.');
  const writes=(user.writes??[]).filter(at=>at>now-60000);
  if(writes.length>=30)throw new ConvexError('Tracker paused. Wait a minute before making more changes.');
  await ctx.db.patch(id,{writes:[...writes,now]});
}
export const profile=query({args:{},handler:async ctx=>{
  const user=await ctx.db.get(await owner(ctx));
  return {login:user?.github??null,publicHandle:user?.publicHandle??null,canEmail:!!user?.verifiedEmail&&mailEnabled(),enabled:!!user?.alertsSince};
}});
export const alerts=mutation({args:{enabled:v.boolean()},handler:async(ctx,{enabled})=>{
  const id=await owner(ctx),user=await ctx.db.get(id);
  if(enabled&&(!mailEnabled()||!user?.verifiedEmail))throw new ConvexError('Email delivery is unavailable.');
  if(!!user?.alertsSince===enabled)return null;
  await charge(ctx,id);
  await ctx.db.patch(id,{alertsSince:enabled?Date.now():undefined});
  return null;
}});

// A saved public lookup preference is independent of authentication.
export const remember=mutation({args:{handle:v.string()},handler:async(ctx,{handle})=>{
  const id=await owner(ctx);
  if(handle&&(!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(handle)||handle.includes('--')))throw new ConvexError('Use a GitHub username.');
  if((await ctx.db.get(id))?.github)throw new ConvexError('This account already uses GitHub.');
  await charge(ctx,id);
  await ctx.db.patch(id,{publicHandle:handle||undefined});
  return null;
}});
