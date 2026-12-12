# AIHackr growth release

Private preview, December 12, 2026. Base e978063. The decision is whether a developer can turn a page into useful data, repeat the job and pay enough to sustain it. Keep distribution limited until capacity and real costs are understood.

## Before and after

| Area | Live baseline | Private preview |
|---|---|---|
| Homepage | Generic headline, sign-in before a useful result, unavailable Search tab | Benefit-led headline, labeled quickstart excerpt, Markdown, links and request switcher, copy and direct custom URL handoff |
| Acquisition | 28 public URLs, four blog articles, no free tools hub | 57 public URLs. Ten functional tools, five comparisons, eight integration recipes, three hubs and three new developer docs |
| Activation | One ledger-derived first-scrape count | Preserve that primary conversion. Measure registration to success, first API key, first REST and MCP, repeat use and retention separately |
| Developer adoption | Existing REST, remote MCP, Postman assets and plugin | Downloadable OpenAPI, 18 examples, two client packages, six runnable use cases and seven importable n8n templates |
| Economics | Shared page budget could be used before a customer hold succeeded | Atomic customer credit and global capacity check, per-customer burst budget, warnings, transient provider breaker, retry delays and measured usage when reported |
| Lifecycle | Transactional sign-in | Separate optional consent and unsubscribe, private event previews only |
| Distribution | Daily checks with previously authorized direct publication | Same daily and weekly cadence. Each public release, submission, or communication now needs human approval |

## Architecture and risks

Worker HTML is generated at build time and served from static assets. Public route and CSP rules stay in cloudflare/public-site.mjs. The Worker dispatches to a single account directory and one BrowserWorkspace Durable Object per authenticated tenant. SQLite-backed storage holds grants, jobs and ledger records. Browser Run Quick Actions handle page formats. The managed crawl service and existing Durable Object alarms handle asynchronous jobs. Do not deploy a second database, browser pool, growth service or analytics vendor for this release.

Account codes expire and are rate limited. Session mutations are same-origin. Keys are hashed, revocable and shown at creation. The OAuth server uses scoped grants, resource binding, PKCE and refresh tokens. Browser work and tenant results share the same workspace boundary. No public execution path was added. Existing legacy container exports return 410. Keep class names and migrations until Cloudflare storage retirement is separately verified. Unsupported web search remains absent from the product flow. No new Firecrawl dependency was added to serving traffic.

Only public HTTP(S) pages are eligible. Input DNS validation, private-address rejection, manual robots redirects, final URL validation, provider credential separation, restricted options and workspace access checks remain in force. Browser-managed intermediate redirects and subresources still rely on provider isolation. Do not claim a separate inspection of each network hop. HTML results remain untrusted. Local parsing uses inert templates and text output. Keep downloaded content separate from agent instructions. Never accept credentials, execute customer HTML or weaken access controls to improve a success metric.

The original retained-result period is seven days. Review expiration of ancillary keys, ledger URLs, inactive-account deletion, privacy language and provider controls before broader rollout. Signing keys, operator credentials, and Stripe test or live keys stay outside assets and source. Signature and replay checks, invoice-based grants and billing holds remain authoritative. A release cannot rely on synthetic checkout evidence alone.

## Intent map

| Search task | First destination | Follow-up and evidence |
|---|---|---|
| Web scraping API | / | See cached output and start a permitted live read |
| URL to Markdown API | /blog/website-to-markdown-api | Retain the tested tutorial title, add quality checks and the converter link |
| Website to Markdown, text, HTML, JSON and links | /tools | Distinct utilities and examples. Watch for cannibalization of the API tutorial |
| Firecrawl pricing and alternative | /compare/firecrawl | Compare the same workload. Use /docs/migration for implementation differences |
| JavaScript rendering and bounded crawling | /docs/scrape and /docs/crawl | Limits, status, cancellation and evidence of retained pages |
| RAG, chunking and citations | /blog/web-data-for-rag | n8n article chunks, LangChain and LlamaIndex recipes |
| Hosted web scraping MCP server and OAuth | /docs/mcp | Client setup recipes and signed first call |
| Cloudflare Browser Run and Workers | /integrations/cloudflare | Managed rendering and measured cost per usable page |
| Python, Node, TypeScript and cURL | /docs/reference and /docs/sdks | Copy a request, then install only verified packages |

The owner-supplied December 12 Alexandria estimates indicate limited reach compared with Firecrawl and Jina. Treat estimated volume and traffic as prioritization hints. Use Search Console for the actual query, page and device baseline. Use settled customer activity for business impact. The private report keeps performance and billing figures out of the public source tree.

## Technical SEO and QA

The current preview verifier passes 57 unique canonical pages including 13 searchable docs. All pages are reachable from the homepage through HTML links. The build validates one H1, unique titles and descriptions, social metadata and image size, JSON-LD, CSP hashes, links, anchors, sitemap and RSS. Tools include SoftwareApplication markup. Articles use BlogPosting. The sitemap excludes private routes. The production host allows public crawling and has canonical redirects. Preview hosts disallow indexing. Existing robots exclusions do not substitute for authentication.

The retired leaderboard, stack/vercel and stack/apollo-io paths returned HTTP 404 on December 12. Their historical intent differs from a data API. Retain genuine 404s pending evidence of valuable inbound links and a matching replacement. Review individual links before redirecting. Both public guides answered HTTP 200. A live response is not proof of indexing. Check Search Console after release, especially migration discovery and which URL Google chooses for each Markdown intent.

Run locally on Node 24 with Python 3.10+, curl and Chrome. No credentials are needed for the test fixtures.

```sh
npm --prefix cloudflare ci --ignore-scripts
node cloudflare/scripts/verify-source.mjs
node cloudflare/scripts/build.mjs
node cloudflare/scripts/verify-site.mjs
node --test cloudflare/test/*.test.mjs sdk/javascript/test.mjs
python -B sdk/python/test_client.py
node cloudflare/node_modules/typescript/bin/tsc --noEmit --strict --module nodenext --target es2022 sdk/javascript/check.mts
npm --prefix cloudflare audit --omit=dev --audit-level=high
node cloudflare/node_modules/wrangler/bin/wrangler.js deploy --dry-run --outdir cloudflare/reports/bundle --env staging
node cloudflare/test/bundle-preview.mjs
```

For the browser harness install playwright-core and @axe-core/playwright in an isolated test directory. Set NODE_PATH to its node_modules, CHROME to the local executable and FULL_QA to 1. Run `node cloudflare/test/preview.mjs`. It serves local assets through the production route handler, blocks external browser requests and uses fixture session data. Screenshots and results go under cloudflare/reports/preview. Keep reports private.

Local checks passed 72 Node tests and three Python tests, TypeScript compilation, package assembly checks, dependency audit and the staging bundle dry run. Chrome rendered 57 URLs at 390 and 1440 pixels. Five representative routes passed automated WCAG 2 A/AA and 2.1 A/AA scans at both widths. This is a sampled accessibility check. Manual assistive technology review and field Core Web Vitals remain open. See the private report for exact timings and outcomes.

## Decisions and first 30 days

1. **Days 1–7**. Reconcile the browser and inference invoices, exercise real staging limits and Stripe sandbox events, validate first-party notices and rate limits, and run accessibility and opt-out checks. Start a baseline cohort before enabling any experiment.
2. **Days 8–14**. After approval release the homepage, reference and four priority tools. Start with Markdown and plain text. Verify sitemap processing and URL Inspection. Publish only comparisons whose sources, unit definitions and examples still hold.
3. **Days 15–21**. Run each recipe in its named client, import templates in a disposable n8n instance and verify package names. Keep unverified client recipes labeled preview. Approve distribution individually.
4. **Days 22–30**. Check repeat use, paid grants, retention and real contribution. Decide on usage reminders and optional lifecycle delivery only with consent evidence and owner approval. Defer broad promotion if the budget constrains normal paid usage.

## Release and rollback

The existing staging and production gates are untouched. For a candidate, record current deployment versions and digests. Rebuild, run the checks above and verify staging against the exact source. Exercise cloudflare/test/live.mjs, accounts-live.mjs, oauth-public-live.mjs, oauth-live.mjs and site-live.mjs, retained-result recovery after staging redeploy and the full Stripe sandbox subscription suite. Use isolated staging accounts and the repository billing runbook. Confirm a single positive settlement under retries and correct provider reservations. Check customer recovery, cancellation, invoicing and ledger balances before launch.

Use cloudflare/scripts/record-gate.mjs with genuine current-source receipts and AIHACKR_STAGING_VERSION. Do not reuse the pre-change gate. With explicit owner approval for the exact public release, push a reviewed branch, require green GitHub checks and use the normal gated production flow. Verify deployed HTML, sitemap, redirects, assets, CSP, OAuth discovery, unauthenticated rejection, operator-only summary and real customer flows against aihackr.com. Request indexing only for approved canonical URLs.

Rollback on erroneous billing, authorization, crawler access, broken signup or sustained provider errors. Stop promotion, restore the recorded previous Worker and matching assets through Cloudflare version rollback, and rerun read-only health and discovery checks. No binding or database migration is required. Do not delete ledger entries, revoke paid credits, restore stale balances, or replay invoices to undo presentation changes. Drain existing job holds and reconcile any discrepancy by operation and invoice ID. Preserve the audit trail and the new consent preferences.
