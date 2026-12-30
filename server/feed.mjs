import {sourceHints} from '../source-signals.mjs';
import {tags} from '../contributions.mjs';
import {normalize, references} from '../core.mjs';
import {timingSafeEqual} from 'node:crypto';

export const repo = 'firecrawl/firecrawl';
export const dailyCall = {
  provider: 'github-com',
  capability: 'repositories/issues',
  options: {repo, state:'open', sort:'updated', direction:'desc', per_page:60, include_pull_requests:true}
};
export const limit = 5;
export function authorized(header, secret) {
  if (typeof secret !== 'string' || secret.length < 16 || typeof header !== 'string') return false;
  const expected = Buffer.from('Bearer ' + secret);
  const input = Buffer.from(header);
  return input.length === expected.length && timingSafeEqual(expected,input);
}

// Only titles, labels, counts and canonical GitHub links leave the server.
// Never cache raw issue bodies, author profiles or provider response objects.
export function summarize(payload, timestamp) {
  const doc = payload?.data?.alexandria?.[0];
  const page = doc?.data;
  if (payload?.success === false || doc?.error || page?.repo?.toLowerCase() !== repo ||
      !Array.isArray(page.issues) || page.issues.length > dailyCall.options.per_page) {
    throw Error('Invalid issue response');
  }
  const seen = new Set(), issues = [], pulls = [];
  for (const item of page.issues) {
    if (item.state !== 'open' || seen.has(item.number)) continue;
    seen.add(item.number);
    const row = normalize(repo, item);
    if (typeof item.is_pull_request !== 'boolean' || !Number.isInteger(row.comments) ||
        row.comments < 0 || row.labels.some(label => typeof label !== 'string')) throw Error('Invalid metadata');
    if (item.is_pull_request) {
      pulls.push({number:row.number, text:row.title+' '+String(item.body??'')});
    } else {
      issues.push({...row,hints:sourceHints(item.body),skills:tags(row.title+' '+String(item.body||'').slice(0,1500)), title:row.title.slice(0,350), labels:row.labels.slice(0,20).map(s=>s.slice(0,80))});
    }
  }
  if (!issues.length) throw Error('No issue records');
  for (const row of issues) {
    row.prs = pulls.filter(p=>references(p.text,repo,row.number)).map(p=>p.number);
  }
  return {provider:'Firecrawl Alexandria',repo, refreshedAt:timestamp, pullRequestsScanned:pulls.length, issues};
}

export async function collect(key, day, send=fetch) {
  const response = await send('https://api.firecrawl.dev/v2/scrape', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(30000),
    headers:{'Content-Type':'application/json', Authorization:'Bearer '+key, 'x-request-id':'patchpick-radar-'+day},
    body:JSON.stringify({alexandria:dailyCall})
  });
  if (!response.ok) throw Error('Provider request failed');
  return response.json();
}

// Save the reservation BEFORE any remote call. A crash, time-out or duplicate
// invocation can never buy another attempt for this day. Storage errors fail closed.
export async function run({store,key,now=new Date(),send,bootstrap=false}) {
  if (!key) return 'disabled';
  const day = now.toISOString().slice(0,10);
  const current = await store.read();
  if (current?.value.paused) return 'paused';
  if (current?.value.day >= day || (bootstrap && current)) return 'cached';
  const reserved = {day, paused:false, feed:current?.value.feed??null};
  const tag = await store.write(reserved,current?.etag);
  if (!tag) return 'busy';
  const data = await collect(key,day,send);
  const cost = data?.data?.creditsCost ?? data?.creditsCost;
  if (!Number.isFinite(cost) || cost<0 || cost>limit) {
    await store.write({...reserved,paused:true},tag);
    return 'paused';
  }
  const feed = summarize(data,now.toISOString());
  if(reserved.feed){
    feed.comparedTo=reserved.feed.refreshedAt;
    for(const row of feed.issues){
      const old=reserved.feed.issues.find(i=>i.number===row.number);
      row.change=!old?'First seen in sample':row.prs.some(n=>!old.prs.includes(n))?'New PR reference':
        row.assignees!==old.assignees?'Assignment changed':row.updated_at!==old.updated_at?'Updated':'';
    }
  }
  if (!await store.write({...reserved,feed},tag)) throw Error('Stale reservation');
  return 'updated';
}

export function publicFeed(record,now=new Date()) {
  const feed = record?.value?.feed;
  if (!feed) return {status:'unavailable',issues:[]};
  const age = now.getTime()-Date.parse(feed.refreshedAt);
  return {...feed,status:age>26*3600000?'stale':'ready'};
}
