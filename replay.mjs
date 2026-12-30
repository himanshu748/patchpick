// Node.js 20+. Run beside core.mjs, calls.json, snapshot.json and evidence.json.
// Default is offline. --refresh uses Firecrawl credits and the public GitHub API.
import {readFileSync,writeFileSync} from 'node:fs';
import {unique,inspect,classify} from './core.mjs';
import {setTimeout as pause} from 'node:timers/promises';
const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const online=process.argv.includes('--refresh');
let rows;
if(online){
 const token=process.env.FIRECRAWL_API_KEY;
 if(!token)throw Error('Set FIRECRAWL_API_KEY in your local shell first. Do not put it in the website.');
 const calls=read('calls.json');
 const r=await fetch('https://api.firecrawl.dev/v2/scrape',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({alexandria:calls}),signal:AbortSignal.timeout(90000)});
 if(!r.ok)throw Error('Firecrawl returned '+r.status);
 const results=(await r.json()).data?.alexandria;
 if(!Array.isArray(results)||results.length!==calls.length||results.some(x=>x.error||!Array.isArray(x.data?.issues)))throw Error('Partial Alexandria response. No snapshot replaced.');
 const issues=unique(results.map(x=>x.data));rows=[];
 for(const i of issues){
  if(i.assignees){rows.push(classify(i));continue}
  try{rows.push(await inspect(i.key))}
  catch{rows.push(classify(i,{partial:true,prs:[],interest:[]}))}
  await pause(6500);
 }
 const file='review-'+Date.now()+'.json';
 writeFileSync(file,JSON.stringify(rows,null,2),{flag:'wx'});console.log('Separate review saved to',file);
}else{
 const proof=read('evidence.json');
 rows=unique(read('snapshot.json')).map(i=>classify(i,proof[i.key]));
}
console.table(rows.map(i=>({issue:i.key,decision:i.status,prs:i.prs.length,bounty:i.bounty?'Unverified':'',coverage:i.ev?.partial?'Partial':i.ev?'Checked':'Skipped'})));
console.log(rows.length,'issues,',rows.filter(i=>!i.assignees).length,'unassigned,',rows.filter(i=>i.prs.length).length,'with references.');
