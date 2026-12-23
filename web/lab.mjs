import {signal} from './growth.mjs';
const pretty=value=>JSON.stringify(value,null,2);
const allowed=(raw,base)=>{
  if(!raw?.trim())return;
  try{
    const url=new URL(raw,base);
    if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)return url.href;
  }catch{}
};
function convert(input,mode,base){
  if(!input.trim()||input.length>200000)throw Error('Enter between 1 and 200,000 characters.');
  if(mode==='api-response-viewer'){
    let data;
    try{data=JSON.parse(input);}catch{throw Error('Invalid JSON. Check quotation marks and trailing commas.');}
    return pretty(data);
  }
  if(mode==='sitemap-explorer'){
    if(/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(input))throw Error('Use plain sitemap XML without a DTD or external resources.');
    const xml=new DOMParser().parseFromString(input,'application/xml');
    if(!['urlset','sitemapindex'].includes(xml.documentElement.localName)||xml.querySelector('parsererror'))throw Error('Paste a valid urlset or sitemapindex file.');
    const urls=[...new Set([...xml.getElementsByTagNameNS('*','loc')].map(n=>allowed(n.textContent)).filter(Boolean))];
    return pretty({type:xml.documentElement.localName,count:urls.length,urls});
  }
  // Template fragments are inert and never enter the active document.
  const template=document.createElement('template');
  template.innerHTML=input.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,'');
  const doc=template.content;
  doc.querySelectorAll('script,style,noscript,svg,iframe,object,embed,form,template,[hidden]').forEach(node=>node.remove());
  const meta={};
  for(const item of doc.querySelectorAll('meta[property],meta[name]')){
    const key=(item.getAttribute('property')||item.name).toLowerCase();
    if(/^og:[a-z:_-]+$/.test(key))meta[key]=item.content;
  }
  const title=doc.querySelector('title')?.textContent.trim()??null;
  const description=doc.querySelector('meta[name="description" i]')?.content??null;
  const canonical=allowed(doc.querySelector('link[rel~="canonical"]')?.getAttribute('href'),base)??null;
  if(mode==='open-graph-checker')return pretty({tags:meta,missing:['og:title','og:type','og:url','og:image'].filter(k=>!meta[k])});
  if(mode==='website-metadata-extractor')return pretty({title,description,canonical,robots:doc.querySelector('meta[name="robots" i]')?.content??null,openGraph:meta});
  const links=[...new Set([...doc.querySelectorAll('a[href]')].map(a=>allowed(a.getAttribute('href'),base)).filter(Boolean))];
  if(mode==='extract-website-links')return links.join('\n')||'No HTTP or HTTPS links found.';
  doc.querySelectorAll('title,meta,link').forEach(n=>n.remove());
  if(mode==='website-to-json')return pretty({title,description,canonical,links,headings:[...doc.querySelectorAll('h1,h2,h3')].map(n=>n.textContent.trim()),paragraphs:[...doc.querySelectorAll('p')].map(n=>n.textContent.trim())});
  const md=mode!=='website-to-text';
  function walk(n,depth){
    if(depth>64)throw Error('The document is nested too deeply.');
    if(n.nodeType===3)return n.textContent.replace(/\s+/g,' ');
    if(n.nodeType!==1&&n.nodeType!==11)return '';
    const tag=n.localName||'';
    const contents=Array.from(n.childNodes,c=>walk(c,depth+1)).join('');
    if(tag==='br')return '\n';
    if(md&&tag==='a'){
      const href=allowed(n.getAttribute('href'),base);
      if(href)return '['+contents+']('+href+')';
    }
    if(md&&['strong','b'].includes(tag))return '**'+contents+'**';
    if(md&&['em','i'].includes(tag))return '*'+contents+'*';
    if(/^(h[1-6]|p|li|blockquote|section|div|article|pre|tr)$/.test(tag)){
      const prefix=!md?'':tag==='li'?'- ':tag==='blockquote'?'> ':tag.startsWith('h')?'#'.repeat(Number(tag[1]))+' ':'';
      return '\n'+prefix+contents.trim()+'\n';
    }
    return contents;
  }
  return walk(doc,0).replace(/\n\s*\n/g,'\n\n').trim()||'No visible text found.';
}
function cost(form){
  const pages=form.elements.pages.valueAsNumber,extracts=form.elements.extracts.valueAsNumber;
  const need=pages+5*extracts;
  if(!form.dataset.plans)throw Error('Refresh this page to load current prices.');
  const plan=JSON.parse(form.dataset.plans).find(([, ,credits])=>credits>=need);
  const lines=[need.toLocaleString('en-US')+' credits per month',
    'AIHackr · '+(plan?plan[0]+' at $'+plan[1]+'/month, '+(plan[2]-need).toLocaleString('en-US')+' credits spare':'Outside the listed plans')];
  if(form.dataset.lab==='compare'){
    const mode=form.elements.topups.value;
    const options=JSON.parse(form.dataset.firecrawl).map(([name,price,included,extra])=>{
      const blocks=Math.ceil(Math.max(0,need-included)/extra);
      return {name,price,blocks,total:price+blocks*5};
    });
    const base=options.find(o=>o.blocks===0);
    const best=options.filter(o=>!o.blocks||mode==='all'||(mode==='paid'&&o.price>0))
      .sort((a,b)=>a.total-b.total||a.blocks-b.blocks)[0];
    const describe=o=>o?o.name+' at $'+o.total+'/month':'Outside the listed plans';
    if(mode!=='none'){
      const detail=best.blocks?' ($'+best.price+' base + '+best.blocks+' × $5)':'';
      lines.push('Firecrawl · '+describe(best)+detail);
      lines.push('Top-ups allowed · '+(mode==='all'?'Free and paid plans (single team)':'Paid plans only'));
    }
    lines.push('Firecrawl without top-ups · '+describe(base));
  }
  if(pages+extracts>30000)lines.push('Exceeds even 30 full days of the shared AIHackr allowance.');
  return lines.join('\n');
}
async function live(path,method,body){
  const response=await fetch(path,{method,credentials:'same-origin',redirect:'error',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body});
  const result=await response.json();
  if(!response.ok)throw Error(response.status===401?'Sign in to use live requests. Your sample still works offline.':result.error?.message??'Request failed.');
  return result;
}
const download=(data,name)=>{
  const url=URL.createObjectURL(new Blob([data],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
};
for(const form of document.querySelectorAll('form[data-lab]')){
  const mode=form.dataset.lab,out=form.querySelector('pre'),status=form.querySelector('[role=status]');
  const copy=form.querySelector('[data-copy]'),save=form.querySelector('[data-save]');
  const area=form.querySelector('textarea'),url=form.querySelector('[name=sourceURL]');
  const sample=area?.value;
  if(form.pages)form.addEventListener('input',()=>{
    if(form.checkValidity())run();
    else{
      out.textContent='';
      copy.disabled=save.disabled=true;
      status.textContent='Enter a whole number from 0 to 1,000,000 in each field.';
    }
  });
  const run=async e=>{
    e?.preventDefault();
    const submitter=e?.submitter;
    if(form.dataset.running)return;
    if(mode==='reference'&&!e)return;
    form.dataset.running='yes';copy.disabled=save.disabled=true;
    out.textContent='';status.textContent='Working…';
    try{
      let result;
      if(mode==='reference'){
        const method=form.dataset.method;
        const id=form.querySelector('[name=job]')?.value.trim();
        if(method!=='POST'&&!/^[a-zA-Z0-9-]{10,80}$/.test(id))throw Error('Enter your crawl ID.');
        if(method==='DELETE'&&!form.querySelector('[name=confirm]').checked)throw Error('Confirm cancellation of this job.');
        const path='/v2/'+form.dataset.operation+(id?'/'+id:'');
        result=pretty(await live(path,method,area?JSON.stringify(JSON.parse(area.value)):undefined));
      }else if(form.pages)result=cost(form);
      else{
        let raw=area.value,base=allowed(url?.value);
        if(submitter?.hasAttribute('data-live')){
          if(!base)throw Error('Enter an absolute public HTTP or HTTPS URL.');
          const response=await live('/v2/scrape','POST',JSON.stringify({url:base,formats:['html']}));
          raw=response.data.html;base=response.data.metadata.url;
        }
        result=convert(raw,mode,base);
      }
      if(result.length>600000)throw Error('Output exceeds 600,000 characters. Try a smaller input.');
      out.textContent=result;status.textContent=form.pages?'Monthly estimate in USD':'Result ready · '+result.length.toLocaleString()+' characters';
      copy.disabled=save.disabled=false;
      if(e)signal('tool_success');
    }catch(error){status.textContent=error.message;}
    finally{delete form.dataset.running;}
  };
  form.onsubmit=run;
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(out.textContent);status.textContent='Copied.';}catch{status.textContent='Select the result or download it instead.';}};
  save.onclick=()=>download(out.textContent,mode+({'website-to-markdown':'.md','html-to-markdown':'.md'}[mode]??'.txt'));
  if(mode!=='reference'){
    const reset=form.querySelector('[data-reset]');
    if(reset)reset.onclick=()=>{area.value=sample;run();};
    run();
  }
}
for(const button of document.querySelectorAll('[data-download]')){
  button.onclick=()=>download(document.getElementById(button.dataset.download).textContent,button.dataset.download+'.json');
}
