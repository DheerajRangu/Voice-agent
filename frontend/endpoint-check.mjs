// Deterministic, labelled amplitude envelopes, not recorded microphone data.
import { Endpoint } from "./src/activity.ts";
import assert from "node:assert/strict";
let seed = 175;
function block(amplitude) {
  return Int16Array.from({ length: 320 }, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed / 2147483648 - 1) * amplitude;
  });
}
const results = [];
for (const [language, word] of [
  ["English", "um"],
  ["Telugu", "అంటే"],
  ["Hindi", "मतलब"],
  ["Telugu-English", "inka"],
  ["Hindi-English", "aur"],
]) {
  const row = {
    language,
    attempts: 0,
    premature: 0,
    missed: 0,
    backgroundOnly: 0,
    falseSubmission: 0,
  };
  for (const background of [0, 120, 420, 770]) {
    for (const pause of [6, 15, 24, 39, 58]) {
      for (const level of [800, 1700, 4200, 9000]) {
        const detector = new Endpoint(language);
        const feed = (volume, n) => {
          for (let i = 0; i < n; i++) {
            const state = detector.sample(block(volume));
            if (state !== "listen") return state;
          }
          return "listen";
        };
        row.attempts++;
        feed(background, 30);
        feed(level, 20);
        if (pause >= 24) detector.update(word);
        if (feed(background, pause) === "submit") {
          row.premature++;
          continue;
        }
        feed(level, 22);
        detector.update("Ready?");
        if (feed(background, 100) !== "submit") row.missed++;
      }
    }
    const detector = new Endpoint(language);
    row.backgroundOnly++;
    for (let i = 0; i < 250; i++) {
      if (detector.sample(block(i === 20 ? 6000 : background)) === "submit") {
        row.falseSubmission++;
        break;
      }
    }
  }
  results.push(row);
}
console.log(JSON.stringify(results, null, 2));
assert(
  results.every(
    (row) =>
      row.falseSubmission === 0 &&
      row.missed < row.attempts / 2 &&
      row.premature < row.attempts / 3,
  ),
);
