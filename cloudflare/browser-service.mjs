import {problem,reason,targetReason} from './diagnostics.mjs';
import {AsyncLocalStorage} from 'node:async_hooks';
export const channelContext=new AsyncLocalStorage();
import robotsParser from 'robots-parser';
import {directoryCall} from './accounts.mjs';
import {digest} from './accounts.mjs';
import {operationContext} from './operations.mjs';
import { ServiceError, reject, integer, validatePublicUrl, boundedText, onlyKeys } from './policy.mjs';
import {museBlockedRequest, requireMuseTarget} from './muse-policy.mjs';

const userAgent = 'AIHackr/0.3 (+https://aihackr.com/docs)';
const origin = 'https://api.cloudflare.com/client/v4';
export const engineName = 'cloudflare-browser-run';
const terminal = status => ['completed', 'errored', 'cancelled', 'cancelled_by_user', 'cancelled_due_to_timeout', 'cancelled_due_to_limits'].includes(status);
async function wakeSoon(tx){
  const next=Date.now()+15000;
  if((await tx.getAlarm()??Infinity)>next)await tx.setAlarm(next);
}
async function nextExpiry(tx){
  let next=Infinity;
  for(const prefix of ['expiry:','jobexpiry:']){
    const [key]=(await tx.list({prefix,limit:1})).keys();
    if(key)next=Math.min(next,Number(key.split(':')[1]));
  }
  return next;
}
async function scheduleAlarm(tx,next){
  const current=await tx.getAlarm();
  if(Number.isFinite(next)){
    if(current!==next)await tx.setAlarm(next);
  }else if(current!==null)await tx.deleteAlarm();
}
async function hasPendingWork(tx){
  return (await tx.list({prefix:'pending:',limit:1})).size>0||
    (await tx.list({prefix:'active-crawl:',limit:1})).size>0;
}
async function sleepIfIdle(tx){
  if(await hasPendingWork(tx))return;
  // An unindexed legacy crawl may still need its recovery alarm. A fresh
  // workspace with no crawl records can safely sleep immediately.
  if(!await tx.get('jobs-index-v1')){
    if((await tx.list({prefix:'job:',limit:1})).size)return;
    await tx.put('jobs-index-v1',true);
  }
  await scheduleAlarm(tx,Math.max(Date.now()+1000,await nextExpiry(tx)));
}
export class BrowserService {
  constructor(env, storage, { fetcher = (...args) => fetch(...args), validateUrl = validatePublicUrl } = {}) {
    this.env = env; this.storage = storage; this.fetcher = fetcher; this.validateUrl = validateUrl; this.robots = new Map();
  }
  async indexJobs(){
    if(await this.storage.get('jobs-index-v1'))return;
    let after;for(;;){const rows=await this.storage.list({prefix:'job:',limit:100,...(after?{startAfter:after}:{})});for(const [,job]of rows){if(!job.cached&&!terminal(job.status))await this.storage.put('active-crawl:'+job.id,job.id);await this.storage.put('jobexpiry:'+String(job.expiresAt).padStart(13,'0')+':'+job.id,job.id);}if(rows.size<100)break;after=[...rows.keys()].at(-1);}
    await this.storage.put('jobs-index-v1',true);
  }
  async reserve(pages = 1) {
    const day = new Date().toISOString().slice(0,10), minute = Math.floor(Date.now()/60000);
    await this.storage.transaction(async txn => {
      const budget = await txn.get('budget') ?? { day, pages: 0 };
      if (budget.day !== day) { budget.day = day; budget.pages = 0; }
      const rate = await txn.get('rate') ?? { minute, requests: 0 };
      if (rate.minute !== minute) { rate.minute = minute; rate.requests = 0; }
      if (rate.requests >= 30) reject('RATE_LIMITED', 'Workspace limit: 30 engine operations per minute. Retry later.', 429);
      if (budget.pages + pages > Number(this.env.DAILY_PAGE_LIMIT ?? 1000)) reject('DAILY_LIMIT', 'The workspace daily page allowance has been reached.', 429);
      budget.pages += pages; rate.requests++;
      await txn.put({ budget, rate });
    });
    if(this.env.ACCOUNT_DIRECTORY&&pages&&!this.env.CUSTOMER_ID)await directoryCall(this.env,'reserve',pages,null);
  }
  async begin(operation,payload,units){
    const source=channelContext.getStore();
    const transient=source?.transient===true;
    const id=transient?crypto.randomUUID():(operationContext.getStore()??crypto.randomUUID());
    // For transient Muse requests retain only the journal needed to settle or
    // release a credit hold, never the target, prompt or request fingerprint.
    const requestDetails=transient?{transient:true}:{url:payload.url,fingerprint:await digest(JSON.stringify({operation,payload}))};
    const previous=await this.storage.transaction(async tx=>{
      const previous=await tx.get('operation:'+id);
      if(previous){if(previous.fingerprint!==requestDetails.fingerprint)reject('IDEMPOTENCY_CONFLICT','This idempotency key was used for another request.',409);return previous;}
      await tx.put('operation:'+id,{id,operation,...requestDetails,customerId:this.env.CUSTOMER_ID??null,status:'running',reserved:units,createdAt:Date.now(),expiresAt:Date.now()+7*86400000});
      if(!transient)await tx.put('history:'+String(Date.now()).padStart(13,'0')+':'+id,id);
      await tx.put('pending:'+id,id);
      await wakeSoon(tx);
    });
    if(previous){
      if(previous.operation==='crawl'&&['scraping','completed'].includes(previous.status)){if(previous.expiresAt<=Date.now())reject('RESULT_EXPIRED','Result expired. Submit a new idempotency key.',410);return {id,cached:{success:true,id,url:`/v2/crawl/${id}`,engine:engineName}};}
      if(previous.status==='completed'){if(previous.expiresAt<=Date.now())reject('RESULT_EXPIRED','Result expired. Submit a new idempotency key.',410);await this.finishCredits(previous);return {id,cached:await this.readOutput(id)};}
      if(previous.status==='failed')reject('PREVIOUS_REQUEST_FAILED','This request failed. Use a new idempotency key to retry.',409);
      reject('REQUEST_IN_PROGRESS','This request is already running. Check job history before retrying.',409);
    }
    try{
      if((this.openUntil??0)>Date.now())reject('ENGINE_UNAVAILABLE','Browser temporarily unavailable. Retry in one minute.',503);
      await this.reserve(operation==='crawl'?units:1);
      const tags=source?.channel==='mcp'?{channel:'mcp',client:source.client}:{channel:source??'unknown'};
      if(this.env.CUSTOMER_ID)await directoryCall(this.env,'creditReserve',this.env.CUSTOMER_ID,id,units,{operation,...(transient?{transient:true}:{url:payload.url}),...tags});
    }
    catch(error){problem('admission',error.code);await this.failOperation(id,error);throw error;}
    return {id};
  }
  async finishCredits(op){
    if(op.customerId&&!op.settled){
      try{
        await directoryCall(this.env,'creditSettle',op.customerId,op.id,op.charged??0,op.browserMs??null,op.failure??null);
      }catch(error){
        // Admission can fail before the ledger creates a hold.
        if(error.code!=='NOT_FOUND'||op.status!=='failed')throw error;
      }
      op.settled=true;
      await this.storage.put('operation:'+op.id,op);
    }
    await this.storage.transaction(async tx=>{
      if(op.transient)await tx.delete('operation:'+op.id);
      await tx.delete('pending:'+op.id);
      await sleepIfIdle(tx);
    });
  }
  async completeOperation(id,result,charged,browserMs){
    const op=await this.storage.get('operation:'+id);
    if(op.transient){
      Object.assign(op,{status:'completed',charged,browserMs:browserMs??null,finishedAt:Date.now()});
      await this.storage.put('operation:'+id,op);
      await this.finishCredits(op);
      return result;
    }
    const encoded=JSON.stringify(result),chunks=Math.ceil(encoded.length/16000);
    for(let i=0;i<chunks;i++)await this.storage.put(`output:${id}:${i}`,encoded.slice(i*16000,(i+1)*16000));
    Object.assign(op,{status:'completed',charged,chunks,browserMs:browserMs??null,finishedAt:Date.now()});await this.storage.put('operation:'+id,op);
    await this.storage.put('expiry:'+String(op.expiresAt).padStart(13,'0')+':'+id,id);
    await this.finishCredits(op);
    return result;
  }
  async failOperation(id,error,browserMs){
    const op=await this.storage.get('operation:'+id);if(!op||op.status==='completed')return;
    Object.assign(op,{status:'failed',charged:0,browserMs:browserMs??null,failure:reason(error?.category??(error?.name==='TimeoutError'?'PROVIDER_TIMEOUT':error?.code)),error:reason(error?.code??'ENGINE_UNAVAILABLE'),finishedAt:Date.now()});
    await this.storage.put('operation:'+id,op);
    await this.finishCredits(op);
  }
  async readOutput(id){const op=await this.storage.get('operation:'+id);let text='';for(let i=0;i<(op?.chunks??0);i++)text+=await this.storage.get(`output:${id}:${i}`);return text?JSON.parse(text):null;}
  async history(cursor){
    if(cursor&&!/^\d{13}:([a-f0-9-]{36}|[a-f0-9]{64})$/.test(cursor))reject('INVALID_INPUT','Invalid jobs cursor.');
    const rows=await this.storage.list({prefix:'history:',reverse:true,limit:51,...(cursor?{end:'history:'+cursor}:{})});
    const entries=[...rows],items=[];for(const [,id]of entries.slice(0,50)){const op=await this.storage.get('operation:'+id);if(op){const {fingerprint,customerId,chunks,...item}=op;items.push({...item,download:op.expiresAt>Date.now()&&op.status==='completed'?'/api/jobs/'+op.id:null});}}
    return {items,next:entries.length>50?entries[49][0].slice(8):null};
  }
  async result(id){if(!/^[a-f0-9-]{36}$|^[a-f0-9]{64}$/.test(id))reject('NOT_FOUND','Unknown job.',404);const op=await this.storage.get('operation:'+id);if(!op||op.expiresAt<=Date.now())reject('NOT_FOUND','Unknown or expired result.',404);if(op.operation==='crawl')return this.getCrawl(id);if(op.status!=='completed')reject('RESULT_PENDING','Result is not available.',409);return {job:op.id,operation:op.operation,url:op.url,credits:op.charged,result:await this.readOutput(id)};}
  async provider(action, method = 'POST', body, query = '', usage) {
    try{
      const data=await this.requestProvider(action,method,body,query,usage);
      this.outages=0;
      return data;
    }catch(error){
      if(error.status===429||error.status>=500||!error.status){
        this.outages=(this.outages??0)+1;
        if(this.outages>=3){
          this.openUntil=Date.now()+60000;
          console.warn('AIHACKR_BROWSER_DEGRADED',error.status??503);
        }
      }
      throw error;
    }
  }
  async requestProvider(action, method, body, query, usage) {
    let response;
    const isCrawl = action === 'crawl' || action.startsWith('crawl/');
    if (!isCrawl && this.env.BROWSER?.quickAction && !query) {
      response = await this.env.BROWSER.quickAction(action, body);
    } else {
      if (!this.env.CLOUDFLARE_BROWSER_TOKEN) reject('CAPABILITY_UNAVAILABLE', 'Managed crawl requires the operator Browser Run credential.', 503);
      response = await this.fetcher(`${origin}/accounts/${this.env.CLOUDFLARE_ACCOUNT_ID}/browser-run/${action}${query}`, {
        method, headers: { Authorization: `Bearer ${this.env.CLOUDFLARE_BROWSER_TOKEN}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(55000), redirect: 'manual',
      });
    }
    const reported=response.headers?.get('X-Browser-Ms-Used');
    if(usage&&reported!=null&&reported.trim()!==''&&Number.isFinite(Number(reported))&&Number(reported)>=0)usage.ms=Number(reported);
    if (response.status >= 300 && response.status < 400) reject('ENGINE_UNAVAILABLE','Browser Run redirected an authenticated request; the redirect was refused.',503);
    const text = await boundedText(response, 2 * 1024 * 1024);
    let data; try { data = JSON.parse(text); } catch { reject('ENGINE_UNAVAILABLE', 'Browser Run returned an invalid response.', 503); }
    if (!response.ok || data.success === false) {
      const status = response.status === 429 ? 429 : response.status === 400 || response.status === 422 ? 400 : 503;
      throw Object.assign(new ServiceError(status === 429 ? 'RATE_LIMITED' : 'ENGINE_UNAVAILABLE', status === 429 ? 'Cloudflare browser quota reached. Retry later.' : 'Cloudflare could not complete this operation. Check the target, workspace configuration and provider limits.', status),{category:status===429?'PROVIDER_LIMIT':status===400?'PROVIDER_INPUT':'PROVIDER_FAILED'});
    }
    return data;
  }
  async checkRobots(url) {
    const cached = this.robots.get(url.origin);
    let text;
    if (cached && cached.until > Date.now()) text = cached.text;
    else {
      let target = new URL('/robots.txt', url); let response;
      for (let i = 0; i < 4; i++) {
        await this.validateUrl(target.href);
        if(channelContext.getStore()?.transient)requireMuseTarget(target.href);
        response = await this.fetcher(target, { redirect: 'manual', headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(8000) });
        if (![301,302,303,307,308].includes(response.status)) break;
        const location = response.headers.get('location'); await response.body?.cancel();
        if (!location || i === 3) reject('ROBOTS_UNAVAILABLE', 'Unable to verify target robots rules.', 503);
        target = new URL(location, target);
      }
      if ([401,403].includes(response.status)) reject('ROBOTS_DISALLOWED', 'The target denies crawler access.', 403);
      if (response.status >= 500 || response.status === 429) reject('ROBOTS_UNAVAILABLE', 'Target robots rules are temporarily unavailable.', 503);
      text = response.ok ? await boundedText(response, 65536) : '';
      if (this.robots.size > 100) this.robots.clear();
      this.robots.set(url.origin, { text, until: Date.now() + 60000 });
    }
    const rules = robotsParser(new URL('/robots.txt', url).href, text);
    if (rules.isAllowed(url.href, userAgent) === false) reject('ROBOTS_DISALLOWED', 'The target robots rules disallow this page.', 403);
    const delay = rules.getCrawlDelay(userAgent);
    // Do not ignore an origin's requested delay or keep requests asleep indefinitely.
    if (delay > 0) reject('CRAWL_DELAY_REQUIRED', 'Use the managed crawl endpoint for sites that declare a crawl delay.', 403);
  }
  async page(action, body, {operation:operationName}={}) {
    onlyKeys(body, ['url','prompt','response_format','elements','visibleLinksOnly','gotoOptions','waitForSelector','browser']);
    if (!['markdown','content','links','json','scrape'].includes(action)) reject('CAPABILITY_UNAVAILABLE', 'This page operation is not exposed.', 404);
    if (body.browser) reject('UNSUPPORTED_OPTION', 'This workspace uses the default Chrome engine.');
    const context=channelContext.getStore();
    const transient=context?.transient===true;
    if(transient&&!await context.verifyAccess?.())reject('AUTH_REQUIRED','Reconnect the application before retrieving a page.',401);
    const url = await this.validateUrl(body.url);
    if(transient)requireMuseTarget(url.href);
    await this.checkRobots(url);
    if (action === 'json') {
      if (typeof body.prompt !== 'string' && !body.response_format) reject('INVALID_INPUT', 'Supply an extraction prompt or JSON schema.');
      if ((body.prompt?.length ?? 0) > 4000 || JSON.stringify(body.response_format ?? {}).length > 12000) reject('LIMIT_EXCEEDED', 'Extraction prompt or schema exceeds the workspace limit.');
      const walk = (value, depth=0) => { if (depth > 12) reject('INVALID_INPUT', 'The extraction schema is too deeply nested.'); if (value && typeof value === 'object') for (const [key,item] of Object.entries(value)) { if (key === '$ref' || key === 'custom_ai') reject('UNSUPPORTED_OPTION', 'External schema references and custom AI providers are not accepted.'); walk(item,depth+1); } };
      walk(body.response_format);
    }
    if (body.elements && (!Array.isArray(body.elements) || body.elements.length < 1 || body.elements.length > 10 || body.elements.some(item => typeof item.selector !== 'string' || item.selector.length > 250))) reject('INVALID_INPUT', 'Supply 1–10 bounded CSS selectors.');
    const options = { timeout: 30000, waitUntil: 'networkidle2' };
    if (body.gotoOptions) { onlyKeys(body.gotoOptions, ['waitUntil','timeout']); if (!['load','domcontentloaded','networkidle0','networkidle2'].includes(body.gotoOptions.waitUntil ?? 'networkidle2')) reject('INVALID_INPUT','Unsupported page wait condition.'); options.waitUntil = body.gotoOptions.waitUntil ?? 'networkidle2'; options.timeout = integer(body.gotoOptions.timeout,30000,45000,'Page timeout',1000); }
    const payload = { ...body, url: url.href, gotoOptions: options, rejectResourceTypes: ['image','media','font'], userAgent };
    if(transient)payload.rejectRequestPattern=[museBlockedRequest];
    delete payload.browser;
    if (body.waitForSelector !== undefined) {
      const selector = body.waitForSelector;
      if (typeof selector !== 'string' || !selector.trim() || selector.length > 200) {
        reject('INVALID_INPUT','Use a nonempty CSS selector of at most 200 characters.');
      }
      // The public API accepts a string. Both Browser Run transports expect an object.
      payload.waitForSelector = { selector };
    }
    const units=action==='json'?5:1,operation=operationName??(action==='json'?'extract':action==='links'?'map':'scrape');
    const started=await this.begin(operation,payload,units);if(started.cached)return started.cached;
    let result;
    const usage={};
    try{result = await this.provider(action, 'POST', payload,transient?'?cacheTTL=0':'',usage);
    const final = result.meta?.finalUrl ?? url.href;
    await this.validateUrl(final);
    if(transient){
      requireMuseTarget(final);
      for(const redirect of result.meta?.redirectChain??[])requireMuseTarget(redirect.url);
    }
    if (result.meta?.status >= 400) throw Object.assign(new ServiceError('TARGET_ERROR', `Target returned HTTP ${result.meta.status}.`, 422),{category:targetReason(Number(result.meta.status))});
    if(result.result==null||result.result==='')reject('EMPTY_RESULT','The page returned no usable result.',422);
    if(transient&&!await context.verifyAccess?.())reject('AUTH_REQUIRED','The application connection was disconnected before the result was returned.',401);
    }catch(error){await this.failOperation(started.id,error,usage.ms);throw error;}
    return this.completeOperation(started.id,result,units,usage.ms);
  }
  async createCrawl(body) {
    if(channelContext.getStore()?.transient)reject('TARGET_RESTRICTED','Muse supports single-page retrieval only.',403);
    if (this.creatingCrawl) reject('RATE_LIMITED','Another crawl submission is in progress. Retry after it returns.',429);
    this.creatingCrawl = true;
    try { return await this.submitCrawl(body); }
    finally { this.creatingCrawl = false; }
  }
  async submitCrawl(body) {
    onlyKeys(body,['url','limit','depth','render','formats','source','maxAge','modifiedSince','options','browser']);
    const url = await this.validateUrl(body.url);
    if (!this.env.CLOUDFLARE_BROWSER_TOKEN) reject('CAPABILITY_UNAVAILABLE', 'Managed crawl requires the operator Browser Run credential.', 503);
    const limit = integer(body.limit,20,100,'Page limit'); const depth = integer(body.depth,2,5,'Crawl depth',0);
    if (body.render != null && typeof body.render !== 'boolean') reject('INVALID_INPUT','render must be true or false.');
    if (body.browser) reject('UNSUPPORTED_OPTION','This workspace uses the default Chrome engine.');
    const formats = body.formats ?? ['markdown'];
    if (!Array.isArray(formats) || !formats.length || formats.length > 2 || formats.some(format => !['markdown','html'].includes(format))) reject('UNSUPPORTED_OPTION','Crawls support markdown and html formats.');
    if (body.source && !['all','links','sitemaps'].includes(body.source)) reject('INVALID_INPUT','Invalid page discovery source.');
    const options = body.options ?? {};
    if (!options || typeof options !== 'object' || Array.isArray(options)) reject('INVALID_INPUT','Invalid crawl options.');
    onlyKeys(options,['includePatterns','excludePatterns']);
    for (const patterns of Object.values(options)) if (!Array.isArray(patterns) || patterns.length > 20 || patterns.some(pattern => typeof pattern !== 'string' || pattern.length > 200)) reject('INVALID_INPUT','Use at most 20 bounded URL patterns.');
    const payload = { url:url.href,limit,depth,render:body.render ?? true,formats,source:body.source ?? 'all',maxAge:integer(body.maxAge,0,604800,'Cache age',0),options:{...options,includeExternalLinks:false,includeSubdomains:false},crawlPurposes:['search','ai-input'],contentUse:'reference' };
    if (body.modifiedSince != null) payload.modifiedSince = integer(body.modifiedSince,0,Math.floor(Date.now()/1000),'Modified timestamp',0);
    if (payload.render) Object.assign(payload,{gotoOptions:{waitUntil:'networkidle2',timeout:30000},rejectResourceTypes:['image','media','font']});
    const replayId=operationContext.getStore();if(replayId&&await this.storage.get('operation:'+replayId))return (await this.begin('crawl',payload,limit)).cached;
    await this.indexJobs();const jobs = await this.storage.list({ prefix:'active-crawl:',limit:100 });
    // A second slot is free when there is only one existing job. Avoid blocking on a poll.
    let active = 0;
    if(jobs.size>=2)for (const [,jobId] of jobs) {const job=await this.storage.get('job:'+jobId);if(job&&job.expiresAt > Date.now()) {
      const update=await this.getCrawl(job.id);if(!terminal(update.providerStatus))active++;
    }}
    if (active >= 2) reject('RATE_LIMITED','At most two managed crawl jobs may run at once.',429);
    const started=await this.begin('crawl',payload,limit);if(started.cached)return started.cached;
    let response;
    try{response = await this.provider('crawl','POST',payload);
    if (typeof response.result !== 'string' || !/^[a-zA-Z0-9-]{10,80}$/.test(response.result)) reject('ENGINE_UNAVAILABLE','Cloudflare returned an invalid crawl identifier.',503);
    }catch(error){await this.failOperation(started.id,error);throw error;}
    const id=started.id; const job={id,customerId:this.env.CUSTOMER_ID??null,providerId:response.result,status:'running',limit,url:url.href,createdAt:Date.now(),expiresAt:Date.now()+7*86400000,recordCount:0,cached:false};
    await this.storage.transaction(async tx=>{
      const op=await tx.get('operation:'+id);
      if(op.status!=='running')reject('INTERRUPTED','Crawl admission expired.',409);
      op.status='scraping';
      await tx.put('operation:'+id,op);
      await tx.put('job:'+id,job);
      await tx.put('active-crawl:'+id,id);
      await tx.put('jobexpiry:'+String(job.expiresAt).padStart(13,'0')+':'+id,id);
      await wakeSoon(tx);
    });
    return {success:true,id,url:`/v2/crawl/${id}`,engine:engineName};
  }
  async getCrawl(id, offset=0) {
    if (!/^[a-zA-Z0-9-]{10,80}$/.test(id)) reject('NOT_FOUND','Unknown workspace crawl.',404);
    let job = await this.storage.get('job:'+id);
    if (!job || job.expiresAt <= Date.now()) reject('NOT_FOUND','Unknown or expired workspace crawl.',404);
    if (!job.cached) {
      await this.reserve(0);
      let cursor; let records=[]; let result;
      for (let page=0;page<10;page++) {
        const query='?limit=10'+(cursor?'&cursor='+encodeURIComponent(cursor):'');
        const r=await this.provider('crawl/'+job.providerId,'GET',undefined,query); result=r.result;
        if (!result || typeof result.status !== 'string') reject('ENGINE_UNAVAILABLE','Cloudflare returned an invalid crawl result.',503);
        records.push(...(result.records ?? [])); cursor=result.cursor;
        if (!terminal(result.status) || !cursor) break;
      }
      job.status=result.status; job.total=result.total; job.finished=result.finished; job.browserSecondsUsed=result.browserSecondsUsed;
      if (terminal(result.status) && !cursor) {
        if (records.length > job.limit) reject('ENGINE_UNAVAILABLE','Crawl exceeded its configured result bound.',503);
        records=records.map(record=>this.compactRecord(record));
        for (let i=0;i<records.length;i++) await this.storeRecord(id,i,records[i]);
        job.recordCount=records.length; job.cached=true;job.charged=records.filter(r=>this.successfulRecord(r)).length;
        job.retainedAt=Date.now(); job.expiresAt=job.retainedAt+7*86400000;
      }
      job=await this.storage.transaction(async tx=>{const current=await tx.get('job:'+id);if(current?.cached)return current;await tx.put('job:'+id,job);return job;});
      if (!job.cached) return this.crawlEnvelope(job,records.map(record=>this.compactRecord(record)),null);
    }
    const op=await this.storage.get('operation:'+id);
    if(op){Object.assign(op,{status:'completed',charged:job.charged??0,browserMs:Number.isFinite(job.browserSecondsUsed)?job.browserSecondsUsed*1000:null,expiresAt:job.expiresAt,finishedAt:job.retainedAt,providerStatus:job.status,failure:job.charged?null:job.status.startsWith('cancel')?'CRAWL_CANCELLED':'NO_CRAWL_PAGES'});await this.storage.put('operation:'+id,op);await this.finishCredits(op);}
    await this.storage.transaction(async tx=>{
      await tx.delete('retries:'+id);
      await tx.delete('active-crawl:'+id);
      await tx.put('jobexpiry:'+String(job.expiresAt).padStart(13,'0')+':'+id,id);
      await sleepIfIdle(tx);
    });
    const records=[]; for(let i=offset;i<Math.min(offset+10,job.recordCount);i++) records.push(await this.readRecord(id,i));
    return this.crawlEnvelope(job,records,offset+10<job.recordCount?offset+10:null);
  }
  async storeRecord(id,index,record){const key=`record:${id}:${index}`,encoded=JSON.stringify(record),chunks=Math.ceil(encoded.length/16000);for(let i=0;i<chunks;i++)await this.storage.put(`${key}:chunk:${i}`,encoded.slice(i*16000,(i+1)*16000));await this.storage.put(key,{__aihackrChunks:chunks});}
  async readRecord(id,index){const key=`record:${id}:${index}`,item=await this.storage.get(key);if(!item?.__aihackrChunks)return item;let encoded='';for(let i=0;i<item.__aihackrChunks;i++)encoded+=await this.storage.get(`${key}:chunk:${i}`);return JSON.parse(encoded);}
  async deleteRecord(id,index){const key=`record:${id}:${index}`,item=await this.storage.get(key);for(let i=0;i<(item?.__aihackrChunks??0);i++)await this.storage.delete(`${key}:chunk:${i}`);await this.storage.delete(key);}
  compactRecord(record) {
    const output={url:record.url,status:record.status,outcome:record.outcome,metadata:record.metadata};
    for(const key of ['markdown','html']) if(typeof record[key]==='string') {output[key]=record[key].slice(0,60000); if(record[key].length>60000) output.truncated=true;}
    if(output.truncated) output.warnings=['Page content limited to 60000 characters per format.'];
    return output;
  }
  successfulRecord(record){const http=record.metadata?.status??record.metadata?.statusCode;if(http>=400||!record.markdown&&!record.html)return false;return ['completed','success','succeeded'].includes(record.status??record.outcome)||!(record.status||record.outcome);}
  crawlEnvelope(job,records,next) {
    const status = job.status==='completed'?'completed':['cancelled','cancelled_by_user'].includes(job.status)?'cancelled':terminal(job.status)?'failed':'scraping';
    return {success:true,id:job.id,status,providerStatus:job.status,total:job.total??0,completed:job.finished??0,data:records,records, next:next==null?null:`/v2/crawl/${job.id}?cursor=${next}`,expiresAt:new Date(job.expiresAt).toISOString(),usage:{browserSecondsUsed:job.browserSecondsUsed??null},engine:engineName};
  }
  async cancelCrawl(id) {
    const job=await this.storage.get('job:'+id); if(!job || job.expiresAt<=Date.now()) reject('NOT_FOUND','Unknown workspace crawl.',404);
    if(!terminal(job.status)) await this.provider('crawl/'+job.providerId,'DELETE');
    job.cancelRequested=true;await this.storage.put('job:'+id,job);
    if(!job.cached)await this.storage.transaction(wakeSoon);
    // Keep the hold until the provider reports terminal records, including partial results.
    await this.getCrawl(id);
    return {success:true,id,status:job.status==='completed'?'completed':'cancelled',engine:engineName};
  }
  async cleanup() {
    try {
      await this.indexJobs();
      const fallback=Date.now()+120000;
      // Only arm recovery when there is durable work to process now. An idle
      // invocation must never create another short-interval wakeup.
      const due=await this.storage.transaction(async tx=>{
        const expiry=await nextExpiry(tx);
        if(!await hasPendingWork(tx)&&expiry>Date.now()){
          await scheduleAlarm(tx,expiry);
          return false;
        }
        if((await tx.getAlarm()??Infinity)>fallback)await tx.setAlarm(fallback);
        return true;
      });
      if(!due)return;
      const now=Date.now();
      let retry=false;
      const disconnected=e=>e?.disconnected===true||/instance is no longer active|connection closed/i.test(e?.message??'');
      const jobs=await this.storage.list({prefix:'active-crawl:',limit:100});
      for(const [key,id] of jobs){
        const job=await this.storage.get('job:'+id);
        if(!job){await this.storage.delete(key);continue;}
        if(job.expiresAt<=now)continue;
        try{
          await this.getCrawl(id);
          await this.storage.delete('retries:'+id);
        }catch(e){
          if(disconnected(e))throw e;
          const retries=Math.min(5,1+(await this.storage.get('retries:'+id)??0));
          await this.storage.put('retries:'+id,retries);
          problem('alarm','crawl_retry',{operation:'crawl',retries});
        }
      }
      for(const [key,id] of await this.storage.list({prefix:'pending:',limit:100})){
        const op=await this.storage.get('operation:'+id);
        if(!op){await this.storage.delete(key);continue;}
        try{
          if(op.status==='running'&&op.createdAt<=now-120000){
            if(await this.storage.get('job:'+id))continue;
            await this.failOperation(id,{code:'INTERRUPTED'});
          }else if(['completed','failed'].includes(op.status)){
            await this.finishCredits(op);
          }else if(op.status==='scraping'&&!await this.storage.get('job:'+id)){
            await this.failOperation(id,{code:'INTERRUPTED'});
          }
        }catch(e){
          if(disconnected(e))throw e;
          problem('alarm','reconcile');retry=true;
        }
      }
      for(const [key,id] of await this.storage.list({prefix:'expiry:',limit:100})){
        if(Number(key.split(':')[1])>now)break;
        const op=await this.storage.get('operation:'+id);
        if(op?.chunks&&op.expiresAt<=now){
          for(let i=0;i<op.chunks;i++)await this.storage.delete(`output:${id}:${i}`);
          delete op.chunks;await this.storage.put('operation:'+id,op);
        }
        await this.storage.delete(key);
      }
      for(const [key,id] of await this.storage.list({prefix:'jobexpiry:',limit:100})){
        if(Number(key.split(':')[1])>now)break;
        const job=await this.storage.get('job:'+id);
        if(job?.expiresAt<=now){
          if(!job.cached)await this.failOperation(id,{code:'RESULT_EXPIRED'});
          for(let i=0;i<job.recordCount;i++)await this.deleteRecord(id,i);
          await this.storage.delete('job:'+id);
          await this.storage.delete('active-crawl:'+id);
          await this.storage.delete('retries:'+id);
        }
        await this.storage.delete(key);
      }
      // Never move another request's earlier wakeup. Idle objects sleep until
      // the next actual expiry instead of executing cleanup every hour.
      await this.storage.transaction(async tx=>{
        const active=await tx.list({prefix:'active-crawl:',limit:100});
        const pending=await tx.list({prefix:'pending:',limit:100});
        let next=Math.max(Date.now()+1000,await nextExpiry(tx));
        if(active.size||pending.size){
          const earlier=await tx.getAlarm();
          if(earlier>Date.now()&&earlier!==fallback)next=Math.min(next,earlier);
          if(retry)next=Math.min(next,Date.now()+30000);
        }
        for(const [,id] of active){
          const retries=await tx.get('retries:'+id)??0;
          next=Math.min(next,Date.now()+15000*2**retries);
        }
        if(pending.size>=100||[...pending.values()].some(id=>!active.has('active-crawl:'+id))){
          next=Math.min(next,Date.now()+(retry?30000:15000));
        }
        await scheduleAlarm(tx,next);
      });
    }catch(error){
      problem('alarm',error?.disconnected||/instance is no longer active|connection closed/i.test(error?.message??'')?'disconnected':'storage');
      throw error;
    }
  }
}
