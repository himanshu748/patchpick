import {countAction} from '../usage.mjs';
import {dashboard} from './activity.js';
import {provider} from './provider.js';
import {ConvexHttpClient} from 'convex/browser';
import {AuthClient,defaultStorage} from '@convex-dev/auth/browser';
import {transport,needsCheck,verifyNow,latest} from './recovery.js';
import {parseIssue} from '../core.mjs';
import {esc} from '../details.mjs';

import {trackerURL as url} from '../tracker-url.mjs';
const $=id=>document.getElementById(id);
const connect=()=>new ConvexHttpClient(url,{logger:false,fetch:transport()});
const http=connect();
function storage(){
  try{
    const store=defaultStorage();
    const key='patchpick-storage-probe';
    store.setItem(key,'1');store.removeItem(key);
    return store;
  }catch{
    // Blocked storage should not prevent a public issue check.
    $('storageNote').hidden=false;
    const memory=new Map();
    return {getItem:k=>memory.get(k),setItem:(k,v)=>{memory.set(k,v)},removeItem:k=>{memory.delete(k)}};
  }
}
const session=new AuthClient({
  mode:'spa',storage:storage(),storageNamespace:url,
  authApi:{
    refreshSession:refreshToken=>http.mutation('auth:refreshSession',{refreshToken}),
    signOut:refreshToken=>http.mutation('auth:signOut',{refreshToken})
  }
});
const entry=$('entry'),issue=$('issue');
let client=null,rows=[],creating=false,onlyUnread=false,authenticated=false;
const status=message=>{$('feedback').textContent=message};
const feedback=message=>document.dispatchEvent(new CustomEvent('patchpick:feedback',{detail:message}));
const stamp=ms=>new Date(ms).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const parse=value=>parseIssue(value).join('#');
const sample='firecrawl/firecrawl#6774';
const pending=new URLSearchParams(location.search).get('issue');
if(pending){
  try{issue.value=parse(pending)}catch{issue.value=''}
}
const authError=error=>({
  USERNAME_TAKEN:'That username is taken. Sign in or choose a different one.',
  INVALID_CREDENTIALS:'Check your username and password.',
  USER_NOT_FOUND:'Check your username and password.',
  PASSWORD_TOO_COMMON:'Choose a less common password.',
  PASSWORD_TOO_SHORT:'Use at least 10 characters.',
  RATE_LIMITED:'Too many attempts. Wait a moment and try again.'
})[error?.error]||'Check the details. Avoid spaces at the start or end.';
function accountMode(){
  entry.querySelector('.primary').textContent=creating?'Create account':'Sign in';
  entry.querySelector('.swap').textContent=creating?'Sign in instead':'Create account';
  entry.elements.password.autocomplete=creating?'new-password':'current-password';
  $('accountNote').hidden=!creating;
  status(issue.value?'Ready to track '+issue.value+' after sign-in.':'');
}
entry.querySelector('.swap').onclick=()=>{creating=!creating;entry.elements.password.value='';accountMode()};
const direct=new Map(),checking=new Set(),errors=new Map(),writing=new Set();
let example={key:sample},busy=false,nextCheck=0;
function evidence(source){
  const row=latest(source,direct.get(source.key));
  const key=esc(row.key),checkingNow=checking.has(row.key);
  return details(row)+'<div class="verifyActions"><button type="button" data-verify="'+key+'"'+(checkingNow?' disabled':'')+'>'+
    (checkingNow?'Checking…':'Refresh from GitHub')+'</button></div>'+
    (errors.has(row.key)?'<p role="status" class="warning">'+esc(errors.get(row.key))+'</p>':'');
}
function details(row){
  const snap=row.snapshot;
  if(!snap)return '<p>'+(row.failed?'Waiting for an update from Tracker.':'Waiting for the first background check.')+'</p>';
  const links=snap.prs.map(n=>'<a href="https://github.com/'+esc(row.key.split('#')[0])+'/pull/'+n+'" target="_blank" rel="noopener">#'+n+'</a>').join(' ');
  return '<h3>'+esc(snap.title)+'</h3><p>'+esc(snap.state==='closed'?'Closed':'Open')+' · '+(snap.assigned?'Assigned':'Unassigned')+
    '<br>'+(snap.partial?'Last known PR references':'Open PR references')+' · '+(links||(snap.partial?'Unknown':'None found'))+'</p>'+
    (snap.partial?'<p class="warning">PR search incomplete. Any references shown are from an earlier check.</p>':'')+
    (row.failed||(!snap.partial&&needsCheck(row))?'<p class="warning">'+(row.direct?'This check is older. Refresh before starting.':'Background update delayed. Showing the last verified result.')+'</p>':'')+
    '<small class="checked">'+(row.direct?'GitHub · checked in this tab':'Tracker · last verified')+' · '+esc(stamp(row.checked))+'</small>';
}
const inspect=key=>'<a href="check.html?ref='+encodeURIComponent(key)+'">Full issue check →</a>';
function paintExample(){
  $('sampleCheck').innerHTML=evidence(example)+inspect(sample);
}
function repaint(key){
  if(key===sample)paintExample();
  if(rows.some(row=>row.key===key))render();
}
async function verify(key){
  const source=key===sample?example:rows.find(r=>r.key===key);
  if(!source||checking.has(key))return;
  checking.add(key);errors.delete(key);repaint(key);
  const current=client;
  try{
    const result=await verifyNow(latest(source,direct.get(key)));
    if(key===sample||(current===client&&rows.some(r=>r.key===key)))direct.set(key,result);
  }catch(err){
    if(key===sample||(current===client&&rows.some(r=>r.key===key)))errors.set(key,err.retryAt?err.message:
      'Couldn’t reach GitHub. Try again or open the issue directly.');
  }finally{
    checking.delete(key);repaint(key);
  }
}
async function loadExample(force=false){
  if(busy||document.hidden||(!force&&Date.now()<nextCheck))return;
  busy=true;
  try{
    const row=await http.query('board:exampleCheck',{});
    if(row?.key!==sample)throw Error('Missing example');
    example=row;
    if(!needsCheck(row))errors.delete(sample);
    if(row.checked>=direct.get(sample)?.checked)direct.delete(sample);
  }catch{example={...example,failed:true}}
  try{
    const current=latest(example,direct.get(sample));
    if(needsCheck(current)&&(!current.direct||Date.now()-current.checked>5*60000))await verify(sample);
    else paintExample();
  }finally{
    busy=false;
    nextCheck=Date.now()+(needsCheck(example)?5:15)*60000;
  }
}
$('sampleCheck').onclick=e=>{if(e.target.dataset.verify)verify(sample)};
void loadExample();
function choices(){
  let keys=[];
  try{
    for(const [id,field] of [['patchpick-v1',false],['patchpick-saved-v2',true]]){
      const data=JSON.parse(localStorage.getItem(id)||'[]');
      if(Array.isArray(data))for(const item of data){
        try{keys.push(parse(field?item.key:item).toLowerCase())}catch{}
      }
    }
  }catch{}
  keys=[...new Set(keys)].filter(key=>!rows.some(row=>row.key===key));
  $('local').innerHTML=keys.length?'<details><summary>Track a local save ('+keys.length+')</summary>'+keys.map(key=>'<button data-add="'+esc(key)+'">+ '+esc(key)+'</button>').join('')+'</details>':'';
  $('sampleButton').hidden=!authenticated||rows.some(row=>row.key===sample);
}
function render(){
  activity.show(rows);
  choices();
  const count=rows.reduce((n,row)=>n+row.alerts.filter(e=>e.at>row.seen).length,0);
  $('count').textContent=rows.length+' of 12 tracked · '+count+' unread';
  $('unread').setAttribute('aria-pressed',String(onlyUnread));
  const records=rows.slice().sort((a,b)=>(b.alerts[0]?.at||b.history[0].at)-(a.alerts[0]?.at||a.history[0].at));
  const openKeys=new Set([...$('records').querySelectorAll('details[open]')].map(el=>el.closest('[data-key]').dataset.key));
  const html=records.map(row=>{
    const recent=row.alerts.filter(e=>e.at>row.seen);
    if(onlyUnread&&!recent.length)return '';
    const key=esc(row.key),repo=key.split('#')[0];
    const history=[...row.alerts,...row.history].sort((a,b)=>b.at-a.at);
    return '<article class="record" data-key="'+key+'"><div class="between"><b>'+key+'</b>'+
      '<select aria-label="Progress for '+key+'">'+['Saved','Working','PR opened','Merged'].map(stage=>'<option'+(stage===row.stage?' selected':'')+'>'+stage+'</option>').join('')+'</select></div>'+
      evidence(row)+'<details'+(recent.length||openKeys.has(row.key)?' open':'')+'><summary>Activity'+(recent.length?' · '+recent.length+' unread':'')+'</summary><ul>'+
      history.map(e=>'<li'+(row.alerts.includes(e)&&e.at>row.seen?' class="fresh"':'')+'>'+esc(e.message)+(e.pr?' <a href="https://github.com/'+repo+'/pull/'+e.pr+'" target="_blank" rel="noopener">#'+e.pr+'</a>':'')+' · '+esc(stamp(e.at))+'</li>').join('')+
      '</ul>'+(recent.length?'<button data-action="Read">Mark as read</button>':'')+'</details>'+
      '<div class="issueLinks">'+inspect(row.key)+'<a target="_blank" rel="noopener" href="https://github.com/'+repo+'/issues/'+key.split('#')[1]+'">GitHub ↗</a><button data-remove>Remove</button></div></article>';
  }).join('');
  $('records').innerHTML=html||'<p>'+(onlyUnread?'You’re caught up.':'Add an issue above or track the Firecrawl example. Change its stage as you work to build your contribution history.')+'</p>';
}
let activeToken=Symbol(),sequence=0,retrying=false;
async function refresh(){
  const current=client;
  if(!current)return;
  const id=++sequence;
  try{
    const data=await current.query('board:mine',{});
    if(id!==sequence)return;
    const changed=$('signed').hidden||JSON.stringify(rows)!==JSON.stringify(data);
    if($('signed').hidden||retrying)status('');
    retrying=false;
    for(const key of [...direct.keys(),...errors.keys()]){
      if(key===sample)continue;
      const item=data.find(row=>row.key===key);
      if(!item||item.checked>=direct.get(key)?.checked)direct.delete(key);
      if(!item||item.checked>rows.find(r=>r.key===key)?.checked)errors.delete(key);
    }
    rows=data;$('signed').hidden=false;
    if(changed)render();
  }catch(error){
    if(id!==sequence)return;
    if(/unauthenticated|invalidauthtoken|expired|sign in to open|401/i.test(String(error))){
      try{
        if(!retrying){
          retrying=true;
          await session.fetchAccessToken({forceRefreshToken:true});
          if(id!==sequence)return;
        }
      }catch{}
      if(id!==sequence)return;
      $('signed').hidden=true;
      activity.reset();$('activityCard').hidden=true;
      status('Couldn’t verify this session. Sign out and sign in again.');
    }else{
      retrying=true;
      status('Connection interrupted. Retrying shortly…');
    }
  }
}
function sync(){
  const state=session.getSnapshot();
  if(state.isLoading||activeToken===state.token)return;
  activeToken=state.token;
  authenticated=state.isAuthenticated;
  sequence++;client=null;retrying=false;
  for(const map of [direct,errors])for(const key of map.keys())if(key!==sample)map.delete(key);
  rows=[];onlyUnread=false;
  $('signed').hidden=true;$('signout').hidden=!authenticated;
  $('sampleButton').hidden=true;$('records').replaceChildren();$('local').replaceChildren();
  $('change').reset();$('change').querySelector('p').textContent='';
  activity.reset();
  $('activityCard').hidden=!authenticated;
  providerUI.reset(authenticated);
  entry.hidden=authenticated;
  if(!authenticated){accountMode();return}
  status('Connecting to your tracker…');
  client=connect();
  client.setAuth(state.token);
  void providerUI.profile(client);
  refresh();
}
function visibleRefresh(e){
  if(!document.hidden){
    void refresh();
    void loadExample(e?.type==='online');
  }
}
setInterval(visibleRefresh,25000);
document.addEventListener('visibilitychange',visibleRefresh);
window.addEventListener('online',visibleRefresh);
entry.onsubmit=async event=>{
  event.preventDefault();
  for(const b of entry.querySelectorAll('button'))b.disabled=true;
  status(creating?'Creating your account…':'Signing in…');
  try{
    const name=creating?'signUpWithUsernamePassword':'signInWithUsernamePassword';
    const result=await http.mutation('auth:'+name,Object.fromEntries(new FormData(entry)));
    if(result.status!=='complete'){status(authError(result.userError));return}
    entry.reset();await session.setSession(result.tokens);
    countAction('sign-in');
  }catch{status('Couldn’t connect. Check your connection and try again.')}
  finally{for(const b of entry.querySelectorAll('button'))b.disabled=false}
};
$('signout').onclick=async()=>{
  try{await session.signOut();location.replace('tracker.html')}
  catch{status('Couldn’t confirm sign-out. Reconnect and try again.')}
};
$('change').onsubmit=async e=>{
  e.preventDefault();
  const form=e.target,msg=form.querySelector('p');
  msg.textContent='Updating…';
  try{
    const result=await client.mutation('auth:changePassword',{...Object.fromEntries(new FormData(form)),signOutOtherSessions:true});
    msg.textContent=result.success?'Password updated.':authError(result.userError);
    if(result.success)form.reset();
  }catch{msg.textContent='Couldn’t update your password.'}
};
async function add(value){
  if(!client)return;
  let key;
  try{key=parse(value)}catch(err){status(err.message);return}
  const current=client,input=issue.value;
  const id=key.toLowerCase();
  if(writing.has(id))return;
  writing.add(id);status('Adding '+key+'…');
  try{
    const success=await current.mutation('board:add',{key});
    if(success) countAction('tracker-add');
    if(client!==current)return;
    onlyUnread=false;status('');await refresh();
    if(client!==current)return;
    render();
    if(issue.value===input&&value===input){issue.value='';history.replaceState(null,'','tracker.html')}
    feedback(success?'Tracking '+key:'Already tracking this issue');
  }catch(err){
    if(current===client)status(typeof err.data==='string'?err.data:'Couldn’t confirm the save. Check your shortlist before trying again.');
  }finally{writing.delete(id)}
}
$('trackForm').onsubmit=e=>{e.preventDefault();add(issue.value)};
$('sampleButton').onclick=()=>add(sample);
$('local').onclick=e=>{if(e.target.dataset.add)add(e.target.dataset.add)};
$('unread').onclick=()=>{onlyUnread=!onlyUnread;render()};
async function change(element,action){
  const key=element.closest('[data-key]').dataset.key;
  if(action==='Remove'&&!confirm('Remove '+key+' and its progress history from your tracker?'))return;
  if(action===element.value&&rows.find(r=>r.key===key)?.stage===action)return;
  const current=client;
  if(!current||writing.has(key)){render();return}
  writing.add(key);element.disabled=true;
  status('Updating '+key+'…');
  try{
    await current.mutation('board:change',{key,action});
    if(client!==current)return;
    status('');await refresh();
    if(client!==current)return;
    feedback(action==='Read'?'Marked as read':action==='Remove'?'Removed from tracker':'Progress saved');
  }catch(err){
    if(client===current){render();status(typeof err.data==='string'?err.data:'Couldn’t confirm the update. Check your progress after reconnecting.')}
  }finally{element.disabled=false;writing.delete(key)}
}
$('records').onchange=e=>change(e.target,e.target.value);
$('records').onclick=e=>{
  if(e.target.dataset.verify)verify(e.target.dataset.verify);
  else if(e.target.hasAttribute('data-remove'))change(e.target,'Remove');
  else if(e.target.dataset.action)change(e.target,e.target.dataset.action);
};
const activity=dashboard();
const providerUI=provider({http,session,activity,status,current:()=>client});
session.subscribe(sync);
session.init().then(async()=>{sync();await providerUI.ready()}).catch(()=>status('Allow browser storage and reload to sync your tracker.'));
