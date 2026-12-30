import {getJSON} from '../requests.mjs';
import {esc} from '../details.mjs';

export function progress(rows){
  const stages=['Saved','Working','PR opened','Merged'];
  return stages.map(stage=>({stage,count:rows.filter(r=>r.stage===stage).length}));
}
export function profileName(value){
  const name=String(value??'').trim().replace(/^@/,'');
  return /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(name)&&!name.includes('--')?name:'';
}
export function pullHistory(data,handle){
  if(!Array.isArray(data?.items)||data.incomplete_results)throw Error('Incomplete GitHub history');
  return data.items.flatMap(pr=>{
    const match=/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/([1-9]\d*)$/.exec(pr.html_url);
    if(!match || !pr.pull_request||pr.user?.login?.toLowerCase()!==handle.toLowerCase())return [];
    return [{repo:match[1],number:match[2],url:pr.html_url,title:String(pr.title).slice(0,160),
      state:pr.pull_request.merged_at?'Merged':pr.state==='open'?'Open':'Closed'}];
  }).slice(0,5);
}
export function dashboard(){
  const id=name=>document.getElementById(name);
  let remember=null,saved="";
  let auto;
  function refreshIfDue(){
    if(cacheKey&&!document.hidden&&Date.now()-at>=900000)void load(cacheKey);
  }
  document.addEventListener('visibilitychange',refreshIfDue);
  let pending,cacheKey='',at=0;
  function reset(){
    clearInterval(auto);auto=null;
    remember=null;saved='';id('rememberBox').hidden=true;id('rememberPR').disabled=false;
    pending?.abort();pending=null;cacheKey='';at=0;
    id('activityFeed').replaceChildren();id('profileName').value='';
    id('progress').replaceChildren();id('prStatus').textContent='';
    id('publicProfile').hidden=false;id('profileLabel').textContent='Recent pull requests';
    id('prRefresh').hidden=true;
  }
  async function load(value){
    const handle=profileName(value);
    if(!handle){id('prStatus').textContent='Enter a valid GitHub username.';return}
    if(cacheKey===handle&&Date.now()-at<60000)return;
    pending?.abort();
    const request=pending=new AbortController();
    cacheKey=handle;at=Date.now();prefs();
    id('activityFeed').replaceChildren();id('prStatus').textContent='Checking public PRs…';
    id('profileLabel').textContent='@'+handle+' · public PRs';
    id('prRefresh').hidden=false;
    try{
      const params=new URLSearchParams({q:'is:pr author:'+handle,sort:'updated',order:'desc',per_page:'5'});
      const data=await getJSON('https://api.github.com/search/issues?'+params,{signal:request.signal});
      if(pending!==request)return;
      const list=pullHistory(data,handle);
      auto??=setInterval(refreshIfDue,60000);
      id('prStatus').textContent=list.length?'Latest by activity. Refreshes every 15 minutes while you’re here.':'No recent public pull requests found.';
      id('activityFeed').innerHTML=list.map(p=>'<li><a href="'+esc(p.url)+'" target="_blank" rel="noopener">'+esc(p.title)+'</a><span>'+esc(p.repo)+' #'+p.number+' · '+p.state+'</span></li>').join('');
    }catch(error){
      if(pending!==request)return;
      clearInterval(auto);auto=null;at=0;id('prStatus').textContent=error.retryAt?error.message:'GitHub history is unavailable. Your tracker still works.';
    }
  }
  id('publicProfile').onsubmit=e=>{e.preventDefault();load(id('profileName').value)};
  id('prRefresh').onclick=()=>{if(Date.now()-at<60000){id('prStatus').textContent='Just checked. Refresh again in a minute.';return}load(cacheKey)};
  function prefs(){
    id('rememberBox').hidden=!remember||(!cacheKey&&!saved);
    id('rememberPR').textContent=cacheKey===saved?'Forget this profile':'Remember @'+cacheKey;
    id('rememberNote').textContent=cacheKey===saved?'Refreshes automatically when you sign in.':'Save this public username for your next sign-in.';
  }
  id('rememberPR').onclick=async()=>{
    const update=remember,target=cacheKey===saved?'':cacheKey;
    if(!update)return;
    id('rememberPR').disabled=true;
    try{
      await update(target);
      if(remember!==update)return;
      saved=target;
      prefs();
      if(!saved)id('rememberNote').textContent='Profile removed from your account.';
    }catch{if(remember===update)id('rememberNote').textContent='Could not save the preference. Try again.'}
    finally{if(remember===update)id('rememberPR').disabled=false}
  };
  return {reset,connect:(handle,save)=>{
    remember=save;saved=profileName(handle);
    if(saved&&!cacheKey){id('profileName').value=saved;load(saved)}
    prefs();
  },show:rows=>{
    id('progress').innerHTML=progress(rows).map(x=>'<div><b>'+x.count+'</b><span>'+x.stage+'</span></div>').join('');
  },personal:handle=>{if(profileName(handle)){id('publicProfile').hidden=true;load(handle)}}};
}
