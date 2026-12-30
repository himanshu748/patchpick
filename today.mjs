import {watchList,repository,searchURL,fromSearch,sources,changeFor,markRead,prioritize,fresh} from './morning.mjs';
import {historyEntries,parseKey} from './shortlist.mjs';
import {guideMatches,guideTopics,resources} from './source-signals.mjs';
import {getJSON} from './requests.mjs';
import {esc} from './details.mjs';
const $=id=>document.getElementById(id);
const read=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{$('hint').textContent='Storage unavailable. Changes are temporary.'}};
const keys={watch:'patchpick-watch-v1',seen:'patchpick-seen-v1',auto:'patchpick-auto-v1'};
const initial=read(keys.watch),recent=historyEntries(read('patchpick-search-v2')).find(r=>r.data.person.login);
const profile=recent?.data.person;
const cycle=15*60000;
let watch=watchList(initial?.repos),stored=initial?.data;
if(!fresh(stored?.at)||!Array.isArray(stored.rows)||!Array.isArray(stored.repos)||stored.repos.join()!==watch.join())stored=null;
let seen=read(keys.seen),board,feed,context,view='all',page=12,visible=[],batch=[],sequence=0,request,refreshing=false;
const time=ms=>new Date(ms).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
if(recent){
  $('dayLead').textContent='Sorted for @'+profile.login+' using your last search. Check each lead before starting.';
  $('matchMe').href='picks.html#'+parseKey(recent.hash).hash;
  $('matchMe').textContent='Open my shortlist →';
}
$('auto').checked=read(keys.auto)===true;
const isWatched=r=>watch.includes(repository(r));
const hint=(text='')=>{$('hint').textContent=text};
$('follow').open=matchMedia('(min-width:841px)').matches||location.hash==='#follow';
function paintWatch(){
  $('watchedCount').textContent=watch.length?watch.length+' of 6':'';
  $('watched').innerHTML=watch.map(r=>'<button data-remove="'+esc(r)+'" aria-label="Remove '+esc(r)+'">'+esc(r)+' ×</button>').join('');
  $('auto').disabled=!watch.length;
  $('watchInfo').textContent=stored?.at?(stored.pending?'Partial sample · ':'Last sample · ')+time(stored.at):'';
}
function paintHealth(status){
  const last=context?.history?.[0];
  $('health').innerHTML=status.map(s=>'<div><span class="'+(s.ok?'ok':'')+'">'+s.name+'</span><span>'+(s.ok?esc(time(s.at)):'Unavailable')+'</span></div>').join('')+
    (Number.isSafeInteger(last?.fresh)&&fresh(last.at)?'<div><span class="ok">Guides read</span><span>'+last.fresh+' · '+esc(time(last.at))+'</span></div>':'');
}
function evidence(row){
  const docs=guideMatches(context,row.repo,Date.now());
  const refs=resources((Array.isArray(row.hints?.links)?row.hints.links:[]).map(r=>r?.url).join(' '));
  if(!docs.length&&!refs.length)return '';
  const link=(url,label)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>';
  return '<details><summary>Project resources</summary>'+docs.map(g=>'<p>'+link(g.url,g.kind)+' · '+esc(time(g.at))+'</p><p>'+esc(g.topics.map(k=>guideTopics[k]).join(' · '))+'</p>').join('')+
    refs.map(r=>'<p>'+link(r.url,r.kind)+' · Linked from issue</p>').join('')+'</details>';
}
function article(row){
  const following=isWatched(row.repo),change=changeFor(row,seen);
  const label=row.channels.filter(x=>x!=='Watching').join(' · ')||'Watchlist';
  const tag=row.hints?.proposal||/bounty|reward|\$\s*\d/i.test(row.title)?'Check funding':row.hints?.wait?'Wait for assignment':'';
  return '<article class="leadRow"><div class="leadMeta"><span>'+esc(label)+'</span>'+(change?'<b>'+change+'</b>':'')+
    (tag?'<b class="caution">'+tag+'</b>':'')+'<time>'+esc(time(row.updated_at))+'</time></div>'+
    '<a href="'+esc(row.source_url)+'" target="_blank" rel="noopener noreferrer" class="project">'+esc(row.key)+' ↗</a><h2>'+esc(row.title)+'</h2>'+
    (row.why?.length?'<p>Matches your work · '+esc(row.why.join(' · '))+'</p>':'')+
    '<div class="leadActions"><a href="check.html?ref='+encodeURIComponent(row.key)+'">Check issue →</a>'+
    '<button type="button" data-follow="'+esc(row.repo)+'" aria-pressed="'+following+'">'+(following?'✓ Watching':'+ Watch repo')+'</button></div>'+evidence(row)+'</article>';
}
function render(){
  const {items,status}=sources(board,feed,stored);
  batch=items;
  if(!Number.isFinite(seen?.at)&&items.length){
    seen=markRead(items);write(keys.seen,seen);
  }
  paintHealth(status);
  const q=$('keyword').value.trim().toLowerCase(),lang=$('lang').value;
  const relevant=row=>view==='all'||(view==='new'&&changeFor(row,seen))||(view==='watch'&&row.channels.includes('Watching'))||(view==='fc'&&row.channels.includes('Firecrawl'));
  const found=items.filter(row=>relevant(row)&&(!lang||row.channels.includes(lang))&&
    [row.title,row.key,...row.skills].join(' ').toLowerCase().includes(q));
  visible=profile&&Array.isArray(profile.skills)?prioritize(found,profile):found;
  if(view==='all'&&!q){
    const groups=new Map();
    visible=visible.map(row=>{
      const position=groups.get(row.repo)||0;
      groups.set(row.repo,position+1);
      return {row,position};
    }).sort((a,b)=>a.position-b.position).map(x=>x.row);
  }
  for(const button of $('filters').children)button.setAttribute('aria-pressed',String(button.dataset.view===view));
  const changes=items.filter(row=>changeFor(row,seen)).length;
  $('filters').children[1].textContent=changes?'Changes ('+changes+')':'Changes';
  $('count').textContent=visible.length+(visible.length===1?' lead':' leads')+' · Check before starting';
  $('mark').disabled=!changes;
  $('issueList').innerHTML=visible.slice(0,page).map(article).join('')||
    '<div class="nothing">'+(view==='watch'&&!watch.length?'Add a repository to your watchlist below. <a href="#follow">Add a project →</a>':
      view==='new'?'No matching changes since you last marked the feed as seen.':!items.length?'The feed is unavailable. Try refreshing or <a href="picks.html#firecrawl-demo">replay a saved example</a>.':'No matching leads. Try a different filter.')+'</div>';
  $('more').hidden=visible.length<=page;
  $('issueList').setAttribute('aria-busy','false');
}
async function updateWatch(force=false,previous=null){
  if(!watch.length||(!force&&stored&&!stored.pending&&Date.now()-stored.at<cycle))return;
  lastAuto=Date.now();
  const id=++sequence,repos=[...watch];
  request?.abort();
  request=new AbortController();
  $('watchInfo').textContent='Checking GitHub…';
  try{
    const data=await getJSON(searchURL(repos),{signal:request.signal});
    if(id!==sequence)return;
    const rows=fromSearch(data,repos);
    stored={repos,at:Date.now(),rows};
    write(keys.watch,{repos,data:stored});
    paintWatch();
  }catch(e){
    if(id!==sequence)return;
    if(previous&&e.status===422){
      watch=previous.watch;stored=previous.stored;
      write(keys.watch,{repos:watch,data:stored});paintWatch();
      $('follow').open=true;
      $('watchInfo').textContent='GitHub could not search that repository. Check the public name.';
      return;
    }
    $('watchInfo').textContent=(e.retryAt?e.message:'Watchlist check unavailable.')+(stored?' Last sample · '+time(stored.at):'');
  }
}
async function refresh(force){
  if(refreshing)return;
  refreshing=true;$('sync').disabled=true;$('sync').textContent='Checking…';
  const retained=[];
  const load=async(url,old)=>{
    try{
      const next=await getJSON(url);
      if((url==='/api/board'&&!next?.shards)||(url==='/api/radar'&&!Array.isArray(next?.issues)))throw Error();
      return next;
    }catch{
      if(old)retained.push(url==='/api/board'?'language feeds':url==='/api/radar'?'Firecrawl':'guides');
      return old;
    }
  };
  const extra=load('/api/context',context);
  try{
    const [a,b]=await Promise.all([load('/api/board',board),load('/api/radar',feed),updateWatch(force)]);
    board=a;feed=b;
    const missing=sources(board,feed,stored).status.filter(s=>!s.ok);
    const report=()=>hint([missing.length?'Unavailable or expired · '+missing.map(x=>x.name).join(', '):'',
      retained.length?'Refresh interrupted. Showing earlier data for '+retained.join(', ')+'.':''].filter(Boolean).join(' '));
    report();render();
    context=await extra;
    if(retained.includes('guides'))report();
    if(context)render();
  }finally{refreshing=false;$('sync').disabled=false;$('sync').textContent='Refresh'}
}
function choose(name){
  if(name==='watch'&&!watch.length)$('follow').open=true;
  view=name;page=12;
  if(view==='fc'||view==='watch')$('lang').value='';
  render();
}
async function toggle(raw,adding){
  const name=repository(raw);
  if(!name){$('watchInfo').textContent='Use owner/repository or a GitHub repository URL.';return}
  if(adding&&watch.includes(name)){choose('watch');return}
  const next=adding?[...watch,name]:watch.filter(r=>r!==name);
  if(next.length>6){hint('You can follow up to six repositories. Remove one first.');return}
  try{if(next.length)searchURL(next)}catch(e){hint(e.message);return}
  sequence++;request?.abort();
  const previous={watch,stored};
  watch=next;
  // Adding or removing a repo must not discard the remaining feed on a network failure.
  stored=stored&&next.length?{...stored,repos:next,rows:stored.rows.filter(row=>next.includes(repository(row?.repo))),pending:true}:null;
  write(keys.watch,{repos:watch,data:stored});
  $('repository').value='';hint();paintWatch();render();
  const ticket=watch;
  if(watch.length)await updateWatch(true,adding?previous:null);
  if(watch===ticket && isWatched(name)===adding)
    document.dispatchEvent(new CustomEvent('patchpick:feedback',{detail:(adding?'Watching ':'Stopped watching ')+name}));
  render();
}
$('filters').onclick=e=>{const name=e.target.dataset.view;if(name)choose(name)};
$('keyword').oninput=$('lang').onchange=()=>{page=12;render()};
$('watched').onclick=e=>{if(e.target.dataset.remove)toggle(e.target.dataset.remove,false)};
$('issueList').onclick=e=>{const name=e.target.dataset.follow;if(name)toggle(name,!isWatched(name))};
$('watchForm').onsubmit=async e=>{
  e.preventDefault();
  const name=repository($('repository').value);
  await toggle($('repository').value,true);
  if(name&&isWatched(name)){$('keyword').value='';choose('watch')}
};
$('mark').onclick=()=>{seen=markRead(batch);write(keys.seen,seen);render()};
$('sync').onclick=()=>refresh(true);
$('more').onclick=()=>{page+=12;render()};
$('auto').onchange=()=>write(keys.auto,$('auto').checked);
let lastAuto=Date.now();
function tick(){
  if(document.hidden||refreshing||!watch.length||!$('auto').checked||Date.now()-lastAuto<cycle)return;
  lastAuto=Date.now();refresh(false);
}
setInterval(tick,60000);
document.addEventListener('visibilitychange',tick);
window.addEventListener('storage',e=>{
  if(e.key===keys.watch){
    const value=read(keys.watch);
    sequence++;request?.abort();watch=watchList(value?.repos);
    stored=Array.isArray(value?.data?.repos)&&value.data.repos.join()===watch.join()?value.data:null;
    paintWatch();render();
  }
  if(e.key===keys.auto)$('auto').checked=read(keys.auto)===true;
  if(e.key===keys.seen){seen=read(keys.seen);render()}
});
paintWatch();refresh(false);
