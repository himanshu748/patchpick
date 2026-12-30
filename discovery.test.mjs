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
 if(url.endsWith('/issues/23'))return {...row,assignees:[],html_url:url.replace('api.github.com/repos/','github.com/')};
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
 await assert.rejects(discover({language:'Go',load:async path=>{if(path.includes('/timeline'))throw Error();return fake(path)}}),/failed/);
 await assert.rejects(discover({login:'wrong',load:async()=>{throw {status:404}}}),/username/);
});
test('render user-controlled strings as text',()=>{
 assert.doesNotMatch(card({...row,health:stats([],[],row,[]),title:'<svg onload=alert()>',reasons:['<img>'],via:'javascript:alert(1)'},1),/<svg|<img|javascript:/);
});

import {activeClaims,visibleText,held} from './signals.mjs';
import {queue,retryTime,getJSON} from './requests.mjs';
import {parseKey,historyEntries,remember,searchKey,validBatch,validPick} from './shortlist.mjs';
import {readFileSync} from 'node:fs';
test('quotes, fenced examples, inline code and hidden templates are not active claims',()=>{
  const ticks=String.fromCharCode(96).repeat(3);
  for(const body of [' > /claim','<!--\nI am working on this\n-->','    /attempt 23','~~~\n/claim\n~~~',ticks+'md\n/claim\n'+ticks,String.fromCharCode(96)+'/claim'+String.fromCharCode(96)]){
    assert.equal(activeClaims([{...note,body}]).length,0,body);
    assert.equal(funding(row,[{...note,body:body.replace('/claim','/bounty $50')}]),null);
  }
  assert.equal(visibleText('> /claim\nReal reply').trim(),'Real reply');
});
test('a release clears only the comment author’s own claim',()=>{
  const one={...note,body:'/claim'},two={...note,id:123,user,body:"I'll take this"};
  const release={...note,body:'I am stepping away'};
  assert.deepEqual(activeClaims([one,two,release]),[two]);
  assert.equal(activeClaims([one,release]).length,0);
  assert.equal(activeClaims([release,one]).length,1);
});
test('reward wording is not proof, comment-only leads link to their source',()=>{
  assert.equal(funding({...row,title:'Reward model training'},[]),null);
  for(const body of ['Would we offer a bounty of $30?','Example offer\n/bounty $25','Bounty is approved for $40?']){
    const f=funding(row,[{...note,body}]);
    assert.equal(f.level,'mention');assert.equal(f.url,row.html_url+'#issuecomment-120');
  }
});
test('status labels are normalized, independent assignment and lock events are preserved',()=>{
  for(const x of ['status: in-progress','State / Blocked','wont_fix','has PR','needs-triage'])assert.ok(held([x]),x);
  assert.equal(held(['good first issue','unassigned']),false);
  assert.equal(screen(row,[{event:'assigned'},{event:'unlocked'}],[]).skip,'incomplete');
  assert.equal(screen(row,[{event:'locked'},{event:'reopened'}],[]).skip,'incomplete');
  assert.equal(screen(row,[{event:'locked'},{event:'unlocked'}],[]).skip,undefined);
  assert.equal(screen(row,[{}],[]).skip,'incomplete');
  assert.equal(screen(row,[],[null]).skip,'incomplete');
});
test('stale search hits are checked against the current issue before recommending',async()=>{
  const variants=[{state:'closed'},{assignees:[user]},{labels:['in-progress']},{locked:true},{pull_request:{}},{html_url:'https://github.com/moved/new/issues/23'},{number:42},{labels:[null]}];
  const out=await discover({language:'Python',now,load:async url=>{
    const r=await fake(url),m=/ref\/r(\d+)\/issues\/23$/.exec(url);
    return m?{...r,...variants[Number(m[1])%variants.length]}:r;
  }});
  assert.equal(out.picks.length,0);assert.equal(out.counts.checked,9);
  assert.equal(out.counts.changed+out.counts.incomplete,9);
});
test('optional feeds fail independently, stale or malformed records do not stop discovery',async()=>{
 const out=await discover({language:'Python',now,load:async url=>{
   if(url==='/api/directory')return {rewards:'wrong',community:[null],projects:{length:1}};
   if(url==='/api/radar')return {status:'ready',issues:[null],refreshedAt:'2025-01-02'};
   return fake(url);
 }});
 assert.equal(out.picks.length,5);assert.equal(out.scanned.firecrawl,0);
 assert.equal(out.scanned.rewards,0);assert.equal(out.scanned.community,0);
});
test('age, fresh assignments and hardware-only work affect eligibility',()=>{
 const p=profile('test',[{language:'Python'}],[]);
 assert.equal(fit({...row,updated_at:'2024-08-01'},p,'Python',now),null);
 assert.equal(fit({...row,title:'Measure performance on a real board'},p,'Python',now),null);
 assert.equal(eligible({...row,assignee:user},'test'),false);
});
test('time-limited request queue prevents bursts and drops cancelled work',async()=>{
 const run=queue(2),hold=Promise.withResolvers(),control=new AbortController();
 let active=0,max=0;
 const job=async()=>{active++;max=Math.max(active,max);await hold.promise;active--};
 const work=Array.from({length:6},()=>run(job));
 const cancelled=run(()=>assert.fail('cancelled work ran'),control.signal);
 control.abort();hold.resolve();await Promise.all(work);await assert.rejects(cancelled,{name:'AbortError'});
 assert.equal(max,2);
});
test('user cancellation stops discovery without caching incomplete recommendations',async()=>{
 const controller=new AbortController();let calls=0;controller.abort();
 await assert.rejects(discover({language:'Go',signal:controller.signal,load:async()=>{calls++}}),{name:'AbortError'});
 assert.equal(calls,0);
});
test('rate windows follow server retry and reset times and stop further traffic',async()=>{
 assert.equal(retryTime(new Headers({'retry-after':'100'}),now),now+101000);
 assert.equal(retryTime(new Headers({'x-ratelimit-remaining':'0','x-ratelimit-reset':String(now/1000+200)}),now),now+201000);
 let hits=0;
 const send=async()=>{hits++;return new Response(null,{status:429,headers:{'retry-after':'90'}})};
 for(let i=0;i<2;i++)await assert.rejects(getJSON('https://api.github.com/repos/x/y',{send}),{status:429});
 assert.equal(hits,1);
 const local=await getJSON('/api/radar',{send:async()=>Response.json({ok:true})});
 assert.equal(local.ok,true);
});
test('bounded history preserves distinct searches, rejects unrelated, expired or corrupt data',()=>{
 const demo=JSON.parse(readFileSync('picks-example.json','utf8'));
 assert.ok(validBatch(demo));assert.ok(validPick(demo.picks[0]));
 assert.equal(validPick({...demo.picks[0],health:null}),false);
 assert.equal(validBatch({...demo,notes:null}),false);
 assert.equal(validBatch({...demo,counts:{...demo.counts,screened:'wrong'}}),false);
 assert.equal(searchKey({login:' @me ',language:'C#'}),'user=me&language=C%23');
 assert.throws(()=>parseKey('user=name&mode=nonsense'));
 assert.throws(()=>parseKey('user=../other'));
 let history=[];
 for(const login of ['a','b','c','d'])history=remember(history,'user='+login,{...demo,person:{...demo.person,login}});
 const t=Date.parse(demo.at)+1000;
 assert.equal(historyEntries(history,t).length,3);
 assert.equal(historyEntries(history[0],t).length,1);
 assert.equal(historyEntries({...history[0],hash:'user=stranger'},t).length,0);
 assert.equal(historyEntries(history,t+8*86400000).length,0);
 assert.equal(historyEntries([{},null,{hash:'user=x',data:'test'}],t).length,0);
});
