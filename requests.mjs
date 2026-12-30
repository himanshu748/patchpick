// Requests share an in-tab queue. Only cooldown timestamps survive a page change.
const cooldowns=new Map();
function until(key){
  let value=cooldowns.get(key)||0;
  try{value=Math.max(value,Number(sessionStorage.getItem('patchpick-limit-'+key))||0)}catch{}
  return value;
}
function pause(key,time){
  time=Math.max(time,until(key));
  cooldowns.set(key,time);
  try{sessionStorage.setItem('patchpick-limit-'+key,String(time))}catch{}
}
export function retryTime(headers,now=Date.now()){
  const retry=headers.get('retry-after');
  const backoff=retry&&(Number.isFinite(Number(retry))?now+Number(retry)*1000:Date.parse(retry));
  const reset=headers.get('x-ratelimit-remaining')==='0'&&Number(headers.get('x-ratelimit-reset'))*1000;
  const t=Math.max(backoff||0,reset||0);
  return t>now?t+1000:now+60000;
}
export function limited(time){
  return Object.assign(Error('GitHub paused requests. Try again after '+new Date(time).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})+' local time.'),{status:429,retryAt:time});
}
export function queue(max=3){
  let running=0;
  const pending=[];
  function step(){
    while(running<max&&pending.length){
      const {run,signal,resolve,reject}=pending.shift();
      if(signal?.aborted){reject(signal.reason);continue}
      running++;
      Promise.resolve().then(run).then(resolve,reject).finally(()=>{running--;step()});
    }
  }
  return (run,signal)=>new Promise((resolve,reject)=>{pending.push({run,signal,resolve,reject});step()});
}
const schedule=queue();
export async function getJSON(url,{signal,send=fetch}={}){
  const gh=url.startsWith('https://api.github.com/');
  const bucket=url.startsWith('https://api.github.com/search/')?'search':'core';
  async function run(){
    signal?.throwIfAborted();
    const reset=Math.max(until(bucket),until('all'));
    if(gh&&reset>Date.now())throw limited(reset);
    const timeout=AbortSignal.timeout(12000);
    const r=await send(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:gh?'no-store':'default',
      signal:signal?AbortSignal.any([signal,timeout]):timeout});
    if(gh){
      const exhausted=r.headers.get('x-ratelimit-remaining')==='0';
      const blocked=r.status===429||r.status===403&&(exhausted||r.headers.has('retry-after'));
      if(exhausted||blocked){
        const time=retryTime(r.headers);
        pause(exhausted?bucket:'all',time);
        if(blocked)throw limited(time);
      }
    }
    if(!r.ok)throw Object.assign(Error('Request failed'),{status:r.status});
    return r.json();
  }
  return gh?schedule(run,signal):run();
}
