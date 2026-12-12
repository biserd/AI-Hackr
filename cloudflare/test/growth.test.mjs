import test from 'node:test';
import assert from 'node:assert/strict';
import {Storage} from './storage.mjs';
import {AccountService} from '../accounts.mjs';
import {BrowserService} from '../browser-service.mjs';
import {aggregate,preference,lifecycle,countSignal,note,publicSignal,growthReport} from '../growth.mjs';
import {endpoints,samples,openapi} from '../../content/reference.mjs';
import {workflow,recipes} from '../../content/workflows.mjs';
import {routeGateway} from '../gateway.mjs';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {once} from 'node:events';

const id=crypto.randomUUID(),at=Date.UTC(2026,11,12);
async function setup(){
  const s=new Storage(),a=new AccountService(s,{now:()=>at,monthlyFreeCredits:1200});
  await s.put('user:'+id,{id,email:'customer@example.org',createdAt:at-30000,trialLimit:0});
  await note(s,id,'registered',at-30000);
  return {s,a};
}
test('atomic admission with no capacity loss for failed holds and no double settlement',async()=>{
  const {s,a}=await setup();
  const reserve=(key,pages=100)=>a.creditReserve(id,key,pages,{operation:'crawl',channel:'mcp'});
  const results=await Promise.allSettled([reserve('x'),reserve('x'),reserve('y'),reserve('z')]);
  assert.equal(results.filter(r=>r.status==='rejected').length,1);
  assert.equal((await s.get('global:budget')).pages,200);
  await Promise.all([a.creditSettle(id,'x',2),a.creditSettle(id,'x',2),a.creditSettle(id,'y',0)]);
  assert.equal((await a.creditSummary(id)).freeAvailable,1198);
  await a.billingRisk(id,'invoice','hold');
  await assert.rejects(reserve('w'),{status:402});
  assert.equal((await s.get('global:budget')).pages,200);
  const {totals,latency}=await aggregate(a,{excludeEmails:[],asOf:at});
  assert.equal(totals.mcp30,1);assert.equal(totals.attempts30,2);
  assert.deepEqual(latency,[30000]);
  assert.deepEqual((await aggregate(a,{excludeEmails:['customer@example.org'],asOf:at})).totals,{});
});
test('global daily cap rolls back concurrent holds and preserves other customers',async()=>{
  const {a,s}=await setup();a.globalLimit=1;
  const second=crypto.randomUUID();await s.put('user:'+second,{id:second,trialLimit:0});
  const results=await Promise.allSettled([id,second].map(user=>a.creditReserve(user,'once',1,{operation:'scrape'})));
  assert.equal(results.filter(r=>r.reason?.code==='DAILY_LIMIT').length,1);
  assert.equal((await a.creditSummary(id)).held+(await a.creditSummary(second)).held,1);
});
test('separate renewable grants, subscription signals, consent and suppression',async()=>{
  const {a,s}=await setup();
  for(let i=0;i<2;i++){
    await a.creditGrant(id,{id:'paid',total:3000,invoice:'one',expiresAt:at+86400000});
    await a.billingUpdate(id,{plan:'starter',monthlyAmount:700,status:'active'});
  }
  const balance=await a.creditSummary(id);
  assert.equal(balance.available,4200);assert.equal(balance.paidAvailable,3000);
  const data=await aggregate(a,{excludeEmails:[],asOf:at});
  assert.equal(data.totals.mrrCents,700);assert.equal(data.totals.paid,1);
  const read=()=>s.get('metrics:'+id);
  assert.equal(lifecycle(await read(),balance,at,at),null);
  await preference(s,id,true,at);
  assert.equal(lifecycle(await read(),balance,at,at).kind,'welcome');
  assert.equal(lifecycle({...await read(),lastSent:at},balance,at,at),null);
  await preference(s,id,false,at);assert.equal(lifecycle(await read(),balance,at,at),null);
});
test('arbitrary events and operator report requests blocked, counters throttled',async()=>{
  const r=new Request('https://aihackr.com/api/signal',{method:'POST',headers:{Origin:'https://aihackr.com','Content-Type':'application/json'},body:JSON.stringify({path:'/',source:'direct',event:'visit',url:'sensitive'})});
  await assert.rejects(publicSignal(r,{}));
  await assert.rejects(growthReport(new Request('https://aihackr.com/api/internal/growth'),{}),{status:401});
  const {a,s}=await setup();
  for(let i=0;i<30;i++)await countSignal(a,{path:'/',source:'direct',event:'visit'},'ip');
  await assert.rejects(countSignal(a,{path:'/',source:'direct',event:'visit'},'ip'),{status:429});
  assert.equal(Object.values((await s.get('traffic:2026-12-12:visit')).values)[0],30);
});
test('provider outages trip a local breaker and crawl reconciler backs off',async()=>{
  const s=new Storage();
  const b=new BrowserService({BROWSER:{quickAction:async()=>Response.json({success:false},{status:503})}},s);
  for(let i=0;i<3;i++)await assert.rejects(b.provider('markdown'),{status:503});
  await assert.rejects(b.begin('scrape',{url:'https://fixtures.aihackr.com/'},1),{status:503});
  assert.equal(await s.get('budget'),undefined);
  await s.put('job:'+id,{id,expiresAt:Date.now()+60000,status:'running'});
  await s.put('active-crawl:'+id,id);b.getCrawl=async()=>{throw Error('temporary');};
  await b.cleanup();assert(s.alarm>Date.now()+25000);
});
test('seven n8n workflows have manual starts, valid nodes and no embedded secrets',()=>{
  assert.equal(recipes.length,7);
  for(const recipe of recipes){
    const w=workflow(recipe);assert.equal(w.active,false);
    assert.equal(w.nodes[0].type,'n8n-nodes-base.manualTrigger');
    assert(!JSON.stringify(w).includes('Bearer '));
    const req=w.nodes[2].parameters;
    assert.equal(req.url,'https://aihackr.com/v2/'+recipe[2]);
    assert.equal(req.options.redirect.redirect.followRedirects,false);
    if(w.nodes[3])new Function(w.nodes[3].parameters.jsCode);
  }
});
test('all 18 terminal examples run against the real route parser with fixture results',async t=>{
  const calls=[],key='example-local-authorization-00000000000000000001';
  const service={
    page:async action=>({result:action==='links'?[]:'sample'}),
    createCrawl:async()=>({success:true,id,engine:'test',url:'/v2/crawl/'+id}),
    getCrawl:async()=>({success:true,id,status:'completed',data:[]}),
    cancelCrawl:async()=>({success:true,id,status:'cancelled'})
  };
  const server=createServer(async(req,res)=>{
    let body='';for await(const chunk of req)body+=chunk;
    const request=new Request(origin+req.url,{method:req.method,headers:req.headers,body:body||undefined});
    const response=await routeGateway(request,{AIHACKR_API_KEY:key},service,{});
    calls.push([req.method,req.url,response.status]);
    res.writeHead(response.status,{'Content-Type':'application/json'});res.end(await response.text());
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const env={...process.env,AIHACKR_API_KEY:key,CRAWL_ID:id,NO_PROXY:'127.0.0.1'};
  for(const entry of endpoints){
    const [op,method]=entry,path='/v2/'+op+(method==='POST'?'':'/'+id);
    assert(openapi.paths[path.replace(id,'{id}')][method.toLowerCase()]);
    for(const [language,raw] of Object.entries(samples(entry))){
      const script=raw.replace('https://aihackr.com',origin);
      let bin,args;
      if(language==='curl'){
        bin='curl';args=['--fail-with-body','-X',method,origin+path,'-H','Authorization: Bearer '+key];
        if(method==='POST')args.push('-H','Content-Type: application/json','-d',script.match(/-d '([^']+)'/)[1]);
        assert(script.includes('Authorization: Bearer $AIHACKR_API_KEY'));assert(script.includes('-X '+method));
      }else if(language==='python'){bin=process.platform==='win32'?'python':'python3';args=['-c',script];}
      else{bin=process.execPath;args=['--input-type=module','-e',script];}
      const p=spawn(bin,args,{env,windowsHide:true});
      let output='';p.stderr.on('data',b=>output+=b);p.stdout.resume();
      const [exit]=await once(p,'exit');assert.equal(exit,0,output);
      assert.deepEqual(calls.at(-1),[method,path,200]);
    }
  }
  assert.equal(calls.length,18);
});
