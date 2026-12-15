import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  p.on("pageerror", console.error);
  p.setDefaultTimeout(16000);
  if (process.env.NO_GL)
    await p.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...opts) {
        return type === "2d" ? get.call(this, type, ...opts) : null;
      };
      CanvasRenderingContext2D.prototype.roundRect = undefined;
    });
  await p.goto("http://127.0.0.1:4217");
  console.log(await p.locator("#table").getAttribute("data-mode"));
  assert.equal(
    await p.locator("#table").getAttribute("data-mode"),
    process.env.NO_GL ? "canvas" : "webgl",
  );
  assert.equal(await p.locator("#boot").count(), 0);
  await p.context().setOffline(true);
  await p.tap("#online");
  await p.tap("#closeRoom");
  await p.tap("#roll");
  await p.waitForSelector("#tray button:enabled");
  assert.equal(await p.locator("#tray button").count(), 5);
  assert.equal(
    Number(await p.innerText("#lower b:first-of-type >> nth=0")),
    await p
      .locator("#tray button")
      .evaluateAll((bs) =>
        bs.reduce((s, b) => s + b.textContent.codePointAt(0) - 9855, 0),
      ),
  );
  await p.tap("#tray button:nth-child(2)");
  const held = p.locator("#tray .selected");
  const value = await held.innerText();
  await p.screenshot({
    path: process.env.NO_GL ? "/tmp/no-gl.png" : "/tmp/mobile.png",
    fullPage: true,
  });
  await p.tap("#roll");
  await p.waitForSelector("#tray button:enabled");
  assert.equal(await p.locator("#tray button").count(), 5);
  assert.equal(
    Number(await p.innerText("#lower b:first-of-type >> nth=0")),
    await p
      .locator("#tray button")
      .evaluateAll((bs) =>
        bs.reduce((s, b) => s + b.textContent.codePointAt(0) - 9855, 0),
      ),
  );
  assert.equal(await held.innerText(), value);
  await p.tap("#lower button:first-child");
  assert.match(await p.innerText("#round"), /第 2 /);
  console.log("OK");
} finally {
  await b.close();
}
