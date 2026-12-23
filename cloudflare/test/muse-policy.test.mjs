import test from 'node:test';
import assert from 'node:assert/strict';
import {BrowserService, channelContext} from '../browser-service.mjs';
import {AccountService, rpcResult} from '../accounts.mjs';
import {Storage} from './storage.mjs';
import {hasToolScope} from '../oauth-config.mjs';
import {isMuseConnection, museBlockedRequest, requireMuseTarget} from '../muse-policy.mjs';

const museIdentity = {kind:'oauth',oauthOrigin:'https://agent.meta.ai',scopes:['account:read','web:read','crawl:read','crawl:write']};
const context = {channel:'mcp',client:'oauth',transient:true,verifyAccess:async()=>true};
const fixture = 'https://docs.example.com/guide?reference=private-fixture-marker';
const content = '# Private fixture content';

test('Muse is classified by the validated redirect origin and cannot use other workspace tools',()=>{
  assert(isMuseConnection(museIdentity));
  assert(isMuseConnection({...museIdentity,oauthOrigin:'https://muse.ai'}));
  assert(isMuseConnection({...museIdentity,oauthOrigin:'https://platform.muse.ai'}));
  assert(!isMuseConnection({...museIdentity,kind:'key'}));
  assert(!isMuseConnection({...museIdentity,oauthOrigin:'https://agent.meta.ai.example.com'}));
  for(const name of ['get_account','get_url_markdown','get_url_json','scrape_url_elements'])assert(hasToolScope(museIdentity,name));
  for(const name of ['get_url_html_content','get_url_links','start_crawl','get_crawl_result','cancel_crawl']){
    assert(!hasToolScope(museIdentity,name));
    assert(hasToolScope({...museIdentity,oauthOrigin:'https://other.example'},name));
  }
  for(const url of ['https://facebook.com/profile','https://www.instagram.com/x','https://threads.com./x','https://x.whatsapp.com/']){
    assert.throws(()=>requireMuseTarget(url),{code:'TARGET_RESTRICTED'});
    assert.match(url,new RegExp(museBlockedRequest));
  }
  assert.doesNotThrow(()=>requireMuseTarget('https://facebook.com.example.com/docs'));
});

async function setup(finalUrl=fixture){
  const accountsStore=new Storage(),workspaceStore=new Storage(),requests=[];
  const accounts=new AccountService(accountsStore,{send:async()=>{},monthlyFreeCredits:1200});
  await accountsStore.put('user:muse-test',{id:'muse-test',email:'muse@example.com',trialLimit:0});
  const env={
    CUSTOMER_ID:'muse-test',CLOUDFLARE_ACCOUNT_ID:'test-account',CLOUDFLARE_BROWSER_TOKEN:'test-only',
    ACCOUNT_DIRECTORY:{getByName:()=>({
      creditReserve:(...args)=>rpcResult(()=>accounts.creditReserve(...args)),
      creditSettle:(...args)=>rpcResult(()=>accounts.creditSettle(...args)),
    })},
  };
  const service=new BrowserService(env,workspaceStore,{
    validateUrl:async raw=>new URL(raw),
    fetcher:async (url,init)=>{
      if(String(url).endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /');
      requests.push({url:String(url),body:JSON.parse(init.body)});
      return Response.json({success:true,result:content,meta:{status:200,finalUrl}});
    },
  });
  return {service,accounts,accountsStore,workspaceStore,requests};
}

test('Muse returns a page with cache disabled, settles credits and keeps no target or content',async()=>{
  const {service,accounts,accountsStore,workspaceStore,requests}=await setup();
  const result=await channelContext.run(context,()=>service.page('markdown',{url:fixture}));
  assert.equal(result.result,content);
  assert.equal(requests.length,1);
  assert.match(requests[0].url,/\?cacheTTL=0$/);
  assert.deepEqual(requests[0].body.rejectRequestPattern,[museBlockedRequest]);
  assert.equal((await accounts.creditSummary('muse-test')).available,1199);
  assert.equal((await accounts.creditSummary('muse-test')).held,0);
  assert.equal((await workspaceStore.list({prefix:'operation:'})).size,0);
  assert.equal((await workspaceStore.list({prefix:'history:'})).size,0);
  assert.equal((await workspaceStore.list({prefix:'output:'})).size,0);
  assert.equal(await accountsStore.get('metrics:muse-test'),undefined);
  assert.doesNotMatch(JSON.stringify([...accountsStore.data,...workspaceStore.data]),/private-fixture-marker|Private fixture content|docs\.example\.com/);
});

test('Muse rejects Meta targets before retrieval, redirected Meta results before return, and crawl starts',async()=>{
  const {service,accounts,accountsStore,workspaceStore,requests}=await setup('https://instagram.com/profile');
  await assert.rejects(channelContext.run(context,()=>service.page('markdown',{url:'https://facebook.com/profile'})),{code:'TARGET_RESTRICTED'});
  assert.equal(requests.length,0);
  await assert.rejects(channelContext.run(context,()=>service.createCrawl({url:fixture,limit:1})),{code:'TARGET_RESTRICTED'});
  await assert.rejects(channelContext.run(context,()=>service.page('markdown',{url:fixture})),{code:'TARGET_RESTRICTED'});
  assert.equal((await accounts.creditSummary('muse-test')).available,1200);
  assert.equal((await accounts.creditSummary('muse-test')).held,0);
  assert.equal((await workspaceStore.list({prefix:'operation:'})).size,0);
  assert.doesNotMatch(JSON.stringify([...accountsStore.data,...workspaceStore.data]),/private-fixture-marker|Private fixture content|docs\.example\.com/);
});

test('ordinary connections still retain page results',async()=>{
  const {service,workspaceStore}=await setup();
  await channelContext.run({channel:'mcp',client:'openai'},()=>service.page('markdown',{url:fixture}));
  assert.equal((await workspaceStore.list({prefix:'history:'})).size,1);
  assert.match(JSON.stringify([...workspaceStore.data]),/Private fixture content/);
});

test('a Muse token revoked during retrieval cannot receive the result or consume a credit',async()=>{
  const {service,accounts,accountsStore,workspaceStore,requests}=await setup();
  let checks=0;
  const disconnected={...context,verifyAccess:async()=>++checks===1};
  await assert.rejects(channelContext.run(disconnected,()=>service.page('markdown',{url:fixture})),{code:'AUTH_REQUIRED'});
  assert.equal(requests.length,1);
  assert.equal((await accounts.creditSummary('muse-test')).available,1200);
  assert.equal((await accounts.creditSummary('muse-test')).held,0);
  assert.equal((await workspaceStore.list({prefix:'operation:'})).size,0);
  assert.doesNotMatch(JSON.stringify([...accountsStore.data,...workspaceStore.data]),/private-fixture-marker|Private fixture content/);
});
