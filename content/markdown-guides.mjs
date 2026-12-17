import {bodies, code, link, list, p, request, section, table} from './pages.mjs';

const fixture = 'https://fixtures.aihackr.com/';
const fileGuide = '/docs/url-to-markdown-api';
const renderedGuide = '/docs/webpage-to-markdown-api';
const example = '<article><h1>Field notes</h1>\n' +
  '<p>Keep the <strong>original</strong> page.</p>\n' +
  '<p>Read the <a href="/docs/scrape">Scrape guide</a>.</p></article>';

bodies['/docs/html-to-markdown-api'] =
  p('Start with the input you have. An exported HTML file is a snapshot. Its public URL may already show a newer revision. Choose the snapshot when you need to reproduce a past result.') +
  section('input', 'Can I send raw HTML to the API?',
    p('AIHackr’s <code>POST /v2/scrape</code> takes a public URL. It does not accept an HTML string or a file upload. The '+link('/tools/html-to-markdown','HTML to Markdown converter')+' handles pasted markup in your browser without an API key.') +
    table(['Input','How to convert it','What gets read'],[
      ['HTML from a CMS export','Process locally','The exact markup you paste'],
      ['A public article URL','Scrape with the Markdown format','The page a browser can load now'],
      ['A saved HTML string in application code','Use a local HTML parser and Markdown serializer','Your saved string, without a network fetch']
    ])) +
  section('snippet','Resolve relative links in a saved article',
    p('Open the '+link('/tools/html-to-markdown','converter')+' and replace the HTML source with this sample. Enter <code>https://aihackr.com/blog/</code> as the base URL and choose <strong>Process locally</strong>.') +
    code(example,'HTML') +
    p('Check these three parts of the result. The heading uses one hash, the word “original” keeps its emphasis, and the root-relative link points to the docs on the original host.') +
    code('# Field notes\n\nKeep the **original** page.\n\nRead the [Scrape guide](https://aihackr.com/docs/scrape).','Markdown') +
    p('Try replacing <code>/docs/scrape</code> with <code>notes</code>. The new address ends in <code>/blog/notes</code> because the base URL ends with a slash. Use the original document URL when exporting a page with relative links.')) +
  section('live','Fetch the current HTML as Markdown',
    p('To read the current public page, set '+link('/docs/quickstart#api-key','AIHACKR_API_KEY')+' on your server and run the following request. It uses one credit on success. The URL identifies the source. The format controls the response.') +
    request('scrape',{url:'https://aihackr.com/docs/scrape',formats:['markdown']}) +
    p('Read <code>data.markdown</code> from the JSON response. Asking for <code>formats: ["html"]</code> returns rendered HTML instead. To save the Markdown without the JSON envelope, follow the '+link(fileGuide,'Python or Node.js file example')+'.')) +
  section('limits','Check for lost structure',
    p('The local converter simplifies tables and embedded media. Check a row that contains both a label and a value. If they no longer appear together, keep the original HTML for that table. A script tag in saved HTML cannot supply text that only appears after the script runs. For that case, '+link(renderedGuide,'test the rendered webpage')+'.'));

bodies[renderedGuide] =
  p('A page can return HTTP 200 before its article appears. Test a webpage to Markdown API with a sentence that only exists after JavaScript runs. That gives you a way to tell a complete result from an empty page layout.') +
  section('render','Fetch a page that changes after load',
    p('The '+link(fixture,'public test page')+' starts with a heading and a link. A short script fills an empty element with a marker. Set your '+link('/docs/quickstart#api-key','API key')+' in the terminal and run this one-credit example.') +
    request('scrape',{url:fixture,formats:['markdown'],gotoOptions:{waitUntil:'networkidle2',timeout:30000}}) +
    p('The example spells out the default navigation settings. The timeout is an upper limit in milliseconds. A browser can finish much sooner.')) +
  section('verify','Verify the text that JavaScript added',
    p('Look inside <code>data.markdown</code> for all three signals. A Markdown serializer may escape the underscores in the last one.') +
    table(['Expected content','What it checks'],[
      ['<code># Native engine fixture</code>','The main heading was preserved.'],
      ['<code>[Second test page](https://fixtures.aihackr.com/second)</code>','A relative link became an absolute link.'],
      ['<code>BROWSER_EXECUTED_JAVASCRIPT_42</code>','The delayed text was present when the browser read the page.']
    ]) +
    p('For your own page, replace the marker with a stable phrase from the actual article. A company name in the site header can match even when the article fails to load.')) +
  section('navigation','Choose a navigation setting',
    table(['waitUntil','When to try it','What to check'],[
      ['domcontentloaded','The article is in the initial HTML.','An early read can miss later JavaScript updates.'],
      ['load','The page fills in its content during the load event.','An asynchronous data request may still be running.'],
      ['networkidle2','Start here for pages that fetch data after load.','Check a specific sentence from the loaded content.'],
      ['networkidle0','The page makes a small number of requests that all finish.','Continuous background traffic may cause a timeout.']
    ]) +
    p('Try one change at a time. If navigation times out, the '+link('/docs/scrape#parameters','Scrape API')+' accepts a timeout between 1,000 and 45,000 milliseconds. Increasing it cannot force a page to complete or trigger a button click.')) +
  section('diagnose','If the article is still missing',
    p('Compare the returned <code>data.metadata.url</code> with the page you expected. A redirect can land on a home page. Check the same URL while signed out. If the article is available there, inspect the rendered HTML in a separate request with <code>formats: ["html"]</code>. That request uses another credit on success.') +
    p('If the HTML contains the article but Markdown omits it, preserve the HTML and check the '+link('/docs/html-to-markdown-api#limits','conversion limits')+'. Leave login-only pages out of the collection.'));

bodies['/docs/markdown-scraper-api'] =
  p('Use the Markdown scraper API for a list of URLs you already know, such as two release notes on different sites. Send one <code>POST /v2/scrape</code> request per distinct URL. Use '+link('/docs/crawl','Crawl')+' when you want to discover linked pages from one starting point.') +
  section('run','Scrape two pages into a JSON Lines file',
    p('Set '+link('/docs/quickstart#api-key','AIHACKR_API_KEY')+' in your terminal. Save the code as <code>scrape-list.mjs</code> and run <code>node scrape-list.mjs &gt; pages.jsonl</code> in a new directory with Node.js 22 or newer. Each successful page costs one credit. The two examples use at most two credits.') +
    code(`const key = process.env.AIHACKR_API_KEY;
if (!key) throw new Error("Set AIHACKR_API_KEY first");
const urls = new Set([
  "https://fixtures.aihackr.com/",
  "https://fixtures.aihackr.com/second"
]);

for (const url of urls) {
  const response = await fetch("https://aihackr.com/v2/scrape", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ url, formats: ["markdown"] }),
    signal: AbortSignal.timeout(60000)
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    console.error(url, response.status, detail?.error?.code,
      response.headers.get("Retry-After") ?? "");
    process.exitCode = 1;
    if (response.status === 404 || detail?.error?.code === "TARGET_ERROR") continue;
    break;
  }
  const { success, data } = await response.json();
  if (!success || typeof data?.markdown !== "string" || !data.markdown.trim()) {
    console.error(url, "Empty result");
    process.exitCode = 1;
    continue;
  }
  const { sourceURL, url: finalURL, observedAt } = data.metadata;
  console.log(JSON.stringify({ sourceURL, finalURL, observedAt, markdown: data.markdown }));
}`,'JavaScript')) +
  section('inspect','Read the records back',
    p('The script writes one JSON object per successful page to standard output. Diagnostic messages go to standard error, so a failed URL cannot turn into a document in the file. A repeated URL string appears only once in the set.') +
    p('Save this check as <code>read-pages.mjs</code> and run <code>node read-pages.mjs</code> beside the file. You should see two addresses with nonzero character counts. The exact counts depend on the source pages.') +
    code(`import { readFile } from "node:fs/promises";
const lines = (await readFile("pages.jsonl", "utf8")).trim().split(/\\r?\\n/);
for (const line of lines.filter(Boolean)) {
  const page = JSON.parse(line);
  console.log(page.sourceURL, page.markdown.length);
}`,'JavaScript')) +
  section('recover','Resume a partial run',
    list(['For an empty result, inspect the URL and '+link(renderedGuide+'#verify','check the rendered content')+' before trying it again.',
      'For a rejected key or exhausted credits, fix the account issue before restarting. For HTTP 429, follow the '+link('/docs/errors#http-429','retry guidance')+'.',
      'Compare your input list with the saved source URLs. Run only the missing ones and write to a new file. A second redirect to the same filename can overwrite the first run.']) +
    p('Two input URLs can redirect to the same final page. Check <code>finalURL</code> and compare the text before removing duplicates. Keep both source addresses if you need an audit trail.'));

bodies['/docs/how-to-choose-a-url-to-markdown-api-for-rag'] =
  p('Choose the API that produces the most answers you can verify against the source at a cost you can sustain. Test the same URLs with the same questions and retrieval settings. A long Markdown file can still lose the one row your reader needs.') +
  section('sample','Build a small test set',
    p('Take five public pages you have permission to process. Write the expected answer and its source URL before running either API. Include one page where the correct outcome is to skip the document.') +
    table(['Page','Question to ask','Pass condition'],[
      ['Pricing table','Which plan includes 100 requests?','The plan name, quantity and billing period stay together.'],
      ['API reference','Which parameter changes the timeout?','The parameter, unit and example value survive conversion.'],
      ['JavaScript article','What does the last paragraph say?','A sentence added after load is present.'],
      ['Redirected guide','Where is the replacement guide?','The recorded final URL points to the right guide.'],
      ['Missing page','Can this page support an answer?','The ingestion step stores no document.']
    ]) +
    p('For a repeatable JavaScript check, use the '+link(renderedGuide+'#verify','delayed text example')+'. For the table check, choose a row with a neighboring plan that has a different allowance. That makes a shifted column easy to spot.')) +
  section('retrieval','Separate conversion errors from retrieval errors',
    p('Keep the Markdown, requested URL, final URL and timestamp for each run. Search the raw Markdown for the expected answer. If it is missing there, tuning the embedding model cannot recover it.') +
    p('Next, split the documents using the same chunk size and overlap. Use the same embedding model and retrieval settings for each candidate. Ask the original questions and inspect the first three passages. Give a question one point only when a passage contains the right answer and links to the right page.') +
    p('For example, a passage that says “100 requests” without the plan name fails. If both values occur together in the original Markdown, change the chunk boundary and retest both candidates. The '+link('/blog/web-data-for-rag','source-aware RAG walkthrough')+' shows how to retain citations while splitting text.')) +
  section('score','Calculate the cost per usable page',
    p('Divide the full cost of the test, including billed retries, by the number of distinct pages that passed the checks. If none passed, record the run as failed. The following numbers are illustrative and use the same ten answerable pages for both candidates.') +
    table(['Measure','API A','API B'],[
      ['Total test cost','$0.12','$0.16'],
      ['Usable pages','6 of 10','9 of 10'],
      ['Cost per usable page','$0.020','$0.018 rounded']
    ]) +
    p('API B costs more for the run but less for each usable result. Track incorrect citations and documents admitted from error pages separately. A low average cost can hide either problem.')) +
  section('decision','Decide what would rule an API out',
    p('Set the minimum acceptable coverage and citation accuracy before comparing results. Exclude candidates that index error pages or fail a required source type. Repeat the comparison after a content update to see whether saved citations still lead to the right information.') +
    p('To test AIHackr, '+link(fileGuide,'save the Markdown and source record')+' for each candidate page. Each successful single-page scrape uses one credit. Record the credits used and apply your actual plan cost before comparing with a provider that bills in dollars.'));

bodies['/docs/convert-webpage-to-markdown'] =
  p('Open the '+link('/tools/website-to-markdown','website to Markdown converter')+' and choose the input you have. You can practice with the built-in sample before using a credit on a live page.') +
  section('practice','Try the sample for free',
    p('Choose <strong>Restore example</strong> to load the sample article. The result should include the heading “Page one” and a link labeled “documentation”. Edit the text inside the heading and select <strong>Process locally</strong> to see it change.') +
    p('This button reads the HTML source box. Changing the URL alone changes how relative links resolve. It does not fetch a different page. Local conversion accepts up to 200,000 input characters.')) +
  section('live','Convert a webpage from its address',
    list(['Sign in to AIHackr and open the '+link('/tools/website-to-markdown','converter')+'.',
      'Replace <strong>Public or base URL</strong> with a full address, including <code>https://</code>. To practice, try <code>https://fixtures.aihackr.com/</code>.',
      'Choose <strong>Read live URL · 1 credit</strong>. This reads the rendered HTML of the public page and converts it in the tab.',
      'Wait for <strong>Result ready</strong>. For the practice URL, look for “Native engine fixture” and the link “Second test page”.']) +
    p('A successful live read uses one credit, even when the returned HTML is too large for the local converter. If you already have a copy of the HTML, use '+link('/tools/html-to-markdown','pasted HTML conversion')+' instead.')) +
  section('save','Download the Markdown file',
    p('Choose <strong>Download</strong> to save <code>website-to-markdown.md</code>, or use <strong>Copy result</strong> to paste the text into your notes. Keep the original page address with the file so you can check it later.') +
    p('Open the file in a Markdown viewer. Look for the page title, a complete paragraph near the end and a working link. For a table, check that a label and its value still appear together. A flattened table can change the meaning of a row.')) +
  section('next','When to switch to a script',
    p('For one page, the downloaded file may be all you need. To write the source URL and time alongside every file, use the '+link(fileGuide,'URL to Markdown API')+'. For a list of known pages, follow the '+link('/docs/markdown-scraper-api','multi-page scraping example')+'. The API produces Markdown directly, so spacing and formatting can differ from the converter’s browser output.'));
