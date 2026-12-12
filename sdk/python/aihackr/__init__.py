"""AIHackr synchronous REST client, using only the Python standard library."""
import json
import os
import re
import time
import uuid
from typing import Any, Iterator, TypedDict
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, HTTPRedirectHandler


class Job(TypedDict):
    id: str
    url: str
    success: bool


class Page(TypedDict):
    id: str
    status: str
    data: list[dict[str, Any]]
    next: str | None
    completed: int
    total: int


class Document(TypedDict, total=False):
    markdown: str
    html: str
    links: list[Any]
    metadata: dict[str, Any]


class Scrape(TypedDict):
    success: bool
    data: Document


class AIHackrError(Exception):
    def __init__(self, status: int, code: str, request_key: str | None = None):
        super().__init__(f"AIHackr {status} {code}")
        self.status, self.code, self.request_key = status, code, request_key


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _job(job_id: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9-]{10,80}", job_id):
        raise ValueError("Invalid crawl ID")
    return "/v2/crawl/" + job_id


class AIHackr:
    def __init__(self, api_key: str | None = None, *, retries: int = 2, timeout: float = 65):
        self._key = api_key or os.getenv("AIHACKR_API_KEY")
        if not self._key or re.search(r"\s", self._key):
            raise ValueError("Set AIHACKR_API_KEY")
        if not isinstance(retries, int) or not 0 <= retries <= 5 or not timeout > 0:
            raise ValueError("Invalid retry or timeout setting")
        self._retries, self._timeout = retries, timeout
        self._opener = build_opener(_NoRedirect)

    def _send(self, method: str, path: str, payload=None, key=None) -> Any:
        headers = {"Authorization": "Bearer " + self._key}
        if payload is not None:
            key = key or str(uuid.uuid4())
            if not re.fullmatch(r"[a-zA-Z0-9_-]{16,128}", key):
                raise ValueError("Invalid idempotency key")
            headers.update({"Idempotency-Key": key, "Content-Type": "application/json"})
        body = json.dumps(payload).encode() if payload is not None else None
        req = Request("https://aihackr.com" + path, method=method, data=body, headers=headers)
        for attempt in range(self._retries + 1):
            wait = 0.5 * 2**attempt
            try:
                with self._opener.open(req, timeout=self._timeout) as res:
                    data = json.load(res)
                if not isinstance(data, dict) or data.get("success") is not True:
                    raise AIHackrError(0, "BAD_RESPONSE", key)
                return data
            except HTTPError as exc:
                try:
                    code = json.load(exc)["error"]["code"]
                except (ValueError, KeyError, TypeError):
                    code = "HTTP_ERROR"
                finally:
                    exc.close()
                retry = exc.headers.get("Retry-After", "0")
                wait = max(wait, int(retry)) if retry.isdecimal() else 61
                failure = AIHackrError(exc.code, code, key)
            except (URLError, OSError, ValueError):
                failure = AIHackrError(0, "TRANSPORT", key)
            if (method != "GET" or attempt >= self._retries or wait > 60
                    or failure.status not in (0, 429, 502, 503, 504)
                    or failure.code == "DAILY_LIMIT"):
                raise failure
            time.sleep(wait)

    def scrape(self, url: str, *, key=None, **options) -> Scrape:
        return self._send("POST", "/v2/scrape", dict(options, url=url), key)

    def map(self, url: str, *, limit: int = 20, key=None) -> dict[str, Any]:
        return self._send("POST", "/v2/map", {"url": url, "limit": limit}, key)

    def extract(self, url: str, *, prompt: str | None = None, schema: dict | None = None, key=None) -> dict[str, Any]:
        fields = {k: v for k, v in {"url": url, "prompt": prompt, "schema": schema}.items() if v is not None}
        return self._send("POST", "/v2/extract", fields, key)

    def crawl(self, url: str, *, limit: int = 20, depth: int = 2, key=None, **options) -> Job:
        return self._send("POST", "/v2/crawl", dict(options, url=url, limit=limit, depth=depth), key)

    def status(self, job_id: str, cursor: int = 0) -> Page:
        if type(cursor) is not int or not 0 <= cursor <= 100:
            raise ValueError("Invalid cursor")
        return self._send("GET", f"{_job(job_id)}?cursor={cursor}")

    def pages(self, job_id: str) -> Iterator[Page]:
        cursor = 0
        while True:
            page = self.status(job_id, cursor)
            yield page
            if not page.get("next"):
                break
            match = re.fullmatch(re.escape(_job(job_id)) + r"\?cursor=(\d{1,3})", page["next"])
            if not match or not cursor < int(match[1]) <= 100:
                raise AIHackrError(0, "UNSAFE_CURSOR")
            cursor = int(match[1])

    def cancel(self, job_id: str) -> dict[str, Any]:
        return self._send("DELETE", _job(job_id))
