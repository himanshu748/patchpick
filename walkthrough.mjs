// A deterministic 32-second, captioned walkthrough. Shared by the site and MP4 renderer.
export const duration = 32;
export function frame(ctx,t,landscape,mark) {
 const ink='#0c1f3c',blue='#1552ef',gray='#485f7e',white='#fff';
 const clamp = x => Math.min(1, Math.max(0,x));
 const ease = x => 1-(1-clamp(x))**3;
 const box=(x,y,w,h,r,color)=>{
   ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
 };
 const text=(s,x,y,size,color=ink,align='left',weight=700)=>{
   ctx.textAlign=align;ctx.fillStyle=color;ctx.font=weight+' '+size+(size>=42?'px "Plus Jakarta Sans", sans-serif':'px Geist, sans-serif');
   ctx.fillText(s,x,y);
 };
 const mid=(s,y,size,color=ink)=>text(s,640,y,size,color,'center');
 const line=(x1,y1,x2,y2)=>{ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle='#dce6f4';ctx.lineWidth=2;ctx.stroke()};
 const card=(x,y,w,h)=>{box(x,y+7,w,h,23,'#133a7720');box(x,y,w,h,23,white)};
 const cue=(s)=>{box(0,622,1280,98,0,ink);mid(s,681,29,white);box(0,714,1280*t/duration,6,0,'#81cfff')};
 const enter=(delay,local)=>{const v=ease((local-delay)/.5);ctx.save();ctx.translate(0,26*(1-v));ctx.globalAlpha*=v};
 const scene = [0,4,9,15,21,27].filter(x=>x<=t).length-1;
 const start=[0,4,9,15,21,27][scene],local=t-start;
 ctx.save();ctx.fillStyle='#daf1ff';ctx.fillRect(0,0,1280,720);
 if(scene===0||scene===5){
   ctx.drawImage(landscape,0,200,1280,427);
   const gradient=ctx.createLinearGradient(0,198,0,295);
   gradient.addColorStop(0,'#daf1ff');gradient.addColorStop(1,'#daf1ff00');
   ctx.fillStyle=gradient;ctx.fillRect(0,198,1280,98);
 } else {
   for(let k=22;k<1280;k+=32)for(let j=20;j<620;j+=32)box(k,j,2,2,1,'#accfea');
 }
 ctx.drawImage(mark,54,34,43,43);text('Patchpick',111,68,33);
 text('FIRECRAWL ALEXANDRIA    /    GITHUB',1220,62,18,gray,'right');
 ctx.save();
 if(scene>0){ctx.globalAlpha=ease(local/.32);ctx.translate(0,20*(1-ctx.globalAlpha))}
 if(scene===0){
   mid('Check before you code.',242,78);
   mid('Is someone already fixing this issue?',311,36,blue);
 } else if(scene===1){
   mid('Start with an issue link',192,55);
   card(109,256,1062,112);
   const value='github.com/kestra-io/kestra/issues/24029';
   const typed=value.slice(0,Math.floor(clamp((local-.3)/2.1)*value.length));
   text(typed+(local<2.55?'|':''),150,324,30);
   box(910,273,244,78,14,local>3.3?'#1239b6':blue);
   text(local>3.3?'Checking…':'Check issue',1032,322,27,white,'center');
   text('Try an example',391,442,23,gray);
   text('Kestra #24029',610,442,23,blue);
   if(local>2.5&&local<3.7){
     ctx.save();const v=ease((local-2.5)/.72);
     ctx.translate(820+204*v,514-176*v);
     ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(4,42);ctx.lineTo(14,29);ctx.lineTo(24,48);ctx.lineTo(32,43);ctx.lineTo(22,25);ctx.lineTo(40,23);ctx.closePath();ctx.lineWidth=3;ctx.strokeStyle=white;ctx.fillStyle=ink;ctx.fill();ctx.stroke();ctx.restore();
   }
 } else if(scene===2){
   card(113,120,1054,432);
   text('kestra-io/kestra   #24029',166,182,25,blue);
   text('A file path with spaces breaks read()',166,246,43);
   for(const [idx,pair] of [['Label','good first issue'],['Assignment','Unassigned'],['Open PR references','#24112    #24030']].entries()){
     enter(.5+idx*1.2,local);
     const y=330+idx*79;
     line(166,y-45,1112,y-45);
     text(pair[0],166,y+6,27,gray);text(pair[1],1112,y+6,29,idx===2?blue:ink,'right');ctx.restore();
   }
 } else if(scene===3){
   mid('Two pull requests mention #24029',170,48);
   for(const [i,num] of [24030,24112].entries()){
    enter(.3+i*.75,local);let x=88+i*562;
    card(x,230,539,207);text('PR #'+num,x+36,295,37,blue);
    text('Handle file paths containing',x+36,351,28);
    text('spaces, # or %',x+36,391,28);
    ctx.restore();
   }
   enter(2,local);mid('Compare the changes and check for missing tests.',536,30,ink);ctx.restore();
 } else if(scene===4){
   mid('What about other unassigned issues?',168,47);
   card(104,217,1072,310);
   text('12 of 20',153,332,69,blue);text('had open PR matches',155,389,30);
   text('30 DEC 2026 SAMPLE',156,469,19,gray);
   for(let i=0;i<20;i++){
     const v=ease((local-.35-i*.095)/.35),x=678+i%5*89,y=251+Math.floor(i/5)*63;
     box(x,y,70,50,9,'#e0eaf7');
     if(i<12&&v>0)box(x,y+50*(1-v),70,50*v,9,blue);
   }
 } else {
   mid('Ready to contribute?',207,70);
   mid('patchpick.vercel.app',300,57,blue);
   mid('Built by Himanshu Kumar',366,26,gray);
 }
 ctx.restore();
 cue(['An unassigned issue can already have a fix in progress.',
 'Paste a public GitHub issue URL and select Check issue.',
 'This issue had no assignee, but two PRs referenced it.',
 'Read both PRs before deciding what still needs work.',
 'We checked 20 unassigned issues from an Alexandria sample.',
 'Check the latest discussion before you start a patch.'][scene]);
 ctx.restore();
}
