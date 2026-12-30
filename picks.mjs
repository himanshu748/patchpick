import {validPick,validBatch,searchKey,parseKey,historyEntries,sameKey,remember} from './shortlist.mjs';
import {languages} from './match.mjs';
import {discover,dayKey,json} from './discover.mjs';
import {card,comparison,copyText} from './pick-card.mjs';
import {esc} from './details.mjs';
const $=id=>document.getElementById(id);
const form=$('searchPicks'),fields=form.elements,results=$('results'),status=$('progress'),savedButton=$('savedPicks');
for(const language of languages)fields.language.add(new Option(language,language));
const last='patchpick-search-v2', bookmarks='patchpick-saved-v2';
const read=(key,fallback=null)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
function write(key,data){
  try{localStorage.setItem(key,JSON.stringify(data));return true}
  catch{status.textContent='Your browser blocked storage. These changes will only last on this page.'}
}
let selected=0;
let saved=read(bookmarks,[]), batch=null, example=false, shelf=false, generation=0;
saved=Array.isArray(saved)?saved.filter(validPick):[];
let historyList=historyEntries(read(last)).filter(r=>r.data.version>=3), active, fallback=false;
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
    const label=[q.login?'@'+q.login:'',q.language,q.mode==='firecrawl'?'Firecrawl':q.mode==='starter'?'Starter':q.mode==='bounty'?'Bounties':''].filter(Boolean).join(' · ');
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
function rejected(rows){
  const groups=['overlap','interest'].map(reason=>{
    const group=rows.filter(o=>o?.reason===reason&&/^https:\/\/github\.com\/[a-z0-9-]+\/[a-z0-9_.-]+\/(?:pull|issues)\/[1-9]\d*(?:#issuecomment-\d+)?$/i.test(o.reference));
    if(!group.length)return '';
    return '<div><strong>'+group.length+(reason==='overlap'?' with a PR reference':' with signs of interest')+'</strong>'+group.map(o=>{
      const ref=o.reference.match(/\/pull\/(\d+)$/);
      const label=ref?'PR #'+ref[1]:o.reference.includes('issuecomment')?'Comment':'Issue description';
      return '<a href="'+esc(o.reference)+'" rel="noopener noreferrer" target="_blank"><span>'+esc(String(o.key).replace('firecrawl/firecrawl','Issue '))+'</span><b>'+label+' ↗</b></a>';
    }).join('')+'</div>';
  });
  return groups.some(Boolean)?'<section id="skipped" class="excluded"><h3>Why we skipped these</h3><p>A reference or a comment can signal work in progress. Check the source before deciding.</p>'+groups.join('')+'</section>':'';
}
function render(){
  savedButton.textContent='Saved ('+saved.length+')';
  savedButton.setAttribute('aria-pressed',String(shelf));
  if(shelf){
    results.innerHTML='<h2>Saved in this browser</h2><p>Recheck a saved issue or <a href="tracker.html">sync selected issues across devices</a>.</p>'+ (saved.length?cards(saved):'<p class="notice">Select + Save on an issue to keep it here.</p>')+'<button data-back>Back to results</button>';
    return;
  }
  if(!batch){
    results.innerHTML='<div class="notice"><h2>Choose where to start</h2><p>Use your GitHub history for personal matches, or pick a language to explore. We’ll check for open pull requests and signs someone has started work.</p><a href="#demo">Preview a real search →</a></div>';
    return;
  }
  const {person:p,counts:c,picks,notes,scanned:s}=batch;
  const title=batch.mode==='firecrawl'?(example?'9 Firecrawl issues. 1 to explore.':'Firecrawl shortlist'):example?'Example shortlist':p.login?'Picks for @'+esc(p.login):esc(p.langs[0]?.lang)+' picks';
  const sampled=batch.mode==='firecrawl'?'Firecrawl Alexandria · '+s.firecrawl+' issues in the daily feed':p.langs.map(x=>esc(x.lang)+(x.count?' · '+x.count:'')).join(' &nbsp; / &nbsp; ');
  const skipped=rejected(Array.isArray(batch.exclusions)?batch.exclusions.slice(0,9):[]);
  const side=(picks.length>1?comparison(picks,selected):'')+skipped;
  const menu=picks.length?'<div class="workspace'+(side?'':' onlyPick')+'">'+(side?'<div class="sideBySide">'+side+'</div>':'')+'<div id="focusPick" tabindex="-1" aria-live="polite">'+selectedCard()+'</div></div>':'';
  results.innerHTML='<div class="summaryBox"><div class="eyelabel">'+(example?'SAVED EXAMPLE':fallback?'PREVIOUS RESULTS':batch.partial?'PARTIAL RESULTS':'DAILY PICKS')+' · '+stamp(batch.at)+'</div>'+
    '<h2>'+title+'</h2><p>'+(example?(batch.mode==='firecrawl'?'':'Saved search for @himanshu748 · '):p.login?p.owned+' original public repos · '+p.prCount+' recent PRs · ':'')+
    (sampled||'Limited profile history. Try a language for more targeted picks.')+'</p>'+
    (Number.isSafeInteger(p.mergedChecked)&&p.mergedChecked?'<p class="workline">Reviewed files in '+p.mergedChecked+' merged PR'+(p.mergedChecked===1?'':'s')+' · '+esc((Array.isArray(p.skills)?p.skills:[]).join(' · '))+'</p>':'')+
    '<div class="funnel"><b>'+c.screened+' candidates</b><span>→</span><b>'+c.checked+' checked in depth</b><span>→</span><b>'+picks.length+(picks.length===1?' pick':' picks')+'</b>'+(skipped?'<button type="button" data-skips>See exclusions ↓</button>':'')+'</div>'+
    '<details><summary>What did we check?</summary><p>Excluded during detailed checks · '+c.overlap+' open PR matches, '+c.interest+' signs of interest, '+c.withdrawn+' withdrawn offers, '+(c.changed||0)+' changed issues, '+(c.unsubstantiated||0)+' unsupported rewards and '+c.incomplete+' inconclusive results. Up to five picks appear here. Only Firecrawl mode allows multiple issues from one repository.</p>'+
    '<p>Source pools available alongside GitHub search · '+s.firecrawl+' Firecrawl issues, '+s.projects+' project listings, '+s.rewards+' bounty leads and '+s.community+' discussion links. Only a subset is checked for your profile. Shared language searches used · '+(s.indexed||0)+'.</p>'+
    (!example&&Number.isSafeInteger(batch.metrics?.githubCalls)&&Number.isFinite(batch.metrics?.elapsedMs)?'<p>Search finished in '+(batch.metrics.elapsedMs/1000).toFixed(1)+' s · '+batch.metrics.githubCalls+' GitHub requests attempted, including any stopped by rate limits.</p>':'')+'</details>'+
    (example?(batch.mode==='firecrawl'?'<div class="searchActions"><a class="primary btn" href="#mode=firecrawl">Run live checks →</a></div>':'<p>This is a saved example. Run a search above for current matches.</p>'):'<div class="searchActions"><button data-refresh>Refresh now</button><button data-clear>Clear search</button><span>Updates on your next visit each UTC day.</span></div>')+'</div>'+
    (notes.length?'<div class="notice">'+esc(notes.join(' '))+'</div>':'')+
    (picks.length?menu:'<div class="notice"><h2>No matches this time</h2><p>Try another language or Best matches. We leave out known overlaps, likely claims and failed checks.</p><a href="daily.html">Browse the daily feed →</a></div>'+skipped);
}
function selectedCard(){
  const o=batch.picks[selected];
  const name=selected===0?'Top match':'Alternative '+(selected+1);
  return '<div class="focusLabel"><span>'+name+'</span><span>'+esc(o.brief?.kind||'Issue')+'</span></div>'+
    card(o,selected+1,{saved:saved.some(x=>x.key===o.key),example,historical:fallback||example});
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
  if(b.hasAttribute('data-skips')){$('skipped')?.scrollIntoView({block:'start'});return}
  if(b.hasAttribute('data-select')){
    selected=Number(b.dataset.select);
    for(const btn of results.querySelectorAll('[data-select]'))btn.setAttribute('aria-pressed',String(btn===b));
    const panel=$('focusPick');
    panel.innerHTML=selectedCard();
    if(matchMedia('(max-width: 860px)').matches)panel.scrollIntoView({block:'start'});
    return;
  }
  if(b.dataset.copy){
    const item=(shelf?saved:batch.picks).find(x=>x.key===b.dataset.copy);
    const output=b.closest('.gamePlan').querySelector('[role=status]');
    if(!item)return;
    const value=copyText(item);
    (async()=>{
      try{await navigator.clipboard.writeText(value);output.textContent='Plan copied';document.dispatchEvent(new CustomEvent('patchpick:feedback',{detail:'Plan copied to clipboard'}))}
      catch{
        const area=document.createElement('textarea');
        area.readOnly=true;area.value=value;area.setAttribute('aria-label','Copy this plan');
        output.replaceChildren(area);area.select();
      }
    })();
    return;
  }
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
  const persisted=write(bookmarks,saved);
  const feedback=removing?'Removed from saved issues':persisted?'Saved in this browser':'Saved for this page only';
  document.dispatchEvent(new CustomEvent('patchpick:feedback',{detail:feedback}));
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
  shelf=false;selected=0;example=hash==='demo'||hash==='firecrawl-demo';batch=null;fallback=false;status.textContent='';setBusy(false);form.reset();
  if(!hash||hash==='new'||hash==='language'){render();if(hash==='language')fields.language.focus();return}
  let previous,timer;
  try{
    const args=example?null:parseKey(hash);
    if(args){
      fields.user.value=args.login;
      fields.language.value=args.language;
      fields.mode.value=args.mode;
      previous=historyList.find(r=>sameKey(r.hash,args.hash))?.data;
      if(!force&&previous?.version===4&&previous.checkedCurrent&&dayKey(previous.at)===dayKey()){
        batch=previous;render();return;
      }
    }
    results.innerHTML='<div class="loadingBar" aria-hidden="true"></div><div class="skeleton" aria-hidden="true"><i></i><i></i><i></i></div>';setBusy(true);
    timer=setTimeout(()=>control.abort(Error('The search timed out. Try again later.')),55000);
    const signal=control.signal;
    const value=example?await json(hash==='firecrawl-demo'?'firecrawl-example.json':'picks-example.json',{signal}):await discover({
      ...args,signal,progress:text=>{if(id===generation)status.textContent=text}
    });
    if(id!==generation)return;
    if(!validBatch(value))throw Error('The search returned incomplete data.');
    status.textContent='';batch=value;
    if(hash==='firecrawl-demo')fields.mode.value='firecrawl';
    if(!example){
      // Never replace a complete cached batch with an interrupted run.
      if(!value.partial||!previous){
        historyList=value.picks.length?remember(historyList,args.hash,value):historyList.filter(r=>!sameKey(r.hash,args.hash));
        write(last,historyList);recent();
      }
    }
    render();
    if(example)results.scrollIntoView({block:'start'});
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
