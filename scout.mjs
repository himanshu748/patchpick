const one = s=>document.querySelector(s);
const language=one('#lang'), cards=one('#cards'), status=one('#status');
const tabs=[...document.querySelectorAll('[data-feed]')];
let generation=0, mode='first';
const github='https://github.com/';
function element(tag,text,cls) {
  const node=document.createElement(tag);
  if (text) node.textContent=text;
  if (cls) node.className=cls;
  return node;
}
function link(text,url) {
  const a=element('a',text);
  a.href=url;
  return a;
}
async function json(url,ms=9000) {
  const response=await fetch(url,{signal:AbortSignal.timeout(ms),credentials:'omit'});
  if (!response.ok) throw Error('Unavailable');
  return response.json();
}
function repositoryQuery(feed,lang) {
  const filters=feed==='first'?'good-first-issues:>0':'pushed:>='+new Date(Date.now()-7*86400000).toISOString().slice(0,10);
  return encodeURIComponent('archived:false stars:>50 '+filters+(lang==='all'?'':' language:'+lang));
}
async function fallback(feed,lang) {
  const sort=feed==='first'?'updated':'stars';
  const response=await json('https://api.github.com/search/repositories?per_page=8&sort='+sort+'&q='+repositoryQuery(feed,lang));
  return {source:'GitHub',rows:response.items.map(r=>({
    repo:r.full_name,language:r.language,stars:r.stargazers_count,description:r.description
  }))};
}
async function issues(repo,query,matches) {
  matches.textContent='Checking GitHub for unassigned issues…';
  try {
    const q=encodeURIComponent('repo:'+repo+' '+query);
    const response=await json('https://api.github.com/search/issues?per_page=3&sort=updated&q='+q);
    matches.textContent=response.items.length?'Check an issue in Patchpick ↓':'No unassigned matches right now. Try another project.';
    for(const issue of response.items) {
      const ref=repo+'#'+issue.number;
      matches.append(link('#'+issue.number+' · '+issue.title+' →','check.html?ref='+encodeURIComponent(ref)));
    }
  } catch {
    matches.textContent='GitHub search is unavailable. Use the GitHub link to browse issues directly.';
  }
}
function card(row,feed) {
  const item=element('article'),meta=element('div','','meta');
  const title=element('h2'),actions=element('div','','actions');
  const matches=element('div','','matches');
  matches.hidden=true;
  matches.setAttribute('aria-live','polite');
  const query='is:issue is:open no:assignee'+(feed==='first'?' label:"good first issue"':'');
  meta.append(element('span',row.language||'Mixed'),element('span','★ '+Number(row.stars).toLocaleString('en-US')));
  if (Number.isFinite(row.gained)) meta.append(element('b','+'+row.gained.toLocaleString('en-US')+' this week'));
  title.append(link(row.repo,github+row.repo));
  const button=element('button','Find open issues ↓');
  button.setAttribute('aria-expanded','false');
  button.onclick=()=>{
    matches.hidden=!matches.hidden;
    button.textContent=matches.hidden?'Find open issues ↓':'Hide issues ↑';
    button.setAttribute('aria-expanded',String(!matches.hidden));
    if (!matches.hidden && !matches.textContent) issues(row.repo,query,matches);
  };
  actions.append(button,link('GitHub ↗',github+row.repo+'/issues?q='+encodeURIComponent(query)));
  item.append(meta,title,element('p',row.description||'Explore this project on GitHub.'),actions,matches);
  return item;
}
async function refresh() {
  const current=++generation,feed=mode,lang=language.value;
  cards.replaceChildren();
  status.textContent='Finding '+(lang==='all'?'':language.selectedOptions[0].text+' ')+'repositories…';
  const waiting=setTimeout(()=>{if(current===generation) status.textContent='Building today’s shortlist. The first search can take a few seconds…'},3000);
  try {
    let result=await json('/api/scout?mode='+feed+'&language='+lang,33000).catch(()=>null);
    if(current!==generation) return;
    if (!result?.rows?.length) result=await fallback(feed,lang);
    if(current!==generation) return;
    status.textContent=result.source==='Mindcase'?
      'Mindcase · '+result.day+' UTC · '+(feed==='first'?'Recently updated projects with good first issues':'Ranked by GitHub trending this week'):
      'GitHub fallback · '+(feed==='first'?'Recently updated projects with good first issues':'Active this week, sorted by total stars');
    for (const row of result.rows) cards.append(card(row,feed));
    if (!cards.children.length) status.textContent='No matches yet. Try a different language.';
  } catch {
    if (current!==generation) return;
    status.textContent='The feeds are unavailable. ';
    status.append(link('Browse matching projects on GitHub ↗',github+'search?type=repositories&q='+repositoryQuery(feed,lang)));
    const retry=element('button','Retry');
    retry.onclick=refresh;
    status.append(retry);
  } finally { clearTimeout(waiting) }
}
for (const tab of tabs) tab.onclick=()=>{
  if(mode===tab.dataset.feed) return;
  mode=tab.dataset.feed;
  for (const other of tabs) other.setAttribute('aria-pressed',String(other===tab));
  refresh();
};
language.onchange=refresh;
refresh();
