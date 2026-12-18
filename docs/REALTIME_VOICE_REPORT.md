# Real-time voice verification · 17 December 2026

**Open-ended speech remains too slow for a live pilot.** A cached English policy answer can arrive in under one second. An ordinary generated answer took several seconds on this Mac. Telugu-English recognition lost important words. No carrier or physical handset was involved.

## Implementation

The authenticated Live Calls media socket receives mono 16 kHz PCM in 20 ms frames. The browser requests echo cancellation, noise suppression and automatic gain, tracks background energy, requires sustained speech and waits 420 or 640 ms after speech. Silence without speech clears the buffer at five seconds. The client caps a turn at 13 seconds, the server at 15. The existing Studio browser fallback remains available.

Provisional decoding uses a six-second rolling window, minimum increments of 1.2 s English, 1.8 s Hindi and 3.6 s Telugu, and skips quiet or busy periods. Reset cancels the background task and signals Whisper to abort. These are repeated bounded decodes, not stateful acoustic-token streaming. The final full utterance is decoded independently before conversation or business actions. Short Telugu clips produced no previews. Speech language is initially the selected language. Text language routing can change the next turn. Script switching and Romanized text remain easier than detecting an unexpected spoken language.

Recent history, deterministic repairs, permission-scoped approved knowledge and streamed Ollama generation share the existing routing. The first checked sentence enters the speech queue immediately. A worker renders it while generation can continue. Ordered 100 ms audio blocks are paced with an 85 ms sentence break. Model failures now offer a localized team contact and set modelError. This is a recovery prompt, never a transfer confirmation. Corrected names, repeated pauses, incomplete callback times, discounts and refusals have targeted rules. Linked follow-up automation still requires explicit validated details. Free-form generation can still be wrong.

With interruption monitoring enabled, playback microphone frames are used only for local energy detection. Three sustained blocks trigger local playback cancellation and socket replacement. The backend checks call revisions and clears stale output. Exact recent assistant echoes are rejected at final input. Residual room echoes, partial matches, background talk, hardware buffering and false interruptions remain possible. The user needs to start another capture after interruption. Cancellation cannot reclaim all native synthesis work already running.

## Measured local results

From backend with the private test database and local models available, run the following separately.

```sh
PYTHONPATH=. .venv/bin/python tests/stream_bench.py 4
PYTHONPATH=. .venv/bin/python tests/stream_bench.py 2 --open
.venv/bin/python line_check.py 5
```

Synthetic macOS speech was paced into the authenticated ASGI media WebSocket through real local ASR, database, dialogue or Qwen and speech synthesis. Measurement stops at receipt of the first nonempty PCM packet. Total includes a fixed 420 ms endpoint pause after the final input block. Device and carrier delay are excluded. First token starts at model invocation. Reply includes routing, model and persistence. First PCM starts after submit handling begins. Stage timings overlap. WER uses normalized whitespace word edit distance, so transcription into another script is penalized. Each row repeats one phrase, insufficient for a language-wide score.

[Policy turns](VOICE_SOCKET.csv) · medians in ms, four successful trials each. Repetition benefits from the shared static phrase cache. No model tokens were generated. Collected before removing speculative safety-phrase warming.

| Language | ASR | Reply | Synthesis | First PCM | Total | First trial total | WER |
|---|---:|---:|---:|---:|---:|---:|---:|
| English |86.5|19.5|1|133.5|565|1241|0%|
| Hindi |446|8|0.5|459.5|890|1850|14.3%|
| Telugu |1658.5|11|0.5|1709.5|2144|3566|33.3%|
| Telugu-English |1600|5.5|0|1610|2038.5|1987|66.7%|

[Generated turns](VOICE_GENERATIVE.csv) · isolated repeat after reducing speculative work, two successful trials per language. All eight returned genuine first-token telemetry. Median ms rounded to nearest millisecond.

| Language | ASR | First token | Reply | Synthesis | First PCM | Total | WER |
|---|---:|---:|---:|---:|---:|---:|---:|
| English |77|549|811|1093|1883|2312|0%|
| Hindi |2455|821|2179|856|5476|5905|42.9%|
| Telugu |1659|1619|2322|1993|6022|6454|33.3%|
| Telugu-English |2203|979|1853|2167|6213|6640|83.3%|

The earlier open run overlapped other work including Chrome tests. English trial 1 and Hindi trial 2 returned stream errors, 10/12 succeeded. Exact cause unresolved. Across both runs, 18 successful samples had pooled median / nearest-rank p95 in ms of ASR 1591 / 3204, token 798 / 2516, synthesis 1392 / 6630, first PCM 5783 / 12713 and total 6212 / 13139. This p95 is the maximum, with failures excluded. Different prompts, load and builds prevent attributing differences to a particular optimization. Collect at least 100 unique human utterances per language and line profile before estimating service levels.

Chrome synthetic microphone and operator test observed 83 ms submit to first scheduled playback on a cached reply, 58 ms recognition, 79 ms server first PCM, 0 ms extra scheduling queue, 2.6 and 0.1 ms local interrupt dispatch. These are individual samples before the final warm-up adjustment. The 60 ms energy window precedes dispatch. Speaker stop and mouth-to-ear time have not been measured.

## Telephone impairments

[Offline line data](VOICE_LINES.csv) contains five clean runs and one run per impaired profile per phrase. The clean direct-render clips differed from the socket run. Delay fields add simulated transit and endpoint timing. They are not wall-clock network measurements.

| WER | Clean PCM16 | 8 kHz μ-law, 80 ms one way | 8 kHz A-law, 180 ms, 6% loss, noise σ 480 |
|---|---:|---:|---:|
| English |42.9%|42.9%|57.1%|
| Hindi |14.3%|28.6%|28.6%|
| Telugu |33.3%|33.3%|50%|
| Telugu-English |66.7%|83.3%|66.7%|

English lost the opening request but retained the shop website topic. Hindi distorted the website term. Telugu retained much of the request with spelling errors. Mixed input substantially corrupted “online orders”. Never rely on these clips for booking, pricing or customer identity verification. A lower WER on a single noisy utterance does not imply better quality. Line fixtures also cover dropped connections and interruption after 60 ms plus two transit delays. No jitter buffer, real PSTN echo or human intelligibility panel was tested.

## Technology choices

* Retain installed [whisper.cpp](https://github.com/ggml-org/whisper.cpp) via pywhispercpp and Metal, three threads, English Tiny, Hindi Small Q5 and Telugu Large v3 Turbo Q5 with a Telugu vocabulary hint. Keep the existing fallback model and override. [faster-whisper](https://github.com/SYSTRAN/faster-whisper) supports CPU INT8 and NVIDIA CUDA/cuDNN. Benchmark it on Linux before switching. [Silero VAD](https://github.com/snakers4/silero-vad) is MIT-licensed and suitable for an 8/16 kHz CPU comparison against current energy gating. Neither alternative was installed or timed. No default model replacement.
* macOS say uses Indian locale selection, available Aman/Rishi/Tara English choices, Lekha Hindi and Geeta Telugu where installed. Questions use 158 wpm and other text 166. Short phrases, local expressions and pauses help pacing. No validated emotional control, gender guarantee on missing voices or human pronunciation scoring. Browser voices depend on the device. Native say still renders a sentence before playback.
* For Linux evaluate [Indic Parler-TTS](https://huggingface.co/ai4bharat/indic-parler-tts) first for English, Hindi and Telugu with style prompting. Apache 2.0 model card. Compare [IndicF5](https://huggingface.co/ai4bharat/IndicF5) for Hindi and Telugu with licensed reference audio and express consent. MIT model card, separate English coverage needed. Both require dependency, dataset, voice-rights and redistribution review. Benchmark CPU latency and a 24 GB CUDA test host before sizing. Sentence chunking is feasible, native sample streaming is unverified.
* [Sarvam streaming speech](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/set-the-language) is an optional hosted comparator for Indic and mixed text. Check commercial terms, retention, India processing, speaker availability and pronunciation with consented scripts. No hosted speech provider is enabled. See [cost analysis](OPERATING_COST_ANALYSIS.md).

### Final warming check

Removing all proactive fallback synthesis caused one Chrome run to spend 4148 ms in synthesis and 4261 ms to first playback. The final build preloads only the selected language's safe response. Chrome repeated the same support-hours test with 88 ms ASR, 16 ms reply, 0 ms cached synthesis, 112 ms to server PCM, 125 ms to scheduled browser audio, zero queue delay, and local dispatch times of 16.3 and 0.2 ms. This individual observation does not establish a general speedup. The multilingual tables predate this last cache-only adjustment.
