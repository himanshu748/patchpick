import {esc} from './details.mjs';
import {repoPattern} from './core.mjs';
export const dateText=s=>new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export function card(o,rank,{mini=false,saved=false,example=false,historical=false}={}){
  if(!repoPattern.test(o.repo)||!Number.isSafeInteger(o.number)||o.number<1)return '';
  const repo='https://github.com/'+o.repo,issue=repo+'/issues/'+o.number;
  const h=o.health;
  const rate=h.closed?Math.round(100*h.merged/h.closed)+'%':'No sample';
  const reply=h.replyHours===null?'No reply seen':h.replyHours<=1?'Within 1h':h.replyHours+'h';
  const source=o.via==='daily.html'||/^https:\/\/(?:github\.com|www\.python\.org|vuejs\.org|nodejs\.org|goodfirstissue\.dev|news\.ycombinator\.com)\//.test(o.via)?
    '<a href="'+esc(o.via)+'">'+esc(o.source)+'</a>':esc(o.source);
  const badge=(text,cls='')=>'<span class="pill '+cls+'">'+esc(text)+'</span>';
  const evidence=o.reward?.url?.startsWith(issue+'#issuecomment-')?o.reward.url:issue;
  return '<article class="pickCard'+(mini?' mini':'')+'">'+
    '<div class="pickTop"><div class="pickRepo"><b>'+String(rank).padStart(2,'0')+'</b><a href="'+issue+'" target="_blank" rel="noopener noreferrer">'+esc(o.repo)+' #'+o.number+'</a></div>'+
    (mini?'':'<button type="button" data-bookmark="'+esc(o.key)+'" aria-pressed="'+saved+'">'+(saved?'✓ Saved':'+ Save')+'</button>')+'</div>'+
    (historical&&o.checkedAt?'<div class="note">Saved check · '+dateText(o.checkedAt)+' UTC</div>':'')+
    '<h3>'+esc(o.title)+'</h3><div class="badges">'+(o.lang?badge(o.lang,'lang'):'')+badge(historical?'Unassigned when checked':'Unassigned')+badge(historical?'No PR match at the time':'No PR match found',historical?'':'clear')+(o.starter?badge('Good first issue','lang'):'')+'</div>'+
    '<p class="reason"><b>'+(example?'Example fit':'Why it fits')+' · </b>'+esc(o.reasons.join(' '))+'</p>'+
    '<div class="track"><div><small>Merge rate</small><strong>'+rate+'</strong><span>'+(h.closed?h.merged+' of '+h.closed+' closed PRs':'No eligible PRs')+'</span></div>'+
    '<div><small>Team activity</small><strong>'+(h.threads?h.teamThreads+' of '+h.threads:'No sample')+'</strong><span>recent threads</span></div>'+
    '<div><small>First team reply</small><strong>'+reply+'</strong><span>on this issue</span></div></div>'+
    (o.reward?'<p class="reward"><b>'+esc(o.reward.label)+' '+esc(o.reward.amount||'')+'</b> · <a href="'+esc(evidence)+'" target="_blank" rel="noopener noreferrer">Read evidence ↗</a> · Confirm eligibility and payment.</p>':'')+
    (mini?'<a class="watch" href="picks.html#demo">See the full example shortlist →</a>':
    '<div class="pickActions"><a class="primary btn" href="'+issue+'" target="_blank" rel="noopener noreferrer">Open issue ↗</a><a href="check.html?ref='+encodeURIComponent(o.key)+'">Recheck</a><details><summary>Evidence</summary>'+
    '<p>Found via '+source+'. Issue updated '+dateText(o.updated)+'. Checked '+o.prsChecked+' recently updated open PRs, the issue timeline and '+o.discussion+' comments. Work without a reference can be missed.</p>'+
    '<p>Merge rate uses up to 20 recently updated closed PRs by human accounts. Team activity counts threads with an owner, member or collaborator among up to 50 recent repository comments, including PRs. First reply excludes the issue author.</p>'+
    '<p><a href="'+repo+'/pulls?q=is%3Apr+is%3Aclosed+sort%3Aupdated-desc">Closed PRs ↗</a> · <a href="'+repo+'#readme">Project README ↗</a></p></details></div>')+'</article>';
}
