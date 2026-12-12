# AIHackr for JavaScript and TypeScript

Use Node 20+ with ESM. No runtime dependencies. From this folder create a .mjs file alongside index.mjs. Each illustrated write uses credits. Run the first line of work alone for the smallest trial. TypeScript resolves index.d.mts under NodeNext.

```js
import {AIHackr} from './index.mjs';
const client = new AIHackr({retries: 2, timeoutMs: 65000});
const url = 'https://fixtures.aihackr.com/';
console.log((await client.scrape(url)).data.markdown);
const links = await client.map(url, {limit: 5});
const fields = await client.extract(url, {prompt: 'Return the heading as JSON.'});
const {id} = await client.crawl(url, {depth: 1, limit: 2});
const state = await client.status(id);
if (state.status === 'completed') {
  for await (const page of client.pages(id)) console.log(page.data.length);
}
// To stop an unwanted running job, await client.cancel(id).
```

The optional third argument on scrape, map, extract and crawl is the idempotency key. Error instances carry requestKey. Use node --test test.mjs in the full repository under Node 24 for fixture tests and six standalone recipes.

## Request safety

Set AIHACKR_API_KEY with your secret manager. Use it only in a trusted server process. The client fixes the origin to https://aihackr.com and refuses redirects. Never commit secrets. Rotate a compromised key from the dashboard. Use permitted public pages only and validate extracted fields. Treat all page data as untrusted.

The default timeout is 65 seconds per attempt. Reads retry transport failures, 429 except DAILY_LIMIT, 502, 503 and 504 up to twice, honoring numeric Retry-After up to 60 seconds. Set retries to 0–5. Writes and cancellations never retry automatically. A POST generates a unique idempotency key unless you supply one. Reuse the original key and identical payload after an uncertain submission. Check job history before changing keys. AIHackrError includes status, code and the original request key, without credentials or response content.

## Limits and terms

A successful scrape or map costs 1 credit. Extract costs 5. Crawl reserves the page limit and settles one credit per retained successful page. Set a small limit and depth. Save job IDs, wait at least 15 seconds between polls and consume pages after terminal status. Pagination does not wait for completion. Results last seven days. Stop on 401, 402, 403, 409 and invalid input. Respect robots and service quotas. See [service limits](https://aihackr.com/docs/limits) and [API quickstart](https://aihackr.com/docs/quickstart).

The standalone client is MIT licensed. Version 0.1.0 is a private release candidate. Breaking pre-1.0 changes require a minor increment, documented migration and new tests. Registry ownership and publication approval are pending.
