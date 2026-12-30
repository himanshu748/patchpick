// Node 24. Offline comparison of saved observations. No credentials required.
import sample from './dec30.json' with {type:'json'};
import review from '../firecrawl-example.json' with {type:'json'};
import {groups} from '../proof.mjs';
import assert from 'node:assert/strict';

const index=new Map(sample.issues.map(issue=>[issue.key,issue.prs]));
const {overlap,interest,picks}=groups(review);
assert.equal(index.size,review.scanned.firecrawl);
assert.ok([...overlap,...interest,...picks].every(row=>index.has(row.key)));
const extra=overlap.filter(row=>!index.get(row.key).includes(Number(row.reference.split('/').pop())));
console.log(sample.provider,sample.refreshedAt);
console.log(index.size,'open issues and',sample.pullRequestsScanned,'open PRs in the first sample');
console.table([...overlap,...interest,...picks].map(row=>({
  issue:row.key.split('#')[1],
  samplePRs:index.get(row.key).join(', ')||'none in sample',
  review:row.reason==='overlap'?'PR mention':row.reason==='interest'?'interest':'investigate',
  source:row.reference||'https://github.com/'+row.repo+'/issues/'+row.number
})));
console.log(extra.length,'of',overlap.length,'linked PRs were missing from the first pass.');
console.log('These are saved observations at two different times. Recheck on GitHub before coding.');
