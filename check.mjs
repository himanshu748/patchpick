import {countAction} from './usage.mjs';
import {inspect, unique, classify, parseIssue} from './core.mjs';
import {issueChecklist,checklistBlock,copyChecklist} from './pick-card.mjs';
import {detail, esc} from './details.mjs';
const box = document.querySelector('#output');
const input = document.querySelector('[name=ref]');
const ref = new URLSearchParams(location.search).get('ref');
input.value = ref || '';
const snapshot = async key => {
  try {
    const [pages, proof] = await Promise.all(['snapshot','evidence'].map(file => fetch(file+'.json',{signal:AbortSignal.timeout(3500)}).then(r=>r.json())));
    const row = unique(pages).find(i => i.key.toLowerCase()===key.toLowerCase());
    if(row) return classify(row,proof[row.key]);
  } catch { return null; }
};
function comparison(old,current) {
  if (!old) return '';
  const before = old.prs.map(url => url.split('/').pop());
  const now = current?.prs.map(url => url.split('/').pop());
  let text = old.ev ? 'The snapshot had '+before.length+' matching PRs.' : 'The snapshot skipped PR checks because the issue was assigned.';
  if (old.ev && current && !current.ev.partial) {
    const added = now.filter(n => !before.includes(n));
    const gone = before.filter(n => !now.includes(n));
    text += added.length || gone.length ? ' New matches: '+(added.map(n=>'#'+n).join(', ')||'none')+'. No longer returned: '+(gone.map(n=>'#'+n).join(', ')||'none')+'.' : ' The same set appears in this check.';
  }
  return '<div class="diff"><span class="eyelabel">30 DEC 2026 SNAPSHOT</span><p>'+esc(text)+'</p><a href="radar.html?issue='+encodeURIComponent(old.key)+'">Inspect saved evidence</a></div>';
}
if (ref) {
  box.className='paper';
  box.innerHTML='<p class="working">Checking the issue, open pull requests and comments…</p>';
  let old,source;
  try {
    const [repo,n] = parseIssue(ref);
    source='https://github.com/'+repo+'/issues/'+n;
    old = snapshot(repo+'#'+n);
    const live = await inspect(ref,undefined,{includeContext:true});
    if(!live.ev.partial) countAction('issue-check');
    const item=issueChecklist(live);
    box.innerHTML = detail(live,true)+(item?checklistBlock(item):'');
    if(live.ev.partial)box.insertAdjacentHTML('beforeend','<a class="outline" href="">Retry the check</a>');
    if(item)box.querySelector('.liveList button').addEventListener('click',()=>{
      void copyChecklist(item,box.querySelector('.liveList [role=status]'));
    });
    void old.then(previous=>box.insertAdjacentHTML('beforeend',comparison(previous,live)));
  } catch (err) {
    box.innerHTML = '<h2>'+(source?'Couldn’t verify this issue':'Check the issue link')+'</h2><p>'+esc(err.message)+'</p>'+
      (source?'<div class="actions"><a class="primary btn" href="'+esc(source)+'" target="_blank" rel="noopener noreferrer">Open on GitHub ↗</a><a class="btn" href="">Retry check</a></div>':'');
    if(old)void old.then(previous=>box.insertAdjacentHTML('beforeend',comparison(previous,null)));
  }
} else {
  box.innerHTML='<div class="diff"><h2>Try two real issues</h2><p>When we checked, OmniDev #50 had no assignee, yet PR #57 already proposed a fix. DevSwarm #130 had no matching PR, so we could start with a checklist.</p><a href="check.html?ref=himanshu748%2Fdevswarm%23130">Check DevSwarm #130</a></div>';
}

// This shared server-side sample never accepts a user-supplied repo or issue number.
if(ref) {
  try {
    const [repo,number]=parseIssue(ref);
    if(repo.toLowerCase()==='firecrawl/firecrawl'){
      const {readFeed}=await import('./daily.mjs');
      const feed=await readFeed();
      const record=feed.issues.find(i=>i.number===number);
      if(record){
        const info=document.createElement('div');
        info.className='diff';
        info.innerHTML='<span class="eyelabel">FIRECRAWL ALEXANDRIA · '+esc(feed.refreshedAt.slice(0,10))+'</span><p>The daily sample found '+record.prs.length+' matching open PRs among '+feed.pullRequestsScanned+' recently updated pull requests. The GitHub search covers a different set.</p><a href="daily.html">See the daily feed</a>';
        box.append(info);
      }
    }
  } catch { /* Independent live checks stay available during feed outages. */ }
}
