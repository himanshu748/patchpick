"use node";
import {internalActionGeneric as internalAction,anyApi} from 'convex/server';
import {monitor} from '../monitor.mjs';
const workflow=monitor();
export const tick=internalAction({args:{},handler:async ctx=>{
  const jobs=await ctx.runMutation(anyApi.board.reserve,{});
  let verified=0;
  for(const {key,before,id,attempt} of jobs){
    let record={id,attempt};
    try{
      const run=await workflow.createRun();
      const result=await run.start({inputData:{key,before}});
      if(result.status==='success')record={...record,...result.result};
    }catch{ /* The failed check is visible. Retry on a later tick. */ }
    if(await ctx.runMutation(anyApi.board.finish,record)&&record.next)verified++;
  }
  return {attempted:jobs.length,verified};
}});
