import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import {toolInput,limitBlock,advice} from '../tool-contract.mjs';
import {clientGroup,addToolCounts,countTool} from '../mcp-metrics.mjs';

test('Only trusted client metadata from the validated OAuth identity identifies OpenAI',()=>{
  for(const path of ['client.json','aihackr-a1/client.json']){
    assert.equal(clientGroup({kind:'oauth',clientId:'https://chatgpt.com/oauth/'+path}),'openai');
  }
  for(const clientId of ['ChatGPT','https://chatgpt.com.evil/oauth/client.json','https://chatgpt.com/oauth/client.json?q=s','https://other.test/','test']){
    assert.equal(clientGroup({kind:'oauth',clientId}),'oauth');
  }
  assert.equal(clientGroup({kind:'key',clientId:'https://chatgpt.com/oauth/client.json'}),'key');
  assert.equal(clientGroup({kind:'session'}),'session');
  assert.equal(clientGroup(null),'unknown');
});
test('MCP outcome counts are bounded, exclude stale days and contain no client names, inputs or errors',async()=>{
  const m=new Map(),storage={transaction:fn=>fn({get:k=>m.get(k),put:(k,v)=>m.set(k,v)})};
  const now=Date.UTC(2026,11,23);
  await countTool(storage,'a','key','get_account',null,now-30*86400000);
  await countTool(storage,'a','openai','get_url_links',null,now);
  await countTool(storage,'a','private-name','get_url_links','private-error',now);
  await countTool(storage,'a','key','private-tool',null,now);
  const totals={};
  addToolCounts(m.get('mcp-counts:a'),now,(k,n)=>totals[k]=n);
  assert.deepEqual(totals,{mcp_client_openai_ok30:1,mcp_tool_get_url_links_ok30:1,mcp_client_unknown_error30:1,mcp_tool_get_url_links_error30:1,mcp_issue_UNKNOWN30:1});
  assert.doesNotMatch(JSON.stringify([...m.values()]),/private|account/);
});
test('MCP argument validation mirrors provider and workspace limits',()=>{
  const upstream=z.object({url:z.string(),browser:z.string().optional()});
  const schema=toolInput('start_crawl',upstream),url='https://example.com/';
  assert(schema.safeParse({url,limit:100,depth:5}).success);
  for(const opts of [{limit:0},{limit:101},{depth:6},{browser:'kitesurf'}])assert(!schema.safeParse({url,...opts}).success);
  assert(upstream.shape.browser);
  assert(!toolInput('scrape_url_elements',upstream).safeParse({url,elements:[{selector:' '}]}).success);
  assert.match(advice('TARGET_DENIED'),/Do not retry/);
  assert.match(advice('PROVIDER_TIMEOUT'),/history/);
});
test('Oversized multi-page replies retain JSON and signal truncation within the combined budget',()=>{
  const block={type:'text',text:'valid'};
  assert.equal(limitBlock(block),block);
  for(const content of ['x','"','\u0001']){
    const value={result:{status:'completed',job_id:'job-012345678',data:Array(10).fill(content.repeat(11999))}};
    const {text}=limitBlock({type:'text',text:JSON.stringify(value)});
    assert(text.length<=24000);assert.equal(JSON.parse(text).truncated,true);
    assert(text.includes('job-012345678'));
  }
});
