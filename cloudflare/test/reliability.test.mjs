import test from 'node:test';
import assert from 'node:assert/strict';
import {Storage} from './storage.mjs';
import {AccountService,rpcResult} from '../accounts.mjs';
import {BrowserService,channelContext} from '../browser-service.mjs';
import {WorkspaceGate} from '../workspace-gate.mjs';
import {aggregate,note} from '../growth.mjs';
import {problem,reason,targetReason} from '../diagnostics.mjs';

test('MCP queue is bounded, FIFO and shares three slots with REST',async()=>{
  const gate=new WorkspaceGate();
  for(let i=0;i<3;i++)assert.equal(await gate.enter(), 'ready');
  const order=[];
  const waiting=Array.from({length:6},(_,i)=>gate.enter(true).then(status=>{
    assert.equal(status,'ready');order.push(i);gate.release();
  }));
  assert.equal(await gate.enter(true),'full');
  assert.equal(await gate.enter(),'full');
  gate.release();
  await Promise.all(waiting);
  assert.deepEqual(order,[0,1,2,3,4,5]);
  gate.release();gate.release();
  assert.equal(gate.active,0);
});

test('aborted and timed out requests never consume a permit',async()=>{
  const gate=new WorkspaceGate({waitMs:15});
  for(let i=0;i<3;i++)await gate.enter();
  const ac=new AbortController();
  const abort=gate.enter(true,ac.signal),timeout=gate.enter(true);
  ac.abort();
  assert.equal(await abort,'aborted');
  assert.equal(await timeout,'timeout');
  assert.equal(gate.waiting.length,0);
  assert.equal(gate.active,3);
  for(let i=0;i<3;i++)gate.release();
  assert.equal(gate.active,0);
});

async function fixture(){
  const storage=new Storage(),db=new Storage(),userId=crypto.randomUUID();
  const accounts=new AccountService(db,{monthlyFreeCredits:1200});
  await db.put('user:'+userId,{id:userId,email:'qa@example.org',createdAt:Date.now()-2000,trialLimit:0});
  await note(db,userId,'registered',Date.now()-2000);
  const binding={
    creditReserve:(...args)=>rpcResult(()=>accounts.creditReserve(...args)),
    creditSettle:(...args)=>rpcResult(()=>accounts.creditSettle(...args))
  };
  const restart=()=>new BrowserService({CUSTOMER_ID:userId,ACCOUNT_DIRECTORY:{getByName:()=>binding}},storage);
  const begin=(kind='scrape')=>channelContext.run('mcp',()=>restart().begin(kind,{url:'https://example.org/'},1));
  const summary=()=>accounts.creditSummary(userId);
  const totals=async()=>(await aggregate(accounts,{excludeEmails:[],asOf:Date.now()})).totals;
  return {begin,binding,restart,storage,summary,totals};
}

test('after a lost settlement acknowledgement, cold cleanup uses the same hold once',async()=>{
  const {begin,binding,restart,storage,summary,totals}=await fixture();
  const {id}=await begin();
  const settle=binding.creditSettle;
  binding.creditSettle=async(...args)=>{await settle(...args);throw new Error('Connection closed');};
  await assert.rejects(restart().completeOperation(id,{ok:true},1,20),/Connection closed/);
  assert.equal(await storage.get('pending:'+id),id);
  await storage.deleteAlarm();
  await assert.rejects(restart().cleanup(),/Connection closed/);
  assert(storage.alarm>Date.now());
  binding.creditSettle=settle;
  await storage.deleteAlarm();
  await restart().cleanup();
  assert.equal(await storage.get('pending:'+id),undefined);
  assert.equal((await summary()).freeAvailable,1199);
  assert.equal((await totals()).attempts30,1);
  assert.equal(storage.alarm,(await storage.get('operation:'+id)).expiresAt);
  assert.deepEqual(await restart().readOutput(id),{ok:true});
});

test('abandoned hold is released, later success records recovery, idle alarm sleeps',async()=>{
  const {begin,restart,storage,summary,totals}=await fixture();
  const imminent=Date.now()+5000;
  await storage.setAlarm(imminent);
  const {id}=await begin();
  assert.equal(storage.alarm,imminent);
  assert.equal((await totals()).heldCredits,1);
  const op=await storage.get('operation:'+id);
  await storage.put('operation:'+id,{...op,createdAt:Date.now()-125000});
  await storage.deleteAlarm();
  await restart().cleanup();
  assert.equal(storage.alarm,null);
  assert.equal((await totals()).heldCredits,0);
  assert.equal((await summary()).freeAvailable,1200);
  assert.equal((await totals()).failure_mcp_scrape_INTERRUPTED_count30,1);
  const next=await begin();
  await restart().completeOperation(next.id,{ok:true},1,100);
  const t=await totals();
  assert.equal(t.failedBeforeSuccess,1);
  assert.equal(t.recoveredAfterFailure,1);
  assert.equal(t.units30,1);
});

test('idle alarms never rearm a fallback and retained results wake only at expiry',async t=>{
  const {begin,restart,storage}=await fixture();
  const alarms=t.mock.method(storage,'setAlarm',storage.setAlarm.bind(storage));
  // Simulate an already-fired alarm on a cold workspace and then a stale
  // scheduled wakeup left over from the former fallback behavior.
  await restart().cleanup();
  storage.alarm=Date.now()+120000;
  await restart().cleanup();
  assert.equal(alarms.mock.callCount(),0);
  assert.equal(await storage.getAlarm(),null);

  const {id}=await begin();
  await restart().completeOperation(id,{ok:true},1,20);
  const expiresAt=(await storage.get('operation:'+id)).expiresAt;
  assert.equal(await storage.getAlarm(),expiresAt);
  await storage.deleteAlarm();
  const previous=alarms.mock.callCount();
  await restart().cleanup();
  assert.equal(alarms.mock.callCount(),previous+1);
  assert.equal(alarms.mock.calls.at(-1).arguments[0],expiresAt);
  await restart().cleanup();
  assert.equal(alarms.mock.callCount(),previous+1);
  t.mock.method(Date,'now',()=>expiresAt+1);
  await storage.deleteAlarm();
  await restart().cleanup();
  assert.equal(await storage.getAlarm(),null);
  assert.equal(await restart().readOutput(id),null);
});

test('settling the last transient or failed operation cancels its recovery alarm',async()=>{
  const {begin,restart,storage}=await fixture();
  const transient=await channelContext.run({channel:'mcp',client:'other',transient:true},()=>restart().begin('scrape',{url:'https://example.org/'},1));
  assert(await storage.getAlarm());
  await restart().completeOperation(transient.id,{ok:true},1,20);
  assert.equal(await storage.getAlarm(),null);
  assert.equal(await storage.get('operation:'+transient.id),undefined);

  const first=await begin(),second=await begin();
  const wake=await storage.getAlarm();
  await restart().failOperation(first.id,{code:'INTERRUPTED'});
  assert.equal(await storage.getAlarm(),wake);
  await restart().failOperation(second.id,{code:'INTERRUPTED'});
  assert.equal(await storage.getAlarm(),null);
});

test('transient provider error backs off and a new instance retains the crawl',async()=>{
  const {begin,restart,storage,summary,totals}=await fixture();
  const {id}=await begin('crawl');
  const expiresAt=Date.now()+86400000;
  const op=await storage.get('operation:'+id);
  await storage.put('operation:'+id,{...op,status:'scraping'});
  await storage.put('job:'+id,{id,providerId:'fixture-123456',limit:1,expiresAt,status:'running'});
  await storage.deleteAlarm();
  const first=restart();
  first.provider=async()=>{throw new Error('temporary');};
  await first.cleanup();
  assert(storage.alarm>=Date.now()+29000);
  assert.equal(await storage.get('retries:'+id),1);
  await storage.deleteAlarm();
  const second=restart();
  second.provider=async()=>({result:{status:'completed',finished:1,total:1,records:[{
    status:'completed',url:'https://example.org/',markdown:'# OK',metadata:{status:200}
  }]}});
  await second.cleanup();
  assert.equal(await storage.get('active-crawl:'+id),undefined);
  assert.equal(await storage.get('retries:'+id),undefined);
  assert.equal((await storage.get('job:'+id)).cached,true);
  await restart().getCrawl(id);
  assert.equal((await summary()).freeAvailable,1199);
  assert.equal((await totals()).attempts30,1);
});

test('sign-in recovery distinguishes expired, mismatched, locked and missing challenges',async()=>{
  let now=Date.now(),mail;
  const accounts=new AccountService(new Storage(),{now:()=>now,send:async m=>mail=m});
  const start=()=>accounts.start('qa@example.org','test');
  const first=await start(),code=mail.text.match(/[0-9]{8}/)[0];
  now+=25000;
  await assert.rejects(start(),{status:429,retryAfter:35});
  const wrong=code==='11111111'?'22222222':'11111111';
  for(let i=0;i<4;i++)await assert.rejects(accounts.verify(first,wrong),/latest code/);
  await assert.rejects(accounts.verify(first,wrong),/Too many incorrect/);
  await assert.rejects(accounts.verify(first,code),/Too many incorrect/);
  now+=36000;
  const second=await start();
  now+=601000;
  await assert.rejects(accounts.verify(second,code),/expired/);
  await assert.rejects(accounts.verify(undefined,code),/in this tab/);
  const third=await start();
  assert((await accounts.verify(third,mail.text.match(/[0-9]{8}/)[0])).session);
});

test('diagnostic logs and reports reject arbitrary exception strings',async t=>{
  const secret='https://private.example.org/?code=00112233';
  const log=t.mock.method(console,'warn',()=>{});
  problem('auth',secret);
  problem('auth','expired',{channel:secret,operation:secret,status:secret});
  assert.equal(log.mock.calls.length,1);
  assert.equal(reason(secret),'UNKNOWN');
  const {begin,restart,totals}=await fixture();
  const {id}=await begin();
  await restart().failOperation(id,{category:secret,code:'ENGINE_UNAVAILABLE'});
  const report=await totals();
  assert.equal(report.failure_mcp_scrape_UNKNOWN_count30,1);
  assert(!JSON.stringify([report,log.mock.calls]).includes(secret));
});

test('target response groups separate blocked, missing, rate limited and upstream errors',()=>{
  assert.deepEqual([403,404,429,500,418].map(targetReason),
    ['TARGET_DENIED','TARGET_NOT_FOUND','TARGET_LIMIT','TARGET_UNAVAILABLE','TARGET_ERROR']);
});

test('replacement is browser-bound and a delivery failure leaves the old code usable',async()=>{
  let now=Date.now(),message,fail=false;
  const a=new AccountService(new Storage(),{now:()=>now,send:async m=>{if(fail)throw Error();message=m;}});
  const start=previous=>a.start('qa@example.org','test',previous);
  const first=await start(),code=message.text.match(/[0-9]{8}/)[0];
  await assert.rejects(a.verify(undefined,code),/this tab/);
  now+=61000;
  const second=await start(first),newCode=message.text.match(/[0-9]{8}/)[0];
  await assert.rejects(a.verify(first,code),/newer code/);
  now+=61000;fail=true;
  await assert.rejects(start(second),{status:503});
  assert((await a.verify(second,newCode)).session);
});
