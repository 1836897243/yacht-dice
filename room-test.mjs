import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--disable-webgl", "--no-sandbox"],
});
try {
  // Exercise the application protocol without a public signaling server or UDP.
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  await context.route(/peerjs[.]js[?]/, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `
class Events {
 listeners={}
 on(event,fn){this.listeners[event]=fn}
 emit(event,data){this.listeners[event]?.(data)}
}
class Link extends Events {
 open=true
 dataChannel={bufferedAmount:0}
 constructor(metadata,channel){
 super()
 this.metadata=metadata
 this.channel=new BroadcastChannel(channel)
 this.channel.onmessage=e=>this.emit("data",e.data)
 }
 send(message){this.channel.postMessage(message)}
 close(){this.channel.close();this.open=false}
}
export class Peer extends Events {
 constructor(id){
 super()
 this.inbox=new BroadcastChannel(id)
 this.inbox.onmessage=({data})=>{
 const c=new Link(data.metadata,data.channel)
 this.emit("connection",c)
 c.emit("open")
 }
 setTimeout(()=>this.emit("open"),0)
 }
 connect(id,{metadata}){
 const channel=crypto.randomUUID()
 const c=new Link(metadata,channel)
 new BroadcastChannel(id).postMessage({metadata,channel})
 return c
 }
 destroy(){this.inbox.close()}
}
`,
    }),
  );
  async function player() {
    const p = await context.newPage();
    p.setDefaultTimeout(12000);
    p.on("pageerror", console.error);
    await p.goto("http://127.0.0.1:4355");
    return p;
  }
  const host = await player();
  async function score(p) {
    await p.tap("#roll");
    await p.waitForSelector("#tray button:enabled");
    await p.tap("#lower button:first-child");
  }
  await score(host);
  async function create() {
    await host.tap("#online");
    await host.fill("#nick", "甲");
    await host.tap("#create");
    await host.waitForSelector("#number");
    return (await host.innerText("#number")).match(/\d{6}/)[0];
  }
  await create();
  await host.tap("#exit");
  assert.match(await host.innerText("#round"), /第 2 /);
  const code = await create();
  const guest = await player();
  await guest.tap("#online");
  await guest.fill("#nick", "乙");
  await guest.fill("#code", code);
  await guest.tap("#join");
  await guest.tap("#ready");

  await host.tap("#ready");
  await score(host);
  await guest.waitForSelector("#roll:enabled");
  await score(guest);
  await host.waitForFunction(() =>
    document.querySelector("#round").textContent.includes("第 2"),
  );
  console.log("Lobby restore, simulated link and both turns OK");
} finally {
  await browser.close();
}
