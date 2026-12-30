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
