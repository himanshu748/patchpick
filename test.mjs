import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classify,inspect,unique,normalize,parseIssue,references} from './core.mjs';
const json=f=>JSON.parse(readFileSync(f+'.json'));
const pages=json('snapshot'),proof=json('evidence'),all=unique(pages).map(i=>classify(i,proof[i.key]));
test('reconcile sample counts',()=>{
 assert.equal(json('calls').length,8);assert.equal(pages.flatMap(p=>p.issues).length,42);
 assert.equal(pages.reduce((a,p)=>a+p.pull_requests_excluded,0),62);
 assert.equal(all.length,41);assert.equal(all.filter(i=>!i.assignees).length,20);
 assert.equal(all.filter(i=>i.prs.length).length,12);assert.equal(new Set(all.flatMap(i=>i.prs)).size,14);
 assert.equal(all.filter(i=>i.bounty).length,11);assert.equal(all.filter(i=>i.bounty&&i.prs.length).length,7);
});
test('traceability and scope',()=>{for(const i of all){
 assert.equal(!!i.ev,!i.assignees);
 assert.ok(i.prs.every(u=>u.startsWith('https://github.com/'+i.repo+'/pull/')));
 assert.ok(i.interest.every(u=>u.startsWith(i.source_url+'#issuecomment-')));
}});
const raw={html_url:'https://github.com/org/repo/issues/12',number:12,labels:[],assignees:[],title:'Title',comments:0,state:'open',locked:false,updated_at:'2026-12-29T00:00:00Z'};
const row=normalize('org/repo',raw);
test('exclude closed items and PRs',()=>assert.equal(unique([{repo:row.repo,issues:[{...raw,state:'closed'},{...raw,pull_request:{}},{...raw,is_pull_request:true}]}]).length,0));
test('repo and number define identity',()=>assert.equal(unique(['org/repo','org/Repo','org/other'].map(repo=>({repo,issues:[raw]}))).length,2));
test('missing assignees cannot silently count as free',()=>assert.throws(()=>normalize(row.repo,{...raw,assignees:null})));
for(const [t,expected] of [['fix #12',true],['https://github.com/org/repo/issues/12.',true],['closes org/repo#12',true],['org/other#12',false],['#123',false],['ticket 12',false],['https://github.com/other/repo/issues/12',false]])test(t,()=>assert.equal(references(t,'org/repo',12),expected));
test('parse supported issue links',()=>assert.deepEqual(parseIssue(raw.html_url+'#issuecomment-123'),['org/repo',12]));
for(const t of ['https://example.com/org/repo/issues/12','org/repo#0','org/..#12','org/repo/pull/12'])test('reject '+t,()=>assert.throws(()=>parseIssue(t)));
test('no evidence cannot count as clear',()=>assert.equal(classify(row).status,'Incomplete'));
test('proposals never confer payment',()=>assert.equal(classify({...row,title:'$50 proposal'},{}).status,'Verify funding'));
test('assignment wins over a reference',()=>assert.equal(classify({...row,assignees:1},{prs:['x']}).status,'Assigned'));
test('partial search',async()=>assert.equal((await inspect(row.key,async p=>p.startsWith('search')?Promise.reject(Error()):p.includes('comments')?[]:raw)).status,'Incomplete'));
test('pagination cap',async()=>assert.equal((await inspect(row.key,async p=>p.startsWith('search')?{items:[],total_count:110}:p.includes('comments')?[]:raw)).status,'Incomplete'));
test('specific overlap',async()=>assert.deepEqual((await inspect(row.key,async p=>p.startsWith('search')?{items:[{number:34,body:'Fixes #12'},{number:35,title:'Other #123'}],total_count:2}:p.includes('comments')?[]:raw)).prs,['https://github.com/org/repo/pull/34']));
test('interest',async()=>assert.equal((await inspect(row.key,async p=>p.startsWith('search')?{items:[],total_count:0}:p.includes('comments')?[{body:'The fix is ready',id:20}]:{...raw,comments:1})).status,'Interest'));
test('reject PRs',async()=>await assert.rejects(inspect(row.key,async()=>({...raw,pull_request:{}}))));

import {detail} from './details.mjs';
import {existsSync} from 'node:fs';
test('HTML output treats titles as text',()=>{
 const html=detail(classify({...row,title:'<example> & "test"'},{prs:[],interest:[]}));
 assert.ok(html.includes('&lt;example&gt; &amp; &quot;test&quot;'));
});
test('all pages reference existing local files',()=>{
 for(const file of ['index','radar','report','check','guide','daily']){
  const html=readFileSync(file+'.html','utf8');
  for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){
   const target=m[1].split(/[?#]/)[0];
   if(target&&!target.startsWith('https://')) assert.ok(existsSync(target),target);
  }
 }
});
test('report groups reconcile with unique records',()=>{
 const unmatched=all.filter(i=>!i.assignees&&i.ev&&!i.ev.partial&&!i.prs.length);
 assert.equal(unmatched.length,8);
 assert.equal(all.filter(i=>i.assignees).length+all.filter(i=>i.prs.length).length+unmatched.length,41);
});
test('Kestra case study preserves both references',()=>{
 const example=all.find(i=>i.key==='kestra-io/kestra#24029');
 assert.deepEqual(example.prs.map(x=>x.split('/').pop()).sort(),['24030','24112']);
});
test('partial results show warnings alongside a positive reference',()=>{
 const html=detail(classify(row,{partial:true,prs:['https://github.com/org/repo/pull/15']}),true);
 assert.ok(html.includes('Partial results')&&html.includes('#15'));
});
test('pasted URL query and fragments are excluded from the reference',()=>{
 assert.deepEqual(parseIssue(raw.html_url+'?ref=view#comment'),['org/repo',12]);
});

import {groups,lastCheck} from './proof.mjs';
test('Firecrawl walkthrough covers nine distinct candidates with eight source links',()=>{
 const data=json('firecrawl-example');
 const {overlap,interest,picks}=groups(data);
 assert.equal(overlap.length,4);assert.equal(interest.length,4);
 assert.equal(picks[0].key,'firecrawl/firecrawl#6774');
 assert.ok(data.exclusions.every(x=>x.topic?.length>0));
});
test('the example rejects mismatched comment links, partial checks and duplicate candidates',()=>{
 const data=json('firecrawl-example');
 data.partial=true;assert.throws(()=>groups(data));
 data.partial=false;
 data.exclusions[0].reference=data.exclusions[4].reference;
 assert.throws(()=>groups(data));
 data.exclusions[0]=data.exclusions[4];
 assert.throws(()=>groups(data));
});
test('the latest check is separate from the original decision',()=>{
 const key='firecrawl/firecrawl#6774';
 const row={key,checked:Date.now(),snapshot:{state:'closed',assigned:true,prs:[15]}};
 assert.match(lastCheck(row,key),/Closed · Assigned · 1 PR mention$/);
 assert.match(lastCheck(row,'another/repo#1'),/unavailable/);
 row.failed=true;row.snapshot.partial=true;
 assert.match(lastCheck(row,key),/Last successful check.*PR check incomplete/);
 assert.match(lastCheck(null,key),/unavailable/);
});

import {issueChecklist,checklistBlock,copyText} from './pick-card.mjs';
const mockIssue=(i,comments=[])=>async path=>path.startsWith('search')?{items:[],total_count:0}:path.includes('/comments')?comments:{...raw,...i,comments:comments.length};
test('checklist follows issue file paths and requested phone widths',async()=>{
 const get=mockIssue({title:'Show details on mobile',body:'Style in ui/app.html at 480px.\n## Acceptance criteria\n- Verify at 320px and 390px.'});
 const data=await inspect(row.key,get,{includeContext:true});
 const item=issueChecklist(data),md=copyText(item);
 assert.match(md,/ui\/app.html/);assert.match(md,/320px and 390px/);assert.doesNotMatch(md,/480px/);
 assert.ok(md.includes(raw.html_url));assert.match(md,/- \[ \] Include the test results/);
 assert.match(checklistBlock(item),/Copy checklist/);
});
test('skip checklists when a review is incomplete or someone may be working on it',()=>{
 for(const status of ['Assigned','PR overlap','Interest','Incomplete','Closed','Locked','On hold','Verify funding']){
  assert.equal(issueChecklist({...row,status,ev:{partial:false}}),null);
 }
 assert.equal(issueChecklist({...row,status:'Review',ev:{partial:true}}),null);
});
test('replays do not retain text from issues or comments',async()=>{
 const result=await inspect(row.key,mockIssue({body:'example'}));
 assert.equal(result.body,undefined);assert.equal(result.teamComments,undefined);
});
test('checklist includes instructions from maintainers and ignores unrelated commenters',async()=>{
 const get=mockIssue({},[{id:41,author_association:'OWNER',user:{type:'User'},body:'Please wait for assignment.'},{id:42,author_association:'NONE',user:{type:'User'},body:'Comment here first.'}]);
 const item=issueChecklist(await inspect(row.key,get,{includeContext:true}));
 assert.equal(item.rules.length,1);assert.match(copyText(item),/wait for confirmation/);
});

test('zero comments skip the thread read but still check the PR index',async()=>{
 const calls=[];
 const result=await inspect(row.key,async path=>{
   calls.push(path);
   if(path.includes('/comments'))throw Error('forbidden');
   return path.startsWith('search')?{items:[],total_count:0}:raw;
 },{includeContext:true});
 assert.equal(calls.length,2);
 assert.equal(result.status,'Review');
 assert.ok(issueChecklist(result));
});
test('a missing or malformed discussion cannot produce a checklist',async()=>{
 for(const comments of [[],[null],[{id:1}],[{body:'I am working on this'}]]){
   const result=await inspect(row.key,async p=>p.startsWith('search')?{items:[],total_count:0}:p.includes('comments')?comments:{...raw,comments:1});
   assert.equal(result.ev.partial,true);
   assert.equal(issueChecklist(result),null);
 }
});
test('PR totals and repository identity must agree before recommending work',async()=>{
 for(const data of [{items:[]},{items:[null],total_count:1},{items:[{number:2,title:'Fix #12',html_url:'https://github.com/other/team/pull/2'}],total_count:1}]){
  const result=await inspect(row.key,async p=>p.startsWith('search')?data:raw);
  assert.equal(result.status,'Incomplete');
  assert.deepEqual(result.prs,[]);
 }
});

import {enabled, pageOnly, countAction, actions} from './usage.mjs';
test('analytics runs only on production and respects browser privacy preferences',()=>{
 const home='patchpick.himanshu748.com';
 assert.equal(enabled(home,{}),true);
 assert.equal(enabled('patchpick.vercel.app',{}),true);
 assert.equal(enabled('preview.vercel.app',{}),false);
 assert.equal(enabled(home,{doNotTrack:'1'}),false);
 assert.equal(enabled(home,{globalPrivacyControl:true}),false);
});
test('analytics omits query strings and hashes, and never reports actions as pageviews',()=>{
 const origin='https://patchpick.himanshu748.com';
 globalThis.location={origin};
 try{
   const page=pageOnly({type:'pageview',url:origin+'/tracker.html?convexAuthCode=private&issue=org/repo#user'});
   assert.equal(page.url,origin+'/tracker.html');
   assert.equal(pageOnly({type:'event',url:origin}),null);
 }finally{delete globalThis.location}
});
test('only fixed action routes can be requested, without credentials or referrer',async t=>{
 const requests=[];
 globalThis.window={location:{hostname:'patchpick.vercel.app'}};
 t.mock.method(globalThis,'fetch',async (url,opts)=>{requests.push([url,opts]);throw Error('offline')});
 try{
   countAction('invalid?name=private');
   for(const action of actions) countAction(action);
   assert.equal(requests.length,6);
   for(const [url,opts] of requests){
     assert.match(url,/^\/usage\/[a-z-]+\.txt$/);
     assert.equal(opts.credentials,'omit');
     assert.equal(opts.referrerPolicy,'no-referrer');
     assert.equal(opts.body,undefined);
   }
 }finally{delete globalThis.window}
});
