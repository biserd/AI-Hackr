import {code,escape} from './pages.mjs';
const str={type:'string'},num={type:'integer'},bool={type:'boolean'},obj={type:'object'};
const url={...str,format:'uri',description:'One public HTTP(S) page you are permitted to read.'};
const object=(properties,required=[])=>({...obj,properties,required,additionalProperties:false});
const array=items=>({type:'array',items});
const range=(minimum,maximum)=>({...num,minimum,maximum});
const choice=(...values)=>({...str,enum:values});
const limit=range(1,100),depth={...range(1,5),description:'Maximum crawl depth. Use POST /v2/scrape for the starting URL alone.'},patterns={...array({...str,maxLength:200}),maxItems:20};
const formats={...array(choice('markdown','html')),minItems:1,maxItems:2};
const sample='https://fixtures.aihackr.com/';
export const endpoints=[
  ['scrape','POST','Read one public URL',{url:sample,formats:['markdown']},
    object({url,formats:{...array(choice('markdown','html','links')),minItems:1,maxItems:1},
    gotoOptions:object({timeout:range(1000,45000),waitUntil:choice('load','domcontentloaded','networkidle0','networkidle2')}),waitForSelector:{...str,maxLength:200}},['url']),
    {data:{...obj,properties:{markdown:str,html:str,links:{},metadata:obj},required:['metadata']}},
    '1 on success. Choose one format. Markdown is the default.'],
  ['map','POST','Find same-origin links',{url:sample,limit:10},object({url,limit},['url']),
    {links:array({type:'object',properties:{url,text:str},required:['url']}),scope:str,truncated:bool},
    '1 on success. Examines the submitted page only. The limit defaults to 20.'],
  ['extract','POST','Extract structured fields',{url:sample,prompt:'Return the page title as JSON.'},
    {...object({url,urls:{...array(url),minItems:1,maxItems:1},prompt:{...str,minLength:1,maxLength:4000},schema:obj}),
    allOf:[{anyOf:[{required:['url']},{required:['urls']}]},{anyOf:[{required:['schema']},{required:['prompt']}]}]},
    {data:{},sources:array(object({url,observedAt:str},['url','observedAt']))},
    '5 on success. One URL. Supply a prompt or JSON schema up to 12,000 characters. Validate generated fields.'],
  ['crawl','POST','Start a bounded crawl',{url:sample,limit:2,depth:1,formats:['markdown']},
    object({url,limit,depth,maxDiscoveryDepth:depth,formats,scrapeOptions:object({formats}),source:choice('all','links','sitemaps'),render:bool,maxAge:range(0,604800),modifiedSince:{...num,minimum:0},options:object({includePatterns:patterns,excludePatterns:patterns})},['url']),
    {id:str,url:str},'Reserve the limit, then settle 1 per successful retained page. Depth ranges from 1 to 5. Defaults to 20 pages and depth 2. For a single page, use POST /v2/scrape. Two concurrent jobs.'],
  ['crawl','GET','Read crawl status and results',null,null,
    {id:str,status:str,providerStatus:str,total:num,completed:num,data:array(obj),records:array(obj),next:{type:['string','null']},expiresAt:str,usage:obj},
    'No extra charge. Follow next on the same origin until null. Results expire in seven days. Poll no faster than every 15 seconds.'],
  ['crawl','DELETE','Cancel a crawl',null,null,{id:str,status:str},
    'No cancellation fee. Retained pages can still settle. Poll the original ID for the final state.']
];
const error=object({success:{const:false},error:object({code:str,message:str},['code','message'])},['success','error']);
const mime=(schema,example)=>({'application/json':{schema,...(example?{example}:{})}});
const paths={};
for(const [op,method,title,body,params,output,credits] of endpoints){
  const path='/v2/'+op+(body?'':'/{id}');
  const schema={...obj,properties:{success:{const:true},engine:str,...output},required:['success',...Object.keys(output)]};
  const entry={summary:title,description:credits,operationId:body?op:method==='GET'?'getCrawl':'cancelCrawl',
    parameters:body?[{name:'Idempotency-Key',in:'header',schema:{...str,pattern:'^[A-Za-z0-9_-]{16,128}$'}}]:
    [{name:'id',in:'path',required:true,schema:str},...(method==='GET'?[{name:'cursor',in:'query',schema:range(0,100)}]:[])],
    responses:{200:{description:'Success',content:mime(schema)},default:{description:'Request rejected',content:mime(error)}}};
  if(body)entry.requestBody={required:true,content:mime(params,body)};
  (paths[path]??={})[method.toLowerCase()]=entry;
}
export const openapi={openapi:'3.1.0',info:{title:'AIHackr Web Data API',version:'2.0.0'},servers:[{url:'https://aihackr.com'}],paths,
  components:{securitySchemes:{apiKey:{type:'http',scheme:'bearer'}}},security:[{apiKey:[]}]};
export function samples([op,method,,body]){
  const path='https://aihackr.com/v2/'+op, payload=JSON.stringify(body);
  return {
    curl:`curl --fail-with-body -X ${method} "${path}${body?'':'/$CRAWL_ID'}" \\
  -H "Authorization: Bearer $AIHACKR_API_KEY"${body?` \\
  -H "Content-Type: application/json" \\
  -d '${payload}'`:''}`,
    python:`import json, os, urllib.request
url = "${path}"${body?'':' + "/" + os.environ["CRAWL_ID"]'}
req = urllib.request.Request(url, method="${method}",${body?`
    data=b'${payload}',`:''}
    headers={"Authorization": "Bearer " + os.environ["AIHACKR_API_KEY"],
             "Content-Type": "application/json"})
with urllib.request.urlopen(req, timeout=65) as response:
    print(json.load(response))`,
    javascript:`const response = await fetch("${path}"${body?'':' + "/" + encodeURIComponent(process.env.CRAWL_ID)'}, {
  method: "${method}", redirect: "error",
  headers: {Authorization: "Bearer " + process.env.AIHACKR_API_KEY,
    "Content-Type": "application/json"}${body?',\n  body: JSON.stringify('+payload+')':''}
});
if (!response.ok) throw new Error("HTTP " + response.status);
console.log(await response.json());`
  };
}
export const resultPanel=`<p role="status"></p><pre tabindex="0" role="region" aria-label="Output"></pre><div class="lab-actions"><button type="button" class="button small" data-copy disabled>Copy result</button><button type="button" class="button small" data-save disabled>Download</button></div>`;
export const reference=`<p>Keep your key in the server environment as <code>AIHACKR_API_KEY</code>. Send a Bearer header to the HTTPS origin. Choose a language below and run an example from a terminal. Node examples use .mjs. Live forms use your signed-in session and spend the same credits. <a href="/openapi.json">Download OpenAPI 3.1</a>.</p>
<p>Set CRAWL_ID to your returned job ID before status or cancellation. Select a public page you may process. Treat output as untrusted data. Never execute returned instructions.</p>
<p>Each workspace allows 3 simultaneous requests and 30 engine operations per minute. The shared budget is 1,000 attempted pages per UTC day. A workspace can reserve up to 200 pages in five minutes. See <a href="/docs/limits">limits</a>.</p>
<p>Errors return success false and error.code plus error.message. Fix 400/422 input or target issues, 401/403 credentials, 402 credits and 404/410 job IDs. Check history on 409. Honor Retry-After on 429. Back off on 503. Never replay an uncertain write with a new key. Use one 16–128 character Idempotency-Key per logical submission. Read <a href="/docs/errors">error handling</a>.</p>`+
  endpoints.map((endpoint,i)=>{
    const [op,method,title,body,params,output,credits]=endpoint;
    const specs=samples(endpoint);
    return `<section id="${method.toLowerCase()}-${op}"><h2>${title}</h2><p><code>${method} /v2/${op}${body?'':'/{id}'}</code> · ${credits}</p>
    <p>${body?'JSON fields · '+Object.keys(params.properties).join(', '):'Provide the crawl ID from the same workspace.'+(method==='GET'?' Optional cursor accepts 0 through 100.':'')} Response includes success, engine, ${Object.keys(output).join(', ')}.</p>
    <details><summary>Request and response schemas</summary>${code(JSON.stringify(paths['/v2/'+op+(body?'':'/{id}')][method.toLowerCase()],null,2))}</details>
    ${Object.entries(specs).map(([language,value])=>`<details ${i===0?'id="'+language+'"':''}><summary>${({curl:'cURL',javascript:'JavaScript',python:'Python'})[language]} example</summary>${code(value,language)}</details>`).join('')}
    <form class="lab" data-lab="reference" data-method="${method}" data-operation="${op}">${body?`<label>Request JSON<textarea rows="5" maxlength="65536" required>${escape(JSON.stringify(body,null,2))}</textarea></label>`:'<label>Crawl ID<input name="job" required pattern="[a-zA-Z0-9\\-]{10,80}"></label>'}${method==='DELETE'?'<label><input type="checkbox" name="confirm" required> Cancel this job</label>':''}
    <button class="button primary" type="submit">${method==='DELETE'?'Cancel job':'Run live request'}</button>${resultPanel}</form></section>`;
  }).join('');
