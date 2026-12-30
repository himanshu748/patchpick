import {languages,username} from './match.mjs';
import {discover,dayKey,json} from './discover.mjs';
import {card,dateText} from './pick-card.mjs';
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
if(!Array.isArray(saved))saved=[];
function cards(rows){
  return rows.map((o,i)=>card(o,i+1,{saved:saved.some(x=>x.key===o.key),example:shelf?o.example:example})).join('');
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
  results.innerHTML='<div class="summaryBox"><div class="eyelabel">'+(example?'SAVED EXAMPLE':'DAILY PICKS')+' · '+dateText(batch.at)+' UTC</div>'+
    '<h2>'+title+'</h2><p>'+(example?'A saved search for a contributor with Python and JavaScript projects. ':p.login?p.owned+' original public repos · '+p.prCount+' recent PRs · ':'')+
    (sampled||'Limited profile history. Try a language for more targeted picks.')+'</p>'+
    '<div class="funnel"><b>'+c.screened+' candidates</b><span>→</span><b>'+c.checked+' checked in depth</b><span>→</span><b>'+picks.length+' picks</b></div>'+
    '<details><summary>What did we check?</summary><p>Excluded during detailed checks · '+c.overlap+' open PR matches, '+c.interest+' likely claims, '+c.withdrawn+' withdrawn offers and '+c.incomplete+' inconclusive results. Up to five top matches appear here, one per project.</p>'+
    '<p>Source pools available alongside GitHub search · '+s.firecrawl+' Firecrawl issues, '+s.projects+' project listings, '+s.rewards+' bounty leads and '+s.community+' discussion links. Only a subset is checked for your profile.</p></details>'+
    (example?'<p>These results are dated. Start your own search above for current matches.</p>':'<div class="searchActions"><button data-refresh>Refresh now</button><button data-clear>Clear search</button><span>Updates on your next visit each UTC day.</span></div>')+'</div>'+
    (notes.length?'<div class="notice">'+esc(notes.join(' '))+'</div>':'')+
    (picks.length?cards(picks):'<div class="notice"><h2>No picks cleared the checks</h2><p>Try another language or Best matches. We leave out known overlaps, likely claims and failed checks.</p><a href="daily.html">Browse the daily feed →</a></div>');
}
function setBusy(on){
  form.querySelector('button').disabled=on;
  savedButton.disabled=on;
  results.setAttribute('aria-busy',String(on));
}
function start(formData){
  const data=new URLSearchParams(formData);
  try{
    if(data.get('user')?.trim())data.set('user',username(data.get('user')));
    else if(!data.get('language'))throw Error('Enter a GitHub username or select a language.');
    else data.delete('user');
    if(!data.get('language'))data.delete('language');
    if(data.get('mode')==='all')data.delete('mode');
    const next='#'+data.toString();
    if(location.hash===next)route();else location.hash=next;
  }catch(err){status.textContent=err.message;fields.user.focus()}
}
form.addEventListener('submit',e=>{e.preventDefault();start(new FormData(form))});
savedButton.onclick=()=>{shelf=!shelf;render()};
results.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-clear')){
    try{localStorage.removeItem(last)}catch{}
    history.replaceState(null,'',location.pathname);
    form.reset();route();return;
  }
  if(b.hasAttribute('data-refresh')){route(true);return}
  if(b.hasAttribute('data-back')){shelf=false;render();return}
  const key=b.dataset.bookmark;
  if(!key)return;
  const item=batch?.picks.find(x=>x.key===key);
  const removing=saved.some(x=>x.key===key);
  if(removing)saved=saved.filter(x=>x.key!==key);
  else if(item)saved.push({...item,example});
  write(bookmarks,saved);
  if(shelf)render();
  else{
    b.textContent=removing?'+ Save':'✓ Saved';b.setAttribute('aria-pressed',String(!removing));savedButton.textContent='Saved ('+saved.length+')';
  }
};
async function route(force=false){
  const id=++generation;
  const previous=read(last);
  const hash=location.hash.slice(1)||previous?.hash||'';
  shelf=false;example=hash==='demo';batch=null;status.textContent='';setBusy(false);form.reset();
  if(!hash||hash==='language'){render();if(hash)fields.language.focus();return}
  const args=new URLSearchParams(hash);
  fields.user.value=args.get('user')||'';
  fields.language.value=args.get('language')||'';
  fields.mode.value=args.get('mode')||'all';
  if(!example&&!force&&previous?.hash===hash&&previous.day===dayKey()){batch=previous.data;render();return}
  results.innerHTML='<div class="loadingBar" aria-hidden="true"></div>';setBusy(true);
  try{
    const value=example?await json('picks-example.json'):await discover({
      login:fields.user.value,language:fields.language.value,mode:fields.mode.value,
      progress:text=>{if(id===generation)status.textContent=text}
    });
    if(id!==generation)return;
    status.textContent='';batch=value;
    if(!example&&value.picks.length){
      const query=new URLSearchParams();
      if(value.person.login)query.set('user',value.person.login);
      if(args.get('language'))query.set('language',args.get('language'));
      if(value.mode!=='all')query.set('mode',value.mode);
      write(last,{hash:query.toString(),day:dayKey(),data:value});
    }
    render();
  }catch(err){
    if(id!==generation)return;
    status.textContent=err.message;
    results.innerHTML='<div class="notice">Search unavailable. <a href="#demo">View a dated example</a> or <a href="daily.html">open the daily feed</a>. <button data-clear>Clear search</button></div>';
  }finally{if(id===generation)setBusy(false)}
}
window.addEventListener('hashchange',()=>route());
route();
