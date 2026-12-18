import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { ignoreRecognition } from "./src/activity.ts";

// Vite normally resolves this extensionless import.
const hooks = registerHooks({
  resolve(name, context, next) {
    return next(name === "./activity" ? "./activity.ts" : name, context);
  },
});
const { createInput } = await import("./src/studioInput.ts");
hooks.deregister();

test("Idle, cancelled and manual microphone turns never trigger automatic replies", async (t) => {
  let port;
  globalThis.window = globalThis;
  globalThis.AudioWorkletNode = class {
    constructor() {
      this.port = port = { start() {}, close() {} };
    }
    connect() {}
    disconnect() {}
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.AudioWorkletNode;
  });
  const turns = [],
    requests = [];
  const input = await createInput(
    { sampleRate: 16000, audioWorklet: { async addModule() {} } },
    { connect() {} },
    () => assert.fail("Unexpected interruption"),
  );
  t.after(() => input.close());
  t.mock.method(
    globalThis,
    "fetch",
    (_, opts) =>
      new Promise((resolve) => {
        requests.push({
          signal: opts.signal,
          finish: (text) => resolve({ ok: true, json: async () => ({ text }) }),
        });
      }),
  );
  const listen = (manual = false) =>
    input.listen(
      "Telugu",
      () => {},
      () => {},
      (text) => {
        if (!ignoreRecognition(text)) turns.push(text);
      },
      assert.fail,
      manual,
    );
  const feed = (amplitude, n) => {
    for (let i = 0; i < n; i++)
      port.onmessage({ data: new Int16Array(320).fill(amplitude).buffer });
  };
  const phrase = () => {
    feed(2800, 20);
    feed(0, 55);
  };
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  listen();
  feed(0, 1800);
  assert.equal(requests.length, 0);
  phrase();
  assert.equal(requests.length, 1);
  input.cancel();
  assert.equal(requests[0].signal.aborted, true);
  requests[0].finish("హాయ్ అండి");
  await flush();
  phrase();
  assert.equal(requests.length, 1);
  for (const text of ["", "ఉమ్మ్"]) {
    listen();
    phrase();
    requests.at(-1).finish(text);
    await flush();
  }
  assert.deepEqual(turns, []);
  input.cancel();
  listen(true);
  phrase();
  assert.equal(requests.length, 3);
  input.submit();
  input.submit();
  assert.equal(requests.length, 4);
  requests[3].finish("అవునండి");
  await flush();
  input.cancel();
  phrase();
  assert.equal(requests.length, 4);
  assert.deepEqual(turns, ["అవునండి"]);
});
