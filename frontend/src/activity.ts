export const optOut =
  /\b(leave me alone|no more (?:calls?|messages?)|stop calling|opt out|do not call|don't call|never call|call mat kar\w*|phone mat kar\w*|(?:call|phone) cheya(?:ku|kandi)|unsubscribe|do not contact|don’t call)\b|మళ్లీ సంప్రదించక|फिर फोन नहीं|కాల్ చేయక|ఫోన్ చేయక|फोन मत|कॉल मत|कॉल न करें/i;
export function shouldEnd(text: string) {
  return (
    optOut.test(text) ||
    /^(?:(?:సరే|సరేనండి|అవును|ఓకే|అలాగే|థాంక్స్|సార్|అండి|sare|sarey|okay|ok|thanks|thank you|ठीक है)[,!.।\s]+)*(?:బై|బాయ్|గుడ్ బై|bye|goodbye|बाय)(?:[,!.।\s]+(?:బై|బాయ్|అండి|సార్|థాంక్స్|bye|sir|thanks|बाय))*[.!?,।\s]*$/iu.test(
      text.trim(),
    ) ||
    /^(?:please )?(?:stop|bye|goodbye|hang up|end (?:this |the )?call|no thanks|not interested|ఆపండి|వద్దు|ఆపేయండి|బై|बंद करो|अलविदा|बस)[.!?।\s]*$/i.test(
      text.trim(),
    ) ||
    /\b(?:stop|end) (?:this |the )?(?:call|conversation)\b/i.test(text)
  );
}
// Require sustained energy, with a higher threshold for playback interruption.
export class Activity {
  private noise = 0.015;
  private activeFrames = 0;
  private quietFrames = 0;
  speaking = false;
  sample(level: number) {
    if (!this.speaking && level < 0.08)
      this.noise = 0.95 * this.noise + 0.05 * level;
    if (level > Math.max(0.055, this.noise * 3)) {
      this.activeFrames++;
      this.quietFrames = 0;
    } else {
      this.activeFrames = 0;
      this.quietFrames++;
    }
    if (this.activeFrames >= 3) this.speaking = true;
    if (this.quietFrames >= 10) this.speaking = false;
    return this.speaking;
  }
}

function frameLevel(pcm: Int16Array) {
  let sum = 0;
  for (const x of pcm) sum += (x / 32768) ** 2;
  return Math.sqrt(sum / (pcm.length || 1));
}

// PCM arrives in 20 ms blocks. A longer thought gets a longer pause.
export class Endpoint {
  get hasSpeech() {
    return this.voiced >= this.requiredFrames;
  }
  get voicedMs() {
    return this.voiced * 20;
  }
  get silenceMs() {
    return this.quiet * 20;
  }
  private pauseCount = 0;
  private hint = "";
  private language: string;
  private requiredFrames: number;
  constructor(language = "English", requiredFrames = 6) {
    this.requiredFrames = requiredFrames;
    this.language = language;
  }
  update(text: string) {
    this.hint = text.trim().toLowerCase();
  }
  get threshold() {
    if (
      /(?:\b(?:um+|uh+|hmm+|and|or|but|because|actually|matlab|aur|ante|inka)|అంటే|ఇంకా|మరి|అలాగే|और|मतलब|फिर|लेकिन|तो)[, …]*$/u.test(
        this.hint,
      )
    )
      return 65;
    const slow =
      this.pauseCount > 1 ||
      (this.frames - this.quiet > 70 &&
        this.voiced / (this.frames - this.quiet) < 0.5);
    if (slow) return 44;
    const complete = /[?।!]$/.test(this.hint);
    if (complete && this.voiced > 14) return 17;
    const indic = this.language !== "English" || /[అ-౿ऀ-ॿ]/.test(this.hint);
    return (this.voiced > 75 ? 32 : 21) + (indic ? 4 : 0);
  }
  private voiced = 0;
  private consecutive = 0;
  private quiet = 0;
  private noise = 0.003;
  private frames = 0;
  sample(pcm: Int16Array) {
    const floor = this.frames >= 19 && this.noise < 0.005 ? 0.009 : 0.014;
    return this.sampleLevel(frameLevel(pcm), Math.max(floor, this.noise * 2.6));
  }
  sampleLevel(rms: number, threshold: number) {
    this.frames++;
    if (rms > threshold) {
      this.consecutive++;
      if (this.consecutive >= 3) {
        if (this.voiced > 0 && this.quiet >= 8) this.pauseCount++;
        this.voiced++;
        this.quiet = 0;
      }
    } else {
      // Widely separated bumps must not accumulate into a spoken phrase.
      if (!this.hasSpeech && this.quiet >= 10) this.voiced = 0;
      this.consecutive = 0;
      this.quiet++;
      this.noise = 0.94 * this.noise + 0.06 * rms;
    }
    if (!this.hasSpeech) return this.frames >= 250 ? "silence" : "listen";
    return this.quiet >= this.threshold ? "submit" : "listen";
  }
}
export class BargeIn {
  sampleFrame(active: boolean, frame: Int16Array) {
    return this.sample(active, (frameLevel(frame) * 128) / 22);
  }
  private count = 0;
  sample(active: boolean, energy: number) {
    this.count = active && energy > 0.23 ? this.count + 1 : 0;
    return this.count === 3;
  }
}

// Keep a short rolling lead-in while waiting. A word starting near the old
// five-second silence cutoff must survive until we have enough voiced frames.
export class StudioTurn {
  private detector: Endpoint;
  private frames = new Int16Array(650 * 320);
  private length = 0;
  private readonly telugu: boolean;
  private levels: number[] = [];
  private threshold = 0.014;
  private speechLevel = 0;
  private readonly minimumLevel = 0.001;
  get speaking() {
    return this.detector.hasSpeech && this.detector.silenceMs < 200;
  }
  get hasSpeech() {
    return this.detector.hasSpeech;
  }
  constructor(language: string) {
    // Count four frames after the two-frame onset guard for short words.
    this.detector = new Endpoint(language, 4);
    this.telugu = language === "Telugu";
  }
  push(pcm: Int16Array) {
    if (pcm.length !== 320) throw Error("Expected a 20 ms microphone frame");
    const level = frameLevel(pcm);
    // Estimate the room from the quietest part of the previous second.
    // Freeze the estimate during speech so a long vowel cannot raise it.
    if (!this.hasSpeech) {
      this.levels.push(level);
      if (this.levels.length > 50) this.levels.shift();
      const sorted = [...this.levels].sort((a, b) => a - b);
      const background = sorted[Math.floor(sorted.length * 0.15)];
      this.threshold = Math.max(
        this.minimumLevel,
        Math.min(0.04, background * 2),
      );
      // Ignore a steady low hum starting after digital silence. Quiet speech
      // varies in level between syllables even when its peaks are small.
      const quietest = sorted.find((x) => x >= this.minimumLevel / 2);
      if (quietest !== undefined && sorted[sorted.length - 1] < quietest * 1.25)
        this.threshold = 0.04;
    }
    // Noise suppression can lift the room level once someone speaks.
    // A sustained drop below the speaker's normal level is also a pause.
    const gate = Math.max(
      this.threshold,
      Math.min(0.04, this.speechLevel * 0.12),
    );
    const result = this.detector.sampleLevel(level, gate);
    if (this.hasSpeech && level > gate)
      this.speechLevel += 0.1 * (level - this.speechLevel);
    if (!this.detector.hasSpeech && this.length >= 16 * 320) {
      this.frames.copyWithin(0, 320, this.length);
      this.length -= 320;
    }
    this.frames.set(pcm, this.length);
    this.length += 320;
    // A short opening like “ఆ అంటే…” can have a longer pause before the request.
    const pause = this.telugu ? (this.detector.voicedMs < 640 ? 860 : 720) : 0;
    if (
      this.length === this.frames.length ||
      (result === "submit" && level <= gate && this.detector.silenceMs >= pause)
    ) {
      return this.frames.slice(0, this.length);
    }
  }
}

// Apply a single bounded gain to a confirmed phrase. Keep pauses and
// consonants at their relative levels. Never amplify an idle audio stream.
export function prepareSpeech(samples: Int16Array<ArrayBuffer>) {
  let peak = 0;
  for (const x of samples) peak = Math.max(peak, Math.abs(x));
  if (!peak || peak >= 4096) return samples;
  const gain = Math.min(16, 4096 / peak);
  for (let i = 0; i < samples.length; i++)
    samples[i] = Math.round(samples[i] * gain);
  return samples;
}

// Manual input starts only on the user's click. It bypasses automatic
// speech boundaries but shares the short local decoder's duration limit.
export class ManualTurn {
  private samples = new Int16Array(650 * 320);
  private length = 0;
  private audibleFrames = 0;
  private hasSignal = false;
  push(frame: Int16Array) {
    if (frame.length !== 320) throw Error("Expected a 20 ms microphone frame");
    if (frameLevel(frame) >= 0.0005) this.audibleFrames++;
    // The local decoder needs a peak of 0.02 after at most 16x gain.
    if (!this.hasSignal) this.hasSignal = frame.some((x) => Math.abs(x) >= 41);
    this.samples.set(frame, this.length);
    this.length += frame.length;
    return this.length === this.samples.length;
  }
  finish() {
    if (this.length < 13 * 320 || this.audibleFrames < 3 || !this.hasSignal)
      return;
    return this.samples.slice(0, this.length);
  }
}

// Only microphone events pass through this check. Typed messages stay literal.
export function ignoreRecognition(text: string, recentPlayback = "") {
  const clean = (s: string) =>
    s
      .normalize("NFC")
      .toLowerCase()
      .replace(/[\p{P}\p{S}\s]+/gu, " ")
      .trim();
  const heard = clean(text);
  if (!heard) return true;
  if (shouldEnd(text)) return false;
  if (
    heard
      .split(" ")
      .every((word) =>
        /^(?:u+h+|u+m+|h+m+|m{2,}|ఉ(?:మ్)+|హ(?:మ్)+|హ్(?:మ్)+|మ్(?:మ్)+|उम्म+|हम्म+)$/u.test(
          word,
        ),
      )
  )
    return true;
  // An echoed tail can survive acoustic echo cancellation during interruption.
  const spoken = clean(recentPlayback);
  if (heard === spoken) return true;
  const words = heard.split(" ");
  if (words.length < 3) return false;
  if (spoken.endsWith(" " + heard)) return true;
  // ASR can split compounds and change the first syllable of a playback tail.
  if (words.length < 5) return false;
  const compact = words.join("");
  const tail = compact.slice(-Math.max(24, Math.ceil(compact.length * 0.6)));
  return compact.length >= 24 && spoken.replaceAll(" ", "").endsWith(tail);
}

// Match the known neural playback waveform against incoming 20 ms audio.
// Allow for speaker delay, volume changes and polarity inversion. Leave
// unrelated microphone frames intact so callers can still interrupt.
export class PlaybackEcho {
  private audio?: Float32Array;
  private started = 0;
  private expires = 0;
  private next = -1;
  private gain = 0;
  start(samples: Float32Array, rate: number, now: number) {
    this.next = -1;
    this.gain = 0;
    this.started = now;
    this.expires = now + (samples.length * 1000) / rate + 480;
    const step = rate / 16000;
    const audio = new Float32Array(Math.floor(samples.length / step));
    for (let i = 0; i < audio.length; i++) {
      const pos = i * step;
      const j = Math.floor(pos);
      audio[i] =
        samples[j] + (pos - j) * ((samples[j + 1] ?? samples[j]) - samples[j]);
    }
    this.audio = audio;
  }
  // Remove strong copies and subtract an aligned, quieter copy when the
  // caller speaks at the same time.
  filter(frame: Int16Array, now: number) {
    if (now > this.expires) this.audio = undefined;
    const audio = this.audio;
    if (!audio) return false;
    const predicted = this.next;
    if (predicted >= 0) this.next += frame.length;
    if (frameLevel(frame) < 0.0005) return false;
    const position = Math.round((now - this.started) * 16);
    const last = Math.min(audio.length - frame.length, position + 960);
    const first = Math.max(0, position - 7680);
    let best = 0,
      offset = -1,
      scale = 0;
    const score = (j: number, stride: number) => {
      let xy = 0,
        xx = 0,
        yy = 0;
      for (let i = 0; i < frame.length; i += stride) {
        const x = frame[i],
          y = audio[j + i];
        xy += x * y;
        xx += x * x;
        yy += y * y;
      }
      if (yy < 1e-7 || !xx) return 0;
      const value = (xy * xy) / (xx * yy);
      if (stride === 1 && value > best) {
        best = value;
        offset = j;
        scale = xy / yy;
      }
      return value;
    };
    // Follow a stable path across frames. Reacquire after clock drift.
    if (predicted >= first && predicted <= last) {
      for (
        let j = Math.max(first, predicted - 2);
        j <= Math.min(last, predicted + 2);
        j++
      )
        score(j, 1);
    }
    // A vowel can have several similar peaks a pitch period apart.
    // Prefer the strongest match across the delay window.
    if (best < 0.82) {
      for (let j = first; j <= last; j++) {
        if (score(j, 8) < 0.45) continue;
        if (score(j, 1) > 0.985) break;
      }
    }
    const aligned = predicted >= first && predicted <= last && this.gain !== 0;
    // A second voice biases the apparent speaker gain. Keep the last clean
    // estimate through overlap instead of subtracting the caller too.
    if (best >= 0.82 || (!aligned && best >= 0.56)) {
      this.next = offset + frame.length;
      this.gain = scale;
    } else if (aligned) {
      // Use the previous frame's gain only if it reduces the mixed signal.
      offset = predicted;
      scale = this.gain;
      let delta = 0;
      for (let i = 0; i < frame.length; i++) {
        const echo = scale * audio[offset + i];
        delta += echo * (echo - 2 * frame[i]);
      }
      if (delta >= 0) return false;
    } else return false;
    if (best >= 0.82) frame.fill(0);
    else
      for (let i = 0; i < frame.length; i++) {
        frame[i] = Math.max(
          -32768,
          Math.min(32767, Math.round(frame[i] - audio[offset + i] * scale)),
        );
      }
    return true;
  }
}
