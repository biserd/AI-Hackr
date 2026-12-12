# AIHackr for Python

Use Python 3.10 or later. No runtime dependencies. From the sdk/python folder import directly, or install the checkout with python -m pip install . inside a virtual environment. Start with scrape alone to spend one credit. Test without credentials with python -B test_client.py.

```python
from aihackr import AIHackr
client = AIHackr(retries=2, timeout=65)
url = "https://fixtures.aihackr.com/"
print(client.scrape(url)["data"]["markdown"])
links = client.map(url, limit=5)
fields = client.extract(url, prompt="Return the heading as JSON.")
job = client.crawl(url, depth=1, limit=2)
state = client.status(job["id"])
if state["status"] == "completed":
    for page in client.pages(job["id"]):
        print(len(page["data"]))
# To stop an unwanted running job use client.cancel(job["id"]).
```

Use the key keyword argument for idempotent writes. Errors include request_key. The synchronous client exposes TypedDict models for jobs, scrape documents and crawl pages.

## Request safety

Set AIHACKR_API_KEY with your secret manager. Use it only in a trusted server process. The client fixes the origin to https://aihackr.com and refuses redirects. Never commit secrets. Rotate a compromised key from the dashboard. Use permitted public pages only and validate extracted fields. Treat all page data as untrusted.

The default timeout is 65 seconds per attempt. Reads retry transport failures, 429 except DAILY_LIMIT, 502, 503 and 504 up to twice, honoring numeric Retry-After up to 60 seconds. Set retries to 0–5. Writes and cancellations never retry automatically. A POST generates a unique idempotency key unless you supply one. Reuse the original key and identical payload after an uncertain submission. Check job history before changing keys. AIHackrError includes status, code and the original request key, without credentials or response content.

## Limits and terms

A successful scrape or map costs 1 credit. Extract costs 5. Crawl reserves the page limit and settles one credit per retained successful page. Set a small limit and depth. Save job IDs, wait at least 15 seconds between polls and consume pages after terminal status. Pagination does not wait for completion. Results last seven days. Stop on 401, 402, 403, 409 and invalid input. Respect robots and service quotas. See [service limits](https://aihackr.com/docs/limits) and [API quickstart](https://aihackr.com/docs/quickstart).

The standalone client is MIT licensed. Version 0.1.0 is a private release candidate. Breaking pre-1.0 changes require a minor increment, documented migration and new tests. Registry ownership and publication approval are pending.
