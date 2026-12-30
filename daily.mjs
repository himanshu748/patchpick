import {esc} from './details.mjs';
const host = document.querySelector('#fresh');
const repo = 'firecrawl/firecrawl';
const radar = 'radar.html?issue=firecrawl%2Ffirecrawl%236791';
export const readFeed = async () => {
  const response = await fetch('/api/radar',{signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw Error('Feed unavailable');
  const feed = await response.json();
  if (feed?.repo!==repo || !Array.isArray(feed.issues)||!feed.issues.length||!['ready','stale'].includes(feed.status)||
      !Number.isFinite(Date.parse(feed.refreshedAt))||!feed.issues.every(i=>i?.repo===repo&&Number.isSafeInteger(i.number)&&
        typeof i.title==='string'&&typeof i.updated_at==='string'&&Array.isArray(i.prs)&&(!i.skills||Array.isArray(i.skills))))throw Error('No data');
  return feed;
};
function draw(feed) {
  const date = new Date(feed.refreshedAt).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'});
  host.innerHTML = '<div class="feedinfo"><strong>'+(feed.status==='sample'?'Saved example · Automatic refresh unavailable':feed.status==='stale'?'Last successful refresh':'Updated')+' · '+esc(date)+' UTC</strong><p>'+feed.issues.length+' issues and '+feed.pullRequestsScanned+' pull requests in this sample. <a href="picks.html#mode=firecrawl">Check the best candidates →</a></p></div>'+
    '<div class="bar"><label class="search"><input type="search" aria-label="Search daily issues" placeholder="Search by title or number"></label><select aria-label="Filter daily issues"><option>All issues</option><option>Unassigned</option><option>PR references</option><option>Assigned</option><option>Changed in sample</option></select></div><div class="list" id="dailyList"></div>';
  const input = host.querySelector('input'),select = host.querySelector('select');
  function filter() {
    const matches = feed.issues.filter(i=>[true,!i.assignees,i.prs.length>0,i.assignees>0,!!i.change][select.selectedIndex] &&
      ('#'+i.number+' '+i.title).toLowerCase().includes(input.value.trim().toLowerCase()));
    host.querySelector('#dailyList').innerHTML=matches.map(i=>{
      const url='https://github.com/'+repo;
      const prs=i.prs.map(n=>'<a href="'+url+'/pull/'+Number(n)+'">PR #'+Number(n)+'</a>').join(' · ');
      return '<article><div><div class="meta"><a href="'+url+'/issues/'+Number(i.number)+'">#'+Number(i.number)+'</a> · '+(i.assignees?'Assigned':'Unassigned')+' · '+esc(i.updated_at.slice(0,10))+(i.change?" · "+esc(i.change):"")+'</div><h2>'+esc(i.title)+'</h2><p>'+esc((i.skills||[]).slice(0,3).join(' · '))+'</p><p>'+(prs||'No PR match in this sample')+'</p></div><a class="outline" href="check.html?ref='+encodeURIComponent(repo+'#'+i.number)+'">Check issue</a></article>';
    }).join('')||'<p class="empty">No issues match these filters.</p>';
  }
  input.oninput=select.onchange=filter;
  filter();
}
if(host)readFeed().catch(async()=>{
  const result = await fetch('daily-sample.json',{signal:AbortSignal.timeout(4500)});
  if(!result.ok)throw Error('No sample');
  return {...await result.json(),status:'sample'};
}).then(draw).catch(()=>{
  host.innerHTML='<div class="paper"><h2>Daily feed unavailable</h2><p>There is no recent feed to show. The December study and direct GitHub checks are still available.</p><div class="actions"><a class="btn" href="'+radar+'">View saved example</a><a class="btn primary" href="check.html">Check an issue</a></div></div>';
});
