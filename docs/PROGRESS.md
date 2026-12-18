# Phase 1 progress

2026-12-17 · Local demo

Implemented responsive shell, themes, agent and language selection, animated Three.js sphere and microphone analyser, browser voice and text sessions, transcript reports and history, campaign charts and nine-step simulation, CSV review, opt-out flags and metadata preview. Later modules show availability notices.

Chrome via Playwright checked Studio and Campaigns at 1920, 1440, 1280, 1024, 768, 430, 390 and 360 CSS pixels without horizontal page overflow. Captures in this folder include [Studio desktop](studio1440.png), [Studio mobile](studio390.png), [Campaigns desktop](campaigns1440.png) and [Campaigns mobile](campaigns390.png).

Browser smoke checks used simulated microphone input for start, mute, unmute and end. Also checked Hindi selection, typed meeting request and report, invalid and duplicate CSV rows, TXT metadata persistence, campaign creation and dark theme persistence. Corrected repeated AudioContext disposal and reran successfully. Three automated validation tests cover normalization, duplicates and consent evidence. TypeScript, ESLint and Vite build passed.

Remaining verification includes physical devices, real microphone amplitude and speech accuracy across languages, assistive technology and fallback hardware. Bundle warning remains at about 992 KB before compression. Demo charts use illustrative samples. Campaign schedules are inert snapshots of counts and settings. The dashboard does not execute retries, enforce budgets or update simulated progress. No production identity or data isolation. Use fictional data only.

## Phase 2 · 2026-12-17

Added FastAPI, SQLAlchemy, private PostgreSQL development cluster setup, schema migration, account registration and sessions, workspace switching, invitations, four tenant roles, audit metadata, agent management, manual lead entry and CSV import, opt-outs and simulated campaign management. The standalone demo remains available.

Verified Alembic upgrade and schema consistency, a PostgreSQL integration scenario including unauthorized access, cross-tenant edits, duplicate batch rollback, stale writes, viewer denial, invitation reuse and revocation of a logged-out session. Chrome checks covered registration, adding an agent, lead and campaign, opt-out, workspace isolation, sign-out, 360 px login and global logout. The original demo workflow smoke test also passed. Frontend build, lint, type checking and three unit tests passed. Vite warns about bundle size and Starlette warns about the HTTPX test client dependency.

Development limitations include open registration, unverified email, no password recovery, no platform super-admin console, process-local rate limiting, no row-level security and no real outbound services. Use only fictional data. Browser checks created fictional accounts in the local development database.

## Phase 3 · 2026-12-17

Signed-in users can select Local AI or Scripted demo. Installed Qwen3 1.7B in Ollama and connected a stateless authenticated FastAPI stream, with recent messages, agent objective, sentence-by-sentence browser speech and explicit fallback indicators. Added browser interim transcripts, voice activity detection, optional interruption by sustained sound, stop and opt-out handling, timing feedback and retry. The unauthenticated demo remains scripted. No provider credentials, real phone calls or payments.

Verification included 13 backend tests, five frontend tests, production build, type check, lint, original demo smoke test and an authenticated Chrome text conversation using real inference. Controlled Chrome events tested interim results, language changes, stale reply cancellation and retry. Mobile and desktop captures show [the browser conversation](local-ai-desktop.png) and [the mobile layout](local-ai-mobile.png). Fictional test accounts remain in local PostgreSQL.

Running `python -m app.evaluate_voice` in the backend environment tested six synthetic prompts using English, Telugu, Hindi and mixed Romanized input. The final warm run measured 164–804 ms to first token and 330–2464 ms to complete the model turn, excluding speech and browser overhead. All six responses matched the requested script. The English recall check remembered a bakery. The first cold model turn during earlier testing took roughly 4.2 s to first token. These are small local observations, not service targets.

A live turn originally returned Hindi after switching to Telugu. Added per-language guidance and a script check with a labelled clarification fallback. Subsequent tests switched scripts correctly. Hindi sometimes echoed the speaker and Telugu wording could be awkward. Browser voice availability varies. Real microphone conversations, noisy rooms, speaker echo, speech latency and multilingual accuracy require device and native-speaker evaluation. No claim of production readiness. The Vite chunk and Starlette test-client warnings remain.

## Phase 4 · 2026-12-17

Installed pgvector 0.8.1 for the local PostgreSQL 15 installation and migrated rrex and rrex_test. Reused the installed BGE-M3 model. Added signed-in knowledge management with document extraction, approvals, text revisions, search, agent assignments, indexing and cited extractive Studio answers. The standalone demo still previews metadata only.

Alembic consistency, 16 backend tests, five frontend tests, TypeScript, lint and production build passed. Chrome exercised a fictional TXT import, approval, re-index, revision from INR 499 to INR 699, persistence, two real embedding lookups, missing refund information, report citations, deletion, mobile layout and original demo regression checks. PDF and DOCX were checked with synthetic extraction tests. Database tests exercised workspace and agent isolation, draft withdrawal, stale edits and viewer restrictions. Test accounts are fictional. The development service remains local. The Vite chunk and Starlette test dependency warnings remain.

See [desktop](knowledge.png), [mobile](knowledge-mobile.png) and [cited replies](knowledge-reply.png). Real multilingual speech accuracy, OCR, large-file workloads and untrusted public uploads remain outside the verified scope.

## Phase 5 · Local simulation milestone · 2026-12-17

Added local-only inbound, individual outbound and campaign simulations. Added a call console, masked contacts, PostgreSQL session history, one-use demo permissions, persistent suppression, emergency stop, operator takeover, language-specific greetings and audio frame validation. Downloaded the multilingual Whisper tiny model into backend/.models and installed local WebSocket and audio dependencies. The app still cannot make or receive real calls.

Passed 20 backend and five frontend tests, Alembic consistency, lint, TypeScript and production build. Chrome sent a looping synthetic English audio file through the microphone path. The server recognized the support question and returned audio for playback. A second manager account joined independently, took over and sent an operator message. Both sessions saw termination and the transcript appeared in history. A separate browser flow checked outbound authorization, text opt-out, sample execution, simulated connection failure, emergency stop and progress of 2/12. Development tests created fictional accounts and stored simulation transcripts. See [desktop](live.png) and [mobile](live-mobile.png).

Unverified areas include real microphones, external carrier traffic, continuous speech, non-English phone speech quality, production consent and provider authentication. Existing Vite bundle size and Starlette test-client warnings remain. No calls, texts or emails were sent externally.

## Phase 6 · Local business automation

Enabled btree_gist in rrex and rrex_test. Added appointment and task storage, duplicate booking prevention, qualification and channel preferences, draft confirmations, simulated callback and booking requests, a 30-second in-app reminder check, CRM CSV export and 12 disconnected provider cards. No external communication occurred.

All 21 backend tests and five frontend tests passed. Alembic consistency, lint, TypeScript and production build passed. PostgreSQL tests cover overlap rejection, adjacent slots, stale edits, cancellation, approval transitions, opt-out, tenant and role checks. WebSocket tests exercise automatic qualification, ambiguous and timed callbacks, duplicate meeting requests and pending task cancellation. Chrome verified registration through qualification, booking, rescheduling, reminders in the bell, follow-up review, completion, calendar cancellation and the integration catalog. Appointment layouts checked at 1440, 1024, 768, 430, 390 and 360 pixels. Screenshots show [appointments](appointments.png), [mobile](appointments-mobile.png) and [the review queue](follow-ups.png).

The app remains a local development build. External accounts and deliveries, background notifications, advanced language understanding, third-party calendar availability and production outreach policy remain unverified or unavailable. The existing Vite chunk and Starlette test-client warnings remain.

## Phase 7 · Analytics and simulated billing · 2026-12-17

Added tenant-scoped call analytics, date and dimension filters, CSV reports, a print layout, signed-in campaign metrics, price snapshots, local subscription settings and spending controls. Defaults permit free fictional simulations. Managers can view usage and company admins can adjust prices and budgets. Warnings start at 80% of the configured cap.

Alembic schema check, 22 backend tests, 5 frontend tests, typecheck, lint and build passed. Chrome exercised three simulated outcomes, CSV download and suspension at a zero daily cap. Analytics and usage fit 360, 768, 1380 and 1920 px viewports. The build still warns about a large JavaScript chunk and the backend test client reports an HTTPX deprecation. Real billing and production readiness remain open.

## Phase 8 · Local production preparation · 2026-12-17

Added origin and body checks, bounded authentication throttling, response headers, process and database probes, private aggregate metrics, deferred WebGL loading and reduced-motion rendering controls. Added a local Compose candidate with separate migration and runtime roles, optional daily backups, restore drill and operating checklist.

Alembic check, 23 backend tests, 5 frontend tests, lint, typecheck and production build passed. Chrome checked Studio and Campaigns at 360, 768, 1380 and 1920 px, reduced motion and text mode. Main JavaScript fell from 1,039.44 to 511.47 kB with a separate 527.98 kB orb chunk. Vite size and Starlette test client warnings remain. Local readiness measured 3.4 ms median and 7.5 ms p95 for 100 successful requests at concurrency five. The fictional restore drill returned 75 workspaces, 33 calls, 58 usage events and zero orphan memberships. See OPERATIONS.md for outstanding Docker, physical device, load and production security checks.

## Conversation intelligence milestone · 17 December 2026

Kept the dashboard design and added conversational repairs, language switching, objection and correction handling, adaptive silence detection, audio timing and local interruption. Call histories and reports now distinguish cancellations from no answer. Added the provider contract and event reducer with no active carrier credentials or dialler. Local optional speech weights are under backend/.models and excluded from version control.

Verification included 186 backend tests, 9 frontend tests, signed-in scenario scoring, Chrome workflows, real Ollama, local embeddings and synthetic audio. See [verification and limitations](VOICE_TEST_REPORT.md), [scored conversations](CONVERSATION_RESULTS.csv), [implementation audit](FUNCTIONALITY_AUDIT.md) and [telephony research](TELEPHONY.md). Real telecom, native-speaker review, device acoustics and production deployment remain outstanding.

## Real-time voice and telephony readiness · 17 December 2026

Extended the existing Live Calls socket with provisional recognition, checked sentence playback, cancellation and language-specific fallback warming. Added multilingual repair rules, telephone line fixtures, admin-only provider preparation, a persistent emergency latch and opt-in mobile HTTPS. Live dialing stays disabled.

198 backend and 10 frontend tests passed. All 145 scripted API cases passed the four automated checks. Eight isolated open-ended voice turns completed, with slow responses and weak mixed speech recognition. Two earlier turns failed under concurrent load. Device and carrier verification remain pending. See [verification and pilot prerequisites](PRODUCTION_READINESS.md), [audio measurements](REALTIME_VOICE_REPORT.md), [carrier comparison](TELEPHONY_READINESS.md), [resource measurements](INFRASTRUCTURE_REQUIREMENTS.md) and [cost model](OPERATING_COST_ANALYSIS.md).

## Low-latency multilingual AI and hybrid voice · 17 December 2026

Settings now exposes per-workspace AI routing and cloud limits. External providers default off. Optional adapters use server-side keys only. Live Calls supports speculative recognition during trailing quiet, interruption cancellation and performance measurements. Added the isolated Android preview and microphone checks.

212 backend tests, 10 frontend tests and four automated checks on each of 145 scenarios passed. Lint, TypeScript, build, Black, schema, Chrome audio and responsive checks passed. The 150-turn synthetic profile, 30-turn Hindi retest and 33 socket trials exposed weak mixed-language transcription and long response times. No real phone, carrier or cloud test has passed because those tests have not been performed. The 1.5-second generated response goal remains open.

See [engine guide](HYBRID_ENGINE.md), [benchmarks](ENGINE_PERFORMANCE.md) and [Android QR](android-qr.png).

## 17 December 2026 · Streaming voice

Added optional AVFoundation streaming, bounded delivery, partial-aware endpoints, interruption continuation, hybrid routing observations, private expiring Studio topic preferences and developer timing distributions. See [verification and raw measurements](NEXT_VOICE_REPORT.md) and the [Android checklist](VOICE_ANDROID.md). The 500 synthetic component attempts included 52 failures and 407 generated questions. The authenticated replay did not establish target latency. Mixed-language recognition, spoken relevance and physical-device tests remain priorities. No paid or telephone integration was activated.
