# Android verification

## Private development setup

1. Use a trusted test Wi-Fi network with client isolation disabled only where appropriate. Keep the Mac on AC power and awake. Use fictional accounts and the separate rrex_mobile database. Do not expose port 4443 to the internet.
2. Build the UI with `cd frontend && npm run build`. From the repository root run `sh ops/android.sh` if the isolated preview is stopped. Confirm the printed IP matches en0. Check `curl --noproxy '*' --cacert .mobile/ca.pem https://<private-IP>:4443/api/health` with the actual address. Expect ready=true. The short-lived leaf is bound to that IP. Reissue after IP changes.
3. On a disposable Android test profile only, transfer the public .mobile/phone.cer over a trusted local connection and compare its SHA-256 fingerprint with the Mac output before importing it as a test CA. Never transfer key files or bypass browser warnings. Remove that trust immediately after testing. Stop if the device disallows test CAs. A publicly trusted staging origin is needed for real users.
4. Open https://&lt;private-IP&gt;:4443/phone-check.html in Chrome. Check secure context and API readiness. From frontend, `node mobile-check.cjs` runs the desktop Chrome mobile viewport test with synthetic media and the development leaf key pinned. It cannot exercise Android hardware.

## Device protocol

Record device model, Android version, Chrome version, battery level, temperature state, network, headset, selected language and timestamp for each run. Record pass, fail, observed delay and reproduction steps. Use consented fictional utterances only.

- Deny microphone access and confirm an actionable warning. Restore permission from site settings and retry. Test the five-second meter, then verify the microphone indicator clears. Repeat with system microphone privacy disabled and restored.
- Sign into the isolated app. Open Live Calls, start and answer an inbound simulation. Enable spoken replies. Tap Speak as caller and ask a support question. Check first and last syllables, rate, dropouts and whether speech starts without extra taps. Repeat in Hindi, Telugu and both mixed modes. Compare exact names, dates and amounts to a written script. Count substitutions separately from transliteration.
- Test speaker, wired headset and Bluetooth headset separately. Switch routes during playback and recording. Disconnect Bluetooth mid-sentence. Confirm no duplicate audio, stuck capture or echo transcript. Recover via Reconnect or a fresh tap when required.
- Enable mic interruption and follow-on capture. Interrupt a short answer at the start and a long answer in the middle and near its end. Verify the old speech stops, only one new turn appears and the new intent is answered. Repeat with the speaker loud, a fan and background conversation. Measure acoustic stop with a second consented test recorder, including the detection interval. Mark false starts and missed words.
- Rotate portrait to landscape while recording and playing, then return to portrait. Check the buttons fit at 360 px. Lock, unlock and switch apps. Capture should end when hidden. Reconnect explicitly after foregrounding. Check for lingering microphone indicators.
- Disable Wi-Fi during recording and during playback. A private LAN origin is unreachable on cellular alone. Verify a clear disconnected state, no delayed replay or repeated action and successful reconnection on returning to the original LAN. Test actual handoff on authorized HTTPS staging with both networks reachable.
- Measure idle battery drain for 15 minutes, then repeat for 15 minutes of alternating speech and playback at the same brightness. Compare battery percentage, system battery usage, thermal throttling, CPU and dropped frames using Android Studio or system diagnostics. Repeat three times with Bluetooth on and off. Verify resources return to idle after ending.
- Sign out and verify the previous media socket cannot resume. Remove site permissions, development CA and test certificate copy. Stop the preview when finished.

Physical-device results remain outstanding. Browser measurements cannot establish Bluetooth compatibility, mobile power use, acoustic quality or cellular handoff.
