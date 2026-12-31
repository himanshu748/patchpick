import {countAction} from '../usage.mjs';
// The Convex GitHub component handles PKCE, provider identity and ticket redemption.
export function provider({http,session,activity,status,current}){
  const backendReady=typeof __ACCOUNT_V2__!=='undefined'&&__ACCOUNT_V2__;
  const id=name=>document.getElementById(name);
  const callback=new URL(location.href);
  const code=callback.searchParams.get('convexAuthCode');
  const failure=callback.searchParams.has('convexAuthError');
  const flow='patchpick-github-flow';
  let signed=false,available=false;
  const redraw=()=>{id('social').hidden=signed||!available};
  function reset(authenticated){
    signed=authenticated;redraw();
    document.querySelector('.credentials').hidden=false;
    id('mailPreferences').hidden=true;id('mailNote').textContent='';
    id('mailToggle').checked=false;id('mailToggle').disabled=false;
  }
  async function ready(){
    if(!backendReady)return;
    if(code||failure){
      callback.searchParams.delete('convexAuthCode');
      callback.searchParams.delete('convexAuthError');
      history.replaceState(null,'',callback);
      try{
        const state=sessionStorage.getItem(flow);sessionStorage.removeItem(flow);
        if(!state||!code||failure||signed)throw Error();
        const res=await http.mutation('auth:completeSignInWithGithub',{code,state});
        if(res.status!=='complete')throw Error();
        await session.setSession(res.tokens);
        countAction('sign-in');
      }catch{status('GitHub sign-in wasn’t completed. Try again in this tab.')}
    }
    try{
      const config=await http.query('account:options',{});
      available=config.github===true;redraw();
    }catch{ /* Keep password sign-in available during deployment or outage. */ }
  }
  id('githubLogin').onclick=async()=>{
    const button=id('githubLogin');button.disabled=true;
    try{
      const redirectTo=new URL('/tracker.html',location.origin);
      const issue=new URL(location.href).searchParams.get('issue');
      if(issue)redirectTo.searchParams.set('issue',issue);
      const {redirect,state}=await http.mutation('auth:startSignInWithGithub',{redirectTo:String(redirectTo)});
      if(new URL(redirect).origin!=='https://github.com')throw Error();
      sessionStorage.setItem(flow,state);
      location.assign(redirect);
    }catch{button.disabled=false;status('Unable to start GitHub sign-in. Try again later.')}
  };
  async function profile(client){
    if(!backendReady)return;
    try{
      const info=await client.query('account:profile',{});
      if(current()!==client||!info)return;
      if(!info.login){
        activity.connect(info.publicHandle,handle=>client.mutation('account:remember',{handle}));
        return;
      }
      document.querySelector('.credentials').hidden=true;
      activity.personal(info.login);
      if(info.canEmail){
        id('mailToggle').checked=info.enabled;
        id('mailNote').textContent='Sent to your verified GitHub email. Turn off here at any time.';
        id('mailPreferences').hidden=false;
      }
    }catch{/* Profile features are optional for password accounts. */}
  }
  id('mailToggle').onchange=async e=>{
    const toggle=e.target,enabled=toggle.checked,client=current();
    toggle.disabled=true;
    try{
      await client.mutation('account:alerts',{enabled});
      if(client===current())id('mailNote').textContent=enabled?'Email alerts are on.':'Email alerts are off.';
    }catch{
      if(client===current()){toggle.checked=!enabled;id('mailNote').textContent='Couldn’t confirm your settings. Reload and check.'}
    }finally{if(client===current())toggle.disabled=false}
  };
  return {ready,reset,profile};
}
