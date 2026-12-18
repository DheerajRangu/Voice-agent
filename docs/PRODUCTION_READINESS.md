# Production readiness · 17 December 2026

**Local verification only. Keep live calls disabled.** No subscription, real account authentication, public endpoint, phone provisioning, actual carrier call, physical device test or production load test was performed.

## Verification ledger

| Check | Result |
|---|---|
| Local PostgreSQL migration and Alembic check | Applied additive workspace settings migration. No schema drift reported. Existing business tables retained. |
| Python 3.12 pytest | 198 passed. Includes 186 previous cases and regression coverage for streaming, echo, configuration, outage recovery, policy, retrieval and line impairments. Starlette TestClient and Python audioop deprecation warnings remain. Replace audioop before Python 3.13. |
| Black | 27 Python files passed format check. |
| Authenticated synthetic text | 145/145 on each of accuracy, role, language and relevance using fixed anchors. This is policy regression coverage. Native-speaker quality remains ungraded. |
| Local model | Nine script checks passed, six policy routes and three real model turns. Separate media results in [voice report](REALTIME_VOICE_REPORT.md). |
| Frontend | ESLint, TypeScript, 10 tests, Vite production build and runtime checks for Studio and Campaigns passed. Main and orb chunks exceed the 500 kB warning threshold. |
| Chrome | Synthetic microphone, audio playback, interruption, operator takeover, local voice, account, automation, status, language/role, knowledge and telephony settings flows passed. Responsive viewport checks included 360–1920 px. An initial selector timeout was fixed in the configuration harness. A role-flow timeout under concurrent load passed on separate rerun. |
| HTTPS | Built frontend, health endpoint, fictional registration, authenticated WSS live snapshot and logout passed with CA verification on 127.0.0.1. No LAN listener left running by the test. Physical routing and phone permissions are unverified. |

The loaded generative test lost two of twelve turns. The isolated repeat completed eight of eight with different load and warm-up. A regression now covers controlled model timeout recovery. A failed test initially read active calls from the completed history endpoint. It now ends its test call before checking the stored reply. No failures were dropped from the benchmark CSV. Local test accounts and fictional call records may remain. No existing customer data was cleared.

## Physical phone procedure

Use a dedicated trusted private Wi-Fi network with peer traffic allowed, an isolated development database, fictional data and a firewall restricted to the test handset. Do not use public Wi-Fi, port forwarding or a public tunnel. The [microphone API requires a secure context](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia). This setup uses Vite preview only for development. Install OpenSSL 3 with the req -addext option, Python 3 and Node 24. Replace the example address with the Mac's private Wi-Fi IPv4 address. Follow README database setup and use a dedicated terminal for the API. Use one API process on port 8017.

```sh
cd backend
APP_ORIGIN=https://192.168.1.20:4443 COOKIE_SECURE=1 .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8017
```

In a second terminal from the repository root run

```sh
npm --prefix frontend run build
sh ops/mobile.sh 192.168.1.20
```

1. Transfer only .mobile/phone.cer over a trusted channel. Verify the SHA-256 fingerprint against the terminal. Never copy a key or the entire directory. A trusted root can authorize other sites. Use a dedicated test device, control access to the Mac and remove trust immediately after testing. The development CA expires in seven days and leaf in two. Rerun for an IP change or new leaf. Retire the old CA directory after removing trust before generating a new CA.
2. **Android Chrome** — use [Android certificate installation](https://support.google.com/pixelphone/answer/2844832?hl=en) under Security and privacy → More security settings → Encryption and credentials → Install a certificate → CA certificate. Labels vary by vendor. Check OS microphone access and [Chrome site permission](https://support.google.com/chrome/answer/114662?co=GENIE.Platform%3DAndroid&hl=en).
3. **iPhone Safari** — install the downloaded profile from Settings, then follow [Apple root trust instructions](https://support.apple.com/en-us/102390) under General → About → Certificate Trust Settings. Grant microphone access for the site in Safari when prompted.
4. Browse to https://192.168.1.20:4443 with the matching address. Stop if any certificate warning appears. Check /api/health, register a fictional workspace and use Live Calls → inbound simulation → answer. Enable Speak replies, tap Speak as caller and grant microphone access. Test all three languages, a correction, ten seconds of silence and an interruption. Compare partial and final words with the transcript. Verify the mic indicator clears when stopped.
5. **Audio route** — repeat with built-in mic, speaker at low and high volume and Bluetooth earphones paired before starting. Check the selected input by speaking near each mic separately. Enable interruption detection, listen for feedback and inspect the transcript for self-echo. Disconnect Bluetooth during a reply. Stop and reconnect if the route stalls. Capture device, OS, browser, route, prompt, recognition errors and measured turn delay.
6. **Network transition** — leave Wi-Fi during a synthetic turn. Cellular alone normally cannot reach the private Mac. Expect a disconnected state or timeout. Return to the same network, reconnect or refresh, and inspect live state and history for duplicate turns before retrying. Verify emergency stop and recovery from the desktop. Seamless cellular handoff is untested.
7. Stop the preview with Ctrl-C. Remove the CA/profile and site permissions on the phone, retire temporary keys securely, and restore local-only API settings. Never deploy this preview server or development CA.

## Pilot blockers and owner checklist

1. Supply the business legal entity, approved use case, preferred language, required region, expected volume, inbound or outbound direction and a named test owner. Confirm authorized signatory and KYC records directly with the chosen carrier.
2. Approve a quote and India number only after reviewing [telephony gates](TELEPHONY_READINESS.md) and [costs](OPERATING_COST_ANALYSIS.md). Provision a verified account and enter credentials directly into a server-side secret store. Keep secrets and identity documents out of chat.
3. Supply an India-hosted environment, domain and DNS access, trusted HTTPS/WSS certificates, monitoring owner, budget ceiling, stop authority, transfer destination and hours. Approve greeting, AI disclosure, business knowledge, recording policy, retention, consent evidence and suppression process.
4. Provide a consenting internal test caller and an exact authorized internal destination for any later outbound test, a test window and explicit authorization for one call. No external leads.
5. Engineering must first complete signed webhook and media handling, replay protection, lifecycle reconciliation, idempotent dispatch, consent and cost enforcement, emergency carrier hang-up, operator transfer and negative tests. Complete phone, load, native-language and privacy reviews. Address mixed-language ASR before automating customer actions. Validate backup restoration and failure alerts. See [infrastructure](INFRASTRUCTURE_REQUIREMENTS.md).
6. Run a supervised inbound trial first, review both transcript and billing, then seek separate authorization before any outbound trial.
