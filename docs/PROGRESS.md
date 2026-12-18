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

## 18 December 2026 · Local neural Telugu evaluation

Signed-in Voice Studio exposes Sravani (trial default), Bhavana, Lakshmi and Device voice when the optional local model is installed. The authenticated /api/voice/telugu route sends text over stdin to a single private 24 kHz ONNX worker. It renders a full sentence before playback. Interrupt stops browser playback and abandons the request. Inference may continue until completion or the 12 s deadline. A concurrent request receives 429. This change covers Studio speech only. Local speech recognition settings, Live Calls and telephony remain unchanged.

Local evaluation uses [Hima Telugu ONNX](https://huggingface.co/Prahaladha/hima-tts-nano-te-ONNX/tree/8fd92e3956163815892f6adcf7e3aae91e70272b) in backend/.models/hima with its own .venv, runtime and text modules, config, tokenizer, prefix, voice presets and int8 voice and decoder graphs. Set RREX_TELUGU_TTS=0 to disable. The model card lists license other. Confirm terms before commercial use or redistribution. Model files and the local Vite /voice-lab/ samples stay out of Git.

All 233 backend and 14 frontend tests passed, along with schema check, Black, lint, TypeScript and Vite build. Chrome with a silent synthetic microphone verified signed-in synthesis and playback startup, clicked Interrupt and decoded all four comparison clips. No horizontal overflow at 360, 768 or 1920 px. Playback was muted for automation. A Telugu listener must judge naturalness. No carrier or paid provider was used.

### Telugu Start test call routing

Signed-out Studio previously always selected device speech. The local demo now plays fixed neural WAVs for three greetings and two scripted follow-ups per preset. With the isolated evaluation model installed, run `PYTHONPATH=. .venv/bin/python native/render_demo.py` from backend before starting Vite or building locally. Generated audio stays untracked. A build containing those files includes them in dist, so keep it local pending distribution rights. Missing clips leave device playback available with a visible label. Signed-in Studio still uses the protected synthesis endpoint. The active call identifies the voice.

Chrome with muted output and simulated microphone verified the guest Sravani greeting and follow-up with zero browser speech calls, then signed-in synthesis with HTTP 200 and Web Audio startup. An initial viewport overflow assertion failed during resize and did not recur in the diagnostic run at 360, 768 and 1920 px. Frontend tests passed 14/14, lint, type check and build passed. Perceived realism remains a listener judgment.

### Demo Mode conversation loop

Replaced the turn-count branch with a per-call intent and previous-reply check in all three demo languages. Clarifications, corrections, team requests and repeated confirmations now have separate responses. The test report distinguishes a request for human assistance from an actual transfer. The local Telugu demo bundle now contains 54 fixed WAV files across three voices. Regenerate after script changes using the command above.

Chrome replayed seven typed Telugu inputs through Start test call with a silent fake microphone. Eight distinct neural clips including the greeting played through Web Audio without device synthesis. The final report identified the team request. This did not exercise microphone recognition. Frontend tests passed 16/16, lint, TypeScript and production build passed. Demo Mode remains scripted. Open-ended generation requires signed-in AI mode.

### 18 December 2026 · Studio microphone recovery

The old generic error followed a browser speech recognition failure. Its specific cause was unavailable from the report. Added an opt-in localhost Studio input path that uses the existing PCM worklet and local Whisper decoder for Telugu. The same path can recover from browser recognition service failures in other installed languages. Microphone permission errors, disconnection and network failures have separate messages. The input label distinguishes browser recognition from local Whisper. Retry microphone preserves the active transcript when the microphone stream is still available.

The development route accepts fixed-format short PCM only on the specified local origin and loopback client, checks the explicit environment flag, rejects requests when APP_ORIGIN is configured, and has bounded concurrency and rate. No account data, provider forwarding or audio storage is involved in this endpoint. The existing signed-in conversation and synthesis APIs retain their authorization. See README for restart instructions.

239 backend tests and 16 frontend tests passed, plus Black, Alembic, lint, TypeScript and build. Chrome with a synthetic Telugu microphone completed a website enquiry and returned to listening with the browser recognizer disabled. A separate forced browser network error switched to local recognition. Desktop viewport checks covered 360, 768 and 1920 px with reduced motion. The transcript had phonetic spelling errors. Physical microphone and remote mobile recognition were not tested.

### 18 December 2026 · Telugu capture and delivery

Local Studio now supports a separate Telugu Hima int8 recognizer. English and Hindi input paths are unchanged. Studio keeps 320 ms of recent audio before speech is established, preserves up to 200 ms of interruption onset when enabled, and allows at least 720 ms of quiet before ending a Telugu phrase. The longer end window trades some response speed for fewer clipped phrases. No recorded microphone audio is saved. Updated Telugu script, per-sentence rendering, a 220 ms minimum internal gap for split phrases and soft edge padding are active locally. Preview voice uses the same follow-up file as the demo.

The first six rows in [the synthetic check](voice-next/telugu-recognition.jsonl) compare CPU Whisper large-v3-turbo Q5 and local Hima int8 with forced Telugu. The inputs came from system and neural voices. Two clips repeat the same Telugu-English script with different speakers. Mean character error on these six clips fell from 36.1% to 16.0%. Each row uses edit distance over lowercase Unicode letters, marks and numbers divided by reference length. This ignores spaces and punctuation but penalizes phonetic rendering of English in Telugu script. Whisper used the previous Studio prompt. A trial bilingual prompt still garbled the shop example and was dropped. Hima timings include worker startup on the first row. The following 54 rows are Hima loopbacks of newly rendered demo clips. These checks cannot measure perceived naturalness or predict human microphone accuracy.

The local Chrome test with reduced motion and a synthetic 16 kHz Telugu input checked voice preview, start, local recognition, a relevant website follow-up and continued listening. English network failure still switched to Whisper. Viewports checked at 360, 768 and 1920 px. Passed 240 backend tests and 18 frontend tests, Black, Alembic schema check, lint, TypeScript and Vite production build. Existing dependency deprecations and bundle-size warnings remain. No provider credits used.

### 18 December 2026 · Telugu guest conversation and goodbye

The guest demo treated permission to continue as unclear audio and used earlier fallback replies to decide when to say goodbye. Studio now uses the previous question to interpret permission, follow-up confirmations and website ordering preferences. A capability question gets a short explanation of the demo’s scope. Unfamiliar questions no longer trigger a sign-off. An explicit goodbye such as “సరే బై” ends the session through the existing interruption path and stays separate from an opt-out.

Replayed all seven customer turns in Chrome twice, once as typed messages with playback and once with locally generated Bhavana speech fed into the Studio microphone stream. Local Hima returned the expected words on all seven synthetic turns, including the repeated opening. Sravani explained the purpose, offered a website or app, stated the demo limits, redirected the farming question, explained the available help and followed up on the confirmation. The goodbye was the last transcript line. A separate typed test submitted the goodbye during the 300 ms reply delay and found no late playback or extra transcript entry. Checked 360, 768 and 1920 px with reduced motion.

Regenerated 11 lines per voice locally. Verified all 24 current clips for each of the three voices as nonempty mono WAV files at 24 kHz. Run the README rendering step on a fresh checkout. The guest demo still uses a finite script. Synthetic replay cannot measure recognition on a customer’s microphone or how natural the voice sounds.

Passed 21 frontend tests, 240 backend tests, ESLint, TypeScript, Vite build, Black and Alembic schema checks. All 145 separate API scenarios passed their automated accuracy, language, role and relevance rules. The nine language script checks passed. Six local benchmark cases ran. The separate system-voice and Whisper loopback still produced Hindi and Telugu spelling errors. One generated Telugu benchmark reply contained an awkward verb. Automated language checks do not establish fluency. Existing bundle warnings and Python deprecations remain.

The separate Chrome Live Calls simulation also passed its audio interruption and operator takeover checks. No telephone calls were placed.

### 18 December 2026 · Quiet speech and microphone recovery in Voice Studio

Chrome reproduced an indefinite Listening state with the synthetic Telugu opening “ఆ చెప్పండి మాట్లాడండి” at 3.5% of the original sample amplitude. The old speech detector never submitted that phrase. Studio now estimates room noise from incoming audio, retains short words across pauses, and applies bounded gain to quiet phrases after detecting speech. The local Voice detected indicator uses the same frames as transcription. The Live Calls simulator retains its original detection thresholds.

After six seconds without detected speech, a hint offers Retry microphone while capture continues. Three seconds without incoming audio frames raises an error. Retrying releases the stream and requests a new one, keeping the active transcript. Microphone disconnection and startup failures also support retry. See README for local test steps.

Chrome replayed seven customer turns at 3.5% amplitude using local Hima with playback disabled for the sequence. All six replies matched the expected intents and the full “సరే బై” ended the session. One transcript varied the suffix in “ప్రశ్నలకీ”. A separate playback test confirmed recovery after silence, recognition of the quiet opening, a Sravani reply and recovery after deliberately stopping microphone frames. The next utterance was transcribed in the same conversation.

Passed 26 frontend and 240 backend tests, 145 API scenarios, lint, type checking, production build, Alembic and Black. The browser tests used synthetic input. Physical microphones, actual room noise and individual speech patterns remain unverified. A quiet speaker in a noisy room may still be missed. Existing Python deprecations and Vite bundle warnings remain.

The active listening hint fit 360, 768 and 1920 px viewports with reduced motion. The separate Chrome simulator interruption and operator takeover checks passed. The nine language script checks, six local benchmark prompts and system-voice loopback ran successfully. The loopback retained transcription errors in Indic languages. No live calls were made.

### 18 December 2026 · Studio input selection and manual speech

Local test calls show a microphone selector and a live level meter. Changing devices requests the selected audio input and preserves the conversation. Retry uses that choice. Talk manually bypasses automatic speech boundaries for one phrase. Send voice submits it to the same local decoder. Cancel drops it. The 13-second limit, silence checks and cancellation apply before transcription. Automatic detection now considers a sustained drop relative to the speaker’s level so continuing soft background sound can end a turn.

A five-second local loudness check in Chrome confirmed the built-in microphone supplied audio at 16 kHz. The physical microphone check did not save audio or test recognition. Separate Chrome tests used simulated input devices and synthetic Telugu audio for device switching, silence, cancellation, retry, low-volume manual submission through Hima and return to automatic recognition with a background tone and Sravani playback. Checked active controls at 360, 768 and 1920 px with reduced motion. Human speech recognition on the physical device remains unverified.

Passed 30 frontend tests, 240 backend tests, 145 API scenarios, Black, Alembic, lint, TypeScript and the production build. Existing dependency and bundle size warnings remain. No carrier calls were placed.

### 18 December 2026 · Unprompted Studio turns

The local Hima worker now checks for sustained speech with Silero VAD before decoding. Studio discards empty results, isolated hesitations and likely copies of a recent spoken reply. The same filtered audio feeds the local interruption detector and the short buffer used to preserve the start of a word. Typed turns are unchanged. The demo recognizes polite “అవునండి”, questions about the call and “ఏం చేస్తున్నారు”. Turning off Auto-listen cancels automatic capture and pending recognition. Only Talk manually starts a voice turn in this mode. A manual recording submits at Send voice or at the 13-second cap. The mic level meter stays active until muted.

The first Chrome replay at 360, 768 and 1920 px with reduced motion rejected a delayed greeting and a noise burst. A subsequent simulated interruption produced a spurious extra customer turn. The revised filter tracks the strongest matching delay and uses the preceding speaker level during overlap. The final browser rerun was blocked by the automatic approval review usage limit. Physical room echo, independent background speakers and end-to-end browser behavior after this revision remain unverified.

The final offline echo check passed all 120 combinations of 24 guest Sravani clips and five simulated playback paths without a false interruption or automatic submission. The local worker recognized website and app keywords in three mixed-speaker cases. These checks do not require exact transcription. A separate input test exercised 36 seconds of zero samples, cancelled recognition, empty and filler responses, and manual-only submission. The detector rejected silence, hum, hiss and modulated noise. Background conversations can still count as speech.

Passed 37 frontend tests, 241 backend tests, 145 API scenarios, lint, type checking, production build, Black and Alembic. The local model evaluation and benchmark commands completed. Two additional README checks timed out. The system voice loopback timed out on Geeta synthesis and the Live Calls Chrome test timed out waiting for Answer. Existing bundle and deprecation warnings remain. No real calls were placed.

### 18 December 2026 · Telugu app enquiries in Voice Studio

The guest demo recognizes spoken permission to continue and Telugu, Romanized and mixed-language requests for an application. Ananya uses the current conversation to follow up about gym members, trainers, owners, workouts, payments, attendance and class bookings. She acknowledges a correction and lets the caller explain. A website request, decline or completed enquiry clears the previous project context. Short Telugu lead-ins now allow an additional 140 ms of silence so a pause after “ఆ అంటే” is less likely to split the request.

Replayed all seven reported turns as text in Chrome and verified Sravani clip playback. Five synthetic Telugu microphone turns through Hima also passed, including a correction followed by a class booking feature request. Checked Studio at 360, 768 and 1920 px with reduced motion. Verified 54 local clips in each of three voices. The generated audio is ignored by Git and can be rendered using the README instructions.

The pending Chrome echo rerun passed with delayed playback, quiet speech, interruption, filler rejection and manual input. Offline checks passed 270 echo-only cases and three overlap keyword checks. Passed 41 frontend tests, 241 backend tests, all four rule checks across 145 API scenarios, ESLint, TypeScript, production build, Black and Alembic. Voice evaluation, benchmark and speech checks completed. The separate Live Calls simulator timed out waiting for interruption dispatch once and passed on retry. Bundle and dependency warnings remain.

Guest replies are scripted and unfamiliar requirements can still reach a fallback. Synthetic replays do not establish naturalness, recognition accuracy on a physical microphone or resistance to other people talking in the room. No real calls were placed.

### 18 December 2026 · Telugu follow-up questions and call summary

Voice Studio's scripted Telugu conversation keeps a per-call gym app brief separate from the list of Ananya's replies. It can explain who the members are, retain both audiences, pick out multiple requests in one turn and link a short answer about AI to a pending workout question. A trainer providing a plan is distinct from the app's intended audience. The script recognizes informal agreement, offers a simpler explanation when asked and handles unrelated questions or insults without recording them as app requirements.

The existing report shows a gym app enquiry and the extracted requirements. The full transcript stays available. No qualification, transfer, appointment or outreach is implied. The next Studio call starts without the previous brief. This feature applies to the scripted flow. It does not change the signed-in model, recognizer, voice presets or page layout.

Replayed 19 caller turns as text in Chrome with Sravani audio. Verified all 18 responses, the goodbye, summary and a separate call with no carryover. Checked Studio at 360, 768 and 1920 px with reduced motion. A separate synthetic microphone replay sent seven Bhavana clips through the local Hima recognizer and checked the resulting responses. Verified 78 local WAVs per voice across three voices. The offline audio check passed 390 echo-only cases and three overlapping speech keyword checks.

Passed 45 frontend tests, 241 backend tests, 145 API scenarios on four rule checks, lint, type checking, production build, Black, Alembic and the Chrome operator/audio simulator. The local evaluation, benchmark and speech commands completed. The separate system voice and Whisper loopback still showed Telugu transcription errors. Existing bundle size and dependency warnings remain. There was no test with the caller's own voice or a telephone network.

Limitations include scripted vocabulary, ambiguous answers and partial extraction outside the supported gym features. Review the transcript to confirm details. The tests verify matching and playback, not native-speaker judgments of fluency. No real calls were placed.
