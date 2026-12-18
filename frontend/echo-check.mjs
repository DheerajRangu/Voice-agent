// Run from frontend after rendering the Telugu demo and installing Hima.
// No browser, microphone, network, or saved caller audio is needed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import {
  PlaybackEcho,
  BargeIn,
  StudioTurn,
  prepareSpeech,
} from "./src/activity.ts";
import lines from "./src/teluguDemo.json" with { type: "json" };

function clip(name) {
  const wav = readFileSync("src/generated-telugu/" + name + ".wav");
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt16LE(34), 16);
  const start = wav.indexOf("data") + 8;
  assert.ok(start > 8);
  const pcm = new Int16Array(
    wav.buffer,
    wav.byteOffset + start,
    wav.readUInt32LE(start - 4) / 2,
  );
  return {
    samples: Float32Array.from(pcm, (v) => v / 32768),
    rate: wav.readUInt32LE(24),
  };
}
function resample({ samples, rate }, target) {
  const data = new Float32Array(Math.floor((samples.length / rate) * target));
  for (let i = 0; i < data.length; i++) {
    const pos = (i * rate) / target,
      j = Math.floor(pos);
    data[i] =
      samples[j] + (pos - j) * ((samples[j + 1] ?? samples[j]) - samples[j]);
  }
  return { samples: data, rate: target };
}

function replay(name, rate, delay, reflection, drift, caller) {
  const ref = resample(clip("Sravani-" + name), rate);
  const mic = resample(ref, 16000 * (1 + drift / 1e6)).samples;
  const echo = new PlaybackEcho(),
    interrupt = new BargeIn(),
    recent = [];
  echo.start(ref.samples, rate, 0);
  let stop = Infinity,
    capture;
  for (
    let i = 0;
    i < Math.max(mic.length, 11200 + (caller?.length ?? 0)) + 24000;
    i += 320
  ) {
    const frame = Int16Array.from({ length: 320 }, (_, k) => {
      const j = i + k - delay * 16;
      const direct = j < stop ? (mic[j] ?? 0) : 0;
      const bounce = j - 130 < stop ? (mic[j - 130] ?? 0) : 0;
      const customer = caller?.[i + k - 11200] ?? 0;
      return Math.round(
        32767 * (0.6 * direct + reflection * bounce + customer),
      );
    });
    echo.filter(frame, (i + 320) / 16);
    if (!capture && i >= mic.length) capture = new StudioTurn("Telugu");
    if (!capture) {
      recent.push(frame);
      if (recent.length > 10) recent.shift();
      if (interrupt.sampleFrame(true, frame)) {
        assert.ok(
          caller && i >= 11200,
          "False interruption on " + name + " at " + i / 16 + " ms",
        );
        stop = i + 320;
        capture = new StudioTurn("Telugu");
        for (const chunk of recent) capture.push(chunk);
      }
      continue;
    }
    const turn = capture.push(frame);
    if (turn) {
      assert.ok(
        caller && Number.isFinite(stop),
        "Unexpected turn after " + name,
      );
      return prepareSpeech(turn);
    }
  }
  assert.ok(!caller, "Missed interruption");
}
const rooms = [
  [48000, 120, 0, 0],
  [44100, 120, 0, 0],
  [48000, 190, 0.14, 0],
  [48000, 230, 0.19, 90],
  [48000, 280, 0.23, 160],
];
for (const room of rooms)
  for (const name of Object.keys(lines)) replay(name, ...room);
console.log(Object.keys(lines).length * rooms.length, "echo-only cases passed");
const caller = resample(clip("Bhavana-choose"), 16000).samples;
const input = [];
for (const [delay, reflection] of [
  [120, 0],
  [180, 0.12],
  [230, 0.18],
]) {
  const turn = replay("purpose", 48000, delay, reflection, 0, caller);
  const header = Buffer.alloc(4);
  header.writeUInt32LE(turn.byteLength);
  input.push(header, Buffer.from(turn.buffer));
}
const worker = spawnSync(
  resolve("../backend/.models/hima/.venv/bin/python"),
  ["-I", "-u", resolve("../backend/native/recognize_telugu.py")],
  {
    cwd: resolve("../backend/.models/hima-asr"),
    input: Buffer.concat(input),
    encoding: "utf8",
    timeout: 45000,
    env: { PATH: "/usr/bin:/bin", TOKENIZERS_PARALLELISM: "false" },
  },
);
if (worker.error) throw worker.error;
assert.equal(worker.status, 0, worker.stderr);
const outputs = worker.stdout.trim().split("\n").map(JSON.parse);
assert.equal(outputs.length, 3);
for (const text of outputs) {
  assert.match(text, /వెబ్.*సైట్.*కావాలా.*యాప్.*కావాలా/u);
  assert.doesNotMatch(text, /బిజినెస్|కాల్ చేశాను/u);
}
console.log(
  "Three overlapping voice checks passed for website and app keywords",
);
