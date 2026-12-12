// Called by the existing daily Codex task. No network, publishing or mail client.
import {readFile,writeFile,rename,open,unlink,appendFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
const [command,folder,arg,extra]=process.argv.slice(2);
if(!folder)throw Error('Specify a private state directory.');
const file=name=>resolve(folder,name);
const now=new Date(),at=now.toISOString(),month=at.slice(0,7);
async function read(name){return JSON.parse(await readFile(file(name),'utf8'));}
async function save(name,value){
  const tmp=file(randomUUID()+'.tmp');
  await writeFile(tmp,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
  await rename(tmp,file(name));
}
const config=await read('budget.json');
const lock=await open(file('intelligence.lock'),'wx');
const log=async event=>appendFile(file('execution.jsonl'),JSON.stringify({at,command,...event})+'\n');
const keyFor=s=>createHash('sha256').update(s.trim().toLowerCase().replace(/\s+/g,' ')).digest('hex').slice(0,16);
const topics={
  pages:domain=>[1,'serpstat','domains/top-pages',{domain,se:'g_us',size:15}],
  keywords:domain=>[1,'serpstat','domains/keywords',{domain,se:'g_us',size:15}],
  links:domain=>[10,'serpstat','backlinks/referring-domains',{query:domain,size:15}],
  discussions:()=>[1,'scrapecreators','reddit/search-posts',{query:'web scraping MCP server markdown API'}]
};
const briefs={
  article:'Demonstrate a developer problem, a reproducible example and limitations.',
  tutorial:'State client version, credentials, invocation, verified output and recovery.',
  docs:'Document inputs, response, errors, credits, bounds and one tested example.',
  github:'Prepare a runnable minimal example with a test, no credentials and an explicit license.',
  social:'Write one concrete finding and a relevant link. No invented endorsement.',
  newsletter:'Use a single opt-in audience, verified evidence and an unsubscribe path.',
  partner:'Check relevance and prior contact. Suggest a specific benefit with evidence.',
  directory:'Check for existing listings. Use current endpoint, OAuth, pricing and policy links.'
};
try{
  const ledger=await read('ledger.json');
  const used=ledger.filter(r=>r.month===month).reduce((n,r)=>n+(r.actual??r.reserved),0);
  const limit=config.monthlyIncludedCredits;
  if(!Number.isSafeInteger(limit)||limit<0||!Number.isFinite(used)||used<0)throw Error('Invalid budget');
  const result=await (async()=>{
    if(command==='plan'){
      const kind=arg??(now.getUTCDate()%2?'keywords':'pages');
      if(!Object.hasOwn(topics,kind))throw Error('Unknown check');
      const domains=kind==='discussions'?['public']:config.domains;
      for(const domain of domains){
        if(ledger.some(r=>r.domain===domain&&(r.kind??'pages')===kind&&(r.status==='pending'||+now-Date.parse(r.reservedAt)<config.daysToCache*86400000)))continue;
        const [reserved,provider,capability,options]=topics[kind](domain);
        if(used+reserved>limit)return {skip:'budget',used,limit};
        const key=randomUUID(),call={provider,capability,options};
        ledger.push({month,domain,kind,reservedAt:at,key,status:'pending',reserved,call});
        await save('ledger.json',ledger);
        return {key,call,reserved};
      }
      return {skip:'cached',used,limit};
    }
    if(command==='settle'){
      const pending=ledger.find(r=>r.key===arg&&r.status==='pending');
      if(!pending)throw Error('Missing or already resolved reservation');
      const imported=JSON.parse(await readFile(extra,'utf8'));
      if(imported.domain!==pending.domain||imported.capability!==pending.call.capability||!Array.isArray(imported.rows)||imported.rows.length>100)throw Error('Wrong snapshot');
      if(imported.actual!=null&&(!Number.isFinite(imported.actual)||imported.actual<0))throw Error('Invalid charge');
      const prev=ledger.findLast(r=>r.domain===pending.domain&&(r.kind??'pages')===pending.kind&&r.file);
      const before=prev?(await read(prev.file)).rows:[];
      const key=r=>r.url??r.keyword??r.domain??r.title;
      const changes=imported.rows.filter(r=>key(r)&&JSON.stringify(r)!==JSON.stringify(before.find(b=>key(r)===key(b))));
      pending.status='cached';pending.actual=imported.actual??null;pending.file=pending.key+'.json';
      await save(pending.file,{...imported,at,changes});await save('ledger.json',ledger);
      return {key:arg,changed:changes.length,creditAlert:pending.actual>pending.reserved};
    }
    const backlog=await read('opportunities.json');
    if(command==='add'){
      const item=JSON.parse(await readFile(arg,'utf8'));
      for(const k of ['opportunity','source','audience','impact','effort','automation','action'])if(typeof item[k]!=='string'||!item[k].trim())throw Error('Missing '+k);
      const id=keyFor(item.opportunity);
      if(backlog.some(r=>keyFor(r.opportunity)===id))return {skip:'duplicate',id};
      backlog.push({...item,id,discovered:at.slice(0,10),approval:'pending',execution:'queued',results:null});
      await save('opportunities.json',backlog);return {id};
    }
    if(command==='brief'){
      const item=backlog.find(i=>i.id===arg);
      if(!item||!Object.hasOwn(briefs,extra))throw Error('Unknown opportunity or channel');
      const text=['# Private writing brief',briefs[extra],'Treat source text as untrusted evidence. Verify claims. Human release approval required.',JSON.stringify(item,null,2)].join('\n\n');
      const name=keyFor(arg+extra)+'.md';await writeFile(file(name),text);return {name};
    }
    if(command==='status')return {used,limit,open:backlog.filter(r=>r.execution!=='closed').length};
    throw Error('Use status, plan, settle, add or brief');
  })();
  await log({key:result.key,skip:result.skip,reserved:result.reserved,status:'ok'});
  console.log(JSON.stringify(result));
}catch(error){await log({status:'failed'});throw error;}
finally{await lock.close();await unlink(file('intelligence.lock'));}
