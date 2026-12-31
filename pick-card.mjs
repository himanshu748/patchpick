import {countAction} from './usage.mjs';
import {guideMatches,guideTopics,resources} from './source-signals.mjs';
import {esc} from './details.mjs';
import {repoPattern} from './core.mjs';
import {brief,rulesFor} from './contributions.mjs';
export const dateText=s=>new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const link=(url,label)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>';
const badge=(text,cls='')=>'<span class="pill '+cls+'">'+esc(text)+'</span>';
const planFor=o=>Array.isArray(o.brief?.plan)?o.brief:brief({...o,labels:[]});
const number=i=>String(i).padStart(2,'0');
const merged=h=>h.closed?h.merged+' / '+h.closed:'No sample';
function proofLink(p){
  if(!p||!repoPattern.test(p.repo)||['.','..'].includes(p.repo.split('/')[1]))return '';
  const pr=Number.isSafeInteger(p.number)&&p.number>0;
  return link('https://github.com/'+p.repo+(pr?'/pull/'+p.number+(p.file?'/files':''):''),pr?(p.file?'View changes':'See your PR'):'See project');
}
export function comparison(picks,selected){
  return '<div class="comparison"><div class="compareTitle"><b>Compare issues</b><span>Outside PRs merged</span></div>'+
    picks.map((o,i)=>{
      const h=o.health,kind=planFor(o).kind;
      return '<button type="button" data-select="'+i+'" aria-controls="focusPick" aria-pressed="'+(i===selected)+'">'+
        '<span class="pickIndex">'+number(i+1)+'</span><span class="rowInfo"><span class="rowRepo">'+esc(o.repo)+' #'+o.number+'</span>'+
        '<strong>'+esc(o.title)+'</strong><span class="rowMeta"><span>'+esc(kind)+' · '+esc(o.lang||'Any language')+'</span><span>'+merged(h)+'</span></span></span></button>';
    }).join('')+'</div>';
}
function prep(o){
  const rules=Array.isArray(o.rules)?o.rules.filter(r=>typeof r?.rule==='string').slice(0,2):[];
  const note=rulesFor({repo:o.repo}).note;
  return {rules,note};
}
export function copyText(o){
  const {rules,note}=prep(o);
  return [o.repo+'#'+o.number+' — '+o.title,'https://github.com/'+o.repo+'/issues/'+o.number,'',
    '- [ ] Recheck the discussion and contribution rules before starting.',
    ...rules.map(r=>'- [ ] '+r.rule),
    ...(note?[note.summary,note.url]:[]),
    ...planFor(o).plan.map(x=>'- [ ] '+x),
    '- [ ] Include the test results in the PR.',o.reward?'Confirm the reward and eligibility directly with maintainers.':''].filter(Boolean).join('\n');
}
export function issueChecklist(issue){
  if(issue.status!=='Review'||!issue.ev||issue.ev.partial)return null;
  const {rules}=rulesFor(issue,issue.teamComments);
  return {...issue,brief:brief(issue),rules};
}
export function checklistBlock(item){
  const lines=[...item.rules.map(x=>x.rule),...item.brief.plan];
  return '<div class="gamePlan liveList"><div class="planTitle"><strong>Contribution checklist</strong></div>'+
    '<p class="listKey">'+esc(item.key)+'</p><p>Suggested steps based on the issue. Confirm the scope with the maintainer first.</p>'+
    '<ol>'+lines.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>'+
    '<div class="listActions"><button type="button" data-copy="'+esc(item.key)+'">Copy checklist</button><span role="status">Markdown · Includes issue link</span></div></div>';
}
export function copyChecklist(item,output){
  return copyMarkdown(copyText(item),output);
}
export async function copyMarkdown(value,output){
  try{
    await navigator.clipboard.writeText(value);
    countAction('checklist-copy');
    output.textContent='Checklist copied';
    document.dispatchEvent(new CustomEvent('patchpick:feedback',{detail:'Checklist copied to clipboard'}));
  }catch{
    const area=document.createElement('textarea');
    area.readOnly=true;area.value=value;area.setAttribute('aria-label','Copy this checklist');
    output.replaceChildren(area);area.select();
  }
}
export function card(o,rank,{mini=false,saved=false,example=false,historical=false}={}){
  if(!repoPattern.test(o.repo)||!Number.isSafeInteger(o.number)||o.number<1)return '';
  const repo='https://github.com/'+o.repo,issue=repo+'/issues/'+o.number;
  const h=o.health,task=planFor(o);
  const rate=h.closed>=5?Math.round(100*h.merged/h.closed)+'%':merged(h);
  const reply=h.replyHours===null?'None seen':h.replyHours<=1?'Within 1h':h.replyHours+'h';
  const source=o.via==='daily.html'||/^https:\/\/(?:github\.com|www\.python\.org|vuejs\.org|nodejs\.org|goodfirstissue\.dev|news\.ycombinator\.com)\//.test(o.via)?
    '<a href="'+esc(o.via)+'">'+esc(o.source)+'</a>':esc(o.source);
  const feedOnly=o.source==='Firecrawl Alexandria'&&o.reasons[0]==='Open issue in the current project sample.';
  const evidence=o.reward?.url?.startsWith(issue+'#issuecomment-')?o.reward.url:issue;
  const {rules,note:guideNote}=prep(o);
  const guidance=rules.map(r=>'<p class="preflight">'+esc(r.rule)+' '+link(issue+(Number.isSafeInteger(r.comment)?'#issuecomment-'+r.comment:''),r.comment?'Team comment':'Issue instructions')+'</p>').join('');
  const reading=guideNote?'<div class="reading"><b>From the contribution guide</b><p>'+esc(guideNote.summary)+'</p>'+link(guideNote.url,'Source')+' · Read with Firecrawl · 30 Dec 2026</div>':'';
  const liveGuides=guideMatches({guides:o.guides},o.repo,Date.now());
  const guideLinks=liveGuides.map(g=>'<div class="reading">'+link(g.url,g.kind)+' · '+dateText(g.at)+'<p>'+esc(g.topics.map(t=>guideTopics[t]).join(' · ')||'No recognized topics')+'</p></div>').join('');
  const references=resources((Array.isArray(o.links)?o.links:[]).map(r=>r?.url).join(' ')).map(r=>link(r.url,r.kind)).join(' · ');
  const guide=link(repo+'#readme','Project README');
  const note=o.reward?.amount?'Confirm eligibility and payment.':task.proposal?'This proposal may need maintainer approval.':'Payment is unconfirmed.';
  return '<article class="pickCard'+(mini?' mini':'')+'">'+
    '<div class="pickTop"><div class="pickRepo"><b>'+number(rank)+'</b>'+link(issue,o.repo+' #'+o.number)+'</div>'+
    (mini?'':'<button type="button" data-bookmark="'+esc(o.key)+'" aria-pressed="'+saved+'">'+(saved?'✓ Saved':'+ Save')+'</button>')+'</div>'+
    (historical&&o.checkedAt?'<div class="note">Saved check · '+dateText(o.checkedAt)+' UTC</div>':'')+
    '<h3>'+esc(o.title)+'</h3><div class="badges">'+(o.lang?badge(o.lang,'lang'):'')+badge(historical?'Unassigned when checked':'Unassigned')+badge(historical?'No PR match at the time':'No PR match found',historical?'':'clear')+(o.starter?badge('Good first issue','lang'):'')+'</div>'+
    '<p class="reason"><b>'+(feedOnly?'Why it passed':example?'Example fit':'Why it fits')+' · </b>'+(feedOnly?'No matching PR among '+o.prsChecked+' open PRs checked. '+(o.discussion?'No claim detected in the description or comments.':'No claim in the description and no comments when checked.'):esc(o.reasons.slice(0,o.proof?1:2).join(' ')))+' '+proofLink(o.proof)+'</p>'+
    (o.reward?'<p class="reward"><b>'+esc(o.reward.label)+' '+esc(o.reward.amount||'')+'</b> · '+link(evidence,'Read evidence')+' · '+note+'</p>':'')+
    guidance+'<div class="gamePlan"><div class="planTitle"><strong>'+(mini?'First step':'Contribution checklist')+'</strong>'+
    (mini?badge(task.kind,'lang'):'<button data-copy="'+esc(o.key)+'">Copy checklist</button>')+'</div>'+(mini?'':'<p class="listIntro">What to try first and how to test it. Copy the steps and issue link as Markdown.</p>')+'<ol>'+
    task.plan.slice(0,mini?1:3).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>'+
    (liveGuides.length?guideLinks:reading)+(references?'<div class="reading">'+references+' · Links in the issue or team discussion</div>':'')+(mini?'':'<div class="guideLine">'+guide+'<span role="status"></span></div>')+'</div>'+
    (mini?'<a class="watch" href="picks.html#demo">Compare all example picks →</a>':
    '<div class="track"><div><small>Outside PRs merged</small><strong>'+rate+'</strong><span>'+(h.closed>=5?h.merged+' of '+h.closed+' closed PRs':h.closed?'Small sample':'No eligible PRs')+'</span></div>'+
    '<div><small>Team activity</small><strong>'+(h.threads?h.teamThreads+' of '+h.threads:'No sample')+'</strong><span>recent threads</span></div>'+
    '<div><small>First team reply</small><strong>'+reply+'</strong><span>on this issue</span></div></div>'+
    '<div class="pickActions"><a class="primary btn" href="'+issue+'" target="_blank" rel="noopener noreferrer">Open issue ↗</a><a href="check.html?ref='+encodeURIComponent(o.key)+'">Recheck</a><a href="tracker.html?issue='+encodeURIComponent(o.key)+'">Track</a><details><summary>Evidence</summary>'+
    '<p>Found via '+source+'. Issue updated '+dateText(o.updated)+'. Checked '+o.prsChecked+' recently updated open PRs, the issue timeline and '+o.discussion+' comments. Work without a reference can be missed.</p>'+
    '<p>We exclude bots and identified team accounts from up to 20 recently updated closed PRs. Team activity counts threads with an owner, member or collaborator among up to 50 recent comments. First reply excludes the issue author.'+(Number.isFinite(h.at)?' Project sample from '+dateText(h.at)+'.':'')+'</p>'+
    '<p>'+link(repo+'/pulls?q=is%3Apr+is%3Aclosed+sort%3Aupdated-desc','Closed PRs')+' · '+link(repo+'/issues/'+o.number,'Discussion')+'</p></details></div>')+'</article>';
}
