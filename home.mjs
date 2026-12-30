import {parseIssue} from './core.mjs';
import {searchKey} from './shortlist.mjs';
import {languages} from './match.mjs';
import {card,copyMarkdown,copyText} from './pick-card.mjs';
const form=document.querySelector('.finder');
const modes=document.querySelector('.modes');
const fields=form.elements;
for(const language of languages)fields.language.add(new Option(language,language));
const action=form.querySelector('button span');
const hint=document.getElementById('modeHint');
const hints={
  user:hint.textContent,
  language:'Pick a language you know. Find open issues and see which ones already have a pull request or a volunteer.',
  ref:'Paste any public GitHub issue. Check for work in progress or get a checklist for your first change.'
};
let mode='user';
function switchMode(next){
  mode=next;
  hint.textContent=hints[mode];
  fields.user.setCustomValidity('');
  fields.language.setCustomValidity('');
  fields.ref.setCustomValidity('');
  for(const tab of modes.querySelectorAll('button')){
    const active=tab.dataset.mode===mode;
    tab.setAttribute('aria-pressed',String(active));
    const input=fields[tab.dataset.mode];
    input.hidden=input.disabled=!active;
  }
  action.textContent=mode==='ref'?'Check issue':'Find issues';
  form.action=mode==='ref'?'check.html':'picks.html';
}
modes.addEventListener('click',event=>{
  const next=event.target.closest('button')?.dataset.mode;
  if(!next||next===mode)return;
  switchMode(next);
  fields[mode].focus();
});
modes.hidden=false;
form.addEventListener('input',event=>event.target.setCustomValidity(''));
form.addEventListener('submit',event=>{
  event.preventDefault();
  const field=fields[mode];
  try{
    if(mode==='ref'){
      const [repo,number]=parseIssue(field.value);
      location.assign('check.html?ref='+encodeURIComponent(repo+'#'+number));
    }else{
      const query=mode==='language'?{language:field.value}:{login:field.value};
      location.assign('picks.html#'+searchKey(query));
    }
  }catch(error){field.setCustomValidity(error.message);field.reportValidity()}
});
fetch('picks-example.json').then(r=>r.json()).then(data=>{
  const options=document.querySelector('#options');
  function show(index){
    document.querySelector('#onePick').innerHTML=card(data.picks[index],index+1,{mini:true,example:true,historical:true});
    [...options.children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
  }
  for(const [i,o] of data.picks.slice(0,3).entries()){
    const button=document.createElement('button');
    button.textContent=o.brief?.kind||'Issue '+(i+1);
    button.addEventListener('click',()=>show(i));options.append(button);
  }
  show(0);
  const example=data.picks.find(x=>x.key==='Yagnik-Trivedi/sitetailor#7');
  if(!example)return;
  const list=document.createElement('ul');
  const markdown=copyText(example).split('\n');
  const message=document.querySelector('#planMessage');
  for(const [index,line] of markdown.entries()){
    if(!line.startsWith('- [ ] '))continue;
    const li=document.createElement('li');
    const label=document.createElement('label');
    const checkbox=document.createElement('input');
    checkbox.type='checkbox';
    checkbox.onchange=()=>{
      markdown[index]=checkbox.checked?line.replace('[ ]','[x]'):line;
      message.replaceChildren();
      feedback();
    };
    const text=document.createElement('span');
    text.textContent=line.slice(6);
    label.append(checkbox,text);
    li.append(label);
    list.append(li);
  }
  document.querySelector('#planRows').replaceChildren(list);
  const copy=document.querySelector('#planCopy');
  copy.hidden=false;
  copy.onclick=()=>copyMarkdown(markdown.join('\n'),message);
}).catch(()=>{ /* the link remains usable */ });

import {mountProof} from './proof.mjs';
fetch('firecrawl-example.json').then(r=>r.json()).then(mountProof).catch(()=>{ /* Keep the static replay link. */ });

// Keep old section links working, including when the page is opened from a bookmark.
const workModes=document.getElementById('workModes');
const steps=[...workModes.querySelectorAll('button')];
function chooseStep(button){
  for(const step of steps){
    const current=button===step;
    step.setAttribute('aria-pressed',String(current));
    document.getElementById(step.dataset.show).hidden=!current;
  }
}
function fromAnchor(){
  const step=steps.find(b=>'#'+b.dataset.show===location.hash);
  if(step){
    chooseStep(step);
    workModes.scrollIntoView({block:'start'});
  }
}
function feedback(){
  document.dispatchEvent(new CustomEvent('patchpick:feedback'));
}
workModes.hidden=false;
chooseStep(steps[0]);
for(const step of steps)step.onclick=()=>{
  if(step.getAttribute('aria-pressed')==='true')return;
  chooseStep(step);
  history.replaceState(null,'','#'+step.dataset.show);
  feedback();
};
window.addEventListener('hashchange',fromAnchor);
fromAnchor();
const stageHints=[
  'Read the issue and check for existing work.',
  'Reproduce the problem and write a test for the fix.',
  'Link the issue in your PR and share the test results.',
  'Your change landed. Pick your next issue when you’re ready.'
];
const stages=[...document.querySelectorAll('.progressRail button')];
stages.forEach((button,index)=>button.onclick=()=>{
  stages.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  document.getElementById('stageTip').textContent=stageHints[index];
  feedback();
});
for(const group of [stages,steps]){
  group.forEach((button,i)=>button.addEventListener('keydown',e=>{
    const delta=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
    if(!delta)return;
    e.preventDefault();
    const next=group[(i+delta+group.length)%group.length];
    next.focus();next.click();
  }));
}

// Collapse the mobile menu for links that stay on this page.
document.querySelector('#navlinks a[href="#workflow"]').addEventListener('click',()=>{
  const toggle=document.querySelector('.toggle');
  if(toggle.getAttribute('aria-expanded')==='true')toggle.click();
});
