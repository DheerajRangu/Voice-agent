"""Bounded, read-only loopback readiness smoke test."""

import asyncio
import time
import httpx


async def run():
    async with httpx.AsyncClient(
        base_url="http://127.0.0.1:8017", trust_env=False, timeout=5
    ) as client:

        async def worker():
            results = []
            for _ in range(20):
                start = time.perf_counter()
                response = await client.get("/api/health")
                response.raise_for_status()
                if response.json() != {"ready": True}:
                    raise RuntimeError("Unexpected readiness response")
                results.append((time.perf_counter() - start) * 1000)
            return results

        start = time.perf_counter()
        times = sorted(
            x
            for group in await asyncio.gather(*(worker() for _ in range(5)))
            for x in group
        )
        print(
            f"100 requests, concurrency 5, elapsed {time.perf_counter()-start:.2f}s, median {times[49]:.1f}ms, p95 {times[94]:.1f}ms"
        )


if __name__ == "__main__":
    asyncio.run(run())
