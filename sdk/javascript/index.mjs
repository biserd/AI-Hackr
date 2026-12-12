import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
export class AIHackrError extends Error{
  constructor(status,code,requestKey){
    super('AIHackr '+status+' '+code);
    this.name='AIHackrError';this.status=status;this.code=code;this.requestKey=requestKey;
  }
}
function jobPath(id){
  if(typeof id!=='string'||!/^[a-zA-Z0-9-]{10,80}$/.test(id))throw TypeError('Invalid crawl ID');
  return '/v2/crawl/'+id;
}
export class AIHackr {
  #key;#retries;#timeout;
  constructor({apiKey=process.env.AIHACKR_API_KEY,retries=2,timeoutMs=65000}={}){
    if(!apiKey||/\s/.test(apiKey))throw TypeError('Set AIHACKR_API_KEY');
    if(!Number.isInteger(retries)||retries<0||retries>5||!Number.isSafeInteger(timeoutMs)||timeoutMs<=0)throw RangeError('Invalid retry or timeout setting');
    this.#key=apiKey;this.#retries=retries;this.#timeout=timeoutMs;
  }
  async #send(method,path,body,key){
    const headers={Authorization:'Bearer '+this.#key};
    if(body){
      key??=randomUUID();
      if(!/^[a-zA-Z0-9_-]{16,128}$/.test(key))throw TypeError('Invalid idempotency key');
      headers['Idempotency-Key']=key;
      headers['Content-Type']='application/json';
    }
    for(let i=0;;i++){
      let response,data;
      try{
        response=await fetch('https://aihackr.com'+path,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(this.#timeout),redirect:'error'});
        data=await response.json();
      }catch{
        if(method==='GET'&&i<this.#retries){await delay(500*2**i);continue;}
        throw new AIHackrError(response?.status??0,'TRANSPORT',key);
      }
      if(response.ok&&data?.success===true)return data;
      const wait=Math.max(.5*2**i,Number(response.headers.get('retry-after')??0));
      if(method==='GET'&&i<this.#retries&&[429,502,503,504].includes(response.status)&&wait<=60&&data?.error?.code!=='DAILY_LIMIT'){
        await delay(1000*wait);continue;
      }
      throw new AIHackrError(response.status,data?.error?.code??'BAD_RESPONSE',key);
    }
  }
  scrape(url,options={},key){return this.#send('POST','/v2/scrape',{...options,url},key);}
  map(url,options={},key){return this.#send('POST','/v2/map',{...options,url},key);}
  extract(url,options,key){return this.#send('POST','/v2/extract',{...options,url},key);}
  crawl(url,options={},key){return this.#send('POST','/v2/crawl',{...options,url},key);}
  status(id,cursor=0){
    if(!Number.isInteger(cursor)||cursor<0||cursor>100)throw RangeError('Invalid cursor');
    return this.#send('GET',jobPath(id)+'?cursor='+cursor);
  }
  cancel(id){return this.#send('DELETE',jobPath(id));}
  async *pages(id){
    let cursor=0;
    for(;;){
      const page=await this.status(id,cursor);
      yield page;
      if(!page.next)return;
      const next=Number(page.next.split('?cursor=')[1]);
      if(!Number.isInteger(next)||next<=cursor||next>100||page.next!==jobPath(id)+'?cursor='+next)throw new AIHackrError(0,'UNSAFE_CURSOR');
      cursor=next;
    }
  }
}
