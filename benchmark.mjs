// Offline regression workload. No network, repository writes or credentials.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {discover} from './discover.mjs';
import {sources,prioritize} from './morning.mjs';
import {screen} from './match.mjs';
const at=Date.parse('2026-12-30T03:00:00Z');
const cases=[
  ['Use Django model validation in forms','src/forms.py','from django import forms'],
  ['Add FastAPI route examples','src/server.py','from fastapi import APIRouter'],
  ['Provide MCP tool discovery','client.py','from mcp import ClientSession'],
  ['Update Docker image','Dockerfile','FROM scratch'],
  ['Document the quick start in README','guide.md','Installation'],
  ['Improve the test suite','tests/test_client.py','import pytest'],
  ['Fix CI jobs for nightly builds','.github/workflows/check.yml','name: nightly'],
  ['Record PostgreSQL query performance','src/queries.py','from sqlalchemy import select']
];
// The last case deliberately checks a package alias.
const item=(i,title)=>({title,updated_at:new Date(at).toISOString(),created_at:new Date(at).toISOString(),state:'open',locked:false,assignees:[],comments:0,
  number:17,labels:['help wanted'],repository_url:'https://api.github.com/repos/team/p'+i,html_url:'https://github.com/team/p'+i+'/issues/17'});
const rows=cases.map(([name],i)=>item(i,name));
const owners=Object.fromEntries(rows.map((_,i)=>['team/p'+i,{threads:4,teamThreads:2,closed:5,merged:3,at}]));
const board={shards:{Python:{rows,at}},health:owners};
const repo='team/history';
const pr={number:18,repository_url:'https://api.github.com/repos/'+repo,html_url:'https://github.com/'+repo+'/pull/18',pull_request:{merged_at:new Date(at).toISOString()},user:{login:'example'},title:'Small update'};
async function run(i){
  const [,filename,added]=cases[i];
  const load=async path=>{
    if(path==='/api/board')return board;
    if(path==='/api/radar'||path==='/api/context')return {};
    if(path==='/api/directory')return {projects:[],community:[],rewards:[]};
    if(path.includes('/users/'))return [{language:'Python',full_name:'example/app'}];
    if(path.includes('/search/issues?'))return {items:decodeURIComponent(path).includes('author:')?[pr]:[]};
    if(path.includes('/files?'))return [{status:'modified',additions:1,filename,patch:'+'+added}];
    const current=/team\/p(\d+)\/issues\/17$/.exec(path);
    if(current)return rows[+current[1]];
    if(path.includes('/timeline?')||path.includes('/pulls?'))return [];
    throw Error('Unexpected fixture request');
  };
  const result=await discover({login:'example',load,now:at});
  assert.equal(result.partial,false);
  return result.picks[0]?.repo==='team/p'+i;
}
const top1=(await Promise.all(cases.map((_,i)=>run(i)))).filter(Boolean).length;
const check={...rows[0],repo:'team/p0',assignees:0};
const claims=[
 ['I’m working on this.',true],['I would like to take this on.',true],['I will fix this tomorrow.',true],
 ['I’m looking for a volunteer.',false],['Could I take this on?',true],['/claim',true],['I have submitted a PR',true],
 ['> I will fix this',false],['I found this confusing.',false],['Happy to provide logs',false],
 ['Please assign me',true],['I am no longer working on this.',false],['I can reproduce it',false],
 ['The old docs say "/claim" but that no longer works.',false],["I'd like to fix both pages.",true],
 ['The fix is ready',true],['Can I work on this?',true],['I stepped away last week.',false]
];
let tp=0,fp=0,fn=0;
for(const [body,yes] of claims){
  const active=screen({...check,body},[],[]).skip==='interest';
  if(active&&yes)tp++;if(active&&!yes)fp++;if(!active&&yes)fn++;
}
const large={shards:{}};
for(const [b,lang] of ['Python','JavaScript','Go','TypeScript'].entries()){
  large.shards[lang]={at,rows:Array.from({length:40},(_,i)=>({...item(i+b*40,cases[i%8][0]),repo:'team/p'+(i+b*40)}))};
}
const durations=[];
for(let i=0;i<260;i++){
  const start=performance.now();
  const list=prioritize(sources(large,null,null,at).items,{langs:[{lang:'Python'}],skills:['CI']});
  assert.equal(list.length,160);
  if(i>=10)durations.push(performance.now()-start);
}
durations.sort((a,b)=>a-b);
const t=performance.now();
const ok=await Promise.all(Array.from({length:100},(_,i)=>run(i%cases.length)));
console.log(JSON.stringify({fixtureTop1:top1,profiles:cases.length,claims:{cases:claims.length,truePositive:tp,falsePositive:fp,falseNegative:fn},
  localSort160:{iterations:durations.length,medianMs:+durations[124].toFixed(2),p95Ms:+durations[237].toFixed(2)},
  concurrentMockSearches:ok.length,elapsedMs:Math.round(performance.now()-t)},null,2));
