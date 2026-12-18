# Cost per connected minute · India

17 December 2026, INR. [Plivo India](https://www.plivo.com/voice/pricing/in/) lists ₹0.38 per domestic minute on 30-second pulses, streaming included, ₹200 per number monthly. [Sarvam pay as you go](https://www.sarvam.ai/api-pricing) lists ₹0.49 per STT minute, ₹2 per thousand Bulbul V4 Flash streaming characters and introductory Sarvam 105B ₹10 input and ₹25 output per million tokens. Verify locality, model terms, language support, quota, credits and taxes before purchase.

Model one connected leg, exact billable minutes, one number shared subject to carrier approval, 300 generated characters, 1,000 uncached input and 100 output tokens, and one full recognition minute per connected minute. API AI spend is 0.49 + 0.60 + 0.010 + 0.0025 = ₹1.1025. Hybrid uses ₹0.60 TTS with local recognition and generation. Self-hosted inference has no assumed per-request fee. No paid service was used.

## Sensitivity example

Use 26 days × 8 hours × 60 × 50% occupancy = 6,240 minutes per peak channel monthly. Assume ₹2,000 monthly for a small app/database base plus ₹1,000 per ten-channel gateway shard rounded up. Assume a GPU worker costs ₹60/hour for 208 scheduled hours = ₹12,480/month, five peak channels per worker. These are editable planning inputs, **not supplier quotes**. Worker count follows the [capacity assumptions](INFRASTRUCTURE_REQUIREMENTS.md). Divide total fixed outlay including ₹200 rental by monthly minutes and add ₹0.38 and applicable AI usage.

| Peak | Monthly connected min | A · self-hosted ₹/min | B · APIs ₹/min | C · hybrid ₹/min |
|---:|---:|---:|---:|---:|
|1|6,240|2.89|2.00|3.49|
|5|31,200|0.88|1.59|1.48|
|10|62,400|0.83|1.53|1.43|
|25|156,000|0.81|1.52|1.41|
|50|312,000|0.80|1.51|1.40|
|100|624,000|0.80|1.50|1.40|

Under these assumptions start with existing hardware for offline experiments. For an elastic pilot compare metered APIs against a measured India-hosted worker. At five channels one GPU worker needs over 11,320 connected minutes/month to beat ₹1.1025/min variable spend. Half occupancy gives 6,240 minutes per channel, so at five channels the worker costs ₹0.40/min. At one channel that same worker costs ₹2/min. Hybrid is justified only if voice quality or a smaller worker compensates for its premium.

Add applicable taxes, connectivity, storage, redundancy, human agents, embedding/knowledge usage, support and setup. A 31-second connection costs two pulses. Model each transferred leg separately. Always-on GPUs, long context, Unicode character billing, pauses and extra numbers change the result. Get an Exotel AgentStream quote before comparing credits with connected minutes.
