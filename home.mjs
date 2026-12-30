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
  document.querySelector('#onePick').innerHTML=card(data.picks[0],1,{mini:true,example:true,historical:true});
}).catch(()=>{ /* the link remains usable */ });
