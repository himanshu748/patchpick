import {defineSchema,defineTable} from 'convex/server';
import {v} from 'convex/values';

export const stage=v.union(...['Saved','Working','PR opened','Merged'].map(x=>v.literal(x)));
export const observation=v.object({
  title:v.string(),state:v.string(),assigned:v.boolean(),prs:v.array(v.number()),partial:v.boolean()
});
const event=v.object({at:v.number(),message:v.string(),pr:v.optional(v.number())});

export default defineSchema({
  users:defineTable({
    publicHandle:v.optional(v.string()),github:v.optional(v.string()),verifiedEmail:v.optional(v.string()),
    alertsSince:v.optional(v.number()),writes:v.optional(v.array(v.number()))
  }),
  checks:defineTable({
    key:v.string(),due:v.number(),attempt:v.optional(v.number()),checked:v.optional(v.number()),
    failed:v.optional(v.boolean()),snapshot:v.optional(observation),events:v.array(event)
  }).index('key',['key']).index('due',['due']),
  watches:defineTable({
    owner:v.string(),key:v.string(),stage,seen:v.number(),history:v.array(event)
  }).index('owner_key',['owner','key']).index('key',['key'])
});
