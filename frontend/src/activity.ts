export const optOut =
  /\b(leave me alone|no more (?:calls?|messages?)|stop calling|opt out|do not call|don't call|never call|call mat kar\w*|phone mat kar\w*|(?:call|phone) cheya(?:ku|kandi)|unsubscribe|do not contact|don’t call)\b|మళ్లీ సంప్రదించక|फिर फोन नहीं|కాల్ చేయక|ఫోన్ చేయక|फोन मत|कॉल मत|कॉल न करें/i;
export function shouldEnd(text: string) {
  return (
    optOut.test(text) ||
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

// PCM arrives in 20 ms blocks. A longer thought gets a longer pause.
export class Endpoint {
  get silenceMs() {
    return this.quiet * 20;
  }
  private pauseCount = 0;
  private hint = "";
  private language: string;
  constructor(language = "English") {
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
    this.frames++;
    let sum = 0;
    for (const x of pcm) sum += (x / 32768) ** 2;
    const rms = Math.sqrt(sum / (pcm.length || 1));
    // Lower the floor for quiet talkers only after sampling a quiet room.
    const floor = this.frames >= 20 && this.noise < 0.005 ? 0.009 : 0.014;
    if (rms > Math.max(floor, this.noise * 2.6)) {
      this.consecutive++;
      if (this.consecutive >= 3) {
        if (this.voiced > 0 && this.quiet >= 8) this.pauseCount++;
        this.voiced++;
        this.quiet = 0;
      }
    } else {
      this.consecutive = 0;
      this.quiet++;
      this.noise = 0.94 * this.noise + 0.06 * rms;
    }
    if (this.voiced < 6) return this.frames >= 250 ? "silence" : "listen";
    return this.quiet >= this.threshold ? "submit" : "listen";
  }
}
export class BargeIn {
  private count = 0;
  sample(active: boolean, energy: number) {
    this.count = active && energy > 0.23 ? this.count + 1 : 0;
    return this.count === 3;
  }
}
