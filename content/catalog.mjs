export const tools=[
  ['website-to-markdown','Website to Markdown converter','Turn a webpage into Markdown for a knowledge base. Paste HTML for free or sign in to read a live public URL with a managed browser.','Check headings, links and paragraph boundaries before splitting content into retrieval chunks. Tables, custom elements and navigation may need manual cleanup.','markdown'],
  ['website-to-text','Website to plain text','Extract readable text from website HTML, remove scripts and styles, and copy paragraphs for search indexing or text analysis.','Block boundaries become line breaks. CSS visibility and text inside images are not evaluated. Check menu text before indexing.'],
  ['html-to-markdown','HTML to Markdown converter','Paste an HTML snippet and convert headings, emphasis, paragraphs, lists and links into Markdown directly in your browser. No login needed.','Relative links need a base URL. Complex tables and embedded media are simplified. Review the result before rendering it.','markdown'],
  ['extract-website-links','Extract links from a website','Collect distinct HTTP and HTTPS links from a page, resolve relative paths and download the resulting URL list for review.','Includes external links. The Map API restricts discovery to the submitted origin. Neither checks whether a destination works.','links'],
  ['website-to-json','Website to JSON converter','Build a JSON document from a webpage’s headings, canonical URL, links and paragraphs. Test field selection before designing an extraction schema.','This deterministic preview reads markup. It cannot infer missing facts. Use Extract for custom fields and check each result against the source.','json'],
  ['website-metadata-extractor','Website metadata extractor','Read the title, description, canonical URL, robots directives and Open Graph tags from a page before a search or social launch.','A missing value appears as null. HTTP headers and search engine canonical decisions are outside this check.'],
  ['open-graph-checker','Open Graph checker','Check the four core Open Graph fields in your HTML and find missing title, image, page type or URL tags before sharing a link.','Repeated properties show the last value. Check the image size, accessibility and social network caches separately.'],
  ['sitemap-explorer','XML sitemap explorer','Inspect sitemap XML, count unique addresses and download the URLs without submitting a crawl or fetching child sitemaps.','Paste an uncompressed sitemap or sitemap index. Child files, page status and indexing decisions require separate checks.','crawl'],
  ['web-scraping-cost-calculator','Web scraping cost calculator','Estimate monthly API credits for successful scrapes, maps, retained crawl pages and extractions, then compare the published AIHackr plans.','Assumes the full free allowance is available alongside paid credits. Daily capacity is shared. Credit availability does not guarantee browser throughput.','cost'],
  ['api-response-viewer','API response viewer','Format and inspect a JSON response in your browser before mapping API fields to your application or automation workflow.','Remove secrets and personal information first. Formatting is not schema validation. Numbers outside the JavaScript safe integer range may round.','markdown']
];
export const providers=[
  ['firecrawl','Firecrawl','Compare Firecrawl pricing, monthly page credits, managed browser features and MCP access with AIHackr for a public web data pipeline.'],
  ['jina-reader','Jina Reader','Compare URL to Markdown workflows, output token billing, rate limits and managed crawling for Reader and the AIHackr API.'],
  ['apify','Apify','Choose between a prebuilt scraping API and running Actors. Compare Apify compute, datasets, extraction, schedules and MCP access.'],
  ['scrapingbee','ScrapingBee','Check how JavaScript rendering changes ScrapingBee credit usage and compare single-page scraping, extraction rules and API access.'],
  ['browserless','Browserless','Compare browser time units, session control and concurrency with AIHackr’s page-based approach to managed web data extraction.']
];
export const guides=[
  ['chatgpt','ChatGPT','Connect a private remote MCP client to AIHackr using OAuth, inspect granted permissions and test a single public documentation page.'],
  ['claude','Claude','Set up a remote connector for public web research in Claude and verify the OAuth connection before asking for source material.'],
  ['codex','Codex','Configure AIHackr as a remote MCP server in Codex and use a public documentation excerpt to check a coding assumption.'],
  ['cursor','Cursor','Configure a Cursor project to discover remote AIHackr tools without embedding API keys, then read a page into a coding session.'],
  ['n8n','n8n','Download a manual n8n workflow for Markdown, product JSON or public change detection. Configure the credential once and test a single request.'],
  ['langchain','LangChain','Convert an authenticated AIHackr response into a LangChain Document while keeping source metadata separate from untrusted text.'],
  ['llamaindex','LlamaIndex','Prepare public Markdown for LlamaIndex ingestion with a source URL and a stable document identifier for repeat imports.'],
  ['cloudflare','Cloudflare Workers','Call the web scraping API from a Cloudflare Worker using a secret binding and a fixed target, with a bounded scheduled example.']
];
const group=(collection,kind,category,entries)=>entries.map(([slug,title,description])=>({path:'/'+collection+'/'+slug,title,description,kind,category}));
export const discovery=[
  {path:'/tools',title:'Free web scraping tools',description:'Convert HTML to Markdown, inspect page metadata, explore sitemaps and estimate web scraping costs with small browser-based utilities.',kind:'toolsHub'},
  {path:'/compare',title:'Compare web data APIs',description:'Compare browser control, pricing units, crawling, structured extraction and MCP support before choosing a web data provider.',kind:'compareHub'},
  {path:'/integrations',title:'AIHackr integrations and workflows',description:'Explore remote MCP connections, reusable n8n workflows and code recipes for using public web data with AI applications.',kind:'integrationsHub'},
  ...group('tools','tool','Free developer tool',tools),
  ...group('compare','comparison','Provider comparison',providers.map(([slug,name,d])=>[slug,'AIHackr vs '+name+(slug==='firecrawl'?' pricing and features':''),d])),
  ...group('integrations','integration','Integration recipe',guides.map(([slug,name,d])=>[slug,'Web scraping with '+name,d]))
];
