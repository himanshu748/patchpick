import {parseIssue} from './core.mjs';
import {searchKey} from './shortlist.mjs';
import {languages} from './match.mjs';
import {card} from './pick-card.mjs';
const form=document.querySelector('.finder');
const modes=document.querySelector('.modes');
const fields=form.elements;
for(const language of languages)fields.language.add(new Option(language,language));
const action=form.querySelector('button span');
const hint=document.getElementById('modeHint');
const hints={
  user:hint.textContent,
  language:'Pick a language you know. Find open issues and see which ones already have a pull request or a volunteer.',
  ref:'Paste a GitHub issue link. Check who’s assigned, which pull requests mention it and who’s offered to help.'
};
let mode='user';
function switchMode(next){
  mode=next;
  hint.textContent=hints[mode];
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
}).catch(()=>{ /* the link remains usable */ });

import {mountProof} from './proof.mjs';
fetch('firecrawl-example.json').then(r=>r.json()).then(mountProof).catch(()=>{ /* Keep the static replay link. */ });
