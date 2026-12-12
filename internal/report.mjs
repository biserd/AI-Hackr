// Server-side operator use only. Never ship this file or its output with Worker assets.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const stage='https://aihackr-browser-run-stage.biser-d.workers.dev';
export async function report(key,{production=false,excludeEmails=[]}={}){
  if(!key||key.length<32)throw Error('Operator credential required');
  const origin=production?'https://aihackr.com':stage;
  let asOf=Date.now()-5000,after;
  const totals={},latency=[],summary={origin,asOf,totals};
  for(let page=0;page<1000;page++){
    const response=await fetch(origin+'/api/internal/growth',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({excludeEmails,after,asOf})});
    if(!response.ok)throw Error('Operator report unavailable, HTTP '+response.status);
    const r=await response.json();
    if(r.asOf!==asOf||!r.totals)throw Error('Inconsistent snapshot');
    if(!after){summary.capacity=r.capacity;summary.traffic=r.traffic;}
    for(const [name,value]of Object.entries(r.totals))totals[name]=(totals[name]??0)+value;
    latency.push(...r.latency);
    if(!r.next){
      latency.sort((a,b)=>a-b);
      summary.medianActivationSeconds=latency.length?(latency[Math.floor(latency.length/2)]+latency[Math.floor((latency.length-1)/2)])/2000:null;
      return summary;
    }
    if(r.next===after)throw Error('Cursor did not advance');
    after=r.next;
  }
  throw Error('Incomplete report');
}
export async function render(data,file){
  const template=await readFile(new URL('dashboard.html',import.meta.url),'utf8');
  await writeFile(file,template.replace('/*PRIVATE*/{}',()=>JSON.stringify(data).replaceAll('<','\\u003c')));
}
if(process.argv[1]&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]).href){
  const dest=new URL('./reports/',import.meta.url);
  await mkdir(dest,{recursive:true});
  const input=process.argv[2];
  const summary=input?.endsWith('.json')?JSON.parse(await readFile(input,'utf8')):await report(process.env.AIHACKR_OPERATOR_KEY,{production:input==='--production',excludeEmails:(process.env.AIHACKR_ACTIVATION_EXCLUDE??'').split(',').filter(Boolean)});
  await render(summary,new URL('dashboard.html',dest));
  console.log('Wrote internal/reports/dashboard.html');
}
