// Local only. Requires macOS say, Chrome, Vite and the simulator.
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const path = require("node:path");
const folder = mkdtempSync(
  path.join(require("node:os").tmpdir(), "rrex-audio-"),
);
const sample = path.join(folder, "caller.wav");
process.on("exit", () => rmSync(folder, { recursive: true, force: true }));
execFileSync("say", [
  "-o",
  sample,
  "--data-format=LEI16@16000",
  "What are your support hours?",
]);
const follow = process.argv.includes("--follow");
const { chromium } = require("@playwright/test");
const TARGET_URL = "http://localhost:5173";
(async () => {
  const b = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: [
      "--mute-audio",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--use-file-for-fake-audio-capture=" + sample,
    ],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1380, height: 900 } });
    p.setDefaultTimeout(20000);
    const click = (t) => p.getByText(t, { exact: true }).first().click();
    const fill = (name, v) => p.fill("input[name=" + name + "]", v);
    const wait = (t) => p.getByText(t, { exact: true }).first().waitFor();
    const email = "demo" + Date.now() + "@example.org",
      pass = require("crypto").randomUUID();
    if (follow) {
      p.on("websocket", (ws) => {
        if (!ws.url().includes("/media/")) return;
        ws.on("framereceived", ({ payload }) => {
          const event = JSON.parse(payload);
          if (event.event !== "media" || event.timings)
            console.log("received", event.event, event.timings?.kind ?? "");
        });
        ws.on("framesent", ({ payload }) => {
          const ev = JSON.parse(payload).event;
          if (ev !== "media") console.log("sent", ev);
        });
        ws.on("close", () => console.log("closed"));
      });
      const otherFile = path.join(folder, "barge.wav");
      execFileSync("say", [
        "-o",
        otherFile,
        "--data-format=LEI16@16000",
        "I need a website for my bakery.",
      ]);
      const wav = (file) =>
        require("node:fs").readFileSync(file).toString("base64");
      await p.addInitScript(
        ([first, next]) => {
          // A repeatable two-utterance source. Use the real worklet, socket, recognizer and playback.
          const start = AudioBufferSourceNode.prototype.start;
          let inject;
          AudioBufferSourceNode.prototype.start = function (...args) {
            start.apply(this, args);
            if (inject) {
              const fire = inject;
              inject = undefined;
              setTimeout(fire, 180);
            }
          };
          navigator.mediaDevices.getUserMedia = async () => {
            const ctx = new AudioContext({ sampleRate: 16000 }),
              out = ctx.createMediaStreamDestination();
            const play = async (data) => {
              const source = ctx.createBufferSource();
              source.buffer = await ctx.decodeAudioData(
                Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer,
              );
              source.connect(out);
              start.call(source);
            };
            inject = () => play(next);
            setTimeout(() => play(first), 400);
            return out.stream;
          };
        },
        [wav(sample), wav(otherFile)],
      );
    }
    await p.goto(TARGET_URL);
    await p.click("[title=Workspace]");
    await click("Sign in or register");
    await click("Register");
    await fill("email", email);
    await fill("password", pass);
    await fill("name", "Example");
    await fill("company", "Demo Studio");
    await click("Create account");
    await wait("Hello, Example");
    p.setDefaultTimeout(16000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await click("Live Calls");
    await click("Start simulation");
    await click("Answer");
    await wait("Ready");
    const managerEmail = "manager" + Date.now() + "@example.org";
    const code = (
      await (
        await p.request.post(TARGET_URL + "/api/invite", {
          headers: {
            "x-rrex": "1",
            "x-workspace": String(
              (
                await (
                  await p.request.get(TARGET_URL + "/api/workspace")
                ).json()
              ).org,
            ),
          },
          data: { role: "Manager", email: managerEmail },
        })
      ).json()
    ).code;
    const other = await b.newPage();
    other.setDefaultTimeout(18000);
    const registered = await other.request.post(TARGET_URL + "/api/register", {
      headers: { "x-rrex": "1" },
      data: {
        email: managerEmail,
        name: "Test Manager",
        password: require("crypto").randomUUID(),
        company: "Mock",
      },
    });
    const accepted = await other.request.post(TARGET_URL + "/api/accept", {
      headers: {
        "x-rrex": "1",
        "x-workspace": String((await registered.json()).org),
      },
      data: { code },
    });
    if (accepted.status() !== 200) throw Error("Invite failed");
    await other.addInitScript(() => (sessionStorage.account = "1"));
    await other.goto(TARGET_URL + "/live");
    await other.getByText("Sample caller", { exact: true }).waitFor();
    await p.getByRole("checkbox").first().check();
    await p.getByLabel("Keep mic on to interrupt replies").check();
    if (follow) {
      await p.getByLabel("Capture interruption as next turn").check();
      await click("Speak as caller");
      await p.waitForFunction(
        () => performance.getEntriesByName("rrex.interruptDispatch").length > 0,
        null,
        { timeout: 35000 },
      );
      await p
        .getByText(/website.*bakery/i)
        .first()
        .waitFor({ timeout: 30000 });
      await p.waitForFunction(
        () => performance.getEntriesByName("rrex.firstAudio").length >= 2,
        null,
        { timeout: 30000 },
      );
      await wait("Ready");
      console.log(
        "Follow-on caller speech passed",
        await p.evaluate(() =>
          performance
            .getEntriesByName("rrex.interruptDispatch")
            .map((e) => e.duration),
        ),
      );
      await p.context().setOffline(true);
      await wait("Reconnect");
      await p.context().setOffline(false);
      await click("Reconnect");
      await wait("Ready");
      await click("End call");
      if (errors.length) throw Error(errors.join());
      console.log("Offline recovery passed");
      return;
    }
    await click("Speak as caller");
    await wait("Finish speaking");
    await p.waitForTimeout(2400);
    if (await p.getByText("Finish speaking", { exact: true }).count())
      await click("Finish speaking");
    await p
      .getByText(/support hours/i)
      .first()
      .waitFor({ timeout: 30000 });
    await wait("Ready");
    await p.waitForFunction(
      () => performance.getEntriesByName("rrex.interruptDispatch").length >= 1,
      null,
      { timeout: 5000 },
    );
    await click("Play last line");
    await wait("Playing");
    await click("Interrupt");
    await wait("Ready");
    console.log(
      "TIMING",
      JSON.stringify(
        await p.evaluate(() =>
          performance
            .getEntriesByType("measure")
            .filter((x) => x.name.startsWith("rrex."))
            .map((x) => [x.name, x.duration, x.detail]),
        ),
      ),
    );
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.waitForTimeout(600);
    await p.fill('[aria-label="Caller message"]', "I want a human please");
    await click("Send");
    await other.getByText("Take over", { exact: true }).click();
    await other.fill('[aria-label="Operator message"]', "Hello from the team");
    await other.getByText("Reply", { exact: true }).click();
    await p.getByText(/Hello from the team/).waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(600);
    if (await p.evaluate(() => document.body.scrollWidth > 390))
      throw Error("overflow");
    await click("End call");
    await other.getByText(/No active simulations/).waitFor();
    await other.close();
    await click("View call history");
    await p.getByText(/Sample caller · Transferred/).click();
    await p.getByText(/Hello from the team/).waitFor();
    await p.click("[title=Workspace]");
    await click("Sign out");
    await wait("Hello, Amrutha");
    if (errors.length) throw Error(errors.join());
    console.log("Operator and audio flow passed");
  } finally {
    await b.close();
  }
})();
