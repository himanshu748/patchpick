import {unique, classify} from './core.mjs';
const list = document.querySelector('#spotlights');
try {
  const [pages, evidence] = await Promise.all(['snapshot','evidence'].map(file => fetch(file+'.json').then(r=>r.json())));
  const rows = unique(pages);
  for (const key of ['kestra-io/kestra#24029','firecrawl/firecrawl#6798','kestra-io/kestra#24153']) {
    const item = classify(rows.find(i => i.key === key), evidence[key]);
    const a = document.createElement('a');
    a.href = 'radar.html?issue=' + encodeURIComponent(key);
    a.innerHTML = '<span class="id"></span><strong></strong><span class="tag"></span>';
    a.firstElementChild.textContent = item.repo.split('/')[1] + ' #' + item.number;
    a.querySelector('strong').textContent = item.title;
    a.lastElementChild.textContent = item.status;
    a.lastElementChild.classList.add(item.bounty ? 'fund' : item.prs.length ? 'over' : 'interest');
    list.append(a);
  }
} catch { list.textContent = 'Issue sample unavailable. Please reload to try again.'; }
