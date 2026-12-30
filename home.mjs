import {username} from './match.mjs';
import {card} from './pick-card.mjs';
const form=document.querySelector('.finder');
const field=form.elements.user;
field.addEventListener('input',()=>field.setCustomValidity(''));
form.addEventListener('submit',event=>{
  event.preventDefault();
  try{location.assign('picks.html#user='+encodeURIComponent(username(field.value)))}
  catch(error){field.setCustomValidity(error.message);field.reportValidity()}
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
