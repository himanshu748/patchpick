import {copyChecklist} from './pick-card.mjs';
import {brief} from './contributions.mjs';

// Dated examples, kept separate from accounts, local saves and live checks.
const mobile = {
  key:'himanshu748/devswarm#130', repo:'himanshu748/devswarm', number:130,
  title:'Show per-call duration and token counts on mobile trace rows',
  body:'The mobile style in ui/app.html hides timing.\n## Acceptance criteria\nReplay success and failure tested at 320px and 390px widths with no horizontal page overflow.',
  labels:[], rules:[]
};
mobile.brief=brief(mobile);
const pages=[
  ['Match','What could you work on next?',
   'Enter a GitHub username to match issues to public repos and merged pull requests. Prefer a fresh start? Choose a language instead.',
   'Explore five example picks','picks.html#demo'],
  ['Compare','Which project fits?',
   'Compare tasks, see why each one matched and check how often the team replies or merges outside contributions. Small samples can be misleading.',
   'Compare the shortlist','picks.html#demo'],
  ['Check','Is anyone on it?',
   'Paste any public issue. Check assignments, open pull requests and offers to help. When the evidence changes, reconsider the task.',
   'Recheck sitetailor #7','check.html?ref=Yagnik-Trivedi%2Fsitetailor%237'],
  ['Plan','What should you test?',
   'Try a different issue. DevSwarm #130 describes missing details on mobile. Copy a Markdown checklist with the issue link, relevant files and suggested tests.',
   'Check DevSwarm #130','check.html?ref=himanshu748%2Fdevswarm%23130'],
  ['Track','What changed since you left?',
   'Save locally or sign in to track up to 12 issues across devices. With GitHub sign-in you can also get email alerts for assignments and new PR mentions.',
   'Open Tracker','tracker.html'],
  ['Discover','Keep finding new work.',
   'Follow repositories in Today and filter the daily feed by language. Firecrawl Alexandria supplies the Firecrawl feed. Use Issue radar to filter a saved snapshot and export a CSV.',
   'Browse today’s issues','today.html']
];
const box=document.getElementById('productTour');
const trigger=document.getElementById('openTour');
const tabs=box.querySelector('.tourNav');
const back=box.querySelector('.backTour'),next=box.querySelector('.nextTour');
const panels=[...box.querySelectorAll('.tourSheet')];
const label=box.querySelector('.tourPosition');
const stageButtons=[...box.querySelectorAll('[data-stage]')];
function stage(index){
  stageButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
  box.querySelector('.stageRead').textContent=['Saved for later','Working on a change','Pull request opened','Contribution merged'][index];
}
stageButtons.forEach((b,i)=>b.addEventListener('click',()=>stage(i)));
stage(0);
let current=0;
function show(i){
  current=i;
  const [,title,desc,action,url]=pages[i];
  label.textContent='0'+(i+1)+' / 0'+pages.length;
  box.querySelector('.tourTitle').textContent=title;
  box.querySelector('.tourDesc').textContent=desc;
  const link=box.querySelector('.tourGo');
  link.href=url;link.textContent=action+' →';
  panels.forEach((panel,n)=>{
    panel.hidden=n!==i;
    tabs.children[n].setAttribute('aria-pressed',String(i===n));
  });
  back.disabled=i===0;
  next.textContent=i===pages.length-1?'Finish tour ✓':'Next →';
  if(box.open)box.scrollTop=0;
}
pages.forEach(([name],i)=>{
  const b=document.createElement('button');
  b.type='button';b.textContent=name;
  b.addEventListener('click',()=>show(i));
  tabs.append(b);
});
back.onclick=()=>show(Math.max(0,current-1));
next.onclick=()=>current===pages.length-1?box.close():show(current+1);
box.querySelector('.closeTour').onclick=()=>box.close();
box.addEventListener('keydown',e=>{
  if(e.target.matches('textarea, [data-stage]'))return;
  const step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
  if(!step)return;
  e.preventDefault();
  show(Math.min(pages.length-1,Math.max(0,current+step)));
  tabs.children[current].focus();
});
const list=box.querySelector('.tourChecklist');
for(const step of mobile.brief.plan){
  const li=document.createElement('li');li.textContent=step;list.append(li);
}
const copy=box.querySelector('.tourCopy');
copy.addEventListener('click',()=>copyChecklist(mobile,box.querySelector('.tourCopied')));
function open(){
  if(box.open)return;
  show(0);
  stage(0);
  box.querySelector('.tourCopied').textContent='';
  box.showModal();box.scrollTop=0;
}
trigger.setAttribute('href','#tour');
trigger.addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(!location.hash)history.replaceState(null,'','#tour');
  open();
});
box.addEventListener('close',()=>{
  if(location.hash==='#tour')history.replaceState(null,'',location.pathname+location.search);
  trigger.focus({preventScroll:true});
});
function route(){
  if(location.hash==='#tour')open();
  else if(box.open)box.close();
}
window.addEventListener('hashchange',route);
route();
