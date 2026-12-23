import {z} from 'zod';

// Restrict the upstream schemas to supported workspace options.
export function toolInput(name,schema){
  let input=schema;
  if(input.shape.browser)input=input.omit({browser:true});
  if(input.shape.url)input=input.extend({url:z.string().trim().url().describe('Full public HTTP or HTTPS URL')});
  if(name==='start_crawl')input=input.extend({
    limit:z.number().int().min(1).max(100).optional().describe('Maximum pages to reserve. Prefer 2 for a sample. Defaults to 20.'),
    depth:z.number().int().min(1).max(5).optional().describe('Link depth. Defaults to 2.')
  });
  if(name==='scrape_url_elements')input=input.extend({
    elements:z.array(z.object({selector:z.string().trim().min(1).max(250)})).min(1).max(10)
  });
  if(name==='get_url_json')input=input.extend({prompt:z.string().trim().min(1).max(4000).optional()});
  if(input.shape.job_id)input=input.extend({job_id:z.string().trim().regex(/^[a-zA-Z0-9-]{10,80}$/).describe('The job_id returned by start_crawl')});
  return input.strict();
}
export function advice(reason){
  switch(reason){
    case 'TARGET_DENIED':case 'ROBOTS_DISALLOWED':case 'TARGET_RESTRICTED':
      return 'Page access is restricted. Do not retry or bypass it. Ask for an accessible public URL.';
    case 'TARGET_NOT_FOUND':case 'NOT_FOUND':return 'Check the URL or saved job ID. Do not resubmit the same request.';
    case 'PROVIDER_TIMEOUT':case 'INTERRUPTED':return 'Check job history before starting more work. Do not automatically repeat this operation.';
    case 'TARGET_LIMIT':case 'PROVIDER_LIMIT':return 'The site or browser provider is rate limited. Pause and avoid parallel retries.';
    case 'CREDITS_EXHAUSTED':return 'Check available credits and existing jobs. Reduce the page limit if appropriate.';
    case 'ROBOTS_UNAVAILABLE':return 'Unable to verify the site’s crawling rules. Try later or provide another public page.';
  }
}

export function limitBlock(block){
  if(block.type!=='text'||block.text.length<=24000)return block;
  // Several individually short records can exceed the response budget together.
  let value;
  try{value=JSON.parse(block.text);}catch{return {...block,text:block.text.slice(0,23980)+'\n[truncated]'};}
  const pack=data=>JSON.stringify({data,truncated:true,warning:'Partial result. Use REST for retained content and pagination.'});
  const preview=(v,size,depth=0)=>{
    if(depth>16)return '[depth limit]';
    if(typeof v==='string')return v.length>size?v.slice(0,size)+'…':v;
    if(Array.isArray(v))return v.slice(0,10).map(item=>preview(item,size,depth+1));
    if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).slice(0,50).map(([k,x])=>[k,preview(x,size,depth+1)]));
    return v;
  };
  for(const size of [12000,1800,320]){
    const text=pack(preview(value,size));
    if(text.length<=24000)return {...block,text};
  }
  return {...block,text:pack({preview:block.text.slice(0,3600)})};
}
