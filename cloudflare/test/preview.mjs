import {consentPage} from '../oauth-page.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {publicSite} from '../public-site.mjs';
import {pages} from '../../content/manifest.mjs';
import {tools} from '../../content/catalog.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright-core');
const {AxeBuilder}=require('@axe-core/playwright');
const out=new URL('../reports/preview/',import.meta.url);
await mkdir(out,{recursive:true});
const received=[],failures=[],audit=[],requests=[];
const env={ASSETS:{async fetch(req){
  const path=new URL(req.url??req).pathname;
  return new Response(await readFile(new URL('../../dist/public'+path,import.meta.url)),{headers:{'content-type':({mjs:'text/javascript',css:'text/css',svg:'image/svg+xml',json:'application/json'})[path.split('.').pop()]??'text/html'}});
}}};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,origin);
    requests.push(url.pathname);
    if(url.pathname==='/api/signal'){let raw='';for await(const chunk of req)raw+=chunk;received.push(JSON.parse(raw));res.end('{}');return;}
    if(url.pathname==='/api/session'){res.statusCode=401;res.end('{}');return;}
    if(url.pathname==='/api/capabilities'||url.pathname==='/health/ready'){res.end('{"ready":true,"available":{"extract":true}}');return;}
    if(req.method!=='GET')throw Error('Unexpected preview request '+url.pathname);
    const response=await publicSite(new Request(url),env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch(e){failures.push(e.message);res.writeHead(500);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
const context=await browser.newContext({reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
const page=await context.newPage();
page.setDefaultTimeout(4500);
page.on('pageerror',err=>failures.push(err.message));
page.on('console',msg=>{if(/Content Security Policy/i.test(msg.text()))failures.push([page.url(),msg.location(),msg.text().slice(0,140)]);});
await page.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
const shots={'/':'home','/tools/website-to-markdown':'markdown','/docs/reference':'reference','/integrations/n8n':'workflows','/compare/firecrawl':'comparison'};
const results=[];
try{
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:width===390?844:950});
    const paths=process.env.FULL_QA?['/',...pages.map(p=>p.path)]:Object.keys(shots);
    for(const path of paths){
      const status=await page.goto(origin+path);
      assert.equal(status.status(),200,path);
      const metrics=await page.evaluate(()=>({width:document.documentElement.scrollWidth,domMs:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),transfer:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,performance.getEntriesByType('navigation')[0].transferSize)}));
      if(metrics.width>width+1)failures.push([path,width,metrics.width]);
      results.push({path,viewport:width,...metrics});
      if(shots[path]){
        await page.screenshot({path:decodeURIComponent(new URL(shots[path]+'-'+width+'.png',out).pathname).replace(/^\/([A-Z]:)/i,'$1')});
        if(width===1440||process.env.FULL_QA){
          const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
          audit.push([path+" "+width,scan.violations.map(x=>[x.id,x.nodes.length,x.nodes.map(n=>n.target),x.nodes[0].failureSummary.slice(-150)])]);
        }
      }
    }
  }
  for(const width of [390,1440]){
    for(const oauth of [false,true]){
      const login=await context.newPage();
      login.setDefaultTimeout(5000);
      login.on('pageerror',e=>failures.push(e.message));
      await login.setViewportSize({width,height:844});
      await login.clock.install();
      let sends=0;
      await login.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
      await login.route(origin+'/auth/start',route=>{
        assert.equal(route.request().postDataJSON().email,'fixture@example.org');
        sends++;
        return route.fulfill({json:{success:true}});
      });
      await login.route(origin+'/auth/verify',route=>route.fulfill({status:401,json:{error:{message:'Try the latest code.'}}}));
      if(oauth)await login.route(origin+'/oauth/authorize',route=>route.fulfill({contentType:'text/html',body:consentPage({
        clientName:'QA client',clientDomain:'example.org',redirectHost:'example.org',redirectUri:'https://example.org/finish',scope:[]
      },'fixture-handle')}));
      await login.goto(origin+(oauth?'/oauth/authorize':'/dashboard'));
      if(!oauth)await login.click('#dashboard-sign-in');
      const email=oauth?'#oauth-email':'#email',code=oauth?'#oauth-code':'#sign-in-code';
      const submit=oauth?'#oauth-login-submit':'#auth-submit',resend=code+'-resend';
      await login.fill(email,'fixture@example.org');
      await login.click(submit);
      await login.waitForSelector(resend);
      assert(await login.isDisabled(resend));
      assert.equal(await login.evaluate(()=>document.activeElement.id),code.slice(1));
      await login.screenshot({path:decodeURIComponent(new URL((oauth?'oauth-':'signin-')+width+'.png',out).pathname).replace(/^\/([A-Z]:)/i,'$1')});
      assert(await login.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const scan=await new AxeBuilder({page:login}).include(oauth?'#oauth-login-form':'#connect-dialog').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
      audit.push(['login '+oauth+' '+width,scan.violations.map(x=>[x.id,x.nodes.map(n=>n.target)])]);
      await login.fill(code,'12345678');
      await login.click(submit);
      await login.getByText('Try the latest code.').waitFor();
      await login.clock.fastForward(61000);
      await login.click(resend);
      await login.getByText(/New code sent/).waitFor();
      assert.equal(await login.inputValue(code),'');
      assert.equal(sends,2);
      assert(await login.isDisabled(resend));
      assert.equal(await login.inputValue(email),'fixture@example.org');
      if(oauth)assert.equal(await login.locator('[name=handle]').inputValue(),'fixture-handle');
      await login.click(oauth?'#oauth-change-email':'#change-email');
      assert(await login.isEnabled(email));assert(await login.isHidden(code));
      await login.close();
    }
  }
  await page.goto(origin+'/#signup');
  await page.waitForSelector('#connect-dialog[open]');
  await page.click('#close-connect');
  await page.goto(origin);
  await page.click('#try-demo');
  assert.equal(await page.isVisible('#demo-next'),true);
  await page.click('[data-snapshot=Request]');
  assert.match(await page.textContent('#demo-output'),/AIHACKR_API_KEY/);
  await page.fill('#demo-url','http://127.0.0.1/private');
  await page.click('#demo-form button');
  assert.equal(await page.inputValue('#target'),'http://127.0.0.1/private');
  assert(!requests.some(path=>path.startsWith('/v2/')));
  for(const [slug] of tools){
    await page.goto(origin+'/tools/'+slug);
    const form=page.locator('form[data-lab]');
    await form.locator('button[type=submit],button:not([type])').first().click();
    assert((await form.locator('pre').textContent()).length>2,slug);
    if(slug==='html-to-markdown'){
      await form.locator('textarea').fill('<h1>Safe title</h1><img src="/bad" onerror="alert(0)"><script>alert(1)</script><a href="javascript:alert(2)">text</a>');
      await form.locator('button[type=submit]').click();
      const converted=await form.locator('pre').textContent();
      assert.match(converted,/# Safe title/);assert(!converted.includes('alert'));assert(!requests.includes('/bad'));
    }
  }
  await page.goto(origin+'/integrations/n8n');
  assert.equal(await page.locator('[data-download]').count(),7);
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('[data-download=markdown]')]);
  assert.equal(JSON.parse(await readFile(await download.path(),'utf8')).active,false);
  await page.route(origin+'/api/session',route=>route.fulfill({json:{authenticated:true,user:{email:'example@example.org'},plans:[],usage:{held:0,available:198,used:1002,freeUsed:1002,freeAvailable:198,paidAvailable:0,freeRenewsAt:Date.UTC(2027,0,1),billing:{status:'free',plan:'free'}}}}));
  for(const path of ['/api/jobs','/api/usage','/api/keys'])await page.route(origin+path,route=>route.fulfill({json:{keys:[],items:[],days:[]}}));
  await page.route(origin+'/api/preferences',route=>route.fulfill({json:route.request().postDataJSON()}));
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:width===390?844:950});
    await page.goto(origin+'/dashboard');
    await page.waitForSelector('#growth-note');
    assert.match(await page.textContent('#grant-summary'),/198 free credits/);
    await page.screenshot({path:decodeURIComponent(new URL('customer-fixture-'+width+'.png',out).pathname).replace(/^\/([A-Z]:)/i,'$1')});
    await page.selectOption('#setup-language',{label:'MCP'});
    assert.equal(await page.getAttribute('#setup-link','href'),'/docs/mcp');
    await page.check('#opt-tips');
    await page.waitForFunction(()=>document.getElementById('tip-status').textContent.includes('saved'));
    await page.uncheck('#opt-tips');
    await page.waitForFunction(()=>document.getElementById('tip-status').textContent.includes('Unsubscribed'));
  }
  assert(received.some(r=>r.event==='demo_success'));
  assert(received.every(item=>Object.keys(item).sort().join(',')==='event,path,source'&&!JSON.stringify(item).includes('private')));
}finally{
  const report={failures,audit,results,signals:received.length};
  await writeFile(new URL('browser.json',out),JSON.stringify(report,null,2));
  console.log(JSON.stringify({failures:failures.slice(0,12),audit,layouts:results.length,signals:received.length}));
  await browser.close();server.close();
}
assert.deepEqual(failures,[]);
assert(audit.every(([,issues])=>issues.length===0));
