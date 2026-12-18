# Low-latency multilingual engine · test report

17 December 2026. Apple M3, 8 GiB unified memory, existing Metal Whisper models, local Ollama Qwen3 1.7B, BGE-M3 retrieval and macOS speech. No carrier, cloud inference, GPU rental or model purchase. The results support continued local testing. Generated voice misses the 1.5 s objective.

## First audible response proxy

The previous [baseline](REALTIME_VOICE_REPORT.md) and [new socket results](ENGINE_SOCKET.csv) both measure time from the last synthetic input block to first PCM received through an authenticated ASGI WebSocket, including a 420 ms endpoint pause. Final runs send quiet packets during the pause. The older client slept instead. Neither measures physical speaker output. Each language uses the same open-ended prompt repeated twice. Medians in milliseconds. The latest Hindi rows include the final guard repair. They incurred model inference but played a validated policy reply after rejecting poor model wording.

| Language | Before | Latest | Change | ASR remaining after submit | First token | First phrase | TTS | First server PCM | WER |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| English |2312|2069|−11%|0|572|720|893|1637|0%|
| Hindi |5905|3845|−35%|1444|518|1435|499|3415|57.1%|
| Telugu |6454|4931|−24%|1345|1092|2058|1083|4505|33.3%|
| Telugu-English |6640|4695|−29%|1299|577|1576|1377|4269|83.3%|
| Hindi-English |unmeasured|3220|—|133|559|1710|929|2792|71.4%|

All ten in the final comparison returned audio. Four Hindi or Hindi-English turns required repairs. A technical success therefore cannot be treated as a successful conversation. The Hindi-English repair asked a generic follow-up. Telugu asked about products, missing the delivery context. English asked for delivery details. Only native-speaker testing on varied real input can establish semantic accuracy. Heterogeneous warm state, system contention and small sample counts preclude causal claims and meaningful language-specific socket p95s.

Socket CSV run keys in chronological order:

* **after** repeats the original sleep harness. Medians 1920, 5409, 5245, 4811 and 6361 ms respectively. The Hindi decoder looped and gave WER greater than 100% because of insertions.
* **silence** adds paced silence and speculative final decoding. English, Telugu and Telugu-English above use this run. A double Hindi decode plus a repair attempt took 7416 ms median, exposing redundant work.
* **finalhi** lets speculative recognition retry the Hindi loop once before submit. Three turns at 3949, 4144 and 4717 ms still produced a Hindi instruction echo.
* **higuard** rejects the instruction echo and malformed Hindi question. Hindi and Hindi-English above use this run. Each repair is represented by the exact reply in the CSV.

* **hicache** and **hifixed** replay a separate Hindi-English shop request. Whisper misheard “website” despite 14.3% word error. Repeating the unclear term gave a 3799 ms median. The final policy asks “क्या आप वेबसाइट की बात कर रहे हैं?” before proceeding. The first render took 1472 ms end to end. Repeats took 651 and 981 ms including endpointing, with 228 and 425 ms from submit to PCM. This is a recognition repair, not a measured improvement in raw transcription.

## 150-turn local stage profile

[Raw profile](ENGINE_PROFILE.csv). Each language had 30 serial turns using two synthetic clips, six repetitions of the open prompt and 24 of a common prompt. Their actual routes were counted from observed events. No recognition output was cached. The API test database checked an empty approved-document scope, so no embedding was necessary. PCM timing starts at final recognition and ends when the first complete sentence has been synthesized. It excludes microphone, endpoint pause, transport and playback. These are separate measurements from the socket comparison.

Each latency pair is median / nearest-rank p95 in ms. P95 with six samples equals the maximum. WER is mean normalized word edit rate, not an intent score. Cross-script words can score as errors despite sounding similar. The first five rows are the original run, including poor Hindi, followed by the independent [30-turn Hindi retest](ENGINE_HINDI_RETEST.csv).

| Language | All to PCM | Recognition | Cache hits · to PCM | Model turns · to PCM | Mean WER | No PCM |
|---|---:|---:|---:|---:|---:|---:|
| English |55 / 2377|50 / 124|23 · 52 / 105|6 · 1467 / 7799|8.0%|0/30|
| Hindi initial |424 / 3340|423 / 1215|23 · 394 / 500|6 · 2921 / 6244|77.2%|0/30|
| Hindi-English |2065 / 3120|441 / 547|0 · unavailable|30 · 2065 / 3120|48.6%|0/30|
| Telugu |1461 / 3497|1442 / 1598|23 · 1429 / 1632|6 · 3369 / 3700|33.3%|0/30|
| Telugu-English |1603 / 5114|1575 / 1821|24 · 1579 / 1844|6 · 4273 / 5504|70.0%|0/30|
| Hindi retest |405 / 3324|403 / 1648|23 · 392 / 441|6 · 3278 / 7764|22.9%|0/30|

Initial 150 turns comprised 93 cache hits, three uncached policy renders and 54 model turns. No transport failures were observed. All six Hindi open turns contained corrupted recognition, at least 20% of that group. Fixed scenario scores cannot replace human evaluation. The retest gave better Hindi recognition but slower generated speech. There was no measured cloud comparison.

## Where time went

* Synthetic clip duration 2604 / 3106 ms. Browser VAD samples 20 ms blocks, requires sustained speech and waits 21 or 32 quiet blocks (420 or 640 ms). Fast mode starts decoding after ten very quiet blocks. Resumed activity invalidates that work. The final socket samples overlapped around 260–300 ms including silence already present in generated clips. Zero remaining recognition time means completion before submit. Balanced mode waits for submit.
* Language routing took 0.04 / 0.11 ms. Empty-scope routing and database lookup took 2.17 / 18.58 ms. Prompt construction sampled independently took 0.02 / 0.05 ms. These were minor compared with inference. Retrieval against a populated index needs separate measurement.
* Initial generated medians for English, Hindi, Hindi-English, Telugu and Telugu-English respectively were 170, 432, 220, 315 and 458 ms to first token, then 321, 1063, 932, 1060 and 1343 ms from generation start to first checked phrase. Median speech rendering took 1004, 708, 704, 780 and 1450 ms. Static phrase hits typically took under 0.1 ms to obtain the audio. Recognition still dominates cached Telugu.
* Chrome fake-microphone playback measured 2860 ms captured audio, 84 ms final recognition, 104 ms submit to first server PCM and 107.2 ms to scheduled audio with zero extra queue time. Interruption dispatch took 1.7 and 0.2 ms after detection. This sample used manual submit and a cached answer. Local energy detection adds three 20 ms frames. Physical sound onset and cutoff remain unmeasured.
* Python process peak RSS 338.9 MiB on the 150-turn run and 367.5 MiB on Hindi retest. System swap used 4906–6640 MiB and reached 7394 MiB on the retest. This is system-wide occupied swap, not per-turn swap throughput. Initial model acquisition Tiny 528 ms, Small Q5 395 ms and Large v3 Turbo Q5 1031 ms. Reused models took about 0.1–1 ms. Memory pressure, cold inference and native rendering vary widely. See [prior resource samples](INFRASTRUCTURE_REQUIREMENTS.md) for process and GPU context.
* Direct external AI cost for these local turns was ₹0. Hardware and electricity are excluded. The [engine guide](HYBRID_ENGINE.md) explains per-minute estimates. No paid traffic was initiated.

## Local choices and quality safeguards

Keep the installed quantized models. Initial free storage was 1.7 GB. [Qwen3 0.6B](https://ollama.com/library/qwen3:0.6b) is a 523 MB Q4_K_M candidate, selectable only with a local installation. [Qwen3 Embedding 0.6B](https://ollama.com/library/qwen3-embedding:0.6b) is a 639 MB Q8_0 candidate. Neither was downloaded, benchmarked or substituted. Switching embeddings requires a separate model-versioned index, re-embedding and retrieval parity tests. The present model selector cannot mix incompatible embeddings.

Qwen reasoning remains disabled. Keep-alive is ten minutes. Fast mode attempts 2048 context for small prompts with a 4096 fallback, balanced uses 4096. Default generation cap is 96 tokens. Stable policy prefixes are cached separately from profiles. KV reuse depends on the Ollama runner and is not measured. Common public questions cache their vector by workspace, agent and embedding model. Retrieval always rechecks approved assignments and current revisions. Greeting audio is eligible only for the server-created first greeting and keyed by workspace, exact wording, speaker and pace. Fixed public answers can be shared. No free-form generated reply or customer utterance enters the audio cache.

A six-clip Hindi comparison found that a broad vocabulary hint reduced one looping clip's WER from 328.6% to 57.1% but increased another from 71.4% to 271.4%. The final decoder retries only on clear repeated words or replacement characters and drops persistent corruption. The latency target never justifies silently substituting a smaller recognizer.

## Verification and reproduction

Backend Python 3.12, local PostgreSQL test socket, installed Whisper models, macOS say, Ollama and Node 24. Run in separate terminals as needed with the local app active. Keep timed workloads separate.

```sh
cd backend
.venv/bin/alembic check
.venv/bin/python -m pytest -q tests
PYTHONPATH=. .venv/bin/python tests/evaluate_api.py
PYTHONPATH=. .venv/bin/python tests/profile_engine.py
PYTHONPATH=. .venv/bin/python tests/profile_engine.py Hindi
.venv/bin/python -m tests.hindi_probe
PYTHONPATH=. .venv/bin/python tests/stream_bench.py 2 --open --silence
PYTHONPATH=. .venv/bin/python tests/stream_bench.py 3 --mixed-cache --silence
```

```sh
cd frontend
npm run lint && npm run typecheck && npm test && npm run build
node engine-check.cjs && node runtime.cjs && node audio-check.cjs
```

212 backend tests passed. All 145 API scenarios passed accuracy, language, role and relevance anchors. Black and Alembic checks passed. Ten frontend tests, lint, TypeScript and production build passed. Chrome settings checks at 360, 768, 1380 and 1920 px, Studio, Campaigns, synthetic audio, operator handoff and interruption checks passed. The Android preview passed trusted TLS and API checks. Chrome mobile emulation with a pinned development certificate detected synthetic 48 kHz input. The QR was decoded locally to check the URL. No physical Android test was performed.

Warnings include Starlette TestClient and audioop deprecations and Vite bundles above 500 kB. Speculative cancellation sometimes produced native Whisper abort diagnostics and TestClient database cancellation messages. One completed benchmark logged an interpreter-shutdown model destructor warning. The harness now clears its local recognizer cache before exiting. Prioritize native-speaker review, customer detail confirmation, real device echo testing and wider repeated trials before any pilot. No production readiness claim.

The final standalone README checks (app.evaluate_voice, voice_bench.py and speech_check.py) exited successfully. Native loopback including initial decoder acquisition took 555 ms for English, 823 ms for Hindi and 2436 ms for Telugu. English matched. Hindi and Telugu retained transcription errors. These checks confirm local processing only.
