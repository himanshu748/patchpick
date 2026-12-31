import {countAction} from './usage.mjs';
import {esc,meta,order,label,detail} from './details.mjs';
import {classify,unique} from './core.mjs';
const $=id=>document.getElementById(id);
const modal=$('modal');
let rows=[],filtered=[],selected='',onlySaved=false,saved=new Set();
try{saved=new Set(JSON.parse(localStorage.getItem('patchpick-v1')||'[]'))}catch{}
function show(html){$('content').innerHTML=html;if(!modal.open)modal.showModal();modal.scrollTop=0}
function pick(key,popup=true){
 const i=filtered.find(x=>x.key===key);selected=i?.key||'';
 for(const el of document.querySelectorAll('.row'))el.setAttribute('aria-pressed',String(el.dataset.key===selected));
 $('panel').innerHTML=i?detail(i,false,saved):'<p>Choose an issue to inspect its evidence.</p>';
 if(i&&popup&&matchMedia('(max-width:790px)').matches)show(detail(i,false,saved));
}
function reset(){for(const k of ['q','repo','status'])$(k).value='';onlySaved=false;selected='';render()}
function render(){
 const q=$('q').value.trim().toLowerCase(),s=$('status').value;
 filtered=rows.filter(i=>{
   if(onlySaved && !saved.has(i.key)) return false;
   if($('repo').value && i.repo!==$('repo').value) return false;
   if(![i.key,i.title,...i.labels].join(' ').toLowerCase().includes(q)) return false;
   switch(s) {
    case '': return true;
    case 'Bounty mentions': return i.bounty;
    case 'Unassigned': return !i.assignees;
    case 'No PR match': return !i.assignees && !!i.ev && !i.ev.partial && !i.prs.length;
    default: return i.status===s;
   }
 });
 const mode=$('sort').selectedIndex;
 filtered.sort((a,b)=>(mode===0?order.indexOf(a.status)-order.indexOf(b.status)||b.prs.length-a.prs.length:mode===2?b.comments-a.comments:0)||b.updated_at.localeCompare(a.updated_at));
 $('result').textContent=filtered.length+' of '+rows.length+' issues';
 $('saved').setAttribute('aria-pressed',String(onlySaved));$('saved').textContent='Saved'+(saved.size?' '+saved.size:'');
 $('rows').innerHTML=filtered.map(i=>'<button class="row" data-key="'+esc(i.key)+'"><div class="between">'+meta(i)+label(i)+'</div><strong>'+esc(i.title)+'</strong></button>').join('')||'<div class="empty"><p>No issues match these filters.</p><button id="reset">Clear filters</button></div>';
 $('export').disabled=!filtered.length;
 pick(filtered.some(i=>i.key===selected)?selected:filtered[0]?.key,false);
}
function metrics(){
 const total=rows.length,un=rows.filter(i=>!i.assignees).length,over=rows.filter(i=>i.prs.length).length,b=rows.filter(i=>i.bounty);
 const list=[['Open issues',total,total,'5 repos with results','','#4945e9'],['Unassigned',un,total,(total-un)+' already assigned','Unassigned','#118e81'],['PR overlap',over,un,rows.reduce((s,i)=>s+i.prs.length,0)+' open pull requests','PR overlap','#8662df'],['Bounty mentions',b.length,total,b.filter(i=>i.prs.length).length+' also have a PR','Bounty mentions','#ec8423']];
 $('metrics').innerHTML=list.map(([title,n,den,sub,v,color])=>'<button class="metric" data-filter="'+v+'"><span>'+title+'</span><b>'+n+'</b><div class="spark" aria-hidden="true">'+Array.from({length:12},(_,k)=>'<i style="background:'+(k<Math.round(n*12/den)?color:'#e7e9f1')+'"></i>').join('')+'</div><small>'+sub+'</small></button>').join('');
}
function exportCSV(){
 const cell=v=>{let s=String(v);return '"'+(/^[\s]*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"'};
 const csv=[['Issue','Title','Signal','Funding','GitHub','PRs','Discussion','Updated'],...filtered.map(i=>[i.key,i.title,i.status,i.bounty?'Unverified':'',i.source_url,i.prs.join(' '),i.interest.join(' '),i.updated_at])].map(row=>row.map(cell).join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='patchpick.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
$('export').onclick=exportCSV;
for(const id of ['repo','q','status','sort'])$(id).oninput=()=>{selected='';render();$('rows').scrollTop=0};
$('saved').onclick=()=>{onlySaved=!onlySaved;render()};
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return;const d=el.dataset;
 if(d.key)pick(d.key);
 if(d.filter!==undefined){reset();$('status').value=d.filter;render();$('rows').scrollTop=0}
 if(d.save){
   saved.has(d.save)?saved.delete(d.save):saved.add(d.save);
   let message=saved.has(d.save)?'Added to radar shortlist':'Removed from radar shortlist';
   try{
     localStorage.setItem('patchpick-v1',JSON.stringify([...saved]));
     if(saved.has(d.save)) countAction('issue-save');
   }
   catch{message='Storage blocked. This change lasts only on this page.'}
   if(modal.open)modal.close();
   render();
   document.dispatchEvent(new CustomEvent('patchpick:feedback',{detail:message}));
 }
 if(d.run)location.href='check.html?ref='+encodeURIComponent(d.run);
 if(d.copy&&!navigator.clipboard?.writeText)el.textContent='Use permalink';
 else if(d.copy)navigator.clipboard.writeText(new URL('?issue='+encodeURIComponent(d.copy),location.href).href).then(()=>el.textContent='Copied').catch(()=>el.textContent='Use permalink');
 if(el.id==='reset')reset();
});
$('export').disabled=true;
try{
 const [pages,ev]=await Promise.all(['snapshot','evidence'].map(n=>fetch(n+'.json',{signal:AbortSignal.timeout(12000)}).then(r=>r.json())));
 rows=unique(pages).map(i=>classify(i,ev[i.key]));
 for(const r of [...new Set(rows.map(i=>i.repo))].sort())$('repo').add(new Option(r,r));
 for(const name of ['Unassigned','No PR match','Bounty mentions',...order])$('status').add(new Option(name,name));
 const filter = new URLSearchParams(location.search).get('filter');
 if (filter && Array.from($('status').options).some(o=>o.value===filter)) $('status').value=filter;
 metrics();render();
 const focus=new URLSearchParams(location.search).get('issue');
 if(filtered.some(i=>i.key===focus)){
   pick(focus);
   if(!modal.open)document.querySelector('.row[aria-pressed="true"]').scrollIntoView({block:'center'});
 }
}catch(e){$('result').textContent='Snapshot unavailable. Reload to retry.'}