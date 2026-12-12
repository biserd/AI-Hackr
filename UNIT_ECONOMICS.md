# Unit economics and capacity

## Commercial constraint

DAILY_PAGE_LIMIT is 1,000 in the AIHackr configuration. It is a shared application admission limit. Do not confuse it with [Cloudflare Browser Run limits](https://developers.cloudflare.com/browser-run/limits/). Quick Actions list 30 requests a second by default on paid Workers. Check the actual account and endpoint limits before increasing traffic. At most 30,000 attempted pages fit a 30-day month at the current ceiling, before error, reservation and timing effects.

| Plan | Monthly price | Recurring paid | Free | Total credits | Share of 30,000 in basic reads |
|---|---:|---:|---:|---:|---:|
| Free | $0 | 0 | 1,200 | 1,200 | 4% |
| Starter | $7 | 3,000 | 1,200 | 4,200 | 14% |
| Builder | $15 | 7,500 | 1,200 | 8,700 | 29% |
| Scale | $29 | 20,000 | 1,200 | 21,200 | 70.7% |

One Scale plus one Builder account would use 29,900 attempts if both spend their full allowances on basic reads with no failures. Two Scale accounts cannot do so within the present cap. At 90% success, one Scale account alone needs about 23,556 attempts or 78.5% of the pool. A burst, a crawl reserving its full limit or a few large free users can also exhaust a day. A price increase would not solve this capacity constraint.

## How the ledger works

Free monthly grants renew on the first UTC day. Eligible invoice grants are separate and expire on the paid period date. Grants with the earliest expiration are consumed first. Original trial balances and legacy subscribers can differ from current examples. The ledger counts 1 for a successful scrape or map, 5 for extraction and 1 per retained successful crawl page. A crawl reserves its page limit and returns unused credits after terminal reconciliation. Its global admission budget is deliberately conservative. It reserves the full requested page count even if the provider visits fewer pages. A provider failure can consume time even when the customer's hold is released.

Customer credit and global page checks now share the same directory transaction. A duplicate hold returns before capacity admission. Failed holds cannot consume the global allowance. The existing workspace throttle counts attempted submissions including rejected ones. A user can reserve 200 pages per five-minute window, start at most two simultaneous crawls and make up to three concurrent requests and 30 engine operations per minute. The new burst bound needs a customer impact review before rollout. There are no guaranteed paid lanes or global round-robin queue. Existing per-workspace job records and Durable Object alarms reconcile the provider queue. Poll retries back off from 15 seconds to 480 seconds. Do not resubmit an uncertain crawl. Three provider failures open a temporary, in-memory one-minute breaker per active workspace. Process eviction clears this breaker. Status and cleanup can still proceed.

Structured warning AIHACKR_CAPACITY at 80%, 95% and 100% reports UTC date and threshold. AIHACKR_BROWSER_DEGRADED reports a status code. The offline dashboard marks high usage. Configure an approved alert destination separately. If capacity crosses 80%, examine failed milliseconds, holds and traffic before promotion. At 95% postpone discretionary tests. At 100% allow the UTC reset and reconcile active jobs. Do not silently raise limits or promise paid priority.

## Cost model

[Quick Actions pricing](https://developers.cloudflare.com/browser-run/pricing/) on paid Workers includes 10 pooled browser hours per month and lists $0.09 per additional hour. Model marginal cost at $0.000025 per browser second. [Worker](https://developers.cloudflare.com/workers/platform/pricing/) and [Durable Object](https://developers.cloudflare.com/durable-objects/platform/pricing/) allowances are shared. Allocate the actual share of each invoice once. Include [Stripe payment processing](https://stripe.com/pricing) and [Stripe Billing](https://stripe.com/billing/pricing) at actual contract rates. The example uses 2.9% plus $0.30 and 0.7% Billing for a single US card payment. Cross-border fees, disputes, taxes and negotiated terms can differ. Rates reviewed December 12, 2026.

The offline dashboard in internal/dashboard.html models five seconds per attempt, 10% failures, $0.00001 each per attempt for Workers, database and storage, $0.001 extra for an extraction attempt, zero extra Queue service and $0.05 fixed allocation per account. These are sensitivity inputs. No measured AI invoice, account-specific tariff or per-tenant allocation was provided. No distinct LLM Margin integration or billed inference stream is required. Use the actual inference allocation if one is reconciled.

| All credits spent on reads | Estimated infrastructure | Estimated payment fees | Estimated monthly contribution |
|---|---:|---:|---:|
| Free | $0.26 | $0.00 | −$0.26 |
| Starter | $0.77 | $0.55 | $5.67 |
| Builder | $1.55 | $0.84 | $12.61 |
| Scale | $3.70 | $1.34 | $23.95 |

At those assumptions a successful read costs $0.000172 and extraction $0.001283 before fixed costs. Divide variable costs by success probability to include failed attempts. At full Scale use the variable cost budget is about $0.00130 per credit after the example fees and fixed cost. Compare actual cost per extraction against five times that amount. Free usage and acquisition spending must also be funded from the paid pool. Positive net scenarios do not establish profitability.

## Reconciliation

Quick Actions report [X-Browser-Ms-Used](https://developers.cloudflare.com/browser-run/quick-actions/). The workspace forwards only duration at settlement. For crawls use terminal browserSecondsUsed once. Record successful and failed attempts, coverage and operation totals. Missing values stay missing. Divide all measured seconds for an operation, including failed attempts, by successful operations only when coverage is complete. Crawl cost in this report is per successful job. Cross-check retained pages with ledger units before reporting cost per page.

Export aggregate monthly charges for browser execution including failed attempts, extraction inference, Worker CPU/requests, database reads and writes, stored bytes, queues, email and auth, payments and other overhead. Reconcile to invoices, allocate shared costs by measured driver, subtract credits once, and divide by actual active customers for blended customer cost. Report gross contribution as recognized revenue less allocated costs. MRR less monthly costs in the dashboard is a run-rate proxy. Churn, lifetime value, field success rates and full costs remain unverified. Do not scale acquisition until source coverage, subscription attribution, capacity and tier margins have been verified in production.
