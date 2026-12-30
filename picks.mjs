import {validPick,validBatch,searchKey,parseKey,historyEntries,sameKey,remember} from './shortlist.mjs';
import {languages} from './match.mjs';
import {discover,dayKey,json} from './discover.mjs';
import {card} from './pick-card.mjs';
import {esc} from './details.mjs';
const $=id=>document.getElementById(id);
const form=$('searchPicks'),fields=form.elements,results=$('results'),status=$('progress'),savedButton=$('savedPicks');
for(const language of languages)fields.language.add(new Option(language,language));
const last='patchpick-search-v2', bookmarks='patchpick-saved-v2';
const read=(key,fallback=null)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
function write(key,data){
  try{localStorage.setItem(key,JSON.stringify(data))}
  catch{status.textContent='Your browser blocked storage. These changes will only last on this page.'}
}
let saved=read(bookmarks,[]), batch=null, example=false, shelf=false, generation=0;
saved=Array.isArray(saved)?saved.filter(validPick):[];
let historyList=historyEntries(read(last)), active, fallback=false;
window.addEventListener('storage',e=>{
  if(e.key===last){historyList=historyEntries(read(last));recent()}
  if(e.key===bookmarks){
    const list=read(bookmarks,[]);
    saved=Array.isArray(list)?list.filter(validPick):[];
    if(results.getAttribute('aria-busy')!=='true')render();
  }
});
const stamp=at=>new Date(at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'})+' UTC';
function recent(){
  $('recent').innerHTML=historyList.length?'<span>Recent searches</span>'+historyList.map(r=>{
    const q=parseKey(r.hash);
    const label=[q.login?'@'+q.login:'',q.language,q.mode==='starter'?'Starter':q.mode==='bounty'?'Bounties':''].filter(Boolean).join(' · ');
    return '<a href="#'+esc(q.hash)+'">'+esc(label)+'</a>';
  }).join('')+'<button id="clearRecent">Clear history</button>':'';
}
function clearSearch(all){
  active?.abort();
  let key=location.hash.slice(1)||historyList[0]?.hash||'';
  try{key=parseKey(key).hash}catch{}
  historyList=all?[]:historyList.filter(r=>!sameKey(r.hash,key));
  write(last,historyList);
  history.replaceState(null,'',location.pathname+'#new');
  route();
}
$('recent').addEventListener('click',event=>{if(event.target.id==='clearRecent')clearSearch(true)});
$('cancelSearch').onclick=()=>active?.abort();
recent();

function cards(rows){
  return rows.map((o,i)=>card(o,i+1,{saved:saved.some(x=>x.key===o.key),example:shelf?o.example:example,historical:shelf||fallback||example})).join('');
}
function render(){
  savedButton.textContent='Saved ('+saved.length+')';
  savedButton.setAttribute('aria-pressed',String(shelf));
  if(shelf){
    results.innerHTML='<h2>Saved in this browser</h2><p>These are saved results. Recheck each issue for changes.</p>'+ (saved.length?cards(saved):'<p class="notice">Select + Save on an issue to keep it here.</p>')+'<button data-back>Back to results</button>';
    return;
  }
  if(!batch){
    results.innerHTML='<div class="notice"><h2>Choose where to start</h2><p>Enter a username to use your repositories and pull request history, or select just a language. We’ll look for unassigned issues across projects and check for existing work.</p><a href="#demo">Preview a real search →</a></div>';
    return;
  }
  const {person:p,counts:c,picks,notes,scanned:s}=batch;
  const title=example?'Example shortlist':p.login?'Picks for @'+esc(p.login):esc(p.langs[0]?.lang)+' picks';
  const sampled=p.langs.map(x=>esc(x.lang)+(x.count?' · '+x.count:'')).join(' &nbsp; / &nbsp; ');
  results.innerHTML='<div class="summaryBox"><div class="eyelabel">'+(example?'SAVED EXAMPLE':fallback?'PREVIOUS RESULTS':batch.partial?'PARTIAL RESULTS':'DAILY PICKS')+' · '+stamp(batch.at)+'</div>'+
    '<h2>'+title+'</h2><p>'+(example?'A saved search for a contributor with Python and JavaScript projects. ':p.login?p.owned+' original public repos · '+p.prCount+' recent PRs · ':'')+
    (sampled||'Limited profile history. Try a language for more targeted picks.')+'</p>'+
    '<div class="funnel"><b>'+c.screened+' candidates</b><span>→</span><b>'+c.checked+' checked in depth</b><span>→</span><b>'+picks.length+' picks</b></div>'+
    '<details><summary>What did we check?</summary><p>Excluded during detailed checks · '+c.overlap+' open PR matches, '+c.interest+' likely claims, '+c.withdrawn+' withdrawn offers, '+(c.changed||0)+' changed issues, '+(c.unsubstantiated||0)+' unsupported rewards and '+c.incomplete+' inconclusive results. Up to five top matches appear here, one per project.</p>'+
    '<p>Source pools available alongside GitHub search · '+s.firecrawl+' Firecrawl issues, '+s.projects+' project listings, '+s.rewards+' bounty leads and '+s.community+' discussion links. Only a subset is checked for your profile.</p></details>'+
    (example?'<p>These results are dated. Start your own search above for current matches.</p>':'<div class="searchActions"><button data-refresh>Refresh now</button><button data-clear>Clear search</button><span>Updates on your next visit each UTC day.</span></div>')+'</div>'+
    (notes.length?'<div class="notice">'+esc(notes.join(' '))+'</div>':'')+
    (picks.length?cards(picks):'<div class="notice"><h2>No picks cleared the checks</h2><p>Try another language or Best matches. We leave out known overlaps, likely claims and failed checks.</p><a href="daily.html">Browse the daily feed →</a></div>');
}
function setBusy(on){
  $('cancelSearch').hidden=!on;
  for(const field of form.querySelectorAll('input,select'))field.disabled=on;
  form.querySelector('button').disabled=on;
  savedButton.disabled=on;
  results.setAttribute('aria-busy',String(on));
}
function start(formData){
  try{
    const next='#'+searchKey({login:formData.get('user'),language:formData.get('language'),mode:formData.get('mode')});
    if(location.hash===next)route();else location.hash=next;
  }catch(err){status.textContent=err.message;fields.user.focus()}
}
form.addEventListener('submit',e=>{e.preventDefault();start(new FormData(form))});
savedButton.onclick=()=>{shelf=!shelf;render()};
results.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-clear')){
    clearSearch(false);return;
  }
  if(b.hasAttribute('data-refresh')){route(true);return}
  if(b.hasAttribute('data-back')){shelf=false;render();return}
  const key=b.dataset.bookmark;
  if(!key)return;
  const item=batch?.picks.find(x=>x.key===key);
  const removing=saved.some(x=>x.key===key);
  if(removing)saved=saved.filter(x=>x.key!==key);
  else if(item)saved.push({...item,example,checkedAt:batch.at});
  write(bookmarks,saved);
  if(shelf)render();
  else{
    b.textContent=removing?'+ Save':'✓ Saved';b.setAttribute('aria-pressed',String(!removing));savedButton.textContent='Saved ('+saved.length+')';
  }
};
async function route(force=false){
  const id=++generation;
  active?.abort();
  const control=active=new AbortController();
  historyList=historyEntries(historyList);
  recent();
  const hash=location.hash.slice(1)||historyList[0]?.hash||'';
  shelf=false;example=hash==='demo';batch=null;fallback=false;status.textContent='';setBusy(false);form.reset();
  if(!hash||hash==='new'||hash==='language'){render();if(hash==='language')fields.language.focus();return}
  let previous,timer;
  try{
    const args=example?null:parseKey(hash);
    if(args){
      fields.user.value=args.login;
      fields.language.value=args.language;
      fields.mode.value=args.mode;
      previous=historyList.find(r=>sameKey(r.hash,args.hash))?.data;
      if(!force&&previous?.checkedCurrent&&dayKey(previous.at)===dayKey()){
        batch=previous;render();return;
      }
    }
    results.innerHTML='<div class="loadingBar" aria-hidden="true"></div>';setBusy(true);
    timer=setTimeout(()=>control.abort(Error('The search timed out. Try again later.')),55000);
    const signal=control.signal;
    const value=example?await json('picks-example.json',{signal}):await discover({
      ...args,signal,progress:text=>{if(id===generation)status.textContent=text}
    });
    if(id!==generation)return;
    if(!validBatch(value))throw Error('The search returned incomplete data.');
    status.textContent='';batch=value;
    if(!example){
      // Never replace a complete cached batch with an interrupted run.
      if(!value.partial||!previous){
        historyList=value.picks.length?remember(historyList,args.hash,value):historyList.filter(r=>!sameKey(r.hash,args.hash));
        write(last,historyList);recent();
      }
    }
    render();
  }catch(err){
    if(id!==generation)return;
    const msg=err.name==='AbortError'?'Search cancelled.':err.message;
    if(previous){
      batch=previous;fallback=true;
      status.textContent=msg+' Showing the last successful search from '+stamp(batch.at)+'. Check issues again before starting.';
      render();
    }else{
      status.textContent=msg;
      results.innerHTML='<div class="notice">No current results. <a href="#demo">View a dated example</a> or <a href="daily.html">open the daily feed</a>. <button data-clear>Clear search</button></div>';
    }
  }finally{clearTimeout(timer);if(id===generation)setBusy(false)}
}
window.addEventListener('hashchange',()=>route());
route();
