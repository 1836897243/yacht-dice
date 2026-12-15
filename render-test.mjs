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
  await p.goto("http://127.0.0.1:4217");
  const mode = () => p.locator("#table").getAttribute("data-mode");
  assert.equal(await mode(), "webgl");
  await p.evaluate(() => {
    const gl = document.querySelector("#table canvas").getContext("webgl2");
    gl.drawArrays = () => {};
    const draw = gl.drawElements.bind(gl);
    gl.drawElements = (type, count, ...args) => {
      if (count === 6) draw(type, count, ...args);
    };
    window.dispatchEvent(new Event("pageshow"));
  });
  await p.waitForSelector("#table[data-mode=canvas]", { timeout: 5000 });
  const bright = () =>
    p.evaluate(() => {
      const c = document.querySelector("#table canvas"),
        g = c.getContext("2d");
      const pixels = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i] > 180 && pixels[i + 3] > 200) n++;
      return n;
    });
  assert.ok((await bright()) > 2000);
  await p.tap("#roll");
  await p.waitForSelector("#tray button:enabled");
  await p.tap("#lower button:first-child");
  assert.match(await p.innerText("#round"), /第 2 /);
  assert.ok((await bright()) > 2000);
  console.log("shadow-only simulation recovered");
} finally {
  await b.close();
}
