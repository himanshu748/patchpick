import {esc} from './details.mjs';
import {trackerURL} from './tracker-url.mjs';
import {parseIssue} from './core.mjs';

export function groups(data){
  const {exclusions,picks}=data;
  const rows=[...exclusions,...picks];
  if(data.partial||rows.length!==9||picks.length!==1||new Set(rows.map(r=>r.key)).size!==9)throw Error('Incomplete example');
  for(const row of rows){
    const [repo,n]=parseIssue(row.key);
    if(repo!=='firecrawl/firecrawl'||row.key!==repo+'#'+n)throw Error('Wrong issue');
    if(row===picks[0])continue;
    const prefix='https://github.com/'+repo+'/';
    const base=row.reason==='overlap'?'pull/':'issues/'+n+'#issuecomment-';
    if(!row.reference?.startsWith(prefix+base)||!/^\d+$/.test(row.reference.slice((prefix+base).length)))throw Error('Incorrect source');
  }
  const overlap=exclusions.filter(x=>x.reason==='overlap'),interest=exclusions.filter(x=>x.reason==='interest');
  if(overlap.length!==4||interest.length!==4)throw Error('Missing checks');
  return {overlap,interest,picks};
}
export function lastCheck(row,key){
  const snap=row?.snapshot;
  if(!snap||row.key!==key||!Number.isFinite(row.checked))return 'Background check unavailable. Use Check now for a fresh result.';
  const time=new Date(row.checked).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
  const refs=snap.partial?'PR check incomplete':snap.prs.length?snap.prs.length+' PR mention'+(snap.prs.length===1?'':'s'):'No PR mentions found';
  return (row.failed?'Last successful check':'Checked')+' '+time+' · '+(snap.state==='closed'?'Closed':'Open')+' · '+(snap.assigned?'Assigned':'Unassigned')+' · '+refs;
}
async function check(key){
  const res=await fetch(trackerURL+'/api/query',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({path:'board:exampleCheck',args:{}}),signal:AbortSignal.timeout(7500)});
  if(!res.ok)throw Error();
  return lastCheck((await res.json()).value,key);
}
export function mountProof(data){
  const sets=groups(data);
  const tabs=document.querySelector('#signalTabs'),panel=document.querySelector('#signalBody');
  const labels={overlap:'PR mentions',interest:'comments',picks:'pick'};
  let latest,observer;
  function paint(mode){
    observer?.disconnect();
    for(const el of tabs.children)el.setAttribute('aria-pressed',String(el.dataset.signal===mode));
    if(mode==='picks'){
      const item=sets.picks[0],ref=encodeURIComponent(item.key);
      panel.innerHTML='<div class="proofPick"><span class="shortTag">Shortlisted · #'+Number(item.number)+'</span>'+
        '<h3>'+esc(item.title.replace(/^\[Feat\] /,''))+'</h3><p>No matching PR or volunteer surfaced in the saved check. Verify the thread before starting.</p>'+
        '<div class="lastReading">Loading the latest background check…</div><div class="proofLinks">'+
        '<a href="check.html?ref='+ref+'">Check now →</a><a href="tracker.html?issue='+ref+'">Track changes</a></div></div>';
      const line=panel.querySelector('.lastReading');
      const load=()=>{
        latest??=check(item.key).catch(()=>lastCheck(null,item.key));
        latest.then(text=>{line.textContent=text});
      };
      if(!window.IntersectionObserver)load();
      else{
        observer=new IntersectionObserver(entries=>{
          if(entries[0].isIntersecting){observer.disconnect();load()}
        },{rootMargin:'180px'});
        observer.observe(line);
      }
      return;
    }
    const overlap=mode==='overlap';
    panel.innerHTML='<div class="sourceRows">'+sets[mode].map(row=>{
      const n=row.key.split('#')[1];
      return '<div><a href="https://github.com/firecrawl/firecrawl/issues/'+n+'" target="_blank" rel="noopener"><span>#'+n+'</span>'+esc(row.topic)+'</a>'+
        '<a href="'+esc(row.reference)+'" target="_blank" rel="noopener" aria-label="Read '+(overlap?'PR':'comment')+' for issue '+n+'">'+(overlap?'PR #'+esc(row.reference.split('/').pop()):'Comment')+' ↗</a></div>';
    }).join('')+'<small>'+(overlap?'A PR may cover only part of an issue. Read the diff before deciding.':'A comment can signal interest. Only maintainers can confirm an assignment.')+'</small></div>';
  }
  for(const [mode,label] of Object.entries(labels)){
    const el=document.createElement('button');
    el.dataset.signal=mode;
    el.setAttribute('aria-controls','signalBody');
    el.textContent=sets[mode].length+' '+label;
    el.onclick=()=>paint(mode);
    tabs.append(el);
  }
  tabs.hidden=false;
  paint('picks');
}
