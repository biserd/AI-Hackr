# Developer activation and retention

Keep the headline conversion as the first successful customer scrape. The existing operator POST /api/internal/activation walks settled ledger entries, counts each user once across playground, REST and MCP and excludes the reviewer, company addresses and designated staff or tests. Preserve the private exclusion list. A demonstration, sign-in, zero-unit failure, map, crawl or extraction never increments this metric.

## Measurement

| Stage | Observation | Limitation |
|---|---|---|
| Search | Search Console page, query, country, device, CTR and position | Separate from vendor estimates |
| Landing | Public page load, allowlisted path and referral category | Repeated visits count. No user-level attribution |
| Demonstration | Start, completion, tool success, copy, workflow download, signup or upgrade intent | Local conversions and cached examples are separate from live usage |
| Registration | Verified new account in the directory transaction | Sign-in to an existing account creates no signup |
| Activation | First successful billed operation and elapsed time since observed signup | Includes any supported operation. Different from the primary scrape KPI |
| Integration | Key creation, OAuth grant, successful REST key, session or MCP call | Discovery is never counted as a successful tool call |
| Retention | Repeat calls, rolling 7 and 30 UTC dates, exact day 7 and 30 after first success | Restrict retention denominators to fully observed eligible cohorts |
| Monetization | Active plan values, activation of paid status, grant and revocation units, upgrades and cancellations | List-price MRR excludes billing holds. Reconcile cash and grants separately |

Use internal/report.mjs from a private server-side environment with AIHACKR_OPERATOR_KEY and comma-separated AIHACKR_ACTIVATION_EXCLUDE. Default origin is staging. Pass --production only when live reporting is available. The script follows bounded cursors and writes only aggregate output to internal/reports/dashboard.html. The new operator route requires the operator bearer. Account keys, cookies and OAuth cannot access it. Keep operator material, local snapshots and private performance data outside the public project. The HTML dashboard has an offline CSP. Use the approved private baseline until rollout. Missing observations are not zero conversions.

Counters accept only fixed public paths and categories. The browser omits credentials and the referrer and respects GPC and Do Not Track. A day-scoped network hash limits abuse. The server rejects unknown fields. No target URL, key, token, prompt or retrieved content belongs in marketing signals. Never export personal data to an AI provider for this analysis. Counters have a 62-day expiration. Activity day maps are bounded by pruning on subsequent writes. Milestones and preferences remain account records. Attribution across anonymous and signed-in traffic is deliberately aggregate. Registration per page load is a proxy. Measure true visitor or first-session conversion only with an approved first-party cohort definition and privacy review.

## Experiments

The default is a cached demonstration before registration. The anonymous provider budget is zero. Custom URLs populate a reviewable live form. Live tools use session credentials. A workspace can choose API, language and MCP setup. web/growth.mjs contains release-level switches for registration first, API first, reminder percentage and contextual messaging. Do not vary multiple treatments at once. Keep current monthly billing, no annual option and no manipulative prompts. Paid credits and free reset times are displayed separately. The recurring workflow link leads to an estimator. High-cost actions show credits before submission.

Collect a baseline for at least one fully observed cohort. Compare equivalent device and traffic mixes. Confirm first successful authenticated request under 60 seconds, then test a 30% relative increase in first-session activation and 20% relative registration lift using a stable denominator and uncertainty bounds. If counts are too small, retain the control. A 30-minute window is only a proxy for the first session. Verify at least 95% successful processing across a fresh, permitted fixture set, deduplicated by operation. Predeclare exclusions for robots denial, nonpublic targets and invalid requests. Include eligible timeouts as failures. Reconcile all paid grant and adjustment IDs against Stripe before claiming 100% coverage. Calculate churn from opening subscribers and that same group's losses. Leave LTV blank without complete paid histories.

## Consent

The overview checkbox stores an explicit preference under the signed-in account. Clearing it unsubscribes. The lifecycle selector considers welcome, help after one day, first success, key creation, OAuth connection, half or 80% free use, exhaustion, two-week inactivity and cancellation. Aggregate previews have no delivery action. Candidate suppression uses seven days between messages and 30 days between repeats given send history. Outbound campaigns remain disabled. Before enabling a sender, implement atomic send reservations and delivery receipts, signed one-click unsubscribe, consent recheck immediately before sending, suppression and bounce handling, and obtain approved content and delivery authorization. Transactional sign-in remains separate.
