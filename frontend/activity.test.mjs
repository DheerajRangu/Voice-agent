import test from "node:test";
import assert from "node:assert/strict";
import { Activity, shouldEnd, optOut } from "./src/activity.ts";
test("short spikes do not interrupt, sustained voice activates and silence clears", () => {
  const a = new Activity();
  for (let frame = 0; frame < 50; frame++) assert.equal(a.sample(0.01), false);
  assert.equal(a.sample(0.6), false);
  assert.equal(a.sample(0.6), false);
  assert.equal(a.sample(0.6), true);
  for (let frame = 0; frame < 9; frame++) assert.equal(a.sample(0.002), true);
  assert.equal(a.sample(0.002), false);
});
test("recognize explicit end and suppression requests", () => {
  for (const input of [
    "bye",
    "stop",
    "please end this call",
    "ఆపండి",
    "बस",
    "बंद करो",
  ])
    assert.ok(shouldEnd(input));
  for (const input of [
    "అసలు నాకు కాల్ చేయకండి",
    "कॉल मत करो",
    "Please do not call again",
    "opt out",
  ]) {
    assert.ok(optOut.test(input));
    assert.ok(shouldEnd(input));
  }
  assert.equal(shouldEnd("I need a one stop shop"), false);
});

import { Endpoint, BargeIn } from "./src/activity.ts";
test("silence and low steady background noise do not submit speech", () => {
  const detector = new Endpoint(),
    noise = new Int16Array(320).fill(180);
  for (let i = 1; i < 250; i++) assert.equal(detector.sample(noise), "listen");
  assert.equal(detector.sample(noise), "silence");
});
test("a short pause inside speech is preserved and a longer one ends the turn", () => {
  const detector = new Endpoint(),
    speech = new Int16Array(320).fill(3400),
    quiet = new Int16Array(320);
  for (let i = 0; i < 20; i++) detector.sample(speech);
  for (let i = 0; i < 12; i++) assert.equal(detector.sample(quiet), "listen");
  for (let i = 0; i < 10; i++) detector.sample(speech);
  for (let i = 0; i < 20; i++) assert.equal(detector.sample(quiet), "listen");
  assert.equal(detector.sample(quiet), "submit");
});
test("barge-in ignores spikes and dispatches once after three frames", () => {
  const detector = new BargeIn();
  assert.deepEqual(
    [0.6, 0.1, 0.6, 0.6, 0.6, 0.6].map((n) => detector.sample(true, n)),
    [false, false, false, false, true, false],
  );
  assert.equal(detector.sample(false, 0.9), false);
});
test("romanized suppression and a request to wait are distinct", () => {
  for (const text of [
    "phone mat karo",
    "call cheyakandi",
    "कॉल न करें",
    "ఫోన్ చేయకండి",
  ])
    assert.ok(shouldEnd(text));
  assert.equal(shouldEnd("रुकिए"), false);
});

test("further contact refusals stop studio turns", () => {
  for (const text of [
    "No more calls",
    "Leave me alone",
    "మళ్లీ సంప్రదించకండి",
    "फिर फोन नहीं करना",
  ])
    assert.ok(shouldEnd(text));
});

test("adaptive endpoints hold thinking pauses and shorten complete questions", () => {
  for (const [language, text, frames] of [
    ["English", "um", 65],
    ["Hindi", "मतलब", 65],
    ["Telugu", "ఇంకా", 65],
    ["English", "repu morning enti?", 17],
    ["Hindi", "कल morning", 25],
  ]) {
    const endpoint = new Endpoint(language);
    endpoint.update(text);
    for (let i = 0; i < 21; i++)
      endpoint.sample(new Int16Array(320).fill(2700));
    for (let i = 1; i < frames; i++)
      assert.equal(endpoint.sample(new Int16Array(320)), "listen");
    assert.equal(endpoint.sample(new Int16Array(320)), "submit");
    assert.equal(endpoint.silenceMs, frames * 20);
  }
});
test("repeated pauses extend the next speech window", () => {
  const endpoint = new Endpoint();
  for (let burst = 0; burst < 3; burst++) {
    for (let i = 0; i < 15; i++)
      endpoint.sample(new Int16Array(320).fill(3600));
    for (let i = 0; i < 12; i++)
      assert.equal(endpoint.sample(new Int16Array(320)), "listen");
  }
  assert.equal(endpoint.threshold, 44);
});

import { teluguSpeech, teluguVoice } from "./src/teluguSpeech.ts";
test("Telugu speech preserves proper names, references, numbers and links", () => {
  assert.equal(
    teluguSpeech("Ravi, మీ website లో 42 orders వచ్చాయా?"),
    "Ravi, మీ వెబ్‌సైట్ లో 42 ఆర్డర్స్ వచ్చాయా?",
  );
  assert.equal(
    teluguSpeech("MOMO IT Technologies నుంచి Ananya, AI"),
    "మోమో ఐ టీ టెక్నాలజీస్ నుంచి అనన్య, ఏ ఐ",
  );
  assert.equal(
    teluguSpeech("repu morning meeting ఉందా?"),
    "రేపు మార్నింగ్ మీటింగ్ ఉందా?",
  );
  assert.equal(
    teluguSpeech("it is 10:30 https://website.test/meeting team@example.org"),
    "it is 10:30 https://website.test/meeting team@example.org",
  );
});
test("prefer enhanced local Telugu speech over compact speech", () => {
  const local = { lang: "te_IN", name: "Geeta", localService: true };
  const premium = { ...local, name: "Enhanced Telugu" };
  const remote = { ...premium, localService: false };
  assert.equal(teluguVoice([remote, local, premium]), premium);
  assert.equal(teluguVoice([remote, local]), local);
  assert.equal(teluguVoice([remote]), undefined);
});

import { demoReply } from "./src/demoDialogue.ts";
test("Telugu demo responds to clarification, correction and repeated team acceptance", () => {
  const past = [];
  for (const [input, expected] of [
    ["హాయ్ హాయ్ హలో", "help"],
    ["ఏం సహాయం", "scope"],
    ["అర్థం కాని మాటలు", "clarify"],
    ["వాటర్", "water"],
    ["మీ బృందం మా బృందం కాదండి", "correct"],
    ["బృందంతో అవును మాట్లాడాలి అనుకుంటున్నాను", "human"],
    ["అవును మాట్లాడాలి అనుకుంటున్నాను", "again"],
  ]) {
    const reply = demoReply(input, 1, past);
    assert.equal(reply.key, expected);
    if (expected === "human" || expected === "again")
      assert.ok(!reply.text.includes("?"));
    past.push(reply.key);
  }
});
test("demo handoff acceptance depends on the previous question", () => {
  for (const [lang, yes, no] of [
    [0, "yes", "no"],
    [1, "అవును", "కాదు"],
    [2, "हाँ", "नहीं"],
  ]) {
    assert.equal(demoReply(yes, lang, []).key, lang === 1 ? "purpose" : "help");
    assert.equal(demoReply(yes, lang, ["cost"]).key, "human");
    assert.equal(demoReply(no, lang, ["cost"]).key, "decline");
    assert.equal(demoReply("website", lang, ["help", "site"]).key, "limit");
    assert.equal(
      demoReply("???", lang, ["clarify", "limit", "clarify"]).key,
      "topic",
    );
  }
});

import { StudioTurn } from "./src/activity.ts";
test("Telugu retains the start of speech across the five-second silence boundary", () => {
  const capture = new StudioTurn("Telugu");
  const silence = new Int16Array(320),
    speech = new Int16Array(320).fill(3500);
  for (let i = 0; i < 247; i++) assert.equal(capture.push(silence), undefined);
  for (let i = 0; i < 20; i++) assert.equal(capture.push(speech), undefined);
  let clip;
  for (let i = 0; i < 50 && !clip; i++) clip = capture.push(silence);
  assert.ok(clip);
  assert.equal(clip.filter((x) => x === 3500).length, 20 * 320);
  assert.ok(clip.length <= 320 * (16 + 20 + 50));
});
test("Studio keeps Telugu phrases together across a 600 ms pause", () => {
  const capture = new StudioTurn("Telugu");
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 20; j++)
      assert.equal(capture.push(new Int16Array(320).fill(1600)), undefined);
    for (let j = 0; j < 30; j++)
      assert.equal(capture.push(new Int16Array(320)), undefined);
  }
  let clip;
  for (let i = 0; i < 20 && !clip; i++)
    clip = capture.push(new Int16Array(320));
  assert.equal(clip.filter((x) => x === 1600).length, 40 * 320);
});

test("Telugu guest conversation stays open and follows the customer's questions", () => {
  const past = [];
  for (const [input, key] of [
    ["ఆ చెప్పండి మాట్లాడండి", "purpose"],
    ["ఆ చెప్పండి మాట్లాడండి", "choose"],
    ["నాకు అన్ని ప్రశ్నలకి సమాధానం చెప్పగలరా", "capabilities"],
    ["పంట కోత ఎలా చేస్తారు", "outside"],
    ["ఎలా హెల్ప్ చేయగలరు", "scope"],
    ["అవును సార్", "choose"],
  ]) {
    assert.equal(shouldEnd(input), false);
    const reply = demoReply(input, 1, past);
    assert.equal(reply.key, key, input);
    assert.match(reply.text, /[ఀ-౿]/u);
    assert.doesNotMatch(reply.text, /వినిపించలేదు|సైన్ ఇన్|ఆపేద్దాం/u);
    past.push(reply.key);
  }
  assert.ok(shouldEnd("సరే బై"));
});
test("Telugu permission and follow-ups depend on the previous question", () => {
  for (const input of [
    "ఆ, చెప్పండి మాట్లాడండి!",
    "హా చెప్పండి",
    "aa cheppandi matladandi",
    "అవును సార్",
  ])
    assert.equal(demoReply(input, 1, []).key, "purpose", input);
  assert.equal(demoReply("అవును సార్", 1, ["site"]).key, "orders");
  assert.equal(demoReply("కాదు", 1, ["site"]).key, "catalog");
  assert.equal(demoReply("అవును యాప్ కావాలి", 1, ["site"]).key, "app");
  assert.equal(demoReply("అవును సార్", 1, ["meeting"]).key, "human");
  assert.equal(demoReply("ela help chestaru", 1, ["purpose"]).key, "scope");
});
test("polite goodbyes end the call without matching words inside questions", () => {
  for (const input of [
    "సరే బై",
    "సరే, బై అండి!",
    "సరే బాయ్",
    "sare bye",
    "okay bye",
    "ठीक है, बाय।",
  ]) {
    assert.ok(shouldEnd(input), input);
    assert.equal(optOut.test(input), false);
  }
  for (const input of [
    "బైక్ కావాలి",
    "What does bye mean?",
    "అవును సార్",
    "సరే",
    "okay buy it",
  ])
    assert.equal(shouldEnd(input), false, input);
});

import { prepareSpeech } from "./src/activity.ts";
test("Studio recognizes quiet speech below the old cutoff and prepares it for ASR", () => {
  const turn = new StudioTurn("Telugu");
  const room = new Int16Array(320).fill(8);
  for (let i = 0; i < 330; i++) assert.equal(turn.push(room), undefined);
  for (let i = 0; i < 28; i++) {
    const amplitude = [75, 110, 180, 130][i % 4];
    const pcm = Int16Array.from({ length: 320 }, (_, n) =>
      Math.round(Math.sin((n * Math.PI) / 40) * amplitude),
    );
    assert.equal(turn.push(pcm), undefined);
  }
  assert.equal(turn.speaking, true);
  let clip;
  for (let i = 0; i < 50 && !clip; i++) clip = turn.push(room);
  assert.equal(turn.speaking, false);
  assert.ok(clip);
  assert.equal(Math.max(...clip), 180);
  assert.equal(Math.max(...prepareSpeech(clip)), 2880);
});
test("Studio waits through silence, steady background noise, and isolated clicks", () => {
  for (const level of [0, 180, 590]) {
    const turn = new StudioTurn("Telugu");
    for (let i = 0; i < 800; i++) {
      const sample = i < 60 ? 0 : i === 605 ? 5600 : level;
      assert.equal(turn.push(new Int16Array(320).fill(sample)), undefined);
    }
    assert.equal(turn.hasSpeech, false);
  }
});
test("Studio gain preserves relative levels and leaves normal audio alone", () => {
  assert.deepEqual(
    [...prepareSpeech(new Int16Array([0, 512, -1024]))],
    [0, 2048, -4096],
  );
  assert.deepEqual(
    [...prepareSpeech(new Int16Array([0, 16384, -32768]))],
    [0, 16384, -32768],
  );
  assert.deepEqual([...prepareSpeech(new Int16Array([0, 0]))], [0, 0]);
});

test("Studio keeps a quiet second word starting at the end of the pause", () => {
  const turn = new StudioTurn("Telugu");
  const room = new Int16Array(320);
  for (let i = 0; i < 30; i++) turn.push(room);
  const word = () => {
    for (let i = 0; i < 14; i++)
      assert.equal(
        turn.push(new Int16Array(320).fill(i % 2 ? 110 : 62)),
        undefined,
      );
  };
  word();
  for (let i = 0; i < 35; i++) assert.equal(turn.push(room), undefined);
  word();
  let clip;
  for (let i = 0; i < 48 && !clip; i++) clip = turn.push(room);
  assert.equal(clip.filter((x) => x > 0).length, 28 * 320);
});
test("Studio retains a short, softly spoken word before a long pause", () => {
  const capture = new StudioTurn("Telugu");
  const frame = (n) => new Int16Array(320).fill(n);
  for (let j = 0; j < 40; j++) capture.push(frame(0));
  for (const amplitude of [18, 21, 13, 124, 127, 110, 92, 37, 67, 69, 44])
    capture.push(frame(amplitude));
  assert.equal(capture.hasSpeech, true);
  for (let j = 0; j < 34; j++) assert.equal(capture.push(frame(0)), undefined);
  for (const amplitude of [48, 70, 65, 47, 105, 125, 107, 90, 98, 86])
    assert.equal(capture.push(frame(amplitude)), undefined);
  let clip;
  for (let j = 0; j < 48 && !clip; j++) clip = capture.push(frame(0));
  assert.ok(clip.includes(124) && clip.includes(125));
});

import { ManualTurn } from "./src/activity.ts";
test("Manual voice keeps an entire quiet turn without requiring automatic detection", () => {
  const manual = new ManualTurn();
  const quiet = new Int16Array(320).fill(65);
  for (let i = 0; i < 25; i++) assert.equal(manual.push(quiet), false);
  for (let i = 0; i < 50; i++) manual.push(new Int16Array(320));
  for (let i = 0; i < 25; i++) manual.push(quiet);
  const clip = manual.finish();
  assert.equal(clip.length, 100 * 320);
  assert.equal(clip.filter((v) => v === 65).length, 50 * 320);
  assert.ok(prepareSpeech(clip)[0] >= 655);
});
test("Manual voice rejects silence, isolated clicks and clips below the API minimum", () => {
  const turn = new ManualTurn();
  for (let j = 0; j < 45; j++)
    turn.push(new Int16Array(320).fill(j === 4 ? 500 : 0));
  assert.equal(turn.finish(), undefined);
  const early = new ManualTurn();
  for (let j = 0; j < 12; j++) early.push(new Int16Array(320).fill(2000));
  assert.equal(early.finish(), undefined);
});
test("Manual input signals submission at the local decoder limit", () => {
  const turn = new ManualTurn(),
    frame = new Int16Array(320).fill(2100);
  for (let i = 0; i < 649; i++) assert.equal(turn.push(frame), false);
  assert.equal(turn.push(frame), true);
  assert.equal(turn.finish().byteLength, 416000);
});
test("Studio ends a strong utterance when soft room noise continues after speech", () => {
  const turn = new StudioTurn("Telugu");
  for (let i = 0; i < 50; i++) turn.push(new Int16Array(320));
  for (let i = 0; i < 40; i++)
    turn.push(new Int16Array(320).fill(i % 2 ? 6200 : 3800));
  let clip;
  for (let i = 0; i < 50 && !clip; i++)
    clip = turn.push(new Int16Array(320).fill(340));
  assert.ok(clip);
  assert.equal(clip.filter((v) => v >= 3800).length, 40 * 320);
});

import { ignoreRecognition, PlaybackEcho } from "./src/activity.ts";
test("Silent and filler-only microphone events cannot start a conversation", () => {
  for (const text of [
    "",
    "…",
    "ఉమ్మ్",
    "ఉమ్ ఉమ్మ్!",
    "హ్మ్",
    "హ్మ్మ్",
    "umm",
    "uh... hmm",
    "हम्म",
  ])
    assert.ok(ignoreRecognition(text), text);
  for (const text of [
    "హాయ్ అండి",
    "అవునండి",
    "అవును",
    "ఉమ్మ్ చెప్పండి",
    "ఆ",
    "సరే బై",
    "stop",
    "हाँ",
    "yes",
    "hmm what is the cost?",
  ])
    assert.equal(ignoreRecognition(text), false, text);
});
test("Playback tails are ignored without suppressing a customer's answer", () => {
  const last = "హలో అండి, నేను అనన్య. ఓ నిమిషం మాట్లాడొచ్చా?";
  assert.ok(ignoreRecognition("ఓ నిమిషం మాట్లాడొచ్చా", last));
  assert.ok(ignoreRecognition(last, last));
  assert.ok(
    ignoreRecognition(
      "కానీ యాప్ కానీ అవసరం ఉందేమో తెలుసుకుందామని కాల్ చేశాను",
      "మీ బిజినెస్‌కి వెబ్‌సైట్ గానీ యాప్ గానీ అవసరముందేమో తెలుసుకుందామని కాల్ చేశాను.",
    ),
  );
  assert.equal(ignoreRecognition("అవునండి", last), false);
  assert.equal(ignoreRecognition("సరే బై", "సరే బై"), false);
});
test("A delayed speaker copy is suppressed but a different voice can interrupt", () => {
  const reference = new PlaybackEcho(),
    barge = new BargeIn();
  let n = 42;
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647 - 0.5;
  const playback = Float32Array.from({ length: 32000 }, random);
  reference.start(playback, 16000, 100);
  for (let block = 0; block < 4; block++) {
    const echoed = Int16Array.from(
      playback.slice(block * 320, block * 320 + 320),
      (x) => -12000 * x + random() * 100,
    );
    const at = 240 + 20 * block;
    assert.equal(reference.filter(echoed, at), true);
    assert.equal(barge.sampleFrame(true, echoed), false);
  }
  for (let i = 0; i < 3; i++) {
    const user = Int16Array.from({ length: 320 }, () => random() * 8500);
    assert.equal(reference.filter(user, 400 + i * 20), false);
    assert.equal(barge.sampleFrame(true, user), i === 2);
  }

  assert.equal(
    reference.filter(
      Int16Array.from(playback.slice(14400, 14720), (x) => x * 8000),
      2600,
    ),
    false,
  );
});
test("Short spaced noise bursts do not accumulate into a turn", () => {
  const turn = new StudioTurn("Telugu");
  for (let i = 0; i < 30; i++) {
    for (let j = 0; j < 3; j++)
      assert.equal(turn.push(new Int16Array(320).fill(4200)), undefined);
    for (let j = 0; j < 42; j++)
      assert.equal(turn.push(new Int16Array(320)), undefined);
  }
  assert.equal(turn.hasSpeech, false);
});
test("Polite Telugu confirmation and questions are relevant when actually spoken", () => {
  assert.equal(demoReply("అవునండి", 1, ["help"]).key, "purpose");
  assert.equal(demoReply("అవునండి", 1, ["cost"]).key, "human");
  assert.equal(demoReply("ఎందుకు ఎందుకు", 1, []).key, "purpose");
  assert.equal(demoReply("ఏం చేస్తున్నారు", 1, []).key, "scope");
});
test("An aligned echo mixed with a caller preserves the caller's speech", () => {
  const audio = Float32Array.from(
    { length: 16000 },
    (_, i) => 0.22 * Math.sin(i * 0.06 + i * i * 0.0002),
  );
  const filter = new PlaybackEcho();
  filter.start(audio, 16000, 0);
  const first = Int16Array.from(audio.slice(0, 320), (v) => v * 18000);
  assert.equal(filter.filter(first, 120), true);
  const mixed = Int16Array.from(
    audio.slice(320, 640),
    (v, i) => v * 18000 + 5000 * Math.cos(i * 0.22),
  );
  assert.ok(filter.filter(mixed, 140));
  let error = 0;
  for (let i = 0; i < 320; i++)
    error += Math.abs(mixed[i] - 5000 * Math.cos(i * 0.22));
  assert.ok(error / 320 < 100);
});

test("Telugu gym app conversation acknowledges the idea, keeps the audience and accepts correction", () => {
  const past = [];
  for (const [text, key] of [
    ["ఆ మాట్లాడవచ్చు చెప్పండి", "purpose"],
    ["ఆ మాట్లాడండి చెప్పండి", "choose"],
    [
      "అలానా నేను నాకు ప్రస్తుతం వచ్చేసి ఒక జిమ్ అప్లికేషన్ లాగా ఒకటి తయారు చేద్దాం అనుకుంటున్నాను అండి",
      "gymAudience",
    ],
    ["ఆ అంటే ఒక జిమ్ అప్లికేషన్ కావాలి నాకు", "gymChoice"],
    [
      "అంటే ఇదే అండి జిమ్ జిమ్ చేస్తాం కదా జిమ్ము అప్లికేషన్ నాకు ఒకటి యాప్ కావాలనుకుంటున్నాను",
      "appGoal",
    ],
    ["జిమ్ చేసేవాళ్ళు", "gymMembers"],
    ["అట్లా కాదు పిచ్చ మొహమా", "repair"],
    ["నాకు క్లాస్ బుకింగ్ కావాలి", "classes"],
    ["అవును", "nextFeature"],
    ["ఇంకేమీ లేదు", "appDone"],
  ]) {
    const reply = demoReply(text, 1, past);
    assert.equal(reply.key, key, text);
    assert.match(reply.text, /[ఀ-౿]/u);
    assert.ok((reply.text.match(/\?/g) ?? []).length <= 1);
    assert.doesNotMatch(reply.text, /పిచ్చ|వివరిస్తారా|సైన్ ఇన్/u);
    past.push(key);
  }
});
test("Spoken Telugu and mixed-language application requests use the same context", () => {
  for (const text of [
    "ఆ మాట్లాడవచ్చప్పండి",
    "మాట్లాడవచ్చు చెప్పండి",
    "aa matladavachu cheppandi",
  ])
    assert.equal(demoReply(text, 1, []).key, "purpose", text);
  for (const text of [
    "gym application kavali",
    "జిమ్ము కోసం app కావాలి",
    "నాకు ఫిట్నెస్ అప్లికేషన్ కావాలి",
  ]) {
    const first = demoReply(text, 1, []);
    assert.equal(first.key, "gymAudience", text);
    assert.equal(
      demoReply("gym chese vallu", 1, [first.key]).key,
      "gymMembers",
    );
    assert.equal(demoReply("owners", 1, [first.key]).key, "gymOwner");
    assert.equal(demoReply("ట్రైనర్ల కోసం", 1, [first.key]).key, "gymTrainer");
  }
  assert.equal(demoReply("జిమ్ చేసేవాళ్ళు", 1, ["app"]).key, "gymMembers");
  assert.equal(
    demoReply("మెంబర్స్ కాదు ట్రైనర్ల కోసం", 1, ["gymMembers"]).key,
    "gymTrainer",
  );
  assert.equal(demoReply("అట్లా కాదండి", 1, ["gymMembers"]).key, "repair");
  assert.equal(demoReply("అవునండి", 1, ["gymMembers"]).key, "workoutPlan");
  assert.equal(
    demoReply("trainer", 1, ["gymMembers", "workoutPlan"]).key,
    "trainerPlan",
  );
  assert.equal(
    demoReply("ఫీజు కట్టాలి", 1, ["gymMembers", "repair"]).key,
    "payments",
  );
  assert.equal(
    demoReply("ఆన్‌లైన్ పేమెంట్", 1, ["gymOwner", "payments"]).key,
    "billing",
  );
});
test("App conversations respect topic changes, pricing and transfer limits", () => {
  const past = ["gymAudience", "gymMembers"];
  assert.equal(demoReply("జిమ్ యాప్ వద్దు", 1, past).key, "decline");
  assert.equal(demoReply("నేను జిమ్ కి వెళ్తున్నాను", 1, []).key, "clarify");
  assert.equal(demoReply("వర్కౌట్లు వద్దు", 1, past).key, "gymFeature");
  assert.equal(demoReply("జిమ్ యాప్ ఖర్చు ఎంత", 1, past).key, "cost");
  assert.equal(demoReply("మీ టీమ్ తో మాట్లాడాలి", 1, past).key, "human");
  assert.equal(demoReply("మీటింగ్ బుక్ చేయాలి", 1, past).key, "meeting");
  assert.equal(demoReply("వెబ్‌సైట్ కావాలి", 1, past).key, "site");
  assert.equal(demoReply("అవును", 1, [...past, "site"]).key, "orders");
  assert.equal(demoReply("ఒక అప్లికేషన్ కావాలి", 1, []).key, "app");
  assert.equal(demoReply("మా విద్యార్థుల కోసం", 1, ["app"]).key, "appAudience");
  assert.equal(demoReply("app", 1, [...past, "appDone"]).key, "app");
  assert.equal(demoReply("gym application", 0, []).key, "app");
  assert.equal(demoReply("ऐप चाहिए", 2, []).key, "app");
});
test("A short Telugu lead-in stays with the request after a 780 ms hesitation", () => {
  const capture = new StudioTurn("Telugu");
  const frame = (n) => new Int16Array(320).fill(n);
  for (let i = 0; i < 24; i++) capture.push(frame(3600));
  for (let i = 0; i < 39; i++) assert.equal(capture.push(frame(0)), undefined);
  for (let i = 0; i < 46; i++)
    assert.equal(capture.push(frame(3200)), undefined);
  let clip;
  for (let i = 0; i < 50 && !clip; i++) clip = capture.push(frame(0));
  assert.equal(clip.filter((v) => v > 0).length, 70 * 320);
});

import { gymSummary } from "./src/demoGym.ts";

function teluguSession() {
  let brief;
  const history = [];
  return (text, key) => {
    const reply = demoReply(text, 1, history, brief);
    assert.equal(reply.key, key, text);
    assert.match(reply.text, /[ఀ-౿]/u);
    assert.ok((reply.text.match(/\?/g) ?? []).length <= 1);
    history.push(key);
    brief = reply.brief;
    return brief;
  };
}

test("Telugu discovery keeps separate requirements through explanations and detours", () => {
  const send = teluguSession();
  send("చెప్పండి మాట్లాడదాం", "purpose");
  send("ఏంటి అర్థం కాలేదు నాకు", "explainPurpose");
  send("ఆ అదే లైక్ ఏంటి మీరు ఎందుకు కాల్ చేశారు ఫస్ట్", "whyCalling");
  send("నాకు ఒక జిమ్ యాప్ కావాలండి ఒక ఐడియా ఉంది", "gymAudience");
  send("ఎవరు వాడతారంటే జిమ్ చేసేటోళ్ళు వాడతారండి అంతే కదా", "gymMembers");
  send("ఇద్దరి కోసం", "gymBoth");
  assert.deepEqual(send("మెంబర్స్ అంటే అర్థం కాలేదు", "defineMembers"), {
    audience: "both",
  });
  send(
    "అలాంటిది అనుకోండి రోజు వచ్చే వర్కౌట్లు వాళ్ళ మెంబర్షిప్ ఎప్పుడు ఎక్స్పర్ అయిపోతుందో ఇంకా ఎప్పుడెప్పుడు ఏ ఏవైనా అప్డేట్స్ ఆర్ ఈవెంట్స్ వస్తే చూసుకోవడానికి అట్లా",
    "gymOverview",
  );
  send("లైక్ ఏఐ ఇస్తే బాగుంటది", "aiPlan");
  const proposed = send("అంటే లైక్ వర్కౌట్ ప్లాన్స్ ఏఐ డిజైన్ చేసి ఇస్తే బాగుంటది", "aiReview");
  const accepted = send("ఆ అలా కూడా ఉంటే బాగుంటది", "reviewAccepted");
  assert.equal(proposed.review, undefined);
  assert.deepEqual(accepted, {
    audience: "both",
    workout: true,
    ai: true,
    expiry: true,
    updates: true,
    events: true,
    review: true,
  });
  send("అంటే అట్లా కూడా ఉంటే బాగుంటాది అంటానా", "noted");
  send("పిచ్చి ముండా", "respect");
  send("అప్పు ఉంది తీరుస్తావా", "debt");
  send("ఉమ్ కాదు ఏం ఇప్పుడు ఏం చేస్తావ్ నాకు తెలుసుకోనే", "gymScope");
  send("అంటే", "explainPlan");
  send("అంటే ఏంటి నాకు అర్థం కాదా", "examplePlan");
  const final = send("పిచ్చి ముండా", "pause");
  assert.ok(shouldEnd("సరే బాయ్ అండి"));
  assert.deepEqual(final, accepted);
  const summary = gymSummary(final);
  for (const word of ["ఏఐ", "గడువు", "ఈవెంట్స్", "ట్రైనర్", "నిర్వాహకులు"])
    assert.ok(summary.includes(word));
  assert.doesNotMatch(summary, /అప్పు|పిచ్చి|లక్ష్యాల/u);
});

test("Gym brief separates pending questions from accepted and declined suggestions", () => {
  const send = teluguSession();
  send("gym app", "gymAudience");
  send("gym chesetollu", "gymMembers");
  send("AI workout plans", "aiPlan");
  const selected = send("అవును", "personalPlan");
  assert.equal(selected.personal, true);
  assert.doesNotMatch(gymSummary(selected), /ట్రైనర్/u);
  const revised = send("ట్రైనర్ అవసరం లేదు", "reviewDeclined");
  assert.equal(revised.review, false);
  assert.equal(revised.ai, true);
  assert.equal(send("website", "site"), undefined);
  assert.equal(send("gym app", "gymAudience").ai, undefined);
});

test("Telugu feature combinations and AI requests work without the example word order", () => {
  for (const [features, expected] of [
    ["membership expiry, workouts, events", "gymOverview"],
    ["వర్కౌట్లు గడువు", "gymWorkoutExpiry"],
    ["updates and workouts", "gymWorkoutNews"],
    ["events and membership expiry", "gymExpiryNews"],
    ["membership expiry", "gymExpiry"],
    ["కొత్త ఈవెంట్స్", "gymNews"],
  ]) {
    const send = teluguSession();
    send("జిమ్ యాప్", "gymAudience");
    const brief = send(features, expected);
    assert.equal(
      Boolean(brief.workout),
      features.includes("workout") || features.includes("వర్కౌట్లు"),
    );
    assert.equal(send("మీ టీమ్ తో మాట్లాడాలి", "human").ai, undefined);
  }
  const send = teluguSession();
  send("gym application", "gymAudience");
  assert.equal(send("AI కావాలి", "aiChoice").ai, undefined);
  assert.equal(send("AI workout plan కావాలండి", "aiPlan").ai, true);
  assert.equal(send("జిమ్ యాప్ వద్దు", "decline"), undefined);
});

test("A plan author is not the audience and suggestions are not stated requirements", () => {
  const send = teluguSession();
  send("gym app", "gymAudience");
  send("members", "gymMembers");
  send("workouts, membership expiry, events", "gymOverview");
  const brief = send("ట్రైనర్ ఇస్తారు", "trainerPlan");
  assert.equal(brief.audience, "members");
  assert.match(gymSummary(brief), /ఈవెంట్స్/u);
  assert.doesNotMatch(gymSummary(brief), /అప్‌డేట్స్|ప్రోగ్రెస్/u);
  assert.equal(send("అవును", "progress").progress, undefined);
  send("ఇంకేమీ లేదు", "appDone");
  assert.equal(send("నాకు ఇంకో యాప్ కావాలి", "app"), undefined);
});
