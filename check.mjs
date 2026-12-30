import {inspect, unique, classify, parseIssue} from './core.mjs';
import {detail, esc} from './details.mjs';
const box = document.querySelector('#output');
const input = document.querySelector('[name=ref]');
const ref = new URLSearchParams(location.search).get('ref');
input.value = ref || '';
const snapshot = async key => {
  try {
    const [pages, proof] = await Promise.all(['snapshot','evidence'].map(file => fetch(file+'.json').then(r=>r.json())));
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
  let old;
  try {
    const [repo,n] = parseIssue(ref);
    old = snapshot(repo+'#'+n);
    const live = await inspect(ref);
    box.innerHTML = detail(live,true)+comparison(await old,live);
  } catch (err) {
    box.innerHTML = '<h2>Check unavailable</h2><p>'+esc(err.message)+'</p>'+comparison(await old,null);
  }
} else {
  box.innerHTML='<div class="diff"><h2>Try the Kestra example</h2><p>Issue #24029 had no assignee when we checked it in December. Two open pull requests mentioned it. Compare that record with GitHub today.</p><a href="radar.html?issue=kestra-io%2Fkestra%2324029">Open the saved example</a></div>';
}
