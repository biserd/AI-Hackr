import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {fileURLToPath} from 'node:url';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const key=randomUUID(),origin='https://aihackr-browser-run-stage.biser-d.workers.dev';
const mf=new Miniflare(convertV4MiniflareOptions({
  // Miniflare fronts dispatchFetch with a loopback HTTP proxy. Restore the
  // original Host header at that boundary, leaving the bundle guard intact.
  modules:[
    {type:'ESModule',path:fileURLToPath(new URL('../reports/bundle/preview.mjs',import.meta.url)),contents:
      `import gateway,{AccountDirectory as Directory,BrowserWorkspace as Workspace} from './worker.js';
      export * from './worker.js';
      let lastCode,active=0,peak=0;
      export class AccountDirectory extends Directory {
        constructor(ctx,env){super(ctx,{...env,EMAIL:{send:async message=>{lastCode=message.text.match(/[0-9]{8}/)[0]}}});}
      }
      export class BrowserWorkspace extends Workspace {
        constructor(ctx,env){super(ctx,{...env,BROWSER:{quickAction:async(action,body)=>{
          peak=Math.max(peak,++active);
          await new Promise(resolve=>setTimeout(resolve,120));
          active--;
          if(body.url.endsWith('/invalid'))return Response.json({success:false},{status:422});
          return Response.json({success:true,result:'# Preview page'},{headers:{'X-Browser-Ms-Used':'875'}});}}});}
      }
      export default {fetch(req,env,ctx){
        const r=new Request(req);r.headers.set('host',new URL(r.url).host);
        if(new URL(r.url).pathname==='/test/peak')return Response.json(peak);
        if(new URL(r.url).pathname==='/test/inbox')return new Response(lastCode);
        return gateway.fetch(r,env,ctx);
      }}`},
    {type:'ESModule',path:fileURLToPath(new URL('../reports/bundle/worker.js',import.meta.url))}
  ],
  compatibilityDate:'2026-11-08',compatibilityFlags:['nodejs_compat','global_fetch_strictly_public'],
  durableObjects:{ACCOUNT_DIRECTORY:{className:'AccountDirectory',useSQLite:true},BROWSER_WORKSPACE:{className:'BrowserWorkspace',useSQLite:true}},
  bindings:{CLOUDFLARE_ACCOUNT_ID:"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",OAUTH_ISSUER:origin,AIHACKR_API_KEY:key,DAILY_PAGE_LIMIT:'1000',CLOUDFLARE_BROWSER_TOKEN:'test-only-browser-token'},
  outboundService:req=>{
    const url=new URL(req.url);
    if(url.hostname==='cloudflare-dns.com')return Response.json({Answer:[{type:1,data:'1.1.1.1'}]});
    if(url.hostname==='fixtures.aihackr.com'&&url.pathname==='/robots.txt')return new Response('User-agent: *\\nAllow: /');
    if(url.hostname==='api.cloudflare.com'&&url.pathname.endsWith('/browser-run/markdown')&&url.searchParams.get('cacheTTL')==='0'){
      return req.json().then(body=>{
        assert(body.rejectRequestPattern?.length);
        return Response.json({success:true,result:'# Muse preview page',meta:{status:200,finalUrl:body.url}});
      });
    }
    return new Response('External requests disabled',{status:403});
  }
}));
const post=(path,body,auth)=>mf.dispatchFetch(origin+path,{method:'POST',headers:{host:new URL(origin).host,'content-type':'application/json',...(path==='/mcp'?{}:{origin}),accept:'application/json, text/event-stream',...(auth?{authorization:'Bearer '+key}:{})},body:JSON.stringify(body)});
const rpc=(method,params={})=>post('/mcp',{method,id:1,params,jsonrpc:'2.0'});
try{
  const init=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'preview',version:'1.0'}});
  assert.equal(init.status,200,await init.clone().text());assert.match(await init.text(),/protocolVersion/);
  const list=await rpc('tools/list');assert.equal(list.status,200);
  const raw=await list.text();
  assert(!raw.includes('kitesurf'));
  assert.match(raw,/"maximum":100/);
  for(const name of ['get_url_markdown','get_url_links','get_url_json','get_url_html_content','scrape_url_elements','start_crawl','get_crawl_result','cancel_crawl','get_account']){
    assert(raw.includes('"'+name+'"'),name);
    const result=await rpc('tools/call',{name,arguments:{}});
    assert.equal(result.status,401);assert.match(result.headers.get('www-authenticate'),/resource_metadata/);
  }
  const auth=await mf.dispatchFetch(origin+'/.well-known/oauth-authorization-server');
  assert.equal(auth.status,200);assert.match(await auth.text(),/S256/);
  assert.equal((await post('/api/preferences',{enabled:true})).status,401);
  assert.equal((await post('/api/internal/growth',{})).status,401);
  assert.equal((await post('/v2/scrape',{url:'https://fixtures.aihackr.com/'})).status,401);
  const sig=await post('/api/signal',{path:'/',source:'google',event:'demo_success'});
  assert.equal(sig.status,200,await sig.text());
  const report=await post('/api/internal/growth',{},true);const body=await report.text();
  assert.equal(report.status,200,body);assert.match(body,/demo_success/);
  assert.equal(JSON.parse(body).capacity.limit,1000);
  const sessionPost=(path,params,cookie)=>mf.dispatchFetch(origin+path,{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(params)});
  const sign=await post('/auth/start',{email:'fixture@example.org'});
  assert.equal(sign.status,200,await sign.text());
  const code=await (await mf.dispatchFetch(origin+'/test/inbox')).text();
  const again=await post('/auth/start',{email:'fixture@example.org'});
  assert.equal(again.status,429);assert(Number(again.headers.get('retry-after'))>10);
  const wrong=await sessionPost('/auth/verify',{code:code==='00000000'?'11111111':'00000000'},sign.headers.get('set-cookie').split(';')[0]);
  assert.equal(wrong.status,401);assert.match(await wrong.text(),/latest code/);
  const verify=await sessionPost('/auth/verify',{code},sign.headers.get('set-cookie').split(';')[0]);
  assert.equal(verify.status,200,await verify.text());
  const cookie=verify.headers.get('set-cookie').split(';')[0];
  for(const enabled of [true,false]){
    const prefs=await sessionPost('/api/preferences',{enabled},cookie);
    assert.deepEqual(await prefs.json(),{enabled});
  }
  const created=await sessionPost('/api/keys',{name:'ephemeral'},cookie);
  assert.equal(created.status,201);
  const credential=(await created.json()).key;
  const headers={origin,'content-type':'application/json',authorization:'Bearer '+credential,'idempotency-key':randomUUID()};
  for(let i=0;i<2;i++){
    const result=await mf.dispatchFetch(origin+'/v2/scrape',{headers,method:'POST',body:JSON.stringify({url:'https://fixtures.aihackr.com/'})});
    assert.equal(result.status,200,await result.clone().text());
    assert.equal((await result.json()).data.markdown,'# Preview page');
  }
  const session=await (await mf.dispatchFetch(origin+'/api/session',{headers:{cookie}})).json();
  assert.equal(session.usage.available,1199);assert.equal(session.usage.used,1);
  const activation=await (await post('/api/internal/activation',{},true)).json();
  assert.deepEqual(Object.values(activation.days),[1]);
  const stats=await (await post('/api/internal/growth',{},true)).json();
  assert.equal(stats.totals.rest30,1);assert.equal(stats.totals.scrapeMs30,875);assert.equal(stats.capacity.pages,1);
  console.log('PASS synthetic sign-up, opt in/out, API key, first request, replay, usage, conversion and measured browser header');
  const scope='account:read web:read offline_access',redirect_uri='http://127.0.0.1:8794/oauth/callback',resource=origin+'/mcp';
  const reg=await post('/oauth/register',{client_name:'Preview fixture',application_type:'native',redirect_uris:[redirect_uri],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none',scope});
  assert(reg.ok,'registration '+reg.status);
  const {client_id}=await reg.json();
  const verifier=randomBytes(48).toString('base64url'),challenge=createHash('sha256').update(verifier).digest('base64url');
  const authParams=new URLSearchParams({client_id,redirect_uri,response_type:'code',resource,scope,state:randomUUID(),code_challenge:challenge,code_challenge_method:'S256'});
  const prompt=await mf.dispatchFetch(origin+'/oauth/authorize?'+authParams,{headers:{cookie}});
  assert.equal(prompt.status,200);
  const handle=(await prompt.text()).match(/name="handle" value="([^"]+)"/)?.[1];assert(handle);
  const cookies=[cookie,...prompt.headers.getSetCookie().map(c=>c.split(';')[0])].join('; ');
  const form=new URLSearchParams({handle,userId:session.user.id,decision:'approve'});
  for(const s of scope.split(' '))form.append('scope',s);
  const formPost=(path,body,cookie='')=>mf.dispatchFetch(origin+path,{method:'POST',redirect:'manual',headers:{origin,cookie,accept:'application/json','content-type':'application/x-www-form-urlencoded'},body:String(body)});
  const decision=await formPost('/oauth/authorize',form,cookies);
  assert.equal(decision.status,200,'local fixture consent');
  const redirect=new URL((await decision.json()).redirectTo);
  assert.equal(redirect.searchParams.get('state'),authParams.get('state'));
  const token=fields=>formPost('/oauth/token',new URLSearchParams({client_id,resource,...fields}));
  const tokens=await token({code:redirect.searchParams.get('code'),grant_type:'authorization_code',redirect_uri,code_verifier:verifier});
  assert.equal(tokens.status,200,'PKCE exchange');
  const {access_token,refresh_token}=await tokens.json();assert(refresh_token&&access_token);
  const callTool=(token,name,args)=>mf.dispatchFetch(resource,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:42,method:'tools/call',params:{name,arguments:args}})});
  const read=await callTool(access_token,'get_url_markdown',{url:'https://fixtures.aihackr.com/'});
  assert.equal(read.status,200);assert.match(await read.text(),/Preview page/);
  await Promise.all(Array.from({length:7},async(_,i)=>{
    const res=await callTool(access_token,'get_url_markdown',{url:'https://fixtures.aihackr.com/burst-'+i});
    assert.equal(res.status,200);assert.match(await res.text(),/Preview page/);
  }));
  const direct=await callTool(credential,'get_url_markdown',{url:'https://fixtures.aihackr.com/invalid'});
  assert.match(await direct.text(),/"isError":true/);
  const restricted=await callTool(access_token,'start_crawl',{url:'https://fixtures.aihackr.com/',limit:1});
  assert.match(await restricted.text(),/insufficient_scope/);
  const peak=await (await mf.dispatchFetch(origin+'/test/peak')).json();
  assert.equal(peak,3,'provider concurrency '+peak);
  const failed=await mf.dispatchFetch(origin+'/v2/scrape',{headers:{...headers,'idempotency-key':randomUUID()},method:'POST',body:JSON.stringify({url:'https://fixtures.aihackr.com/invalid'})});
  assert.equal(failed.status,400);
  const balance=await (await mf.dispatchFetch(origin+'/api/session',{headers:{cookie}})).json();
  assert.equal(balance.usage.used,9);assert.equal(balance.usage.held,0);
  const refresh=await token({grant_type:'refresh_token',refresh_token});
  assert.equal(refresh.status,200);const fresh=await refresh.json();
  const connections=await (await mf.dispatchFetch(origin+'/oauth/connections',{headers:{cookie}})).json();
  const disconnected=await mf.dispatchFetch(origin+'/oauth/connections/'+connections.items[0].id,{method:'DELETE',headers:{origin,cookie}});
  assert.equal(disconnected.status,200);
  assert.equal((await callTool(fresh.access_token,'get_account',{})).status,401);
  const end=await (await post('/api/internal/growth',{},true)).json();
  assert.equal(end.totals.mcp30,8);
  assert.equal(end.totals.mcp_jobs_oauth_count30,8);
  assert.equal(end.totals.mcp_client_oauth_ok30,8);
  assert.equal(end.totals.mcp_client_key_error30,1);
  assert.equal(end.totals.mcp_issue_permission30,1);
  assert.equal(end.totals.mcp_issue_PROVIDER_INPUT30,1);
  assert.equal(end.totals.mcp_tool_get_url_markdown_error30,1);
  assert.equal(end.totals.units30,9);
  assert.equal(end.totals.failure_rest_scrape_PROVIDER_INPUT_count30,1);
  console.log('PASS sign-in retry, seven concurrent MCP calls, credit and failure accounting');
  assert.equal(end.totals.mcpConnected,1);assert.equal(end.totals.repeat,1);
  console.log('PASS synthetic OAuth registration, consent, PKCE, MCP read, repeat use, refresh and disconnect');
  const museRedirect='https://agent.meta.ai/api/hatch/oauth/callback';
  const museReg=await post('/oauth/register',{client_name:'Muse preview fixture',redirect_uris:[museRedirect],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none',scope});
  assert.equal(museReg.status,201);
  const museClient=(await museReg.json()).client_id;
  const museParams=new URLSearchParams({client_id:museClient,redirect_uri:museRedirect,response_type:'code',resource,scope,state:randomUUID(),code_challenge:challenge,code_challenge_method:'S256'});
  const musePrompt=await mf.dispatchFetch(origin+'/oauth/authorize?'+museParams,{headers:{cookie}});
  assert.equal(musePrompt.status,200);
  const museHandle=(await musePrompt.text()).match(/name="handle" value="([^"]+)"/)?.[1];
  const museForm=new URLSearchParams({handle:museHandle,userId:session.user.id,decision:'approve'});
  for(const permission of scope.split(' '))museForm.append('scope',permission);
  const museDecision=await formPost('/oauth/authorize',museForm,[cookie,...musePrompt.headers.getSetCookie().map(c=>c.split(';')[0])].join('; '));
  assert.equal(museDecision.status,200);
  const museCallback=new URL((await museDecision.json()).redirectTo);
  const museTokens=await formPost('/oauth/token',new URLSearchParams({client_id:museClient,resource,code:museCallback.searchParams.get('code'),grant_type:'authorization_code',redirect_uri:museRedirect,code_verifier:verifier}));
  assert.equal(museTokens.status,200);
  const museAccess=(await museTokens.json()).access_token;
  const museList=await mf.dispatchFetch(resource,{method:'POST',headers:{authorization:'Bearer '+museAccess,'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:43,method:'tools/list',params:{}})});
  assert.equal(museList.status,200);
  const museTools=await museList.text();
  for(const name of ['get_account','get_url_markdown','get_url_json','scrape_url_elements'])assert(museTools.includes('"'+name+'"'));
  for(const name of ['start_crawl','get_crawl_result','cancel_crawl','get_url_html_content','get_url_links'])assert(!museTools.includes('"'+name+'"'));
  const musePage=await callTool(museAccess,'get_url_markdown',{url:'https://fixtures.aihackr.com/muse-private-marker'});
  assert.equal(musePage.status,200);
  assert.match(await musePage.text(),/Muse preview page/);
  const museBalance=await (await mf.dispatchFetch(origin+'/api/session',{headers:{cookie}})).json();
  assert.equal(museBalance.usage.available,1190);
  assert.equal(museBalance.usage.held,0);
  const jobs=await (await mf.dispatchFetch(origin+'/api/jobs',{headers:{cookie}})).text();
  const usage=await (await mf.dispatchFetch(origin+'/api/usage',{headers:{cookie}})).text();
  assert.doesNotMatch(jobs,/muse-private-marker/);
  assert.doesNotMatch(usage,/muse-private-marker/);
  const museConnections=await (await mf.dispatchFetch(origin+'/oauth/connections',{headers:{cookie}})).json();
  const museGrant=museConnections.items.find(item=>item.redirectHost==='agent.meta.ai');
  assert(museGrant);
  assert.equal((await mf.dispatchFetch(origin+'/oauth/connections/'+museGrant.id,{method:'DELETE',headers:{origin,cookie}})).status,200);
  assert.equal((await callTool(museAccess,'get_account',{})).status,401);
  console.log('PASS Muse OAuth and scoped tool discovery, transient Markdown, shared credits, no retained URL, and revocation.');
  console.log('PASS Worker bundle with SQLite objects, public MCP initialize and nine tools, all calls protected, OAuth metadata, credential guards, signal and operator reporting');
}finally{await mf.dispose();}
