// Statements inside examples, quoted replies and hidden template boilerplate
// are not instructions, assignments or reward offers.
export function visibleText(body){
  let fence='',length=0;
  const lines=[];
  for(const line of String(body||'').replace(/<!--[\s\S]*?(?:-->|$)/g,'').split(/\r?\n/)){
    if(/^\s*>/.test(line))continue;
    const marker=/^\s*(\x60{3,}|~{3,})/.exec(line)?.[1];
    if(fence){
      if(marker?.[0]===fence&&marker.length>=length&&line.trim()===marker)fence='';
      continue;
    }
    if(marker){fence=marker[0];length=marker.length;continue}
    if(/^(?: {4}|\t)/.test(line))continue;
    lines.push(line.replace(/\x60+[^\x60]*\x60+/g,' '));
  }
  return lines.join('\n');
}
const release=/(?:^|\n)\s*\/(?:unassign|unclaim|withdraw)\b|\b(?:i (?:am |was )?no longer working|i(?:'m| am|’m) (?:stepping away|dropping this)|i (?:can't|cannot|can’t) (?:work on|finish|continue)|free for anyone to take|someone else can take|giving up this issue|releasing my claim)\b/i;
const claim=/(?:^|\n)\s*\/(?:attempt|claim|assign|take)\b|\b(?:assign (?:this to )?me|i(?:'m| am| will|’m|’ll|'ll) (?:opening a pr|submitting a pr|working|taking|work|take|pick up|start on|implement|handle this|tackle|fix this)|i(?:'d|’d| would) like to (?:work|take|contribute|help|pick|tackle|fix|implement|submit a pr|address)|submitted a pr|opened a pr|fix is ready|(?:can|could|may) i (?:work|take|contribute|pick|claim)|already working|i have (?:opened|submitted|started working)|i.ve (?:opened|submitted|started working))\b/i;
export function activeClaims(comments){
  const active=new Map();
  for(const c of comments){
    if(c?.user?.type==='Bot'||/\[bot\]$/i.test(c?.user?.login||''))continue;
    const author=c?.user?.login?.toLowerCase()||c?.id;
    const text=visibleText(c?.body);
    if(release.test(text))active.delete(author);
    else if(claim.test(text))active.set(author,c);
  }
  return [...active.values()];
}
export const held=labels=>labels.some(label=>{
  const name=label.toLowerCase().replace(/^(?:status|state|resolution|triage|workflow)\s*[:/=-]\s*/,'').replace(/[-_]+/g,' ').trim();
  return /^(?:duplicate|invalid|won'?t ?fix|blocked|internal|kind\/cooldown|needs decision|needs triage|on hold|stale|in progress|claimed|assigned|has (?:a )?(?:pr|pull request)|pr (?:open|pending|submitted)|work in progress|not planned|wip|reserved|in review|waiting for review)$/.test(name);
});
