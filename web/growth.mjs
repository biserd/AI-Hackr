// No random cross-session identifiers. Switch a treatment per release.
export const experiments=Object.freeze({registrationFirst:false,apiFirst:false,remindAt:.8,contextual:true});
function source(){
  if(!document.referrer)return 'direct';
  const host=new URL(document.referrer).hostname;
  if(host===location.hostname)return 'internal';
  if(host==='github.com')return 'github';
  if(/(^|\.)google\.[a-z.]+$/.test(host))return 'google';
  if(/(^|\.)(bing|duckduckgo|yahoo)\.com$/.test(host))return 'search';
  if(/(^|\.)(mcpservers\.org|mcptry\.com|smithery\.ai|glama\.ai|modelcontextprotocol\.io)$/.test(host))return 'directory';
  return 'other';
}
export function signal(event){
  if(navigator.globalPrivacyControl||navigator.doNotTrack==='1'||location.pathname==='/dashboard')return;
  fetch('/api/signal',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({event,source:source(),path:location.pathname})}).catch(()=>{});
}
signal('visit');
document.addEventListener('click',e=>{
  if(e.target.closest('#get-started,#connect-top,a[href="/#signup"]'))signal('signup_intent');
  if(e.target.closest('.copy-code,#copy-example,#copy-result'))signal('copy_example');
  if(e.target.closest('[data-download]'))signal('workflow');
  if(e.target.closest('a[href="/dashboard#billing"]'))signal('upgrade');
});
const el=id=>document.getElementById(id);
const demo=el('demo');
if(demo){
  const sample=el('demo-url'),preview=el('demo-output'),message=el('demo-status');
  const snapshots={
    Markdown:'# Quickstart\n\nScrape your first public webpage with AIHackr. Sign in, create an API key and call the web scraping API with JavaScript, Python or cURL.',
    Links:'["https://aihackr.com/",\n "https://aihackr.com/docs",\n "https://aihackr.com/#workspace"]',
    Request:'curl https://aihackr.com/v2/scrape \\\n  -H "Authorization: Bearer $AIHACKR_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d \'{"url":"https://aihackr.com/docs/quickstart","formats":["markdown"]}\''
  };
  function show(tab){
    for(const b of demo.querySelectorAll('[data-snapshot]'))b.setAttribute('aria-pressed',String(tab===b.dataset.snapshot));
    preview.textContent=snapshots[tab];
    el('demo-copy').textContent='Copy';
  }
  const reveal=()=>{
    signal('demo_start');show('Markdown');
    message.textContent='Cached excerpt · 0 credits used';
    el('demo-next').hidden=false;signal('demo_success');
  };
  for(const b of demo.querySelectorAll('[data-snapshot]'))b.onclick=()=>show(b.dataset.snapshot);
  el('demo-copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(preview.textContent);el('demo-copy').textContent='Copied';signal('copy_example');}
    catch{message.textContent='Select the result to copy it.';}
  };
  el('demo-form').onsubmit=e=>{
    e.preventDefault();
    if(experiments.registrationFirst&&el('account-summary').hidden)return el('connect-top').click();
    if(/^(https:\/\/)?aihackr\.com\/docs\/quickstart\/?$/i.test(sample.value.trim()))return reveal();
    // Move custom URLs only into the existing authenticated form. Do not persist or auto-run.
    const input=el('target');input.value=sample.value.trim();input.focus();
    message.textContent='Review your URL in the live playground. Sign in to run it.';
  };
  el('try-demo').onclick=()=>{if(demo.hidden)return el('connect-top').click();el('demo-form').requestSubmit();if(!el('demo-next').hidden)preview.focus();};
  show(experiments.apiFirst?'Request':'Markdown');
  if(experiments.registrationFirst)demo.hidden=true;
  window.addEventListener('aihackr-account',()=>{if(experiments.registrationFirst)demo.hidden=el('account-summary').hidden;});
  window.addEventListener('aihackr-account',()=>{
    if(el('account-email').textContent&&experiments.apiFirst)el('manage-keys').focus();
  });
}
if(document.querySelector('[data-lab],[data-download]'))import('./lab.mjs');
