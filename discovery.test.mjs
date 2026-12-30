import test from 'node:test';
import assert from 'node:assert/strict';
import {profile,username,eligible,screen,stats,fit,funding,finalScore} from './match.mjs';
import {discover} from './discover.mjs';
import {extract} from './server/directory.mjs';
import {card} from './pick-card.mjs';
const date='2026-12-30T02:00:00Z',now=Date.parse(date);
const user={type:'User',login:'maker'},owner={type:'User',login:'owner'};
const row={repo:'ref/project',number:23,title:'Fix the CSV importer',state:'open',locked:false,assignees:0,comments:0,labels:['help wanted'],user,created_at:date,updated_at:date,html_url:'https://github.com/ref/project/issues/23'};
const note={event:'commented',user:owner,author_association:'MEMBER',body:'Happy to help',created_at:'2026-12-30T03:16:00Z',id:120};
test('only valid profile handles, optional @',()=>{
  assert.equal(username(' @cat-007 '),'cat-007');
  for(const x of ['../test','abc?','a--b','-a','@','a'.repeat(40)])assert.throws(()=>username(x));
});
test('language counts ignore forks, archived repos and other owners; prior PRs exclude self',()=>{
  const p=profile('Me',[{language:'Python',topics:['csv']},{language:'Go',fork:true},{language:'C',archived:true},{language:'Rust',owner:{login:'Them'}}],
    ['me/fork','ref/project'].map(name=>({pull_request:{merged_at:date},repository_url:'https://api.github.com/repos/'+name})));
  assert.deepEqual(p.langs,[{lang:'Python',count:1}]);assert.equal(p.prior.length,1);
  const f=fit(row,p,'Python',now);assert.equal(f.reasons.length,4);
  assert.equal(fit({...row,repo:'other/foo',title:'stuff'},p,'Ruby',now),null);
});
test('reject assigned, locked, closed, blocked, own, PR and previously matched issues',()=>{
  assert.equal(eligible(row,'test'),true);
  for(const change of [{assignees:1},{locked:true},{state:'closed'},{labels:['blocked']},{repo:'Test/x'},{pull_request:{}},{prs:[11]}])assert.equal(eligible({...row,...change},'test'),false);
});
test('open references in timeline and PR body filter out overlaps, no partial digits',()=>{
  assert.equal(screen(row,[{source:{issue:{state:'open',pull_request:{}}}}],[]).skip,'overlap');
  assert.equal(screen(row,[],[{body:'fixes #23'}]).skip,'overlap');
  assert.equal(screen(row,[],[{body:'fixes #230'}]).skip,undefined);
});
test('a failed screen cannot produce a recommendation',()=>{
  assert.equal(screen(row,[],null).skip,'incomplete');assert.equal(screen({...row,comments:1},[],[]).skip,'incomplete');
  assert.equal(screen(row,null,[]).skip,'incomplete');assert.equal(screen(row,Array(100).fill({}),[]).skip,'incomplete');
});
test('real-world volunteer language and claim commands are caught',()=>{
 for(const body of ["Hi folks, I'd like to contribute to this issue.",'I’m working on this','/attempt #23','Can I take this?','assign this to me'])assert.equal(screen(row,[{...note,body}],[]).skip,'interest');
});
test('untrusted offer never counts as funding, even with a dollar amount',()=>{
 assert.equal(funding({...row,title:'$800 bounty proposal'},[]).level,'mention');
 assert.equal(funding(row,[{...note,author_association:'NONE',body:'/bounty $60'}]).level,'mention');
 assert.equal(funding(row,[{...note,body:'> /bounty $25'}]),null);
 assert.equal(funding(row,[{...note,body:'/bounty $0'}]).level,'mention');
});
test('offer evidence requires verified association or a known platform bot, withdrawals override',()=>{
 const offer={...note,body:'/bounty $123'};
 const proof=funding(row,[offer]);assert.equal(proof.amount,'$123');assert.equal(proof.url,row.html_url+'#issuecomment-120');
 assert.equal(funding(row,[{...offer,user:{login:'algora-pbc[bot]',type:'Bot'}}]).level,'platform');
 assert.equal(screen(row,[offer,{...note,body:'Bounty withdrawn'}],[]).skip,'withdrawn');
});
test('merge and team data use their own denominators and ignore bots',()=>{
 const c={state:'closed',user,merged_at:null};
 const a=stats([c,{...c,merged_at:date},{...c,user:{type:'Bot'}}],[{...note,issue_url:'a'},{...note,issue_url:'a'},{user,issue_url:'b'}],row,[note]);
 assert.deepEqual(a,{closed:2,merged:1,threads:2,teamThreads:1,replyHours:2});
 assert.ok(finalScore({score:0,health:a})>finalScore({score:0,health:stats([],[],row,[])}));
});
test('public directory extracts issue IDs only, excludes assigned or claimed bounty leads',()=>{
 const b={url:row.html_url,amount_usd:20,kind:'issue',state:'OPEN',language:'Python'};
 assert.equal(extract('rewards',JSON.stringify({bounties:[b,{...b,claims:1,url:b.url+'1'},{...b,kind:'other',url:b.url+'2'}]})).length,1);
 assert.equal(extract('community',JSON.stringify({hits:[{objectID:444,comment_text:row.html_url.replaceAll('/','&#x2F;')}]}))[0].number,23);
});
const fake=async url=>{
 if(url==='/api/directory')return {};
 if(url==='/api/radar')return {status:'stale'};
 if(url.includes('/search/issues?'))return {items:Array.from({length:12},(_,n)=>({...row,assignees:[],repository_url:'https://api.github.com/repos/ref/r'+n,html_url:'https://github.com/ref/r'+n+'/issues/23'}))};
 if(url.includes('/r0/issues/23/timeline'))return [{...note,body:'/claim'}];
 if(url.includes('pulls?state=open')&&url.includes('/r1/'))return [{title:'fix #23'}];
 return [];
};
test('repeated sources deduplicate and screen up to nine candidates to output five unique repos',async()=>{
 const r=await discover({language:'Python',now,load:fake});
 assert.equal(r.picks.length,5);assert.equal(r.counts.screened,12);assert.ok(r.counts.checked<=9);
 assert.equal(new Set(r.picks.map(p=>p.repo)).size,5);
 assert.equal(r.picks.some(p=>['ref/r0','ref/r1'].includes(p.repo)),false);
 assert.doesNotMatch(JSON.stringify(r.picks),/"body"|issue_url|login/);
});
test('bounty filter never manufactures results and errors do not become free issues',async()=>{
 assert.equal((await discover({language:'Go',mode:'bounty',load:fake})).picks.length,0);
 assert.equal((await discover({language:'Go',load:async path=>{if(path.includes('/timeline'))throw Error();return fake(path)}})).picks.length,0);
 await assert.rejects(discover({login:'wrong',load:async()=>{throw {status:404}}}),/username/);
});
test('render user-controlled strings as text',()=>{
 assert.doesNotMatch(card({...row,health:stats([],[],row,[]),title:'<svg onload=alert()>',reasons:['<img>'],via:'javascript:alert(1)'},1),/<svg|<img|javascript:/);
});
