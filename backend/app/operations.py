"""Bounded per-worker telemetry. Never collect raw paths, bodies or identifiers."""

import os
import secrets
import time
from collections import Counter, OrderedDict, deque

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse, PlainTextResponse

buckets = OrderedDict()
counts = Counter()
elapsed = 0.0


def throttled(host):
    now = time.monotonic()
    while buckets and next(iter(buckets.values()))[-1] <= now - 60:
        buckets.popitem(last=False)
    if host not in buckets and len(buckets) >= 4096:
        return True
    queue = buckets.setdefault(host, deque())
    while queue and queue[0] <= now - 60:
        queue.popleft()
    if len(queue) >= 15:
        return True
    queue.append(now)
    buckets.move_to_end(host)
    return False


async def metrics(request: Request):
    key = os.getenv("METRICS_TOKEN")
    if not key or not secrets.compare_digest(
        request.headers.get("authorization", "").encode(), ("Bearer " + key).encode()
    ):
        raise HTTPException(404)
    lines = [
        f'rrex_http_requests_total{{status="{code}"}} {n}' for code, n in counts.items()
    ]
    lines.append(f"rrex_http_response_start_seconds_sum {elapsed:.6f}")
    lines.append(f"rrex_http_response_start_seconds_count {sum(counts.values())}")
    return PlainTextResponse("\n".join(lines) + "\n")


async def checked(request, call_next):
    if request.method not in {"GET", "HEAD"}:
        origin = os.getenv("APP_ORIGIN")
        if (
            request.headers.get("x-rrex") != "1"
            or request.headers.get("sec-fetch-site") == "cross-site"
            or (origin and request.headers.get("origin") != origin)
        ):
            return JSONResponse({"detail": "Invalid request origin"}, 403)
        limit = (
            5000000
            if request.url.path.startswith("/api/knowledge/preview/")
            else 512000
        )
        length = request.headers.get("content-length", "0")
        if (
            not length.isascii()
            or not length.isdecimal()
            or len(length) > 12
            or "transfer-encoding" in request.headers
        ):
            return JSONResponse({"detail": "A fixed body length is required"}, 411)
        if int(length) > limit:
            return JSONResponse({"detail": "Request too large"}, 413)
        if request.url.path in {"/api/login", "/api/register"} and throttled(
            request.client.host
        ):
            return JSONResponse({"detail": "Try again in one minute"}, 429)
    return await call_next(request)


async def protect(request, call_next):
    global elapsed
    start = time.monotonic()
    status = 500
    try:
        response = await checked(request, call_next)
        status = response.status_code
        response.headers.update(
            {
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
                "Referrer-Policy": "no-referrer",
                "X-Frame-Options": "DENY",
            }
        )
        return response
    finally:
        elapsed += time.monotonic() - start
        counts[status] += 1
