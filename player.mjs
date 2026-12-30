import {frame, duration} from './walkthrough.mjs';
const canvas=document.querySelector('#movie');
const ctx=canvas.getContext('2d');
const container=canvas.parentNode;
const play=document.querySelector('#play'),scrub=container.querySelector('input'),time=document.querySelector('#time');
const load=async src=>{ const image=new Image();image.src=src;await image.decode();return image; };
play.disabled=true;
const [landscape,mark]=await Promise.all([load('landscape.webp'),load('mark.svg'),document.fonts.load('700 30px Geist'),document.fonts.load('700 48px "Plus Jakarta Sans"')]);
let t=0,playing=false,base=0,id;
function draw(){
 frame(ctx,t,landscape,mark);
 time.textContent='0:'+String(Math.floor(t)).padStart(2,'0')+' / 0:32';
 scrub.value=t;
}
function tick(now){
 t=Math.min(duration,Math.max(0,(now-base)/1000));
 draw();
 if(t>=duration){playing=false;play.textContent='Replay'}
 else if(playing)id=requestAnimationFrame(tick);
}
function toggle(){
 playing=!playing;cancelAnimationFrame(id);
 if(playing){
   if(t>=duration)t=0;
   base=performance.now()-1000*t;
   id=requestAnimationFrame(tick);
 }
 play.textContent=playing?'Pause':'Play';
}
play.disabled=false;
play.onclick=canvas.onclick=toggle;
scrub.oninput=()=>{t=Number(scrub.value);base=performance.now()-1000*t;draw()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)toggle()});
const full=document.querySelector('#full');
if(!document.fullscreenEnabled)full.hidden=true;
full.onclick=()=>document.fullscreenElement?document.exitFullscreen():container.requestFullscreen();
document.addEventListener('fullscreenchange',()=>{full.textContent=document.fullscreenElement?'Exit':'Full screen'});
draw();
