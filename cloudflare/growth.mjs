import {safeGroup,addToolCounts} from './mcp-metrics.mjs';
import {reason} from './diagnostics.mjs';
import {boundedJson,json,onlyKeys,reject} from './policy.mjs';
import {authorized} from './gateway.mjs';
import {directoryCall,digest} from './accounts.mjs';
import {pages} from '../content/manifest.mjs';
import {emailIdentity} from './activation.mjs';

const DAY=86400000, date=t=>new Date(t).toISOString().slice(0,10);
const sources=['google','search','github','directory','other','direct','internal'];
const events=['visit','demo_start','demo_success','signup_intent','copy_example','tool_success','workflow','upgrade'];
const paths=new Set(['/',...pages.map(p=>p.path)]);

// Only coarse categories, never arbitrary paths, identities or payloads.
export async function publicSignal(request,env){
  if(request.headers.get('origin')!==new URL(request.url).origin)reject('FORBIDDEN','Same-origin events only.',403);
  const event=await boundedJson(request,400);
  onlyKeys(event,['path','source','event']);
  if(!paths.has(event.path)||!sources.includes(event.source)||!events.includes(event.event))reject('INVALID_INPUT','Unknown signal');
  const ip=await digest(date(Date.now())+'|'+(request.headers.get('CF-Connecting-IP')??'local'));
  await directoryCall(env,'signal',event,ip);
  return json({ok:true});
}
export async function countSignal(accounts,{path,source,event},ip){
  const day=date(accounts.now());
  await accounts.storage.transaction(async tx=>{
    await accounts.throttle(tx,'rate:signal:total',300,60000);
    await accounts.throttle(tx,'rate:signal:'+ip,30,60000);
    // Daily shards bound both value size and cardinality.
    const key='traffic:'+day+':'+event;
    const counts=await tx.get(key)??{expiresAt:accounts.now()+62*DAY,values:{}};
    const k=path+'|'+source;
    counts.values[k]=(counts.values[k]??0)+1;
    await tx.put(key,counts);
  });
}
export async function note(tx,id,event,at,extra={}){
  const key='metrics:'+id, m=await tx.get(key)??{days:{},milestones:{}};
  m.milestones[event]??=at;
  m.last??={};
  m.last[event]=at;
  for(const k of Object.keys(m.days))if(k<date(at-62*DAY))delete m.days[k];
  if(['paid','canceled','upgrade','grant','revocation'].includes(event)){
    const d=m.days[date(at)]??={};
    d[event]=(d[event]??0)+1;
    if(extra.units!=null)d[event+'Units']=(d[event+'Units']??0)+extra.units;
  }
  if(event==='settlement'){
    const {channel,operation,units}=extra;
    const day=date(at), d=m.days[day]??={};
    const add=(key,n=1)=>d[key]=(d[key]??0)+n;
    if(!units){
      const source=['mcp','rest','playground'].includes(channel)?channel:'unknown';
      const kind=['scrape','crawl','map','extract'].includes(operation)?operation:'unknown';
      add('failure_'+source+'_'+kind+'_'+reason(extra.failure)+'_count');
      if(!m.milestones.success)m.milestones.failedBeforeSuccess??=at;
    }
    add('attempts');
    add(operation+'Attempts');
    if(Number.isFinite(extra.browserMs)&&extra.browserMs>=0){
      add(operation+'Measured');add(operation+'Ms',extra.browserMs);
      if(['free','starter','builder','scale'].includes(extra.tier))add(extra.tier+'Ms',extra.browserMs);
      if(!units)add('failedMs',extra.browserMs);
    }
    if(units>0){
      if(channel==='mcp')add('mcp_jobs_'+safeGroup(extra.client)+'_count');
      add('success');add(operation);add(channel??'unknown');add('units',units);
      m.milestones.success??=at;m.last.success=at;
      m.milestones[channel??'unknown']??=at;
      m.successes=(m.successes??0)+1;
      const age=Math.floor((at-m.milestones.success)/DAY);
      if(age===7||age===30)m['day'+age]=true;
    }
  }
  await tx.put(key,m);
}

export const messages={
  welcome:'Welcome to AIHackr. Try a public page in the playground and copy a request from /docs/quickstart.',
  help:'Need a first result? Use https://example.com with Markdown in the playground. See /docs/scrape.',
  first:'Your first result is ready. Connect it to your application with /integrations.',
  key:'Store your key in a secret manager. Try an example from /docs/sdks.',
  mcp:'Try get_url_markdown on a single public page. See /docs/mcp for permissions.',
  half:'Half your monthly free credits have been used. See /dashboard#usage for the breakdown.',
  near:'You have used at least 80% of your free allowance. See remaining paid credits and plans at /dashboard#billing.',
  empty:'No credits are available. Free credits renew on the first of the month UTC. Review /dashboard#billing.',
  inactive:'Ready to resume? The examples in /docs/quickstart use one page at a time.',
  canceled:'Thanks for trying a subscription. Optional feedback is welcome at hello@aitracker.com.'
};
// Preview-only selection. No addresses, no delivery and no coupling to sign-in mail.
export function lifecycle(m,balance,createdAt,now){
  if(!m?.consent||now-(m.lastSent??0)<7*DAY)return null;
  const first=m.milestones,last=m.last??{},since=Math.max(m.consent,m.lastSent??0);
  const recent=key=>last[key]>=since && now-last[key]<7*DAY;
  const ratio=balance.freeUsed/1200;
  const choices=[
    ['canceled',recent('canceled')],['empty',!balance.available&&!balance.held&&!balance.billing.hold],
    ['near',ratio>=.8],['half',ratio>=.5],['mcp',recent('mcpConnected')],['key',recent('key')],
    ['first',first.success>=since],['help',!first.success&&now-createdAt>=DAY],
    ['inactive',now-last.success>14*DAY],['welcome',now-createdAt<DAY]
  ];
  const kind=choices.find(([k,ok])=>ok&&(!m.sent?.[k]||m.sent[k]<now-30*DAY))?.[0];
  return kind?{kind,text:messages[kind],unsubscribe:'/dashboard#overview'}:null;
}
export async function preference(storage,id,enabled,at=Date.now()){
  if(typeof enabled!=='boolean')reject('INVALID_INPUT','Choose an email preference.');
  return storage.transaction(async tx=>{
    const key='metrics:'+id, m=await tx.get(key)??{days:{},milestones:{}};
    m.consent=enabled?(m.consent||at):null;m.preferenceUpdated=at;
    await tx.put(key,m);return {enabled};
  });
}
export async function growthReport(request,env){
  await authorized(request,env);
  const input=await boundedJson(request,8192);
  onlyKeys(input,['after','excludeEmails','asOf']);
  const {after,excludeEmails=[],asOf=Date.now()}=input;
  if((after!==undefined&&!/^user:[a-f0-9-]{36}$/.test(after))||!Number.isSafeInteger(asOf)||asOf<=0||asOf>Date.now()||
    !Array.isArray(excludeEmails)||excludeEmails.length>50||excludeEmails.some(v=>typeof v!=='string'||!v.includes('@')))reject('INVALID_INPUT','Invalid filters.');
  return json(await directoryCall(env,'growth',{after,excludeEmails,asOf}));
}
export async function aggregate(accounts,{after,excludeEmails,asOf}){
  const storage=accounts.storage, reviewer=await storage.get('reviewer:user-id');
  const users=await storage.list({prefix:'user:',...(after?{startAfter:after}:{}),limit:50});
  const totals={}, latency=[],excluded=new Set(excludeEmails.map(emailIdentity));
  const add=(k,n=1)=>totals[k]=(totals[k]??0)+n;
  for(const [key,user] of users){
    if(!user?.email||user.id===reviewer||user.email.endsWith('@aihackr.com')||excluded.has(emailIdentity(user.email))||user.createdAt>asOf)continue;
    add('accounts');
    const id=key.slice(5),m=await storage.get('metrics:'+id),state=await storage.get('credits:'+id),b=state?.billing;
    const held=(state?.grants??[]).reduce((sum,grant)=>sum+(grant.held??0),0);
    add('heldCredits',held);
    if(held)add('accountsWithHolds');
    if(user.createdAt>asOf-30*DAY)add('newAccounts');
    if(b?.status==='active'&&!b.hold){add('subscribers');add('mrrCents',b.monthlyAmount??0);add(b.plan+'Active');}
    addToolCounts(await storage.get('mcp-counts:'+id),asOf,add);
    if(!m)continue;
    const first=m.milestones;
    if(first.success&&first.success>=asOf-30*DAY)add('newSuccess');
    if(first.registered){
      if(first.success&&first.success-first.registered<=30*60000)add('withinHalfHour');
      add('observedRegistrations');
      if(first.failedBeforeSuccess){
        add('failedBeforeSuccess');
        if(first.success)add('recoveredAfterFailure');
      }
      if(first.success){latency.push(first.success-first.registered);add('activated');if(first.success-first.registered<=60000)add('withinMinute');}
      if(first.paid)add('paidCohort');
    }
    if(m.consent){
      add('optedIn');
      const free=state?.grants.find(g=>g.id==='free:'+date(asOf).slice(0,7));
      const valid=(state?.grants??[]).filter(g=>!g.revoked&&(!g.expiresAt||g.expiresAt>asOf)&&(!g.startsAt||g.startsAt<=asOf));
      const preview=lifecycle(m,{freeUsed:free?.spent??0,available:free?valid.reduce((n,g)=>n+g.total-g.spent-g.held,0):1200,held:valid.some(g=>g.held),billing:b??{}},user.createdAt,asOf);
      if(preview)add('preview_'+preview.kind);
    }
    for(const k of ['key','rest','mcp','mcpConnected','paid','canceled','upgrade'])if(first[k])add(k);
    if(m.successes>1)add('repeat');
    for(const day of [7,30])if(asOf-first.success>=(day+1)*DAY){add('eligible'+day);if(m['day'+day])add('retained'+day);}
    let active=0,weekly=false,mcp=false,rest=0;
    for(const [d,values] of Object.entries(m.days)){
      if(d<date(asOf-29*DAY)||d>date(asOf))continue;
      for(const [k,v] of Object.entries(values))add(k+'30',v);
      active+=values.success??0;rest+=values.rest??0;
      if(values.success&&d>=date(asOf-6*DAY))weekly=true;
      if(values.mcp)mcp=true;
    }
    if(active)add('mau');if(weekly)add('wau');if(mcp)add('mcpActive');if(rest>1)add('repeatRest');
  }
  const data={asOf,totals,latency,next:users.size===50?[...users.keys()].at(-1):null};
  if(!after){
    const current=await storage.get('global:budget');
    data.capacity={limit:accounts.globalLimit,...(current?.day===date(asOf)?current:{day:date(asOf),pages:0})};
    data.traffic=Object.fromEntries([...(await storage.list({prefix:'traffic:',reverse:true,limit:256}))].filter(([k])=>k.slice(8,18)>=date(asOf-29*DAY)).map(([k,v])=>[k,v.values]));
  }
  return data;
}
