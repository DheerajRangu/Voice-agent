const { chromium } = require("@playwright/test");
const TARGET_URL = "http://localhost:5173";
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1380, height: 900 } });
    p.on("response", (r) => {
      if (r.url().includes("/api/")) console.log(r.status(), r.url());
    });
    p.on("pageerror", console.error);
    p.on("dialog", async (d) => {
      console.log(d.message());
      await d.accept();
    });
    p.setDefaultTimeout(15000);
    const click = (t) => p.getByText(t, { exact: true }).first().click();
    const fill = (name, v) => p.fill("input[name=" + name + "]", v);
    const wait = async (t) => {
      try {
        await p.getByText(t, { exact: true }).first().waitFor();
      } catch (e) {
        console.log(await p.locator("body").innerText());
        throw e;
      }
    };
    const email = "demo" + Date.now() + "@example.org",
      pass = require("crypto").randomUUID();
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
    await p.goto(TARGET_URL + "/settings");
    await click("Voice Studio memory");
    await p.getByLabel("Remember for").selectOption("7");
    await p.getByLabel("Preferred language").selectOption("Telugu");
    await click("Save preferences");
    await wait("Saved");
    await p.reload();
    await click("Voice Studio memory");
    if ((await p.getByLabel("Preferred language").inputValue()) !== "Telugu")
      throw Error("Preference lost");
    await click("Delete memory");
    await wait("Studio memory deleted");
    await p.locator("summary").filter({ hasText: "AI Engine" }).click();
    const section = p
      .locator("details")
      .filter({ hasText: "AI Engine" })
      .last();
    await section.getByLabel("Operating mode").selectOption("Hybrid");
    await click("Save engine");
    await wait("Engine settings saved.");
    await p.reload();
    await p
      .locator("summary")
      .filter({ hasText: "AI Engine · Hybrid" })
      .click();
    await section.getByLabel("Operating mode").selectOption("Cloud");
    if (await section.getByLabel("Enable external requests").isChecked())
      throw Error("Opt-in required");
    for (const width of [360, 768, 1380, 1920]) {
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(250);
      if (
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw Error("Overflow " + width);
    }
    await section.getByLabel("Operating mode").selectOption("Local");
    await click("Save engine");
    await wait("Engine settings saved.");
    await click("Test providers");
    await section.getByText(/Ollama · Model available/).waitFor();
    await p.goto(TARGET_URL + "/phone-check.html");
    await p.getByText(/API ready/).waitFor();
    console.log("Engine settings and diagnostics passed");
  } finally {
    await b.close();
  }
})();
