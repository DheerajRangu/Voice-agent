const { chromium } = require("@playwright/test");
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await b.newPage({ reducedMotion: "reduce" });
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    for (const route of ["/campaigns", "/"]) {
      await p.goto("http://localhost:5173" + route);
      await p.waitForSelector(route === "/" ? ".sphere canvas" : "h1");
      if (
        route !== "/" &&
        (await p.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .some((r) => r.name.includes("/Orb.tsx")),
        ))
      )
        throw Error("Orb loaded on Campaigns");
      for (const width of [360, 768, 1380, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(350);
        if (
          await p.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          )
        )
          throw Error("Overflow " + width);
      }
      console.log(route, "passed");
    }
    await p.emulateMedia({ reducedMotion: "no-preference" });
    await p.getByText(/Use text instead/).click();
    await p.waitForSelector("input");
    if (errors.length) throw Error(errors.join(","));
  } finally {
    await b.close();
  }
})();
