import {unique, classify} from './core.mjs';
import {meta, label, esc} from './details.mjs';
import {readFeed} from './daily.mjs';

const preview = document.querySelector('#preview');
const choices = [...document.querySelectorAll('.choices button')];
const guidance = {
  'PR overlap': 'Two open pull requests mentioned this unassigned issue. Read both changes and ask what still needs fixing before starting another patch.',
  'Interest': 'A contributor expressed interest in the discussion. Check their latest update and ask if they need a hand.',
  'Verify funding': 'The title proposed a bounty. Ask a maintainer to confirm funding, scope and payment terms before you start.'
};

function showExample(item) {
  const link = (url, text) => '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(text)+'</a>';
  const prs = item.prs.map(url=>link(url,'#'+url.split('/').pop())).join(' ');
  const comments = item.interest.map((url,index)=>link(url,'Comment '+(index+1))).join(' ');
  const ref = encodeURIComponent(item.key);
  preview.innerHTML = '<div class="between">'+meta(item)+label(item)+'</div>'+
    '<h3>'+esc(item.title)+'</h3>'+
    '<div class="proof"><span>Assignment</span><b>'+(item.assignees?'Assigned':'Unassigned')+'</b></div>'+
    '<div class="proof"><span>Open pull requests</span><b>'+(prs||'None found')+'</b></div>'+
    (comments?'<div class="proof"><span>Interest</span><b>'+comments+'</b></div>':'')+
    (item.bounty?'<div class="proof"><span>Funding</span><b>Unverified</b></div>':'')+
    '<p>'+esc(guidance[item.status])+'</p>'+
    '<div class="sampleLinks"><a class="btn primary" href="check.html?ref='+ref+'">Run a live check</a>'+
    '<a href="radar.html?issue='+ref+'">Saved details →</a></div>';
  choices.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.issue===item.key)));
}

async function setupExamples() {
  const [pages, evidence] = await Promise.all(['snapshot','evidence'].map(file => fetch(file+'.json').then(r=>r.json())));
  const rows = unique(pages);
  const examples = choices.map(button=>{
    const key = button.dataset.issue;
    const item = classify(rows.find(i=>i.key===key),evidence[key]);
    if (!guidance[item.status]) throw Error('Example unavailable');
    return item;
  });
  choices.forEach((button,index)=>button.addEventListener('click',()=>showExample(examples[index])));
  showExample(examples[0]);
}
setupExamples().catch(()=>document.querySelector('.choices').hidden=true);

const summary = document.querySelector('#feedSummary');
readFeed().then(feed=>{
  const date = new Date(feed.refreshedAt).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  summary.textContent = (feed.status==='stale'?'Last successful update ':'Updated ')+date+' · '+feed.issues.length+' issues · '+feed.pullRequestsScanned+' pull requests';
}).catch(()=>{summary.textContent='Daily update unavailable. View the saved example in the feed.';});
