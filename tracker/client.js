import {ConvexHttpClient} from 'convex/browser';
import {AuthClient,defaultStorage} from '@convex-dev/auth/browser';
import {parseIssue} from '../core.mjs';
import {esc} from '../details.mjs';

import {createClient} from '@workos-inc/authkit-js';
const {url,clientId,apiHostname,staging}=PATCHPICK_AUTH;
let kit=null,workToken=null,initializing=true,signingOut=false;
const redirectUri=location.origin+'/tracker.html';
const callback=new URLSearchParams(location.search);
const isCallback=callback.has('code')||callback.has('error');

const $=id=>document.getElementById(id);
const http=new ConvexHttpClient(url,{logger:false});
const session=new AuthClient({
  mode:'spa',storage:defaultStorage(),storageNamespace:url,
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
function evidence(row){
  const snap=row.snapshot;
  if(!snap)return '<p>'+(row.failed?'GitHub check unavailable. Check the link or wait for a retry.':'Waiting for the first background check.')+'</p>';
  const links=snap.prs.map(n=>'<a href="https://github.com/'+esc(row.key.split('#')[0])+'/pull/'+n+'" target="_blank" rel="noopener">#'+n+'</a>').join(' ');
  return '<h3>'+esc(snap.title)+'</h3><p>'+esc(snap.state==='closed'?'Closed':'Open')+' · '+(snap.assigned?'Assigned':'Unassigned')+
    '<br>'+(snap.partial?'Last known PR references':'Open PR references')+' · '+(links||(snap.partial?'Unknown':'None found'))+'</p>'+
    (row.failed||snap.partial?'<p class="warning">'+(row.failed?'Last check failed. Showing older evidence.':'Incomplete PR search. Recheck before starting.')+'</p>':'')+
    '<small class="checked">Checked '+esc(stamp(row.checked))+'</small>';
}
const inspect=key=>'<a href="check.html?ref='+encodeURIComponent(key)+'">Check now →</a>';
http.query('board:exampleCheck',{}).then(row=>{
  $('sampleCheck').innerHTML=evidence(row)+inspect(row.key);
}).catch(()=>{$('sampleCheck').innerHTML='<p>Background data unavailable.</p>'+inspect(sample)});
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
  choices();
  const count=rows.reduce((n,row)=>n+row.alerts.filter(e=>e.at>row.seen).length,0);
  $('count').textContent=rows.length+' of 12 tracked · '+count+' unread';
  $('unread').setAttribute('aria-pressed',String(onlyUnread));
  const records=rows.slice().sort((a,b)=>(b.alerts[0]?.at||b.history[0].at)-(a.alerts[0]?.at||a.history[0].at));
  const html=records.map(row=>{
    const recent=row.alerts.filter(e=>e.at>row.seen);
    if(onlyUnread&&!recent.length)return '';
    const key=esc(row.key),repo=key.split('#')[0];
    const history=[...row.alerts,...row.history].sort((a,b)=>b.at-a.at);
    return '<article class="record" data-key="'+key+'"><div class="between"><b>'+key+'</b>'+
      '<select aria-label="Progress for '+key+'">'+['Saved','Working','PR opened','Merged'].map(stage=>'<option'+(stage===row.stage?' selected':'')+'>'+stage+'</option>').join('')+'</select></div>'+
      evidence(row)+'<details'+(recent.length?' open':'')+'><summary>Activity'+(recent.length?' · '+recent.length+' unread':'')+'</summary><ul>'+
      history.map(e=>'<li'+(row.alerts.includes(e)&&e.at>row.seen?' class="fresh"':'')+'>'+esc(e.message)+(e.pr?' <a href="https://github.com/'+repo+'/pull/'+e.pr+'" target="_blank" rel="noopener">#'+e.pr+'</a>':'')+' · '+esc(stamp(e.at))+'</li>').join('')+
      '</ul>'+(recent.length?'<button data-action="Read">Mark as read</button>':'')+'</details>'+
      '<div class="issueLinks">'+inspect(row.key)+'<a target="_blank" rel="noopener" href="https://github.com/'+repo+'/issues/'+key.split('#')[1]+'">GitHub ↗</a><button data-remove>Remove</button></div></article>';
  }).join('');
  $('records').innerHTML=html||'<p>'+(onlyUnread?'You’re caught up.':'Add an issue above or track the Firecrawl example. Change its stage as you work to build your contribution history.')+'</p>';
}
let activeToken,sequence=0,retrying=false;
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
    rows=data;$('signed').hidden=false;
    if(changed)render();
  }catch(error){
    if(id!==sequence)return;
    if(/unauthenticated|invalidauthtoken|expired|sign in to open|401/i.test(String(error))){
      try{
        if(!retrying){
          retrying=true;
          if(workToken)await kit.getAccessToken({forceRefresh:true});
          else await session.fetchAccessToken({forceRefreshToken:true});
          if(id!==sequence)return;
        }
      }catch{}
      if(id!==sequence)return;
      $('signed').hidden=true;
      status('Couldn’t verify this session. Sign out and sign in again.');
    }else{
      retrying=true;
      status('Connection interrupted. Retrying shortly…');
    }
  }
}
function sync(){
  const state=session.getSnapshot();
  const token=workToken??state.token;
  if(initializing||state.isLoading||activeToken===token)return;
  activeToken=token;
  authenticated=Boolean(token);
  $('social').hidden=authenticated||!kit;
  document.querySelector('.credentials').hidden=Boolean(workToken);
  $('trackTitle').textContent=workToken?'Your WorkOS shortlist':'Your shortlist';
  sequence++;client=null;
  rows=[];onlyUnread=false;
  $('signed').hidden=true;$('signout').hidden=!authenticated;
  $('sampleButton').hidden=true;$('records').replaceChildren();$('local').replaceChildren();
  $('change').reset();$('change').querySelector('p').textContent='';
  entry.hidden=authenticated;
  if(!authenticated){accountMode();return}
  status('Connecting to your tracker…');
  client=new ConvexHttpClient(url,{logger:false});
  client.setAuth(token);
  refresh();
}
function visibleRefresh(){if(!document.hidden)refresh()}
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
  }catch{status('Couldn’t connect. Check your connection and try again.')}
  finally{for(const b of entry.querySelectorAll('button'))b.disabled=false}
};
$('signout').onclick=async()=>{
  if(signingOut)return;
  signingOut=true;
  const work=Boolean(workToken);
  sequence++;client=null;rows=[];workToken=null;
  $('signed').hidden=true;$('records').replaceChildren();$('local').replaceChildren();$('sampleButton').hidden=true;
  status('Signing out…');
  try{
    if(work){kit.signOut({returnTo:redirectUri});return}
    await session.signOut();
    location.replace('tracker.html');
  }catch{
    signingOut=false;status('Couldn’t finish signing out. Reload and try again.');
  }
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
  try{
    const success=await client.mutation('board:add',{key});
    onlyUnread=false;await refresh();render();issue.value='';history.replaceState(null,'','tracker.html');
    feedback(success?'Tracking '+key:'Already tracking this issue');
  }catch(err){status(typeof err.data==='string'?err.data:'Couldn’t track this issue. Try again.')}
}
$('trackForm').onsubmit=e=>{e.preventDefault();add(issue.value)};
$('sampleButton').onclick=()=>add(sample);
$('local').onclick=e=>{if(e.target.dataset.add)add(e.target.dataset.add)};
$('unread').onclick=()=>{onlyUnread=!onlyUnread;render()};
async function change(element,action){
  const key=element.closest('[data-key]').dataset.key;
  if(action==='Remove'&&!confirm('Remove '+key+' and its progress history from your tracker?'))return;
  try{
    await client.mutation('board:change',{key,action});
    await refresh();
    feedback(action==='Read'?'Marked as read':action==='Remove'?'Removed from tracker':'Progress saved');
  }catch{render();status('Couldn’t save. Check your connection and try again.')}
}
$('records').onchange=e=>change(e.target,e.target.value);
$('records').onclick=e=>{
  if(e.target.hasAttribute('data-remove'))change(e.target,'Remove');
  else if(e.target.dataset.action)change(e.target,e.target.dataset.action);
};
$('authkit').onclick=async()=>{
  if(!kit||authenticated)return;
  const button=$('authkit');
  button.disabled=true;
  try{
    // Keep issue references out of the provider URL. The SDK handles PKCE.
    sessionStorage.setItem('pp:pending',issue.value);
    status('Opening WorkOS…');
    await kit.signIn();
  }catch{button.disabled=false;status('Couldn’t start sign-in. Allow site storage and try again.')}
};
async function start(){
  if(staging){
    const banner=document.createElement('p');
    banner.id='staging';
    banner.textContent='Sign-in preview · Test accounts only. This shortlist is separate from the live site.';
    document.querySelector('.trackHero').after(banner);
  }
  await session.init();
  session.subscribe(sync);
  let notice='';
  if(clientId&&!session.getSnapshot().isAuthenticated){
    try{
      kit=await createClient(clientId,{
        redirectUri,apiHostname,devMode:staging,
        onRefresh:({accessToken})=>{
          if(signingOut||session.getSnapshot().isAuthenticated)return;
          workToken=accessToken;
          sync();
        },
        onRefreshFailure:()=>{
          if(!workToken||signingOut)return;
          workToken=null;
          sync();
          status('Your WorkOS session ended. Sign in again.');
        }
      });
      if(isCallback){
        const pendingIssue=sessionStorage.getItem('pp:pending');
        sessionStorage.removeItem('pp:pending');
        if(pendingIssue)try{issue.value=parse(pendingIssue)}catch{}
        if(!workToken)notice='WorkOS sign-in didn’t finish. Try again or use your Patchpick password.';
      }
    }catch{
      kit=null;workToken=null;
      notice='WorkOS is unavailable. Try again or use your Patchpick password.';
    }
  }
  if(isCallback)history.replaceState(null,'','tracker.html');
  initializing=false;sync();
  if(notice)status(notice);
}
start().catch(()=>status('Allow browser storage and reload to sync your tracker.'));
