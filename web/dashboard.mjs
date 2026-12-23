import {experiments} from './growth.mjs';
import {account,call,refreshAccount,openSignIn} from './account.mjs';
const $=id=>document.getElementById(id),n=value=>Number(value??0).toLocaleString(),date=value=>value?new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'—';
let jobsCursor=null,usageCursor=null,busy=false;
function node(tag,text,className){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(className)el.className=className;return el;}
function message(error){$('dashboard-error').textContent=error.message??error;$('dashboard-error').hidden=false;}
function route(){const view=['overview','jobs','usage','billing','plugin'].includes(location.hash.slice(1))?location.hash.slice(1):'overview';for(const section of document.querySelectorAll('[data-view]'))section.hidden=section.dataset.view!==view;for(const link of document.querySelectorAll('.dashboard-sidebar a[data-nav]'))link.setAttribute('aria-current',link.dataset.nav===view?'page':'false');}
window.addEventListener('hashchange',route);route();
$('dashboard-sign-in').onclick=()=>openSignIn('signin');
async function action(button,fn){button.disabled=true;$('dashboard-error').hidden=true;try{await fn();}catch(error){message(error);}finally{button.disabled=false;}}
function renderSession(){const s=account.session;$('dashboard-locked').hidden=Boolean(s);$('dashboard-shell').hidden=!s;if(!s)return;
  const u=s.usage,hasSubscription=Boolean(u.billing?.subscription&&!['canceled','incomplete_expired'].includes(u.billing.status)),plan=hasSubscription?u.billing.plan:u.available==null?'Operator':'Free';$('credits-available').textContent=u.available==null?'Operator':n(u.available);$('credits-held').textContent=n(u.held);$('credits-used').textContent=n(u.used);$('plan-label').textContent=plan;$('billing-plan').textContent=plan+' plan';
  $('account-guidance').hidden=u.available==null||location.hash!==''&&location.hash!=='#overview';
  $('opt-tips').checked=Boolean(u.tipsEnabled);
  const cancelAt=hasSubscription&&(u.billing.cancelAt||(u.billing.cancelAtPeriodEnd&&u.billing.periodEnd));
  const renewal=cancelAt?'Cancellation scheduled for '+date(cancelAt)+'.':hasSubscription?'Check renewal details in Billing.':'';
  $('grant-summary').textContent=n(u.freeAvailable)+' free credits and '+n(u.paidAvailable)+' paid credits available.'+(renewal?' '+renewal:'');
  let reason='';
  if(u.available===0&&!u.billing?.hold)reason=u.held?'Some credits are reserved for work in progress.':'Your allowance is used up. Wait for renewal or add capacity.';
  else if(u.freeUsed>=1200*experiments.remindAt)reason='You have used '+n(u.freeUsed)+' of 1,200 free credits.';
  else if(!hasSubscription&&u.successfulOperations>=5)reason='Running regular jobs? Estimate how many credits your next month needs.';
  $('growth-note').hidden=!reason||hasSubscription;
  $('plan-guidance').textContent=experiments.contextual?reason:'Monthly plans add credits to your free allowance.';
  const freeReset=u.freeRenewsAt?new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',timeZone:'UTC'}).format(u.freeRenewsAt):null;
  $('credit-cycle').textContent=hasSubscription&&u.billing?.periodEnd?`Paid period ends ${date(u.billing.periodEnd)} · Free credits reset ${freeReset} (UTC)`:freeReset?`Free credits reset ${freeReset} (UTC)`:'Account credits';
  $('billing-state').textContent=u.billing?.hold?'Billing needs review. New jobs are paused.':hasSubscription&&u.billing?.periodEnd?`${u.billing.status} · ${cancelAt?'Cancels':u.billing.cancelAt===null?'Renews':'Period ends'} ${date(cancelAt||u.billing.periodEnd)}`:'No active subscription. No payment method required.';
  if(hasSubscription&&u.billing.monthlyAmount!=null)$('billing-plan').textContent=`${plan} · $${u.billing.monthlyAmount/100}/month · ${n(u.billing.monthlyCredits)} paid credits`;
  $('billing-manage').hidden=!u.billing?.subscription;$('billing-review').hidden=!u.billing?.hold;
  $('billing-close-checkout').hidden=!s.billingReady||hasSubscription;
  $('billing-sandbox').hidden=!s.billingTestMode;
  $('billing-unavailable').hidden=s.billingReady;$('plan-grid').replaceChildren();
  for(const p of s.plans??[]){const card=node('article',null,'plan-card'+(p.recommended?' recommended':''));card.append(node('h3',p.name),node('p',p.description));const price=node('div','$'+p.amount/100,'plan-price');price.append(node('small',' / month'));card.append(price,node('strong',n(p.credits)+' credits / month'));const ul=node('ul');for(const text of ['Scrape, Crawl, Map & Extract','REST API and MCP tools','Private workspace & API keys','7-day result retention'])ul.append(node('li',text));card.append(ul);const current=hasSubscription&&u.billing.plan===p.id,button=node('button',current?'Current plan':hasSubscription?'Change plan →':'Choose '+p.name+' →','button '+(p.recommended?'primary':''));button.disabled=!s.billingReady||current;button.onclick=()=>action(button,async()=>{if(!hasSubscription&&!$('billing-terms').checked)throw new Error('Review and accept the Terms and Cancellation & Refund Policy before subscribing.');const result=await call('/api/billing/checkout',{plan:p.id,acceptedTermsVersion:$('billing-terms').checked?s.policyVersion:undefined});location.assign(result.url);});card.append(button);$('plan-grid').append(card);}
}
async function loadJobs(append=false){const data=await call('/api/jobs'+(append&&jobsCursor?'?cursor='+encodeURIComponent(jobsCursor):''));jobsCursor=data.next;if(!append)$('jobs-body').replaceChildren();for(const job of data.items){const row=node('tr');row.append(node('td',date(job.createdAt)),node('td',job.operation));const url=node('td',job.url,'url-cell');url.title=job.url;row.append(url,node('td',job.status),node('td',job.status==='running'||job.status==='scraping'?n(job.reserved)+' held':n(job.charged)));const cell=node('td');if(job.operation==='crawl'&&job.status==='scraping'){const link=node('a','Refresh','text-link');link.href='/v2/crawl/'+job.id;link.onclick=event=>{event.preventDefault();action(link,async()=>{await call(link.getAttribute('href'));await loadJobs();await refreshAccount(false);renderSession();});};cell.append(link);}if(job.download){const button=node('button','Download JSON ↓','text-link');button.onclick=()=>action(button,async()=>{const result=await call(job.download);if(job.operation==='crawl'){let next=result.next;for(let i=0;next&&i<10;i++){const page=await call(next);result.data.push(...page.data);next=page.next;}result.records=result.data;result.next=next;}const blob=new Blob([JSON.stringify(result,null,2)],{type:'application/json'}),a=node('a');a.href=URL.createObjectURL(blob);a.download='aihackr-'+job.operation+'-'+job.id+'.json';a.click();URL.revokeObjectURL(a.href);});cell.append(button);}row.append(cell);$('jobs-body').append(row);}
  $('jobs-empty').hidden=$('jobs-body').children.length>0;$('jobs-more').hidden=!jobsCursor;const recent=$('jobs-body').cloneNode(true);for(const row of [...recent.children].slice(5))row.remove();for(const row of recent.children){const link=node('a','View job →','text-link');link.href='#jobs';row.lastElementChild.replaceChildren(link);}$('recent-jobs').replaceChildren(...recent.children);$('recent-empty').hidden=$('recent-jobs').children.length>0;
}
async function loadUsage(append=false){if(account.session?.usage?.available==null)return;const data=await call('/api/usage'+(append&&usageCursor?'?cursor='+encodeURIComponent(usageCursor):''));usageCursor=data.next;if(!append)$('usage-body').replaceChildren();for(const entry of data.items){const row=node('tr');const description=entry.type==='reserve'?'Reserved':entry.type==='settle'?'Completed':entry.type==='grant'?'Added':'Billing review';row.append(node('td',date(entry.at)),node('td',description),node('td',entry.operation??entry.label??'—'),node('td',entry.type==='settle'?n(entry.units)+' used · '+n(entry.returned)+' returned':n(entry.units)));$('usage-body').append(row);}
  $('usage-empty').hidden=$('usage-body').children.length>0;$('usage-more').hidden=!usageCursor;
  if(!append){const days=data.days??[],max=Math.max(1,...days.map(d=>d.units));$('usage-chart').replaceChildren();for(const day of days){const col=node('div',null,'usage-day'),bar=node('i');bar.style.height=Math.max(1,day.units/max*100)+'%';col.title=day.day+': '+n(day.units)+' credits';col.append(bar);$('usage-chart').append(col);}$('chart-note').textContent='Last 14 UTC days · '+n(days.reduce((sum,d)=>sum+d.units,0))+' completed credits. Includes all REST, playground and MCP jobs.';}
}
async function refresh(){if(busy)return;busy=true;try{await refreshAccount(false);renderSession();if(account.session)await Promise.all([loadJobs(),loadUsage()]);}catch(error){message(error);}finally{busy=false;}}
window.addEventListener('aihackr-account',()=>{renderSession();if(account.session)refresh();});
$('jobs-more').onclick=()=>action($('jobs-more'),()=>loadJobs(true));$('usage-more').onclick=()=>action($('usage-more'),()=>loadUsage(true));$('dashboard-refresh').onclick=()=>action($('dashboard-refresh'),refresh);
$('billing-manage').onclick=()=>action($('billing-manage'),async()=>location.assign((await call('/api/billing/portal',{})).url));
$('billing-close-checkout').onclick=()=>action($('billing-close-checkout'),async()=>{await call('/api/billing/close-checkout',{});$('billing-notice').hidden=false;$('billing-notice').textContent='Unpaid checkout closed. You can choose a new plan.';});
$('billing-sync').onclick=()=>action($('billing-sync'),async()=>{await call('/api/billing/refresh',{});await refresh();$('billing-notice').textContent='Billing status checked against Stripe. Credits are added only for paid invoices.';$('billing-notice').hidden=false;});
if(new URLSearchParams(location.search).get('checkout')){$('billing-notice').hidden=false;$('billing-notice').textContent=new URLSearchParams(location.search).get('checkout')==='success'?'Checkout returned. Checking payment status; credits appear after Stripe confirms the paid invoice.':'Checkout was cancelled. Your plan has not changed.';location.hash='billing';}
await refresh();

if(new URLSearchParams(location.search).get('checkout')==='success'&&account.session){try{await call('/api/billing/refresh',{});await refresh();}catch(error){message(error);}}
setInterval(()=>{if(!document.hidden&&account.session?.usage?.held>0)refresh();},15000);

$('opt-tips').onchange=async e=>{
  const input=e.target;input.disabled=true;
  try{const result=await call('/api/preferences',{enabled:input.checked});
    account.session.usage.tipsEnabled=result.enabled;
    $('tip-status').textContent=result.enabled?'Preference saved. Uncheck to unsubscribe.':'Unsubscribed from optional emails.';
  }catch{input.checked=!input.checked;$('tip-status').textContent='Could not save. Please retry.';}
  finally{input.disabled=false;}
};
$('setup-language').onchange=e=>{
  const name=e.target.value;
  $('setup-link').href=name==='MCP'?'/docs/mcp':name==='n8n'?'/integrations/n8n':'/docs/reference#'+name.toLowerCase();
  $('setup-link').textContent='Open '+name+' setup →';
  $('recurring-cost').hidden=name!=='n8n';
};
