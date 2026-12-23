import {reason} from './diagnostics.mjs';

const clients=['openai','oauth','key','session','unknown'];
const tools=['get_url_markdown','get_url_html_content','get_url_json','get_url_links',
  'scrape_url_elements','start_crawl','get_crawl_result','cancel_crawl','get_account'];
// Only classify a server-validated grant. Never infer an install or device from headers.
export function clientGroup(identity){
  if(identity?.kind==='oauth'){
    if(/^https:\/\/chatgpt\.com\/oauth\/(?:[A-Za-z0-9_-]{1,128}\/)?client\.json$/.test(identity.clientId??''))return 'openai';
    return 'oauth';
  }
  return ['key','session'].includes(identity?.kind)?identity.kind:'unknown';
}
export function safeGroup(group){return clients.includes(group)?group:'unknown';}
const day=at=>new Date(at).toISOString().slice(0,10);
const since=at=>day(at-29*86400000);
const fixed=new Set(['permission','busy','tool_error','NOT_FOUND','CRAWL_DELAY_REQUIRED']);

// Store separate bounded dimensions, not a user-controlled cross product.
export async function countTool(storage,id,group,tool,error,at=Date.now()){
  if(!id||!tools.includes(tool))return;
  await storage.transaction(async tx=>{
    const key='mcp-counts:'+id, days=await tx.get(key)??{};
    for(const d of Object.keys(days))if(d<since(at))delete days[d];
    const row=days[day(at)]??={};
    const increment=k=>row[k]=(row[k]??0)+1;
    const status=error?'error':'ok';
    increment('client_'+safeGroup(group)+'_'+status);
    increment('tool_'+tool+'_'+status);
    if(error)increment('issue_'+(fixed.has(error)?error:reason(error)));
    await tx.put(key,days);
  });
}
export function addToolCounts(days,asOf,add){
  for(const [d,row] of Object.entries(days??{})){
    if(d<since(asOf)||d>day(asOf))continue;
    for(const [key,count] of Object.entries(row))add('mcp_'+key+'30',count);
  }
}
