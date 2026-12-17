export const published='2026-11-09';
import {discovery} from './catalog.mjs';
export const docs=[
  ['reference','Interactive API reference','Explore the six AIHackr REST operations, inspect schemas and run live requests with your session or copy a Python, JavaScript or cURL example.','API reference'],
  ['sdks','Python and TypeScript SDKs','Review the preview clients, authentication, bounded retries and crawl pagination before choosing a package or plain HTTP for your project.','Libraries'],
  ['versions','API versions and changelog','Follow the AIHackr v2 web data contract, check compatibility and plan upgrades for your REST integration and remote MCP client.','Libraries'],
  ['quickstart','Quickstart','Scrape your first public webpage with AIHackr. Sign in, create an API key and call the web scraping API with JavaScript, Python or cURL.','Start here'],
  ['authentication','Accounts and API keys','Learn how AIHackr email sign-in, private workspaces and revocable API keys work. Keep credentials on your server and track credit usage.','Start here'],
  ['url-to-markdown-api','URL to Markdown API','Convert a public URL to Markdown with Python or Node.js. Save the page as a .md file and keep the source URL, final URL and fetch time in a separate JSON file.','Markdown guides','URL to Markdown API for Python and Node.js'],
  ['html-to-markdown-api','HTML to Markdown API','Choose the right input for HTML conversion. Turn a saved snippet into Markdown locally or fetch a public page through the Scrape API.','Markdown guides','HTML to Markdown API Guide for Snippets and URLs'],
  ['webpage-to-markdown-api','Webpage to Markdown API','Read a JavaScript webpage as Markdown with cURL. Check that the rendered text and links survived, then diagnose incomplete results.','Markdown guides','Webpage to Markdown API for JavaScript Pages'],
  ['markdown-scraper-api','Markdown scraper API','Scrape a short list of public URLs into Markdown with Node.js. Save one JSON record per page, catch empty results and stop on account errors.','Markdown guides','Markdown Scraper API for Multiple URLs in Node.js'],
  ['how-to-choose-a-url-to-markdown-api-for-rag','How should I choose a URL-to-Markdown API for RAG?','Compare APIs on the same retrieval questions. Score preserved answers, accurate citations, failed fetches and cost per usable page.','Markdown guides','How to Choose a URL-to-Markdown API for RAG'],
  ['convert-webpage-to-markdown','Convert a webpage to Markdown without code','Turn a public webpage into a downloadable Markdown file. Test a snippet for free, check the result and save a live page with the AIHackr converter.','Markdown guides','Convert a Webpage to Markdown Without Code'],
  ['scrape','Scrape API','Convert a public webpage to Markdown, HTML or links with the AIHackr Scrape API. Includes request examples, response fields and browser options.','API reference'],
  ['map','Map API','Discover same-origin links on a public webpage with the AIHackr Map API. Learn page-level discovery limits and when to use a recursive crawl.','API reference'],
  ['crawl','Crawl API','Start a bounded website crawl, poll status, paginate retained results and cancel jobs with the AIHackr Crawl API. Includes practical request examples.','API reference'],
  ['extract','Extract API','Extract structured JSON from a public webpage with an AIHackr prompt or JSON schema. Includes a working request shape and validation guidance.','API reference'],
  ['mcp','Web scraping MCP server','Connect AIHackr’s web scraping MCP server with OAuth or an API key. Read a public URL as Markdown, extract JSON, or run a bounded crawl.','Integrations','Web Scraping MCP Server for AI Agents'],
  ['limits','Usage, limits and retention','Understand the AIHackr 1,200 free credits each month, crawl reservations, request limits, seven-day result retention and current service availability.','Operations'],
  ['errors','Errors and troubleshooting','Resolve AIHackr API authentication, URL, robots, rate-limit and crawl errors. Use error codes to decide when to correct a request or retry.','Operations'],
  ['migration','A Firecrawl alternative for public web scraping','Compare AIHackr and Firecrawl for public-page Markdown and bounded crawls. Check cost, supported REST routes and a one-page migration example.','Integrations','Firecrawl Alternative for Public Web Scraping'],
].map(([slug,title,description,category,seoTitle])=>({path:'/docs/'+slug,title,description,category,kind:'docs',seoTitle}));
export const posts=[
  ['website-to-markdown-api','Turn a website into Markdown with an API','Convert a public URL to Markdown with the AIHackr API. Run a cURL example, keep the source URL, and learn when to use a bounded crawl.','Web scraping','7 min','Website to Markdown API: A cURL Tutorial','2026-12-12'],
  ['scrape-vs-crawl-vs-map','Scrape vs. crawl vs. map: choose the right request','Understand when to scrape one page, map its links or crawl a bounded section of a website, with AIHackr examples and usage considerations.','Engineering','6 min'],
  ['web-data-for-rag','Build a source-aware web data pipeline for RAG','Plan a web-to-RAG workflow with bounded crawling, retained source metadata, chunking, validation and a refresh strategy.','AI workflows','8 min',undefined,'2026-12-03'],
  ['structured-data-extraction','Extract JSON from webpages without losing context','Use prompts and JSON schemas to turn public page content into structured data. Learn how to validate missing values and retain source context.','Tutorial','7 min'],
].map(([slug,title,description,category,readingTime,seoTitle,updated])=>({path:'/blog/'+slug,title,description,category,readingTime,kind:'post',date:published,seoTitle,updated}));
export const landings=[
  ['/use-cases/rag','Web data for RAG pipelines','Collect public web content as Markdown for retrieval-augmented generation. Use bounded AIHackr crawls, source URLs and your own ingestion pipeline.'],
  ['/use-cases/ai-agents','Web scraping tools for AI agents','Give agents access to public webpages with AIHackr REST APIs and MCP tools. Read page content, discover links and run bounded website crawls.'],
  ['/use-cases/data-extraction','Structured web data extraction','Turn public webpages into structured JSON with AIHackr. Use a prompt or schema, validate the output and keep source context in your workflow.'],
  ['/plans','Monthly plans and application credits','Compare AIHackr monthly plans: Starter $7, Builder $15 and Scale $29. Start with 1,200 free credits each month, then manage subscriptions and usage in your dashboard.'],
].map(([path,title,description])=>({path,title,description,kind:'landing'}));
export const hubs=[
  {path:'/docs',title:'AIHackr documentation',description:'Learn the AIHackr web scraping API: quickstart guides, REST reference, MCP integration, authentication, crawl limits and troubleshooting.',kind:'docsHub'},
  {path:'/blog',title:'Web scraping and AI data guides',description:'Practical AIHackr guides to website-to-Markdown APIs, structured extraction, bounded crawling and preparing source-aware web content for AI.',kind:'blogHub'},
  {path:'/use-cases',title:'Build with public web data',description:'Explore AIHackr workflows for RAG, AI agents and structured data extraction. Connect public webpages to your applications through REST and MCP.',kind:'useCasesHub'},
];
export const policies=[
  ['/privacy','Privacy policy','Learn how AIHackr handles account information, public-page requests, retained results, billing references, cookies and privacy requests.'],
  ['/terms','Terms of service','Read AIHackr service terms covering accounts, application credits, monthly subscriptions, cancellation, acceptable use and support.'],
  ['/refunds','Cancellation and refunds','Understand AIHackr subscription cancellation, credit expiry, refund reviews, billing errors and how to contact customer support.'],
  ['/acceptable-use','Acceptable use policy','Review AIHackr rules for public web retrieval, permitted sources, account security, agent integrations and responsible service use.'],
  ['/cookies','Cookie policy','Learn about AIHackr essential authentication cookies, browser features, hosted payment pages and the current optional tracking setup.'],
  ['/support','Customer support','Get help with AIHackr jobs, credits, subscriptions, invoices, account access and privacy requests through the existing operator support contact.'],
].map(([path,title,description])=>({path,title,description,kind:'policy'}));
export const pages=[...hubs,...docs,...posts,...landings,...policies,...discovery];
