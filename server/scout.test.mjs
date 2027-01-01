import test from 'node:test';
import assert from 'node:assert/strict';
import {scout} from './scout.mjs';

function context() {
  const records=new Map(), calls=[];
  return {mode:'weekly',language:'python',key:'test',day:'2027-01-02',calls,
    cache:{read:path=>records.get(path),create(path,value){
      assert(!records.has(path)); records.set(path,value);
    }},
    async request(url,options){
      calls.push([url,JSON.parse(options.body).params]);
      return Response.json({status:'completed',data:[{repository:'org/project',starsGained:13,unused:'body'},{fullName:'javascript:invalid'}]});
    }};
}
test('cache one filtered run and return only public fields',async()=>{
  const c=context();
  const first=await scout(c);
  assert.deepEqual(await scout(c),first);
  assert.equal(first.rows.length,1);
  assert.equal(first.rows[0].gained,13);
  assert.equal(first.rows[0].unused,undefined);
  assert.equal(c.calls.length,1);
  assert.deepEqual(c.calls[0][1],{language:'python',period:'weekly',maxResults:8});
});
test('invalid filters, missing credentials and out-of-window calls are free',async()=>{
  const c=context();
  for (const opt of [{language:'../../'},{key:''},{day:'2027-01-27'},{mode:'other'}])
    assert.equal(await scout({...c,...opt}),null);
  assert.equal(c.calls.length,0);
});
test('concurrent requests and failed runs cannot duplicate a charge',async()=>{
  const c=context();
  c.request=async()=>{c.calls.push(1);throw Error('timeout')};
  await Promise.allSettled([scout(c),scout(c)]);
  await assert.rejects(scout(c));
  assert.equal(c.calls.length,1);
});
test('issue mode uses repository search with no language for all',async()=>{
  const c={...context(),mode:'first',language:'all'};
  await scout(c);
  assert.match(c.calls[0][0],/repositories\/run/);
  assert.equal(c.calls[0][1].language,undefined);
  assert.match(c.calls[0][1].query,/good-first-issues/);
});
