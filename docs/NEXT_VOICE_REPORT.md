# R-REX Voice verification · 17 December 2026

This is a local development milestone. The application still uses fictional phone simulations. No subscription, real call, paid service, external inference or customer recording was used for this evaluation. Local test API spend was ₹0. Production readiness and physical-device latency remain unverified.

## Implementation map

| Area | Files and behavior |
|---|---|
| Native speech | backend/native/Speech.swift and app/native.py add optional incremental speech on macOS. The compiled helper stays out of Git. README includes build and fallback steps. |
| Conversation | backend/app/voice.py, dialogue.py and media.py update phrasing, role checks, script runs, Romanized cues, low-confidence recognition and polite clarification. |
| Transport | backend/app/realtime.py and telephony.py add bounded producers, overlap, queue pacing, warm-up, cancellation, telemetry and isolated publisher limits. |
| Routing | backend/app/adaptive.py and engines.py add per-stage latency history, outage cooldown and developer distributions while keeping the existing permission gate. |
| Personalization | backend/app/memory.py, main.py, db.py and migration b195f883ea16 add opt-in expiring topic summaries and preferences. Settings exposes deletion in frontend/src/Account.tsx. |
| Browser | frontend/src/activity.ts and LiveCalls.tsx implement adaptive endpoint detection, interruption follow-on, disconnection cleanup and measurement. Engine.tsx and voice-results.json extend existing developer metrics. No Studio or Campaign redesign. |
| Verification | backend/tests/test_next_voice.py, voice_matrix.py, voice_samples.json, voice_report.py, frontend/activity.test.mjs, endpoint-check.mjs and the three Chrome checks cover local regressions. |

See [architecture](ARCHITECTURE.md), [setup](../README.md) and [Android protocol](VOICE_ANDROID.md).

## Methodology

Apple M3 with 8 GiB unified memory, local Ollama Qwen3 1.7B and Whisper Tiny for English, Small Q5 for Hindi and Large v3 Turbo Q5 for Telugu. The earlier [published comparison](ENGINE_PERFORMANCE.md) used two trials per language. I repeated the original authenticated ASGI socket replay before changes, including the 420 ms quiet tail. Each language repeats one fictional prompt twice. Mixed denotes Telugu-English. Start is the final synthetic input packet before added silence. End is receipt of the first PCM packet. This includes application work and excludes physical playback, internet and carrier transport. The fixed replay isolates server changes and does not measure the new adaptive endpoint. Earlier Hindi and Hindi-English replies were guarded replacements. The legacy harness did not emit a route label.

The larger matrix tests the local components directly with no response cache or prerecorded reply. Each language category has ten distinct texts repeated ten times with deterministic noise, pace and speaker changes. English rotates Rishi, Aman and Tara. Hindi and Telugu use the installed locale voice. Input pace cycles through 1.0, 0.87 and 1.11. Noise is synthetic Gaussian noise added to PCM16. Speaker, pace and noise vary together. Repetitions are correlated. This is an engineering stress profile, not a population estimate.

Matrix timing starts with the full utterance already available and stops at the first PCM block with peak above 160. It includes recognition, generation through one sentence and synthesis startup. It excludes endpoint, socket, database, playback and carrier time. It cannot be compared directly to socket totals. Warm model state, other local work including concurrent Chrome checks and memory pressure affect results. The matrix process loaded the revision before subsequent role checks and the unsupported price regression fix. The final socket replay and regression suite exercise the later revision.

WER is mean per-utterance word edit distance divided by reference length on rows that returned a hypothesis, with punctuation normalized by line_check.py. An empty transcript scores as deletion. Correct transliteration across scripts can still incur a word error. A low word error does not establish semantic correctness. Segment probability is uncalibrated.

The first exploratory run stopped after 108 rows because a short acknowledgement could count as the first generated response. [Exploratory data](voice-next/preliminary.jsonl) is excluded. [Summary](voice-next/summary.json) stores distributions as [count, P50, P90, P95] in milliseconds using the median and nearest-rank tails. The report separates model questions, fragments, acknowledgement-only replies, clarification, fixed policy, repairs, cache and failures. Generated means the model produced a question, with no guarantee of relevance. Never use a repair, greeting or cache hit to establish generated performance.

## Verification

- Backend tests passed 232/232. Black checked the application and tests. Alembic found no schema drift. Existing Starlette TestClient and audioop deprecations remain.
- The fictional [API evaluation](CONVERSATION_RESULTS.csv) passed 145/145 for each of accuracy, language, role and relevance using rule-based scoring. These are primarily bounded intent cases. Open-ended voice results below show why the scores do not establish fluency.
- Frontend unit tests passed 12/12. ESLint, TypeScript and production compilation passed. Vite reported large chunks. Chrome checked engine settings, memory save and deletion, Studio and Campaign routes, audio replay, operator handoff, follow-on capture and reconnect. The interruption harness uses synthetic speech through a Web Audio input and the real worklet. The default microphone loop and manual replay are separate checks. In one run dispatch took 0.2 ms for follow-on and 60 ms and 0.3 ms in the default flow. These measure JavaScript after detection. Three 20 ms trigger frames, device latency and audible stop are outside those measurements.
- [Initial envelopes](voice-next/endpoint-initial.json) recorded 55 premature endpoints and 109 missed turns in 400 attempts. [Revised envelopes](voice-next/endpoint.json) recorded zero premature endpoints, 75 misses and zero submissions in 20 background-only trials. These are constructed signal levels with supplied hesitation hints. The longest pause tested was 1.16 s. The threshold was tuned on this suite. There is no independent real-world validation.
- Chrome in a mobile viewport verified HTTPS with the temporary development key pinned, microphone denial, synthetic capture, portrait to landscape and offline recovery. Curl verified the private development CA and API health. No physical Android, human speech, Bluetooth route, real mobile network, battery or acoustic echo test took place.
- Failures encountered included a Node type-stripping incompatibility, a safety regression, a replay race, browser timeouts during development reloads and two new tests sharing a throttled client. The new tests use a separate reserved test address. The application limit is unchanged. The uncertain-input test checks completed history after ending the simulation, since active calls are absent from that endpoint.

## Reproduction

Run from backend with the test database, installed voices, compiled native helper, Whisper weights and local Ollama active. Redirect to a new output location to preserve archived measurements. The before rows were captured using the previous implementation.

```sh
PYTHONPATH=. .venv/bin/python tests/stream_bench.py 2 --open --silence
PYTHONPATH=. .venv/bin/python tests/stream_bench.py 3 --mixed-cache --silence
PYTHONPATH=. .venv/bin/python tests/voice_matrix.py 100
.venv/bin/python tests/voice_report.py
```

The aggregator reads the archived before, after, cache and matrix JSONL files in docs/voice-next. From frontend run npm test, npm run lint, npm run typecheck, npm run build, node endpoint-check.mjs, node runtime.cjs, node engine-check.cjs, node audio-check.cjs, node audio-check.cjs --follow and node mobile-check.cjs. Browser checks require the local app, installed Chrome and the isolated preview for mobile. Use only fictional data.

## Uncached local component results

[500 raw attempts](voice-next/matrix.jsonl). All 500 returned a recognition hypothesis, including empty strings. Of those attempts, 407 yielded a model question with PCM, 29 a repaired reply and 12 a policy reply. The other 52 failed before audio. No cloud credits were consumed. Each category had 100 uncached attempts. Only English yielded 100 generated questions. Latency distributions below condition on generated questions with PCM, excluding all 93 other outcomes. Times are milliseconds.

| Category | Generated | Repairs / policy | Unclear / empty output | Mean WER | Exact transcripts | P50 | P90 | P95 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| English | 100 | 0 / 0 | 0 / 0 | 10.46% | 62 | 399 | 452 | 522 |
| Hindi | 83 | 3 / 7 | 7 / 0 | 55.33% | 0 | 1190 | 2326 | 2499 |
| Telugu | 81 | 15 / 0 | 3 / 1 | 48.21% | 1 | 3930 | 5643 | 6176 |
| Telugu-English | 66 | 3 / 0 | 19 / 12 | 109.90% | 0 | 3849.5 | 6618 | 10710 |
| Hindi-English | 77 | 8 / 5 | 9 / 1 | 68.95% | 0 | 1327 | 2585 | 2903 |

WER can exceed 100% when the hypothesis inserts words. Unclear indicates the transcript failed usability checks. Empty indicates no sentence emitted before stream completion, including model errors. There were no cache hits in the matrix. Only two generated rows were labelled cold synthesis, one English and one Telugu, insufficient for a reliable cold-start distribution.

| Category | Full recognition P50 | First token P50 | First phrase P50 including token | Phrase to PCM P50 |
|---|---:|---:|---:|---:|
| English | 48 | 116 | 258.5 | 82 |
| Hindi | 345 | 165 | 760 | 80 |
| Telugu | 2348 | 465 | 1361 | 105 |
| Telugu-English | 2152 | 504 | 1504.5 | 112.5 |
| Hindi-English | 427 | 171 | 765 | 87 |

Independent medians do not add to the median total. Recognition alone exceeds the entire target for both Telugu categories. The time to produce a checked sentence is the next limiting stage. Hindi-English model generation plus recognition leaves very little room for endpointing and transport. The English component median excludes both. The largest tail in Telugu-English coincided with local resource contention. This run cannot isolate its cause.

### Semantic spot review

English generated a relevant delivery follow-up on the first input, even though the recognizer changed the opening word. Hindi sometimes asked about online features in response to a report of weekend crowds. A Telugu response spoke as the customer using “మేమే”. The added role guard rejects this construction in the final build. A generic Telugu product question appeared 42 times in the Telugu cohort. Telugu-English recognition changed the question “Returns ఎలా track చేయాలి?” into unrelated phonetic text. Hindi-English repeated one question 29 times. On 58 Telugu-English rows and 50 Telugu rows, reported confidence exceeded 0.7 while WER was at least 50%. The repeat threshold cannot catch such errors reliably. Native speakers still need to assess pronunciation, intent, tone and naturalness. No subjective score is inferred from PCM production.

## Authenticated end-of-speech replay

[Reproduced before](voice-next/before.jsonl) and [after](voice-next/after.jsonl). All 20 attempts returned PCM. Times below are milliseconds. The two-trial median is the midpoint. The larger of each pair is also its nearest-rank P90 and P95. Sample size is too small for meaningful tail inference. The final column describes both after rows.

| Language | Earlier published P50 | Reproduced P50 | After trials | After P50 | Reply path |
|---|---:|---:|---:|---:|---|
| English | 2069 | 3445 | 1220, 983 | 1101.5 | Generated |
| Hindi | 3845 | 5098.5 | 3137, 2796 | 2966.5 | Generated |
| Telugu | 4931 | 6408 | 4044, 3557 | 3800.5 | Two repairs, second audio cached |
| Telugu-English | 4695 | 4160.5 | 3946, 3857 | 3901.5 | Two repairs, second audio cached |
| Hindi-English | 3220 | 5638.5 | 8835, 1809 | 5322 | Generated |

No category established its end-to-end target. Only one English trial was below one second to first packet. The two Telugu groups have no eligible generated measurements in this socket replay. The prior Hindi groups used repairs, so those changes compare different outputs. Variations in warm state, host load and run order preclude attributing the differences to any single change. The separate [fixed-response control](voice-next/cache.jsonl) returned a Hindi-English policy response in 776 ms followed by audio cache hits in 639 and 729 ms. These are excluded from the generated results.

| Category | Recognition after submission | First token | Checked phrase | Speech startup | Mean WER |
|---|---:|---:|---:|---:|---:|
| English | 0 | 414.5 | 551.5 | 107 | 0% |
| Hindi | 1367.5 | 538 | 1051 | 97.5 | 57.1% |
| Telugu | 1342.5 | 563.5 | 1862 | 82.5 | 33.3% |
| Telugu-English | 1395 | 633.5 | 1867 | 164.5 | 83.3% |
| Hindi-English | 2669 | 979 | 1667 | 532 | 71.4% |

Recognition of English overlapped incoming silence so no further whole milliseconds were recorded on submission. Hindi-English varied from 1.81 s to 8.84 s. The socket test includes model loading after language changes. Local [model checks](voice-next/model-check.txt), [speech loopback](voice-next/speech-check.txt) and [full renders](voice-next/render.jsonl) finished. Loopback recognized the English question exactly. Both Indic samples had spelling or phonetic errors. Rendering succeeded with the available voices but the Telugu wording was sometimes malformed.

## Next milestone

1. Collect consented, speaker-disjoint human recordings and bilingual reference transcripts. Score names, amounts, dates, switches and task completion separately from WER. Evaluate native listeners' ratings and real acoustic stop time. Include quiet speakers and double-talk.
2. Prioritize Telugu and code-switch recognition. Compare local streaming multilingual decoders on the same held-out corpus, calibrate uncertainty and gate irreversible intents on confirmation. Avoid automatic rewriting of names or numbers. Test stateful partial decoding and memory pressure across language switches.
3. Reduce the time to a safe first clause with a multilingual model evaluated on role and relevance. Keep fallbacks visible. Compare generated, repaired and cached paths on at least 100 successful authenticated generated turns per category with warm and cold runs isolated.
4. Validate phone hardware and multi-user contention. Separate server cancellation completion, actual speaker output and network round-trip instrumentation. Test authorized provider sandboxes only after explicit approval. Existing credential and quota tests use simulated transports. Real provider behavior, carrier integration and production isolation remain unverified.
