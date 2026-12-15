import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-webgl"],
});
try {
  const p = await b.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 760 },
  });
  p.setDefaultTimeout(13000);
  p.on("pageerror", console.error);
  await p.goto("http://127.0.0.1:4217");
  const open = async () => {
    await p.tap("#online");
    await p.tap("#netOpen");
  };
  await open();
  await p.screenshot({ path: "/tmp/settings.png" });
  const pick = async (i) => p.locator("#choices summary").nth(i).tap();
  await pick(1);
  await p.fill("#choices details[open] input[type=search]", "google");
  await p.tap("input[name=stun]:visible");
  await p.tap("#netSave");
  assert.equal(
    await p.evaluate(() => JSON.parse(localStorage["yacht-network-v1"]).stun),
    "stun:stun.cloudflare.com:3478",
  );
  await p.tap("#netOpen");
  await pick(0);
  await p.tap("input[name=signal][value=custom]");
  await p.fill("#signal", "bad");
  await p.tap("#netSave");
  assert.match(await p.innerText("#netResult"), /地址/);
  await p.tap("#netReset");
  await p.tap("#netTest");
  await p.waitForSelector("#netTest:enabled");
  console.log(await p.innerText("#netResult"));
  await p.tap("#custom summary");
  await p.fill("#signal", "https://signal.example.com/game/");
  await pick(2);
  await p.tap("input[name=turn][value=custom]");
  await p.fill("#turn", "turns:relay.example.com:5349?transport=tcp");
  await p.tap("#netSave");
  assert.match(await p.innerText("#netResult"), /密码/);
  await p.fill("#username", "testname");
  await p.fill("#credential", "testpass");
  await p.tap("#netSave");
  assert.equal(
    await p.evaluate(() => JSON.stringify(localStorage).includes("testpass")),
    false,
  );
  await p.reload();
  await open();
  assert.equal(
    await p.inputValue("#signal"),
    "https://signal.example.com/game/",
  );
  assert.equal(await p.inputValue("#credential"), "");
  assert.equal(await p.inputValue("#turn"), "");
  await p.tap("#netReset");
  await p.tap("#netSave");
  console.log("settings OK");
} finally {
  await b.close();
}
