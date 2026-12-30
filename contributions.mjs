import {repoPattern} from './core.mjs';
import {visibleText} from './signals.mjs';

// Same vocabulary on both sides. Keep the original public reference for explanation.
const domains=[
  ['OCR',/\bocr\b/i],
  ['MCP',/\b(?:mcp|fastmcp|model context protocol)\b/i],
  ['Django',/\bdjango\b/i],['FastAPI',/\bfastapi\b/i],['React',/\breact(?:js)?\b/i],
  ['Next.js',/\bnext[.-]?js\b/i],['Vue',/\bvue(?:js)?\b/i],['Svelte',/\bsvelte(kit)?\b/i],
  ['SQL',/\b(?:sql|sqlalchemy|postgres(?:ql)?|sqlite|mysql|prisma|sequelize)\b/i],
  ['Docker',/\b(?:docker|dockerfile|compose\.ya?ml)\b/i],
  ['CI',/\b(?:ci|github[ -]actions|gitlab[ -]ci|workflows?\.ya?ml)\b/i],
  ['accessibility',/\b(?:accessibility|a11y|aria|keyboard focus|screen reader)\b/i],
  ['testing',/\b(?:tests?|testing|pytest|vitest|jest|playwright|regression tests?)\b/i],
  ['CLI',/\b(?:cli|command[ -]line|argparse)\b/i],
  ['SDK',/\bsdk[s]?\b/i],['web scraping',/\b(?:firecrawl|scraping|scraper|crawler|scrape)\b/i],
  ['LLMs',/\b(?:llms?|rag|openai|anthropic|langchain|embeddings?)\b/i],
  ['HTTP APIs',/\b(?:apis?|restful|http|webhooks?|endpoints?)\b/i],
  ['performance',/\b(?:perf|performance|optimi[zs]e|latency|benchmark[s]?)\b/i],
  ['documentation',/\b(?:docs?|documentation|readme|tutorials?)\b/i]
];
export const tags=text=>domains.filter(([,pattern])=>pattern.test(text)).map(([name])=>name);
export function historyOf(login,owned,prs){
  const history=new Map();
  function remember(text,repo,number,merged){
    if(!repoPattern.test(repo)||['.','..'].includes(repo.split('/')[1]))return;
    for(const name of tags(text)){
      const prev=history.get(name);
      if(!prev||(!prev.number&&number)||(!prev.merged&&merged))history.set(name,{repo,number,merged});
    }
  }
  for(const r of owned)remember([r.name,...(Array.isArray(r.topics)?r.topics:[])].join(' '),r.full_name);
  for(const pr of prs){
    const m=/^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\/([1-9]\d*)$/.exec(pr?.html_url);
    if(!m||!pr.pull_request||m[1].toLowerCase().startsWith(login.toLowerCase()+'/')||+m[2]!==pr.number)continue;
    remember(pr.title,m[1],pr.number,!!pr.pull_request.merged_at);
  }
  return history;
}
export function evidence(row,person){
  const names=tags([row.title,...row.labels].join(' '));
  return names.map(name=>({name,...person.history?.get(name)})).filter(x=>x.repo)
    .sort((a,b)=>Number(a.name==='documentation')-Number(b.name==='documentation')||Number(!!b.merged)-Number(!!a.merged)||Number(!!b.number)-Number(!!a.number))[0];
}
export function pathsFrom(text){
  const paths=[];
  for(const m of String(text||'').slice(0,6000).matchAll(/(?:^|[\s\x60(])((?:(?:\.github|[\w@-]+)\/){1,6}[\w.-]+\.(?:[cm]?[jt]sx?|py|rs|go|java|cs|rb|php|kt|vue|svelte|css|html|mdx?|ya?ml|toml|json|cpp|c|h|sh))(?=$|[\s\x60),.:])/gi)){
    if(!paths.includes(m[1])&&m[1].length<130)paths.push(m[1]);
    if(paths.length===2)break;
  }
  return paths;
}
const steps={
  OCR:['Compare a scanned document with one containing selectable text. Use synthetic samples.','Check the opt-in behavior, the default path and the fallback when the OCR engine is absent.'],
  CI:['Identify the runner versions that the workflow supports.','Make a focused workflow change and verify the relevant job with a minimal example.'],
  'Setup guide':['Follow the guide from a clean environment and note the first ambiguous step.','Record OS and tool versions, then verify the instructions in a second clean setup.'],
  documentation:['Locate the section and run its example as written.','Update the smallest example that reproduces the problem. Check the rendered page and links.'],
  testing:['Read the nearest test covering the same behavior.','Add a failing case and a passing control. Run the focused suite and record both outcomes.'],
  accessibility:['Reproduce the interaction with only a keyboard.','Check focus order and accessible names before and after the change.'],
  performance:['Capture a baseline using a fixed input and environment.','Compare repeated runs on the same input and verify the output is unchanged.'],
  CLI:['Reproduce the command with the smallest input.','Check exit status, stdout and stderr. Cover both success and failure.'],
  MCP:['Identify the affected tool and its input schema.','Exercise a minimal client request and check the returned content and error handling.'],
  'HTTP APIs':['Identify the affected route and a minimal request.','Compare response status and body with the documented contract. Add a regression test.'],
  SQL:['Reproduce the query with a small local fixture.','Assert the expected rows and check how many queries the change makes.']
};
export function brief(row){
  const words=[row.title,...row.labels].join(' ');
  const names=tags(words);
  const kind=/setup guide|installation guide|getting started guide/i.test(words)?'Setup guide':names.find(n=>steps[n])||(/\b(?:bug|fix|error|crash|fails?)\b/i.test(words)?'Bug fix':'Feature');
  const paths=pathsFrom(row.title+' '+String(row.body||'').replace(/<!--[\s\S]*?-->/g,''));
  const hints=steps[kind]||(kind==='Bug fix'
    ?['Reproduce the reported failure on the default branch.','Add a regression case, apply the smallest fix and rerun the failing case.']
    :['Confirm one testable acceptance criterion with the maintainer.','Find the closest existing behavior and add one focused test for the change.']);
  const plan=[...hints];
  if(/\b(?:mobile|responsive|small screens?|narrow screens?)\b/i.test(words)&&kind==='Feature'){
    const text=visibleText(row.body);
    const criteria=text.split(/^#{1,5}\s+(?:acceptance criteria|test plan|how to test)\s*$/im)[1]?.split(/^#/m)[0]||text;
    const widths=[...new Set(Array.from(criteria.matchAll(/\b(\d{3,4})\s*px\b/gi),m=>Number(m[1])).filter(w=>w>=280&&w<=1024))].slice(0,2);
    const sizes=widths.length?widths.map(w=>w+'px').join(' and '):'a narrow phone width';
    plan.splice(0,2,'Reproduce the issue at '+sizes+'.','Verify that the content is readable without horizontal scrolling.','Check keyboard and touch controls, then compare with desktop.');
  }
  if(paths.length)plan[0]='Check '+paths.join(' and ')+' from the issue. '+plan[0];
  const fc=row.repo.toLowerCase()==='firecrawl/firecrawl';
  if(fc)plan.push(names.includes('SDK')?'Check the matching SDK under apps/ and use its package scripts.':
    kind==='documentation'?'Confirm whether this belongs in the separate firecrawl-docs repository.':
    'For API changes, run pnpm test:core from apps/api and record the result.');
  const proposal=/\b(propos(?:al|ed)|awaiting (?:maintainer|approval)|unconfirmed)\b/i.test(row.title+' '+visibleText(row.body).slice(0,360));
  return {kind,plan,paths,proposal};
}

// Dated summaries from Firecrawl reads of these project guides. Keep the source
// and the issue-specific rules separate so a reader can check both.
const guides={
  'cnusrini/excipio':['dev','Target dev. Keep regression tests offline and use public or clearly labeled synthetic fixtures.'],
  'aditya-galaxy/neuron-lab':['main','The web checks require Chrome. Run npm --prefix web run check before opening a PR.'],
  'firecrawl/firecrawl':['main','Describe the behavior change and checks you ran. Include evidence when it helps reviewers verify the result.']
};
export function rulesFor(row,discussion=[]){
  const repo=row.repo.toLowerCase();
  const rules=[];
  const items=[row,...discussion.filter(c=>['OWNER','MEMBER','COLLABORATOR'].includes(c.author_association)&&c.user?.type==='User')];
  for(const c of items){
    const text=visibleText(c.body);
    const comment=c!==row&&Number.isSafeInteger(c.id)?c.id:null;
    let rule='';
    if(/wait (?:to be assigned|for (?:assignment|approval|confirmation))|only (?:after|once) (?:you are|you're) assigned/i.test(text))rule='Ask for assignment and wait for confirmation before you start.';
    else if(/(?:comment|ask|check with (?:us|me)) (?:on this issue |here |below )?(?:first|before|to claim)/i.test(text))rule='Comment on the issue before starting work.';
    else if(/(?:open|submit) (?:an? )?(?:issue|proposal) (?:before|first)/i.test(text))rule='Discuss the change with maintainers before submitting a PR.';
    if(rule&&!rules.some(r=>r.rule===rule))rules.push({rule,comment});
  }
  const known=guides[repo];
  const note=known?{url:'https://github.com/'+row.repo+'/blob/'+known[0]+'/CONTRIBUTING.md',summary:known[1]}:null;
  return {rules:rules.slice(0,2),note};
}
