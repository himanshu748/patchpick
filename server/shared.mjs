// Only share fixed public data. Never pass account or search data into this cache.
export function sharedDirectory(load,clock=Date.now){
  let last,flight,next=0,expires=0;
  return async function read(){
    if(clock()<next && last && clock()<expires)return last;
    if(!flight){
      flight=Promise.resolve().then(load).then(data=>{
        const now=clock();
        if(['projects','community','rewards'].some(k=>data[k]?.length)){
          last=data;next=now+15*60000;expires=now+6*3600000;
        }else{
          next=now+60000;
          if(!last||expires<=now){last=data;expires=next}
        }
        return last;
      }).finally(()=>{flight=null});
    }
    return flight;
  };
}
