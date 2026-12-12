import {AIHackr, type Page} from './index.mjs';
async function example(client:AIHackr,url:string){
  const {data}=await client.scrape(url,{formats:['markdown']});
  const fields=await client.extract<{title:string}>(url,{prompt:'Return title'});
  const job=await client.crawl(url,{limit:2});
  const current:Page=await client.status(job.id);
  return [data.markdown,fields.data.title, current.status];
}
void example;
