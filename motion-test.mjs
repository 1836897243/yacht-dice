import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-webgl"],
});
try {
  const p = await b.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 360, height: 760 },
  });
  p.setDefaultTimeout(12000);
  p.on("pageerror", console.error);
  await p.goto("http://127.0.0.1:4217");
  const sample = (x) =>
    p.evaluate(
      (x) =>
        window.dispatchEvent(
          Object.assign(new Event("devicemotion"), {
            acceleration: { x, y: 0, z: 0 },
          }),
        ),
      x,
    );
  await p.evaluate(() => {
    window.DeviceMotionEvent.requestPermission = async () => "denied";
  });
  await p.tap("#motion");
  await p.waitForSelector("#message[open]");
  await p.tap("#ok");
  await p.evaluate(() => {
    window.DeviceMotionEvent.requestPermission = async () => "granted";
  });
  await p.tap("#motion");
  await p.waitForTimeout(400);
  await sample(9);
  await p.waitForTimeout(90);
  await sample(1);
  assert.match(await p.innerText("#left"), /剩余 3/);
  await sample(-9);
  assert.equal(await p.innerText("#roll"), "摇盅中");
  for (let i = 0; i < 5; i++) {
    await p.waitForTimeout(100);
    await sample(i % 2 ? 9 : -9);
  }
  await p.waitForSelector("#tray button:enabled");
  assert.match(await p.innerText("#left"), /剩余 2/);
  await p.tap("#motion");
  await p.waitForTimeout(500);
  await sample(10);
  await p.waitForTimeout(90);
  await sample(-10);
  assert.match(await p.innerText("#left"), /剩余 2/);
  console.log("motion OK");
} finally {
  await b.close();
}
