# Conversation and audio verification

17 December 2026 · Development Mac · localhost · Fictional workspaces

## Decision

The original Hindi role reversal and cancelled-call counting defects were reproduced in the previous run and corrected in this milestone. The application remains a local simulator. Real PSTN, device, native-speaker and production security validation are outstanding.

## What was exercised

- **Signed-in API** — [145 scored cases](CONVERSATION_RESULTS.csv), with 29 English, 58 Hindi and 58 Telugu target responses. Each row records input, expected language, reply, routing and four checks. All 145 passed the intent anchor, language/script, role and business relevance assertions. These are bounded scenarios, mostly one turn with supplied history. The 135 rule replies and ten price safeguards deliberately bypass free generation. They are not 145 independent model trials or a fluency score.
- **Definition of a pass** — the expected intent word or phrase occurs, routing and script match, common customer-role phrases are absent, identity requests identify the company, and the reply is short with at most one question mark and no listed unsupported claim. This can miss semantic errors. Bracketed noise and silence markers test text handling. Separate PCM tests exercise actual segmentation logic.
- **Model** — direct Ollama evaluation produced token events on three open prompts in the smoke script and four in the latency benchmark. The other six smoke cases and two benchmark cases used dialogue responses. Hindi website enquiries now receive a company-side follow-up about customer orders. The mixed Telugu equivalent asks whether customers should order directly through the site. A bakery recall turn now answers the business question before asking for other details. Open-ended Telugu still needs native review.
- **Chrome** — fresh demo microphone controls, scripted conversation, CSV import, persistence and theme, registration, second workspace, logout and sign-in, KB approval and reindex, cited version-two answer, missing refund policy and deletion, language switching, audio playback and barge-in, two-user takeover, appointment rescheduling, drafts, emergency stop, date filters, report downloads and budget suspension. Layout checks included 360, 768, 1380 and 1920 px. A fake microphone and muted output test software behavior only.
- **Reporting** — the three-call browser run produced one Completed, one Failed, one Cancelled and zero No Answer in the CSV. One call connected. The previous walkthrough PDF is a historical baseline. The new status breakdown supersedes its unanswered and Ended labels. Separate database tests cover ringing timeout, explicit cancellation, rejection, busy, accepted handover, queued and dialling states. The adapter tests include duplicate, stale and mismatched events.

## Measured timings

All figures are samples on this machine. Cold starts, OS voice caches, background processing and model choice matter. No carrier latency or human reaction time is included.

| Probe | Result | Measurement boundary |
| --- | --- | --- |
| Uncached simulator response | 3,485 ms | English synthetic audio submission to first Web Audio scheduling, including 188 ms recognition and 3,229 ms synthesis |
| Warm fixed reply | 175, 192, 211 and 377 ms | Same type of local support question without an approved answer. The generic safe reply was pre-rendered. Recognition took 143, 172, 169 and 344 ms respectively. No free generation occurred. |
| Playback | 0 ms initial queue in those runs | Scheduled buffer offset only. Speakers and Bluetooth can add delay. Browser speech synthesis start is measured separately in Studio. |
| Interruption | About 60 ms of sustained signal, then 2.2, 3 or 11.8 ms to dispatch cancellation in three automatic checks | Three 20 ms frames. Local dispatch does not prove acoustic silence. A manual interrupt bypasses detection. |
| Silence | 420 or 640 ms of quiet, 5 s without a detected utterance | Short and longer turns use different quiet thresholds. This delay precedes submit and is excluded from the first-audio numbers. Manual finish is also available. |
| Qwen open turns | 443–1,240 ms to first token and 609–1,887 ms to completed reply in one four-prompt run | Additional uncached synthesis took 2,227–4,676 ms in that run. Separate English smoke turns reached 6,104 and 9,368 ms to first token. Cold starts were not isolated from contention. |
| Database readiness | 100 requests, five concurrent clients, median 4.2 ms and p95 8.4 ms | Checks database availability only. No voice concurrency was benchmarked. |

The [final six-turn benchmark](VOICE_BENCHMARK.csv) repeated four open prompts and two website intents after response repair. For the four model turns, first-token times ranged from 339 to 1,053 ms and complete text from 551 to 1,707 ms. The Telugu model response needed a rule-based repair before synthesis. One English studio description prompted an unnecessary verification response. The Hindi and Telugu website intents used dialogue rules and have an empty first-token field. This benchmark invokes synthesis directly to measure uncached generation.

Sub-second response was achieved for cached simulator phrases after submission. No general sub-second promise is supported. Fixed public phrases use a bounded in-memory cache. Customer utterances, names, bespoke model outputs and document passages are excluded. Billing still estimates spoken characters on cached playback.

## Speech comparison

In a synthetic loopback the original Tiny model recognized the English support question. It changed the Hindi website request into an unrelated English sentence and mixed scripts in Telugu. Small improved Hindi. Large v3 Turbo improved Telugu but misheard the English support phrase. This led to per-language selection. The last selected-model run, including model loading, produced the following.

| Language | macOS voice and recognition | Result |
| --- | --- | --- |
| English | Aman / Tiny, 489 ms | Exact support-hours question |
| Hindi | Lekha / Small Q5, 755 ms | Shop and website intent recovered, with a phonetic spelling of website |
| Telugu | Geeta / Large v3 Turbo Q5, 2,240 ms | Website intent recovered with a business vocabulary hint. Shop and connecting words were misspelled. Other samples still had problems with prices and online orders. |

These three samples do not estimate word error rate. There is no acoustic test of a real Indian phone connection. The browser recognizer and simulator decoder start with the current language. A spoken language switch must first survive recognition before text routing can correct it. Always review important details and avoid treating uncertain recognition as permission.

## Next checks

1. Collect consented, independently labelled English, Hindi, Telugu and mixed-language test speech across accents, environments and handsets. Measure role reversals, word errors, wrong-language replies and completion quality with native reviewers.
2. Verify the time from the actual end of speech to audible first sound and from interruption onset to acoustic silence. Compare streaming ASR and streaming TTS with the current utterance-based simulator. Test disagreements, packet loss and long pauses.
3. Evaluate a stronger instruction model for open Telugu and use a human escalation threshold. Keep exact prices source-bound. Test availability, number class, KYC and India-based media routing in an authorized provider sandbox before considering any live pilot. See [provider research](TELEPHONY.md) and [feature audit](FUNCTIONALITY_AUDIT.md).

Reproduction commands are in the [README](../README.md). The console test-client deprecation and Vite chunk-size warnings remain open.

## Verification summary

186 backend tests passed, including the 145 scenario cases. Nine frontend tests passed. The separate authenticated evaluator reran those scenarios through FastAPI. The Alembic schema check, TypeScript check, ESLint, production build and Chrome runtime and synthetic audio scripts passed. The seven workflow checks passed for guest Studio, accounts, automatic audio interruption and takeover, scheduling, report statuses, multilingual Studio and knowledge. Three observed transcription and phrasing variants have dedicated regression assertions. No external calls, purchases, messages or real customer data were used.
