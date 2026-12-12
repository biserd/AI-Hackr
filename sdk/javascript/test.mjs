import test from 'node:test';
import assert from 'node:assert/strict';
import {AIHackr} from './index.mjs';
import {run} from '../../examples/index.mjs';

const url='https://fixtures.aihackr.com/',id='1234567890-abcd';
test('all JS methods, six examples, cursor and bearer isolation',async t=>{
  const client=new AIHackr({apiKey:'local-test-only'}),seen=[];
  let bad=false;
  t.mock.method(globalThis,'fetch',async(path,opts)=>{
    assert(path.startsWith('https://aihackr.com/v2/'));assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Bearer local-test-only');
    if(opts.method==='POST'){assert.equal(JSON.parse(opts.body).url,url);assert(opts.headers['Idempotency-Key']);}
    seen.push(path);
    return Response.json({id,success:true,links:[{url}],data:{name:'X',headline:'Y',markdown:'hello',metadata:{url}},
      next:bad?'https://invalid.example/?cursor=1':path.endsWith('cursor=0')?'/v2/crawl/'+id+'?cursor=10':null});
  });
  assert.equal((await client.crawl(url)).id,id);
  assert.equal((await Array.fromAsync(client.pages(id))).length,2);
  assert((await client.cancel(id)).success);
  for(const task of ['markdown','rag','monitor','article','product','research'])assert(await run(task,url,null,client));
  assert.equal((await run('monitor',url,'123',client)).changed,true);
  bad=true;await assert.rejects(Array.fromAsync(client.pages(id)),{code:'UNSAFE_CURSOR'});
  assert.throws(()=>client.cancel('../bad'));assert(!JSON.stringify(client).includes('local-test-only'));
});
test('GET may retry, POST never retries automatically',async t=>{
  const client=new AIHackr({apiKey:'test',retries:1});
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>++calls===2?Response.json({success:true}):Response.json({error:{code:'UNAVAILABLE'}},{status:503}));
  await client.status(id);
  await assert.rejects(client.scrape(url),{status:503});
  assert.equal(calls,3);
});
