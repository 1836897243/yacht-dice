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
  p.on("pageerror", console.error);
  await p.route(/main[.]js(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        '\nwindow.fixture=(n,turn=0)=>{s.players=Array.from({length:n},(_,i)=>{const x=player("玩家"+i);x.card[0]=i;return x});s.phase="play";s.turn=turn;s.turns=1;s.seq++;s.values=[1,2,3,4,5];render()}',
    });
  });
  await p.goto("http://127.0.0.1:4355");
  await p.waitForFunction(() => window.fixture !== undefined, null, {
    timeout: 5000,
  });
  const touch = await p.context().newCDPSession(p);
  async function swipe(reverse) {
    const box = await p.locator("#lower button:first-child").boundingBox();
    for (let i = 0; i < 6; i++)
      await touch.send("Input.dispatchTouchEvent", {
        type: i === 0 ? "touchStart" : "touchMove",
        touchPoints: [
          { x: box.x + (reverse ? 30 + i * 17 : 115 - i * 17), y: box.y + 20 },
        ],
      });
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await p.waitForTimeout(200);
  }
  for (const n of [2, 3, 4]) {
    await p.evaluate((n) => window.fixture(n), n);
    await p.locator("aside").scrollIntoViewIfNeeded();
    await swipe(false);
    assert.equal(await p.innerText("#score"), "1");
    assert.equal(await p.locator("#lower button:enabled").count(), 0);
    assert.equal(await p.innerText("#lower button:first-child b"), "—");
    await swipe(true);
    assert.equal(await p.innerText("#score"), "0");
    assert.equal(await p.innerText("#lower button:first-child b"), "15");
    await p.tap("#prevCard");
    await p.waitForTimeout(450);
    assert.equal(await p.innerText("#score"), String(n - 1));
    await p.evaluate(() => window.fixture(4, 1));
    assert.equal(await p.innerText("#score"), "1");
    console.log(n, "OK");
  }
} finally {
  await b.close();
}
