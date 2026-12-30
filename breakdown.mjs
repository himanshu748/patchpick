import {unique} from './core.mjs';
const target = document.querySelector('#breakdown');
try {
  const [pages,proof] = await Promise.all(['snapshot','evidence'].map(f=>fetch(f+'.json').then(r=>r.json())));
  const rows = unique(pages);
  const table = document.createElement('table');
  table.innerHTML='<thead><tr><th>Repository</th><th>Issues</th><th>Unassigned</th><th>With PRs</th></tr></thead>';
  const body = table.createTBody();
  for(const repo of new Set(pages.map(p=>p.repo))){
    const items = rows.filter(i=>i.repo===repo);
    const tr = body.insertRow();
    for(const value of [repo, items.length, items.filter(i=>!i.assignees).length, items.filter(i=>proof[i.key]?.prs.length).length]) tr.insertCell().textContent=value;
  }
  target.append(table);
} catch {target.textContent='The breakdown could not be loaded. Use the issue records below.'}
