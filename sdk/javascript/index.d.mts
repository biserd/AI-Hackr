export class AIHackrError extends Error {status:number;code:string;requestKey?:string}
export type Result = {success:true;engine:string}
export type Job = Result & {id:string;url:string}
export type Page = Result & {id:string;status:'scraping'|'completed'|'failed'|'cancelled';providerStatus:string;total:number;completed:number;data:Record<string,unknown>[];next:string|null;expiresAt:string}
export type Document = {markdown?:string;html?:string;links?:unknown;metadata:{url:string;sourceURL:string;statusCode:number;title?:string;observedAt:string}}
export type CrawlOptions={limit?:number;depth?:number;formats?:('markdown'|'html')[];render?:boolean;source?:'links'|'sitemaps'|'all';maxAge?:number;modifiedSince?:number;options?:{includePatterns?:string[];excludePatterns?:string[]}}
export class AIHackr{
  constructor(options?:{apiKey?:string;retries?:number;timeoutMs?:number});
  scrape(url:string,options?:{formats?:['markdown'|'html'|'links'];gotoOptions?:{waitUntil?:'load'|'domcontentloaded'|'networkidle0'|'networkidle2';timeout?:number};waitForSelector?:string},key?:string):Promise<Result & {data:Document}>;
  map(url:string,options?:{limit?:number},key?:string):Promise<Result & {links:{url:string;text?:string}[];truncated:boolean}>;
  extract<T=unknown>(url:string,options:{prompt:string;schema?:object}|{prompt?:string;schema:object},key?:string):Promise<Result & {data:T;sources:{url:string;observedAt:string}[]}>;
  crawl(url:string,options?:CrawlOptions,key?:string):Promise<Job>;
  status(id:string,cursor?:number):Promise<Page>;
  cancel(id:string):Promise<Result & {id:string;status:string}>;
  pages(id:string):AsyncGenerator<Page>;
}
