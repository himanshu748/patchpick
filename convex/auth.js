import {componentsGeneric,anyApi,internalMutationGeneric as internalMutation} from 'convex/server';
import {v} from 'convex/values';
import {setupConvexAuth} from '@convex-dev/auth/server';
import {setupUsernamePassword} from '@convex-dev/auth/methods/username-password/server';

const components=componentsGeneric();
const auth=setupConvexAuth({component:components.auth});
export const {signOut,refreshSession,isAuthenticated}=auth;
export const createUser=internalMutation({
  args:{method:v.object({name:v.literal('usernamePassword'),profile:v.object({})})},
  handler:ctx=>ctx.db.insert('users',{})
});
export const {signUpWithUsernamePassword,signInWithUsernamePassword,changePassword}=
  setupUsernamePassword(auth,{
    component:components.authPassword,usernameComponent:components.authUsername
  }).attachUserCallbacks({createUser:anyApi.auth.createUser});

// Link by the GitHub provider's stable ID through Convex Auth. Never infer
// account ownership from a public login, a matching email or a tracker name.
import {setupGithub,vGithubProfile} from '@convex-dev/auth/methods/github/server';
const githubMethod=v.object({name:v.literal('github'),profile:vGithubProfile});
export const newGithubUser=internalMutation({
  args:{method:githubMethod},handler:ctx=>ctx.db.insert('users',{})
});
export const syncGithubUser=internalMutation({
  args:{method:githubMethod,userId:v.id('users')},
  handler:async(ctx,{userId,method:{profile}})=>{
    const verifiedEmail=profile.emailVerified?profile.email:undefined;
    const existing=await ctx.db.get(userId);
    await ctx.db.patch(userId,{github:profile.login,verifiedEmail,
      alertsSince:verifiedEmail&&existing.verifiedEmail===verifiedEmail?existing.alertsSince:undefined});
    return null;
  }
});
export const {startSignInWithGithub,completeSignInWithGithub}=setupGithub(auth,{
  component:components.authGithub,
  allowedRedirectOrigins:['https://patchpick.vercel.app','https://patchpick.himanshu748.com']
}).attachUserCallbacks({createUser:anyApi.auth.newGithubUser,onSignIn:anyApi.auth.syncGithubUser});
