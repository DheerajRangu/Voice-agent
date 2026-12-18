# Infrastructure measurements and sizing

17 December 2026. Local development workstation, Apple M3, 8 CPU cores, 10 GPU cores, Metal 4, 8 GiB unified memory. Free disk started around 2.3 GiB and fell to about 1.1 GiB during overlapping jobs. System swap in use reached 5,558 MiB in one sample. Free storage and reduce competing work before further model installs.

## Measurements

| Component | Observed footprint and timing |
|---|---|
| Ollama | Local tags report 1,359,293,444 bytes for Qwen3 1.7B and 1,157,672,605 for BGE-M3. Ollama ps showed 1.9 GB and 1.2 GB respectively at 4096 context, both fully GPU-placed. Sampled Ollama process up to 80,320 KiB RSS and 32.5% CPU. GPU allocations are separate from those RSS samples. |
| Model requests | Local embed probe BGE-M3 load 2661.7 ms, total 4045.6 ms. Four-token capped Qwen generate load 71.5 ms, total 562.3 ms. Single observations under contention, warm state uncontrolled. |
| Whisper | Tiny 75 MiB, Small Q5 182 MiB, Turbo Q5 548 MiB on disk. Initial recognizer acquisition 357, 375, 1443 ms respectively. Mixed reused Turbo in under 1 ms. Two recognizers cached per process with serialized decoding. |
| Audio and Python | 28 line runs took 56.86 s elapsed, 4.06 user and 3.79 system CPU seconds, maximum process RSS 372,899,840 bytes via time -l. This includes conversion and inference work in Python. Sampled Python CPU up to 41.3%. A separate FastAPI worker snapshot after reload showed 68,320 KiB RSS, 0.1% CPU. |
| Synthesis | Sampled say process up to 36,192 KiB RSS and 28.5% CPU. See voice report for substantial uncached delays. |
| PostgreSQL and pgvector | Database size 10,482,479 bytes. knowledge_chunks total relation 172,032 bytes including vectors and indexes. Cluster 76 MiB. Idle application connection processes around 8 MiB each. PostgreSQL sampled up to 0.3% CPU during line test, which does not exercise retrieval. pgvector shares the database backend. |
| Frontend | Built assets about 1.8 MiB. Node preview snapshot 116,848 KiB RSS, 0% CPU. Static files can be served without Node. Browser device rendering and Web Audio costs were not isolated. |

System GPU utilization from 45 AGXAccelerator samples around 600 ms apart during the line benchmark averaged 73%, maximum 100%. OS process samples include unrelated activity and shared pages. They cannot be summed or attributed per model. Neither dedicated accelerator memory nor per-component GPU time was available. No sustained production concurrency measurement.

One live synthetic turn at a time was measured. A narrow batch of 1/2/4 English decodes took 59/82/159 ms wall time. The app has a four-simulation workspace limit, two model slots and a single Whisper lock per worker. At 1.66 s per Telugu final decode, an illustrative one turn per six seconds implies about 3.6 sessions at saturation before previews, retrieval, synthesis or headroom. A single local test conversation is the sensible starting point.

## Estimated Linux load-test starting points

These are hypotheses for an India-region deployment. Each shared application shard is budgeted for up to ten calls at 2 vCPU and 4 GiB including gateway buffering. Separate managed database minimum 2 vCPU, 4 GiB and 30 GB expandable storage. Assume a full AI worker serves five active calls at 8 vCPU, 32 GiB and one 24 GB GPU. Hybrid keeps ASR and the LLM local and outsources TTS. Budget the same GPU count initially. API-only offloads all inference except retrieval and needs no local GPU if embeddings are also hosted.

| Calls | Gateway vCPU / GiB | Full or hybrid AI workers / GPUs | AI vCPU / GiB | Duplex PCM Mbps |
|---:|---:|---:|---:|---:|
|1|2 / 4|1|8 / 32|0.512|
|5|2 / 4|1|8 / 32|2.56|
|10|2 / 4|2|16 / 64|5.12|
|25|6 / 12|5|40 / 160|12.8|
|50|10 / 20|10|80 / 320|25.6|
|100|20 / 40|20|160 / 640|51.2|

16 kHz × 16 bits × two directions. Allow at least 33% extra for base64 plus transport overhead. Provision separate standby capacity, backups and metrics. Start with 50 GB model volume per worker. Retain no raw audio by default. Test long mixed-language turns, reconnects, transfer double legs and tenant fairness with synthetic media at each step. Record queue depths, underruns, WER, p95, cost and thermal stability before accepting or increasing any capacity assumption.
