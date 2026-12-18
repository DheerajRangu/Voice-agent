# R-REX Voice implementation audit

17 December 2026 · Local development build · Fictional test data

## What actually answers a call?

| Path | Execution and evidence | Boundary |
| --- | --- | --- |
| Signed-out Voice Studio and signed-in Scripted demo | Browser timers, translated strings, a real microphone level meter and optional browser recognition and synthesis. See frontend/src/Studio.tsx, voice.ts and activity.ts. | No LLM. The generated summary is keyword based. Browser speech may use a remote service. |
| Signed-in Local AI | FastAPI checks workspace and agent. Short conversation rules, approved retrieval or a guarded refusal may return immediately. Otherwise voice.py streams Ollama /api/chat with qwen3:1.7b on loopback. The benchmark observed token events for open questions. | An API 200 or a convincing response alone does not demonstrate inference. Model availability needs Ollama. Memory is the last eight submitted messages with source replies excluded. No persistent customer profile memory. |
| Knowledge | TXT, text PDF and DOCX extraction in a bounded child process. Review, agent assignment, immutable versions and approval. Local bge-m3:latest via Ollama, PostgreSQL pgvector cosine search with distance and ambiguity rejection. Browser tests rebuilt an index and answered with the revised price and citation. | Extractive answers preserve the document language. No OCR, web crawling, guaranteed factuality or automatic translation. An unrelated near match is still possible. |
| Live Calls | Authenticated browser WebSockets, 16 kHz mono PCM, local pywhispercpp recognition, macOS say synthesis and Web Audio playback. Two browser sessions exercised operator handoff. | Both call legs are simulations. No telephone number is dialled. The media adapter buffers an utterance before transcription and renders a whole reply before delivery. No continuous duplex ASR. |
| Other AI-like outputs | Language selection, role repairs, objections, interruption detection, qualification, scheduling interpretation, sentiment and summary are mostly rules. Source and safety replies can bypass the model entirely. | A detected intent is not consent. Sentiment and character-based token counts are estimates. No independent evidence of native fluency. |

## Application inventory

| Components | Implemented locally | Missing or simulated |
| --- | --- | --- |
| Account.tsx, main.py, db.py, operations.py | Argon2 password checks, expiring session cookies, signup, workspace switching, four roles, invite codes, scoped database queries, throttling, request limits and aggregate private metrics | No email ownership verification, recovery, MFA, distributed limits, comprehensive audit trail or database row-level policy. A code is displayed locally. No invitation email. |
| main.tsx, store.ts, Orb.tsx, Studio.tsx | Inter, theme, responsive routing, WebGL, text fallback, microphone controls and tab-scoped signed-in call summaries | Demo profile Amrutha and MOMO IT Technologies, Ananya, Arjun and Meera, static greeting and pitch choices. Demo browser persistence is separate from account data. Studio's ₹0 is a demo label, not a billing reconciliation. |
| Campaigns.tsx, Records.tsx, validate.ts, telephony.py | CSV validation and deduplication, fictional leads, masked numbers, opt-out suppression, manual campaign steps, tenant-scoped progress, one-use simulator permission and cooldown | Signed-out 1,248 / 312 / 86 cards, three named campaigns, weekly curves and progress are fixtures. Signed-in campaigns use twelve sample contacts. Schedule, retry and concurrency fields do not operate a dialler. CSV consent cannot enable outreach. |
| LiveCalls.tsx, public/pcm.js, media.py, carrier.py | Call state transitions, replay protocol, monitoring, operator controls, emergency stop, transcript history, historical outcome normalization | Synthetic caller aliases and masked sample IDs. Busy, rejection, timeout and failure can be injected. Transfer means an internal operator accepted. No PSTN routing, live callback receiver, purchased number, SIP or actual carrier transfer. No application recording archive. |
| Automation.tsx, automation.py | Internal appointments, conflict detection, reminders, qualification, reschedule, cancel, approval queue, export and completion | English explicit lead-linked commands can change the local calendar. Other languages can gather preferences without making a booking. Reminders depend on app access. Completion does not deliver a message. |
| Reports.tsx, reporting.py, billing.py | Real workspace aggregates, India dates, filters, CSV, browser print, event rates, plan scenarios, threshold warnings and campaign pause | No payment processor, provider invoice import, real balance or subscription renewal. Prices start at zero. Storage estimates omit indexes, WAL and backups. Per-event checks are not a durable spending guarantee. |
| migrations, Dockerfiles, compose.yaml, ops | Schema migrations, isolated database tests, loopback stack definition, metrics endpoint, dump and recovery scripts | Previous native recovery drill is documented separately. Container build, production TLS, offsite backup, collector, alert delivery and disaster cutover remain unverified. Linux containers have no macOS say or bundled Ollama/Whisper weights. |

There is no general mock HTTP server intercepting the application. The database APIs are functional. Simulation is explicit in the local call provider, the sample audience, scripted UI responses and disconnection of the integration catalogue. Fake model streams and embeddings in tests isolate failure handling. The 145-case CSV records which route answered. It should never be presented as an LLM accuracy score.

## Credentials and integration work

No external credential is necessary for the native fictional test workflow. Keep all future service secrets on the server, outside source control and build contexts. Configure an exact browser origin, secure cookies, private database URL and metrics token per environment. Compose separates database bootstrap and app passwords.

| Disconnected service | Provisioning needed before implementing it |
| --- | --- |
| Plivo or Exotel | Verified business, approved number and traffic class, account identifiers, server auth token or API key and secret, callback verification material and authorized media endpoints. See [telephony comparison](TELEPHONY.md). |
| WhatsApp Business | Approved business and phone identifiers, access token, webhook verification and approved templates. |
| Gmail and SMTP | OAuth client and sender grants or SMTP host, encrypted transport and service credentials. |
| Google Calendar and Sheets | OAuth client, scoped grants, refresh-token storage, calendar and spreadsheet mappings. |
| Zoho CRM, HubSpot, Salesforce | Tenant-specific OAuth apps or authorized service credentials, field mappings, deduplication and retry policy. |
| Sarvam AI and Gemini | Optional server-side API keys, data processing approval and provider adapters. Neither is active. |
| Custom webhooks | Destination allowlist, per-tenant signing material, replay checks and retry queue. |
| Payments | Merchant onboarding, sandbox keys, verified webhooks, ledger and reconciliation. No vendor selected. |

## Costs and release gates

No carrier charges or subscription purchases occurred. Local inference still consumes RAM, CPU/GPU, disk and electricity. A planning example of 100 W incremental draw for 100 hours at ₹10/kWh equals ₹100. These inputs are illustrative. Replace them with measured power and your tariff. The [carrier comparison](TELEPHONY.md) shows a separate monthly phone example. Include number rental, rounded minutes, simultaneous legs, tax, hosting, database, monitoring, backups, support, delivery and any managed inference in a production forecast. No cloud capacity or per-customer margin has been measured.

Before any real traffic, verify provider and legal eligibility, document consent and suppression, test actual devices and accents, validate geographic media routing, review retention/deletion and minimize PII. Require authenticated callbacks, replay-safe event storage, queue workers, idempotent job leases, concurrent cost reservation and fail-closed shutdown. Exercise production credentials in an isolated sandbox first. Review the [operations checklist](OPERATIONS.md) for remaining infrastructure checks. No production approval is implied.
