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
