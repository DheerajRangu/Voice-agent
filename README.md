# R-REX Voice

R-REX Solutions · Phase 8 local development build for MOMO IT Technologies

## Account mode

Use Python 3.12 and PostgreSQL 15 client and server tools on the PATH. Install the [pgvector extension](https://github.com/pgvector/pgvector/tree/v0.8.1) for the same server version before migrating. The migrations enable vector and btree_gist in the target database and needs extension creation privileges. From the repository root run the following in a dedicated terminal.

```sh
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
sh local-db.sh
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8017
```

The script initializes a local cluster under backend/.pgdata with peer authentication and no TCP listener. Run it again after reboot. Stop the cluster from backend with `pg_ctl -D "$PWD/.pgdata" stop` after stopping the API. Avoid deleting this directory as it holds account data. For an existing dedicated database export DATABASE_URL before migrations and startup. See .env.example for process environment variables. No dotenv loader is required.

Open /login on the frontend and choose Register, or open the workspace selector and select Sign in or register. Create a fictional account with a unique password of at least 12 characters. There are no default credentials. Each registrant gets a workspace with Ananya. Settings lets administrators issue 24-hour single-use invitation codes for a specific email. Share privately. The recipient signs in with that address and enters the code in Settings. No email is sent. Email ownership is unverified. Do not expose this development service publicly.

The API runs at http://127.0.0.1:8017/docs and Vite proxies /api. Keep the UI and API on the same origin. For backend verification run these commands from backend with the local cluster active.

```sh
.venv/bin/alembic check
.venv/bin/python -m pytest -q tests
```

The integration test migrates rrex_test and inserts unique synthetic users. It always uses the private test socket database. Account agents, leads, campaigns, roles and opt-outs persist in PostgreSQL. All account leads are excluded from real calling. Campaign simulations use a sample group. Individual outbound simulations require a separate one-use test permission. Account test calls and unsaved previews are ephemeral. Saved document text, revisions and approved embeddings persist in PostgreSQL. Sign out to return to the separate local demo.

## Local AI in Voice Studio

Start the API, frontend and PostgreSQL as described here. Install Ollama on the host running FastAPI. Start it once in a separate terminal if it is not already running.

```sh
OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 ollama serve
```

In another terminal download the model once and run the optional real-model checks.

```sh
ollama pull qwen3:1.7b
ollama pull bge-m3
cd backend
.venv/bin/python -m app.evaluate_voice
```

Sign in, open Voice Studio, choose Local AI and select the starting language. Select **Use text instead** for a microphone-free check. Try “I need a website for my bakery” and “I want to sell cakes online”. Try Hindi or Telugu in native script or request a language change. The selected model runs on the API host. Common requests use short local conversation rules before generation. No API key is required. The first reply can be slower while the model loads. If Ollama is unavailable, restart it and click Retry, or explicitly select Scripted demo.

For voice, use Chrome on localhost with microphone permission. Browser speech recognition and synthesis may use remote services. Use fictional speech only. Automatic interruption can be disabled. Use headphones to avoid speaker echo. When you hear speech stop, continue your request. You can also press Interrupt, type or end at any time. To test recognition, watch the interim transcript, then the confirmed user line. No audio is saved by this application.

This is an experimental browser test. Language routing uses script and phrase heuristics. A small model may answer in the wrong language or give inaccurate information. The script smoke check does not certify fluency. Missing facts show No matching approved source or Verification required. No real booking, human transfer or opt-out against any customer account occurs in a browser test. Call summaries are rule-based. Signed-in transcripts are held only in tab memory.

## Local call simulator

Sign in with a development company admin or manager account. Open **Live Calls**. The simulator operates entirely within this application. It does not accept a destination phone number or contact a carrier. Use fictional data. Operator and caller messages are saved to PostgreSQL, including simulated speech transcripts. There is no automatic retention cleanup. Microphone audio is processed in memory. Synthesized audio uses temporary files on the API host.

- Choose Inbound, start the simulation and answer it. Type as the caller or choose Speak as caller. Press Finish speaking or wait for the 13-second limit. Check Speak replies or select Play last line for audio. You can interrupt an active turn.
- Ask for a human. A company admin or manager can accept the request in another signed-in browser session and reply in the console. End the session and open Call History.
- Choose Outbound with a fictional lead and authorize a single test. Try “Do not call me again”. The app ends the simulation and suppresses the lead. A single-use permission lasts ten minutes and is bound to the approving user, lead and phone. No test permission establishes marketing consent.
- Schedule a sample campaign in Campaigns and select Run next sample from its menu. Start each sample manually. Pausing or cancelling closes the active sample. Finished attempts including simulated failures count toward progress. Dates, retry settings and concurrency preferences are stored for later implementation. No automatic dialing or retry worker runs.
- End all simulations closes active calls across the current workspace. The monitor requires same-origin WebSocket forwarding at /api/calls. Vite is configured for this locally.

Text tests use the same local model and knowledge setup as Studio. For microphone tests the API host needs the multilingual Whisper tiny model. It is already downloaded on this development machine. For a fresh install, from the backend directory run

```sh
mkdir -p .models
curl -fL https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin -o .models/ggml-tiny.bin
echo 'bd577a113a864445d4c299885e0cb97d4ba92b5f  .models/ggml-tiny.bin' | shasum -a 1 -c -
```

Use a browser with AudioWorklet support on localhost or HTTPS. Playback in the simulator uses the macOS say command with an installed Indian locale voice when available and the default voice otherwise. English was tested with synthetic speech. Other voices, languages, noise conditions and Linux synthesis require validation or replacement providers. The standalone Voice Studio demo remains separate.

## Knowledge Base walkthrough

1. Sign in as a company admin or manager. Use only fictional, non-sensitive data.
2. Open Knowledge Base and drop [sample-support.txt](docs/sample-support.txt) onto the upload panel. Alternatively choose New entry and type one complete fact or FAQ with its answer per line.
3. Review the extracted text and title, choose a category and select Ananya. Check the approval box and choose Approve and index. Wait for the indexed status.
4. In Voice Studio choose Ananya, Local AI and Use text instead. Ask “What are your support hours?” and “How much is the starter plan?” Check the source title, version and passage under each response. Ask “Do you offer refunds?” to test the missing-information response.
5. Review a document to edit it. Choosing a previous revision loads its text for a new revision. Saving a draft withdraws the current publication immediately. Re-index refreshes existing embeddings. Delete removes the document and its text versions, assignments and vectors.

The file picker accepts text-based PDFs up to 80 pages, DOCX body text and UTF-8 TXT. Each file is limited to 5 MB, 60,000 extracted characters and 250 distinct passages. Scans require external OCR. Check extraction carefully, particularly layout, line breaks, tables and pricing. Paste approved web content manually. Document instructions remain reference data. No crawling, executable instructions or automatic translation. Source titles and selected passages can appear in any workspace member's test conversation with an assigned agent.

## Scheduling and follow-ups

Sign in and create a fictional lead. Use Qualify on the Leads page to record interest and a preferred channel. An admin or manager can export a CRM CSV containing phone numbers and qualifications. Keep exported data private.

1. Open Appointments, choose New appointment and select a customer, employee, date and duration. Times use India Standard Time. An HTTPS meeting link is optional. Set the reminder in minutes or use zero to disable it.
2. Use the day, week or month buttons. Select a date to see its meetings. Upcoming shows future and ongoing meetings. Rescheduling replaces any pending confirmation. Cancelling releases the time slot and cancels its pending confirmation.
3. Open Follow-ups to see internal tasks and drafts. Managers and admins approve, complete or cancel them. Completing a task records an internal action only. Assigned reminders and due items appear in the notification bell while signed in. Refresh runs every 30 seconds. No background notifications are sent.
4. For call automation, use Live Calls and start an outbound simulation with a fictional lead. Answer, then type “I am interested in a demo”, “Call me back tomorrow at 3 PM” or “Book a meeting tomorrow at 4 PM”. Each explicit meeting request attempts a 30-minute internal booking with the operator. If the workspace calendar accepts it, a separate confirmation draft appears. These rules apply to connected AI sessions linked to leads. Standalone Voice Studio, anonymous sample calls and operator takeover do not create automatic bookings.
5. Try “Do not contact me” in the simulation. The opt-out cancels pending outreach and blocks new activity for that lead. Existing appointments remain on the calendar for manual review. Deleting a lead removes linked appointments and follow-ups.

The scheduling parser supports a limited set of English phrases with today, tomorrow or YYYY-MM-DD and an explicit IST time. Internal availability does not reflect external calendars or business hours. All 12 integration cards are disconnected. WhatsApp and email steps prepare local drafts only. No provider credentials, customer messages or external synchronization are involved.

## Frontend and standalone demo

Use Node 24 and npm. From this repository run

```sh
cd frontend
npm ci
npm run dev
```

Open the localhost URL Vite prints. Use localhost or HTTPS for microphone access. The built site in frontend/dist needs an SPA fallback to index.html.

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

Start in Voice Studio. Select an agent and language and try a test call or text chat. Try “book a meeting” and end the call. Reopen the transcript in Call History. Navigate away from Studio to discard an unfinished call. Use the three shortcuts to schedule a simulation, import CSV or preview document metadata.

Only enter fictional data. The local demo runs without signing in. It saves unencrypted data including transcripts under rrex-demo-v1 in browser local storage. Clear site data to reset. Browser speech services may send audio or text to their providers. The app does not save recordings. Voice quality and availability depend on browser support and installed voices. The standalone demo responses are scripted. No provider accounts, phone calls, meetings or charges are created.

CSV headers are name, phone, consent, source, timestamp. Use Indian mobile numbers with optional +91. Only yes with a source and parseable past timestamp counts toward simulated eligibility. Use ISO dates. This is not verification of permission. Use up to 500 rows. PDF, DOCX and TXT selections save metadata only. File limit is 5 MB.

See [roadmap](docs/ROADMAP.md), [architecture](docs/ARCHITECTURE.md), [progress](docs/PROGRESS.md) and [requirements](docs/PRODUCT_REQUIREMENTS.md).

## Analytics and usage

Run the account-mode migration above, sign in and open Analytics. Simulate a call in Live Calls to populate activity. Select a date range in India time, narrow the report by agent, campaign or language, then export CSV or use Print / PDF and choose Save as PDF.

Company admins can set INR unit prices and plan assumptions under Usage & Billing. Managers can review usage. Prices initially equal zero. To test suspension, set the daily cap to zero with a fictional scheduled campaign. Clear the cap and explicitly resume the campaign to continue. Rate changes preserve existing usage records. No external billing service is connected.

## Phase 8 local operations

See [Operations and release checklist](docs/OPERATIONS.md) for the Docker sandbox, monitoring, backup and recovery drills, Chrome checks and rollout blockers. Continue using fictional data only.

## Conversation quality and regression checks

Keep the local servers running for browser tests. The API evaluator uses rrex_test and writes only fictional scenario results. The model tests require Ollama. The audio checks require macOS, local Whisper weights and installed voices. The Chrome audio test creates two fictional accounts on the development server, loops a temporary synthetic WAV, verifies barge-in and operator takeover and removes the WAV.

```sh
cd backend
PYTHONPATH=. .venv/bin/python tests/evaluate_api.py
.venv/bin/python -m app.evaluate_voice
.venv/bin/python voice_bench.py
.venv/bin/python speech_check.py
cd ../frontend
node audio-check.cjs
```

Live Calls selects Tiny for English, Small Q5 for Hindi and Large v3 Turbo Q5 for Telugu where installed. The latter two are optional. With only the original Tiny model present, use text for Hindi and Telugu until you have verified transcription locally. Set RREX_WHISPER_MODEL to a filename under backend/.models before launching the server to force one model. Restart after changing weights. Model files are ignored by Git. For a fresh installation, use these commands from backend for the additional weights.

```sh
mkdir -p .models
fetch_rrex_model() {
  curl -fL "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/$1" -o ".models/$1.part" &&
  echo "$2  .models/$1.part" | shasum -a 256 -c - &&
  mv ".models/$1.part" ".models/$1"
}
fetch_rrex_model ggml-small-q5_1.bin ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb
fetch_rrex_model ggml-large-v3-turbo-q5_0.bin 394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2
```

Voice Studio enables interruption by speaking by default. Use headphones. In Live Calls enable Speak replies and optionally Keep mic on to interrupt replies before speaking. During playback only energy is monitored locally. Interrupting speech stops playback. Start the next caller turn explicitly in the simulator. The developer console can inspect `performance.getEntriesByType("measure").filter(x => x.name.startsWith("rrex."))` for non-content timing data.

See [test results](docs/VOICE_TEST_REPORT.md), [feature audit](docs/FUNCTIONALITY_AUDIT.md) and [provider comparison](docs/TELEPHONY.md).

## Hybrid voice and Android development

See [AI Engine setup and Android testing](docs/HYBRID_ENGINE.md) for local, hybrid and cloud settings, optional server-side credentials, the developer dashboard and isolated HTTPS preview. External AI is off by default. [Performance results](docs/ENGINE_PERFORMANCE.md) include the raw local measurements and remaining limitations.

### Streaming voice milestone

See [Voice measurements and limitations](docs/NEXT_VOICE_REPORT.md) and [mobile verification](docs/VOICE_ANDROID.md). Run the existing database upgrade before using Settings → Voice Studio memory. Retention defaults to off. The shared simulation never loads personal Studio preferences.

On macOS with the Swift compiler, build the optional local speech helper from the repository root before starting the API.

```sh
cd backend
.venv/bin/alembic upgrade head
swiftc native/Speech.swift -o native/voice-worker
```

Set RREX_NATIVE=0 to use the previous renderer. Install the matching local system voices for multilingual speech. In Live Calls, start a fictional simulation, answer and enable Speak replies. Enable Keep mic on to interrupt replies and Capture interruption as next turn to test automatic continuation with headphones. Speak as caller starts microphone capture. Leaving the tab stops capture. Reconnect when back in the foreground. Voice Studio still uses the browser's own speech interfaces, which may use a browser vendor service. Use typed input or the local Live Calls simulator for local-only testing.

### Local Voice Studio microphone on the development Mac

To enable the local transcription path when starting the existing API, run the following from backend with the project database active and the Whisper weights installed.

```sh
RREX_STUDIO_MIC=1 .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8017 --no-access-log
```

Use http://localhost:5173/ or http://127.0.0.1:5173/ on that computer. Select Telugu and start the test call. Wait for **Listening · Local Whisper** or **Listening · Local Hima** when the optional Telugu recognizer is enabled. Studio captures 16 kHz PCM with the browser AudioWorklet, detects a pause and sends one utterance of up to 13 seconds to this Mac. Local transcription uses no paid API and saves no audio. The existing transcript and conversation processing settings still apply. Demo Mode stays scripted.

During a local test call, select the input next to the microphone icon. The level meter shows the signal arriving from that device. Switching inputs opens a fresh stream and preserves the transcript. If the level stays flat, check browser permissions, operating system input volume and the selected device. Browser speech recognition may use its own default input. Selecting a microphone in Studio switches recognition to the local engine when available.

If the meter moves but automatic detection misses your words, choose **Talk manually**, speak, then choose **Send voice**. Only audio after the click is included in the manual phrase. **Cancel** discards it. Studio submits a manual turn automatically at 13 seconds and rejects silent or very short clips. With **Auto-listen** checked, the next turn returns to automatic listening. In a shared room, uncheck **Auto-listen** so only a click on **Talk manually** starts a voice turn. The input meter remains active. Use **Mute** to disable the microphone track. A speech detector can hear another speaker or television as speech.

The local Telugu path checks speech before transcription. It ignores empty automatic results and standalone hesitation sounds. Studio compares microphone frames with the known neural playback audio to reduce speaker echo. Headphones still help when sound reflects around the room.

While speaking, watch for **Voice detected**. Studio estimates the background level, boosts a quiet phrase before local transcription and switches to **Transcribing** after a pause. After six seconds without detected speech it offers **Retry microphone** and keeps listening. If the browser stops delivering audio frames for three seconds, Studio reports the interruption. Check the microphone selected for localhost in your browser, then choose **Retry microphone** to open a fresh stream without losing the conversation. Use fictional test speech only.

The local input route accepts same-origin development requests including guest simulations, with a shared 30-attempt-per-minute limit and one local Studio decode at a time. Leave the flag unset on deployed servers. Setting APP_ORIGIN disables this path. Browser speech may still use browser vendor services in other languages or if the local path is unavailable. The input label shows which recognizer is active.

### Optional Telugu recognition and neural speech

The development Mac has a local evaluation install. The local Telugu worker uses the 16 kHz ONNX graph from [Silero VAD 6.3](https://pypi.org/project/silero-vad/6.3/) with the existing ONNX Runtime. From backend, install the model assets once into the isolated Hima environment. The worker reads the graph directly without importing the PyTorch wrapper.

```sh
.models/hima/.venv/bin/python -m pip install --no-deps --only-binary=:all: silero-vad==6.3
```

Restart the backend with the Telugu recognizer enabled.

```sh
RREX_STUDIO_MIC=1 RREX_TELUGU_ASR=hima .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8017 --no-access-log
```

The optional worker loads the [Hima ASR ONNX release](https://huggingface.co/Prahaladha/hima-asr-ONNX/tree/18fa854f8ecaf2f48fe7416035643f86da3834d8) from backend/.models/hima-asr. It uses the local hima_onnx.py, int8 encoder and decoder graphs and external weights, embed.npy, start_of_text.npy, keep_ids.json, mel_filters.npy and tokenizer.json. Keep LICENSE and NOTICE with the model. It runs in the isolated Python environment at backend/.models/hima/.venv with numpy, onnxruntime and tokenizers==0.22.2. The tested runtime was incompatible with tokenizers 1.0.0. The model does not expose a calibrated confidence score in this path. The local Whisper decoder handles model failure. An empty automatic transcript returns to listening silently. An empty manual turn shows a retry hint. Disable Hima by unsetting RREX_TELUGU_ASR.

Speech output uses a separate [Hima Telugu neural voice release](https://huggingface.co/Prahaladha/hima-tts-nano-te-ONNX/tree/8fd92e3956163815892f6adcf7e3aae91e70272b) in backend/.models/hima. For development only, generate the guest WAVs with `PYTHONPATH=. .venv/bin/python native/render_demo.py` before starting Vite. Preview voice plays a fixed sample without microphone access. The signed-in Telugu assistant synthesizes replies locally. Model files and sample WAVs are excluded from Git. Review both publishers' terms before distributing models or generated clips.

After installing the optional speech models and rendering all demo WAVs, run `npm run test:echo` from frontend. This offline check sends delayed and reflected copies of the Sravani clips through Studio's echo filter and interruption detector. It also mixes in a second synthetic voice and checks that the local Telugu worker recognizes website and app keywords. It does not use a physical microphone or a browser.
