// Run with ops/android.sh active. Pin only the ephemeral development public key.
const { chromium } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const pin = execFileSync("sh", [
  "-c",
  "openssl x509 -in ../.mobile/server.pem -pubkey -noout | openssl pkey -pubin -outform DER | openssl dgst -sha256 -binary | openssl enc -base64",
])
  .toString()
  .trim();
const host = execFileSync("ipconfig", ["getifaddr", "en0"]).toString().trim();
const target = "https://" + host + ":4443/phone-check.html";
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: [
      "--use-fake-device-for-media-stream",
      "--ignore-certificate-errors-spki-list=" + pin,
      "--no-proxy-server",
    ],
  });
  try {
    for (const granted of [false, true]) {
      const context = await browser.newContext({
        viewport: { width: 360, height: 780 },
        hasTouch: true,
        isMobile: true,
        permissions: granted ? ["microphone"] : [],
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(target);
      await page.getByText(/API ready/).waitFor();
      assert(await page.evaluate(() => isSecureContext));
      await page.locator("button").click();
      if (granted) {
        await page.getByText(/Listening/).waitFor();
        await page.setViewportSize({ width: 780, height: 360 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await page.getByText(/Audio detected/).waitFor();
        await context.setOffline(true);
        await page.getByText(/Offline/).waitFor();
        await context.setOffline(false);
        await page.getByText(/API ready/).waitFor();
      } else await page.getByText(/Microphone unavailable/).waitFor();
      console.log(
        granted
          ? "Orientation, synthetic input and offline recovery passed"
          : "Microphone denial passed",
      );
      await context.close();
    }
  } finally {
    await browser.close();
  }
})();
