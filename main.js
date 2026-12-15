import { routeLabel } from "./routes";
import { networkOptions } from "./network";
import { setupMotion } from "./motion";
import "./style.css";
import { Peer } from "peerjs";
import QR from "qrcode";
import * as table from "./table";
import { DICE_COUNT, names, points, sum, total } from "./rules";
const $ = (id) => document.getElementById(id),
  button = $("roll"),
  panel = $("room"),
  msg = $("message");
const player = (name) => ({
  name,
  ready: true,
  online: true,
  card: Array(12).fill(null),
});
const fresh = () => ({
  turns: 0,
  held: Array(DICE_COUNT).fill(false),
  values: [],
  busy: false,
  shaking: false,
});
let s = {
    ...fresh(),
    players: [player("单人")],
    phase: "solo",
    turn: 0,
    seq: 0,
  },
  peer,
  link,
  me = 0,
  host = false,
  code,
  pressed = null,
  sound = true,
  audio,
  best = 0,
  timeout,
  frames,
  limit,
  key;
const seats = new Map();
// Preserve the solo board until the multiplayer match actually starts.
let soloBackup;
const active = () => s.phase === "play" || s.phase === "end";
const current = () => s.players[s.turn];
const mine = () =>
  s.phase === "solo" ||
  (s.phase === "play" && me === s.turn && s.players.every((p) => p.online));
const canRoll = () =>
  mine() && !s.busy && s.turns < 3 && !s.held.every(Boolean) && !finished();
const finished = () =>
  s.phase === "end" ||
  (s.phase === "solo" && current().card.every((x) => x !== null));
const die = (n) => String.fromCodePoint(9855 + n);
try {
  best = +localStorage.yachtBest || 0;
  $("nick").value = localStorage.yachtName || "";
} catch {}
function hit(v) {
  if (!sound || !audio) return;
  const n = audio.createBuffer(1, 2400, audio.sampleRate),
    data = n.getChannelData(0);
  for (let i = 0; i < data.length; i++)
    data[i] =
      (Math.random() - 0.5 + Math.sin(i * 0.22) * 0.5) *
      Math.exp(-i / 320) *
      Math.min(1, v / 13);
  const src = audio.createBufferSource();
  src.buffer = n;
  src.playbackRate.value = 0.7 + Math.random() * 0.6;
  src.connect(audio.destination);
  src.start();
}
function modal(title, text, label = "知道了", action) {
  $("title").textContent = title;
  $("text").textContent = text;
  $("ok").textContent = label;
  $("cancel").hidden = !action;
  $("ok").onclick = () => {
    msg.close();
    action?.();
  };
  $("cancel").onclick = () => msg.close();
  msg.showModal();
}
function solo() {
  s = { ...fresh(), players: [player("单人")], phase: "solo", turn: 0, seq: 0 };
  me = 0;
  pressed = null;
  table.reset();
  render();
}
$("sound").onclick = () => {
  $("sound").textContent = (sound = !sound) ? "♫" : "×";
};
$("help").onclick = () =>
  modal(
    "快艇骰子",
    "每人 12 回合，每回合最多投 3 次。按住摇盅，松手揭盅。手机也可以开启「摇一摇」，握稳手机轻轻往返摇动，停手后自动揭盅。点击骰子保留或取消。选一项计分后结束回合，每项限用一次。多人对局可左右滑动计分表查看其他玩家的成绩。\n\n上半区按对应点数求和，满 63 分奖励 35 分。全选计总和。四条至少四颗相同，葫芦为三同加一对，均计总和。小顺连续四点得 15 分，大顺连续五点得 30 分，五颗相同得 50 分。",
  );
$("reset").onclick = () =>
  modal("重新开始", "本局进度将清空。", "重新开始", solo);
$("jump").onclick = () => {
  viewed = s.turn;
  renderCard();
  sheet.scrollIntoView({ behavior: "smooth" });
};
$("back").onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
const rows = names.map((name, i) => {
  const b = document.createElement("button");
  b.innerHTML =
    "<i>" +
    (i < 6 ? die(i + 1) : ["☆", "◇", "♧", "↗", "⇈", "♛"][i - 6]) +
    "</i>" +
    name +
    "<small>" +
    ([
      "点数总和",
      "四颗相同",
      "三同 + 两同",
      "连续四点 · 15",
      "连续五点 · 30",
      "五颗相同 · 50",
    ][i - 6] || "") +
    "</small><b></b>";
  $(i < 6 ? "upper" : "lower").append(b);
  b.onclick = () => {
    const seq = s.seq;
    const commit = () => {
      if (seq !== s.seq || b.disabled || viewed !== s.turn) return;
      command("score", i);
      $("back").click();
    };
    if (points(s.values)[i] === 0)
      modal(
        "确认记零分？",
        "本局将不能再次选择「" + name + "」。",
        "记 0 分",
        commit,
      );
    else commit();
  };
  return b;
});
function hold(i) {
  if (mine() && !s.busy && s.turns > 0 && s.turns < 3) {
    command("hold", i);
    hit(4);
  }
}
table.pick(hold);
const tray = Array.from({ length: DICE_COUNT }, (_, i) => {
  const b = document.createElement("button");
  b.onclick = () => hold(i);
  $("tray").append(b);
  return b;
});
const sheet = document.querySelector("aside");
let viewed = 0,
  lastPage = "",
  gesture = null;
function renderCard() {
  const p = s.players[viewed],
    card = p.card;
  const live = viewed === s.turn;
  const preview = live && s.values.length ? points(s.values) : [];
  sheet.classList.toggle("multi", active());
  $("who").textContent = active()
    ? (viewed === me ? "我 · " : "") + p.name
    : "SCORECARD";
  $("who").title = p.name;
  $("who").dataset.label =
    viewed +
    1 +
    "/" +
    s.players.length +
    " · " +
    (live && mine() ? "当前回合" : "只读");
  $("score").textContent = total(card);
  $("bonus").innerHTML =
    "奖励分　" +
    sum(card, 6) +
    ' / 63 <meter max="63" value="' +
    sum(card, 6) +
    '"></meter> ' +
    (sum(card, 6) >= 63 ? "✓ " : "") +
    "+35";

  rows.forEach((b, i) => {
    b.disabled = !live || !mine() || !preview.length || card[i] !== null;
    b.lastChild.textContent = card[i] ?? preview[i] ?? "—";
  });
}
function changeCard(delta) {
  if (!active()) return;
  viewed = (viewed + delta + s.players.length) % s.players.length;
  renderCard();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (const id of ["upper", "lower", "bonus", "score"])
      $(id).animate?.(
        [
          { transform: "translateX(" + delta * 14 + "px)", opacity: 0.5 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 160, easing: "ease-out" },
      );
  }
}
$("prevCard").onclick = () => changeCard(-1);
$("nextCard").onclick = () => changeCard(1);
sheet.addEventListener(
  "touchstart",
  (e) => {
    gesture = active() && e.touches.length === 1 ? e.touches[0] : null;
  },
  { passive: true, capture: true },
);
sheet.addEventListener("touchcancel", () => (gesture = null));
sheet.addEventListener(
  "touchend",
  (e) => {
    const start = gesture;
    gesture = null;
    if (!start || !active()) return;
    const end = e.changedTouches[0],
      dx = end.clientX - start.clientX,
      dy = end.clientY - start.clientY;
    if (Math.hypot(dx, dy) < 10 && e.cancelable && e.target.closest(".step")) {
      e.preventDefault();
      e.target.closest(".step").click();
      return;
    }
    if (Math.abs(dx) < 38 || Math.abs(dx) < 1.4 * Math.abs(dy)) return;
    if (e.cancelable) e.preventDefault();
    changeCard(dx < 0 ? 1 : -1);
  },
  { passive: false, capture: true },
);
function render() {
  const p = current(),
    card = p.card,
    done = finished(),
    miss = s.players.find((x) => !x.online),
    held = s.held.filter(Boolean).length,
    preview = s.values.length ? points(s.values) : [];
  $("round").textContent =
    "第 " +
    Math.min(12, card.filter((x) => x !== null).length + 1) +
    " / 12 回合";
  $("best").textContent = "♕ 最高分 " + best;
  const pageKey = s.phase + ":" + s.seq + ":" + s.turn;
  if (pageKey !== lastPage) {
    viewed = s.turn;
    lastPage = pageKey;
    gesture = null;
  }
  renderCard();
  $("players").replaceChildren(
    ...(active()
      ? s.players.map((x, i) => {
          const el = document.createElement("span");
          el.textContent = (i === me ? "我" : x.name) + " " + total(x.card);
          if (i === s.turn) el.className = "current";
          return el;
        })
      : []),
  );
  $("hint").textContent = done
    ? "本局结束"
    : miss
      ? "等待 " + miss.name + " 重连"
      : !mine()
        ? "轮到 " + p.name + " · 观战中"
        : s.busy
          ? s.shaking
            ? pressed === "motion"
              ? "停止摇动后自动揭盅"
              : "正在摇盅，松开后自动揭盅"
            : "等待骰子停稳…"
          : !s.turns
            ? (active() ? "轮到你 · " : "") +
              (motionOn() ? "轻摇手机，停下自动揭盅" : "按住摇盅，松开投掷")
            : s.turns === 3
              ? "请选择计分项目"
              : held
                ? "已保留 " + held + " 颗，再次点击可取消"
                : "点击骰子保留，或直接选择计分项";
  button.textContent = done
    ? active()
      ? "查看排名"
      : "再来一局"
    : !mine()
      ? "等待对方"
      : s.busy
        ? s.shaking
          ? pressed === "motion"
            ? "摇盅中"
            : "松开投掷"
          : "投掷中"
        : s.turns === 3 || held === 5
          ? "选择计分"
          : s.turns
            ? "再次摇盅"
            : "⚄ 按住摇盅";
  button.disabled = !done && (!mine() || (s.busy && pressed === null));
  $("reset").disabled = s.busy || active();
  $("online").disabled = s.busy && !active();
  $("left").textContent =
    "● ".repeat(3 - s.turns) +
    "○ ".repeat(s.turns) +
    "　剩余 " +
    (3 - s.turns) +
    " 次投掷";
  $("tray").style.visibility = preview.length ? "visible" : "hidden";
  tray.forEach((b, i) => {
    b.textContent = preview.length ? die(s.values[i]) : "";
    b.classList.toggle("selected", s.held[i]);
    b.disabled = !mine() || s.turns === 3;
    b.setAttribute("aria-pressed", s.held[i]);
  });
  table.highlight(s.held);
  if (peer && s.phase !== "solo") lobby();
}
function sync() {
  render();
  if (host)
    for (const seat of seats.values())
      if (seat.conn?.open)
        seat.conn.send({
          s,
          id: s.players.indexOf(seat.p),
          frame: table.snapshot(),
        });
}
function stop() {
  if (!s.shaking) return;
  clearTimeout(limit);
  s.shaking = false;
  sync();
}
async function act(id, m) {
  if (!m || !s.players[id]) return;
  const p = s.players[id],
    i = m.i;
  if (m.type === "ready" && id && s.phase === "lobby") {
    p.ready = !p.ready;
    sync();
    return;
  }
  if (
    m.type === "begin" &&
    host &&
    id === 0 &&
    ["end", "lobby"].includes(s.phase) &&
    s.players.length >= 2 &&
    s.players.every((x) => x.ready && x.online)
  ) {
    s.players.forEach((x) => x.card.fill(null));
    Object.assign(s, fresh(), { turn: 0, phase: "play", seq: s.seq + 1 });
    panel.close();
    table.reset();
    sync();
    return;
  }
  if (
    id !== s.turn ||
    m.seq !== s.seq ||
    !["solo", "play"].includes(s.phase) ||
    finished()
  )
    return;
  if (m.type === "stop") {
    stop();
    return;
  }
  if (s.busy || s.players.some((x) => !x.online)) return;
  if (m.type === "shake" && s.turns < 3 && !s.held.every(Boolean)) {
    s.turns++;
    s.busy = s.shaking = true;
    s.values = [];
    sync();
    if (host) {
      limit = setTimeout(stop, 12000);
      frames = setInterval(() => {
        for (const { conn } of seats.values())
          if (conn?.open && conn.dataChannel.bufferedAmount < 64000)
            conn.send({ frame: table.snapshot() });
      }, 50);
    }
    s.values = await table.roll(() => s.shaking, hit);
    clearInterval(frames);
    clearTimeout(limit);
    s.busy = s.shaking = false;
    pressed = null;
    sync();
    return;
  }
  if (!s.turns || !Number.isInteger(i) || i < 0) return;
  if (m.type === "hold" && i < DICE_COUNT && s.turns < 3) {
    s.held[i] = !s.held[i];
    sync();
  }
  if (m.type === "score" && i < 12 && p.card[i] === null) {
    p.card[i] = points(s.values)[i];
    s.turn = (id + 1) % s.players.length;
    s.seq++;
    Object.assign(s, fresh());
    if (s.players.every((x) => x.card.every((n) => n !== null))) {
      if (host) {
        s.phase = "end";
        panel.showModal();
      } else {
        best = Math.max(best, total(p.card));
        try {
          localStorage.yachtBest = best;
        } catch {}
        modal("本局结束", "总得分 " + total(p.card) + " 分", "再来一局", solo);
      }
    }
    sync();
  }
}
function command(type, i) {
  const m = { type, i, seq: s.seq };
  if (link?.open) link.send(m);
  else if (!peer || host) act(0, m);
}
const motionOn = setupMotion({
  toggle: $("motion"),
  allowed: () =>
    canRoll() &&
    pressed === null &&
    button.getBoundingClientRect().top >= 0 &&
    button.getBoundingClientRect().bottom <= innerHeight,
  start: () => start("motion"),
  stop: () => {
    if (pressed === "motion") release();
  },
  notice: (text) => modal("摇一摇", text),
  refresh: render,
});
function start(id) {
  if (!canRoll() || pressed !== null) return;
  pressed = id;
  if (sound && window.AudioContext) {
    audio ??= new AudioContext();
    audio.resume();
  }
  command("shake");
}
function release() {
  if (pressed !== null) {
    pressed = null;
    command("stop");
  }
}
button.onpointerdown = (e) => {
  if (e.isPrimary && e.button === 0 && canRoll()) {
    button.setPointerCapture(e.pointerId);
    start(e.pointerId);
  }
};
button.onpointerup =
  button.onpointercancel =
  button.onlostpointercapture =
    (e) => {
      if (e.pointerId === pressed) release();
    };
button.onkeydown = (e) => {
  if (["Space", "Enter"].includes(e.code) && canRoll()) {
    e.preventDefault();
    if (!e.repeat) start(e.code);
  }
};
button.onkeyup = (e) => {
  if (pressed === e.code) {
    e.preventDefault();
    release();
  }
};
button.oncontextmenu = (e) => e.preventDefault();
window.addEventListener("blur", release);
document.onvisibilitychange = () => {
  if (document.hidden) release();
};
button.onclick = (e) => {
  if (s.busy) return;
  if (finished()) {
    if (active()) panel.showModal();
    else solo();
    return;
  }
  if (!canRoll()) $("jump").click();
  else if (!e.detail) {
    start("keyboard");
    release();
  }
};
const say = (text) => ($("status").textContent = text);
const random = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
const prefix = "yacht-cn-v3-";
function lobby() {
  $("entry").hidden = true;
  $("lobby").hidden = false;
  $("exit").hidden = false;
  $("closeRoom").hidden = !active();
  $("online").textContent = "房间 " + code;
  $("number").textContent = "房间 " + code;
  const ranking = [...s.players];
  if (finished()) ranking.sort((a, b) => total(b.card) - total(a.card));
  $("members").textContent = ranking
    .map(
      (x) =>
        x.name +
        (s.players[0] === x ? " · 房主" : "") +
        (s.players[me] === x ? "（我）" : "") +
        "　" +
        (!x.online
          ? "离线"
          : active()
            ? total(x.card) + " 分"
            : x.ready
              ? "已准备"
              : "未准备"),
    )
    .join("\n");
  $("ready").hidden = s.phase === "play" || (finished() && !host);
  $("ready").disabled =
    host &&
    (s.players.length < 2 || !s.players.every((x) => x.online && x.ready));
  $("ready").textContent = finished()
    ? "再来一局"
    : host
      ? "开始游戏"
      : s.players[me].ready
        ? "取消准备"
        : "准备";
  $("closeRoom").textContent = "返回牌桌";
  $("exit").textContent = host ? "解散房间" : "退出房间";
  say(
    finished()
      ? "本局结束 · 按总分排名"
      : active()
        ? "轮到 " + current().name
        : "所有好友准备后，房主即可开始",
  );
}
function leave(reason = "") {
  const old = peer,
    was = active();
  peer = link = null;
  host = false;
  clearTimeout(timeout);
  seats.clear();
  old?.destroy();
  $("entry").hidden = false;
  $("lobby").hidden = true;
  $("routes").textContent = "";
  $("closeRoom").hidden = false;
  $("exit").hidden = true;
  $("closeRoom").textContent = "关闭";
  $("online").textContent = "好友联机";
  $("netOpen").disabled = $("create").disabled = $("join").disabled = false;
  if (was) solo();
  else if (soloBackup) {
    s = soloBackup.state;
    me = 0;
    table.replay(soloBackup.frame);
    render();
  }
  soloBackup = null;
  say(reason);
  if (reason) panel.showModal();
  else panel.close();
}
$("online").onclick = () => panel.showModal();
$("ready").onclick = () => command(host ? "begin" : "ready");
$("closeRoom").onclick = () => {
  if (active()) panel.close();
  else leave();
};
panel.oncancel = (e) => {
  if (peer && !active()) e.preventDefault();
};
$("exit").onclick = () => {
  if (host && s.busy) return say("请等待骰子停稳");
  if (
    !active() ||
    confirm(
      host ? "解散房间并结束对局？" : "离开后其他玩家将等待你重连，确认退出？",
    )
  )
    leave();
};
function accept(c) {
  const owner = peer;
  let seat;
  const { token, name } = c.metadata || {};
  c.on("open", () => {
    if (
      owner !== peer ||
      !host ||
      typeof token !== "string" ||
      typeof name !== "string" ||
      !name.trim()
    )
      return c.close();
    seat = seats.get(token);
    if (!seat) {
      if (s.phase !== "lobby" || s.players.length >= 4) {
        c.send({ error: "房间已满或已开始" });
        setTimeout(() => c.close(), 500);
        return;
      }
      seat = { p: { ...player(name.slice(0, 10)), ready: false } };
      seats.set(token, seat);
      s.players.push(seat.p);
    }
    const old = seat.conn;
    seat.conn = c;
    seat.p.online = true;
    old?.close();
    sync();
  });
  c.on("data", (m) => {
    if (host && seat?.conn === c) act(s.players.indexOf(seat.p), m);
  });
  c.on("close", () => {
    if (!host || seat?.conn !== c) return;
    seat.conn = null;
    if (active()) {
      seat.p.online = false;
      stop();
    } else {
      seats.delete(token);
      s.players = s.players.filter((x) => x !== seat.p);
    }
    sync();
  });
}
function connect(name) {
  const owner = peer,
    c = (link = owner.connect(prefix + code, {
      metadata: { token: key, name },
      reliable: true,
      serialization: "json",
    }));
  c.on("data", (m) => {
    if (c !== link) return;
    if (m.error) return leave(m.error);
    if (m.frame) table.replay(m.frame);
    if (!m.s) return;
    clearTimeout(timeout);
    const prev = s.phase;
    s = m.s;
    me = m.id;
    if (s.phase === "play" && prev !== "play") panel.close();
    if (s.phase === "end") panel.showModal();
    if (!s.shaking || s.turn !== me) pressed = null;
    render();
  });
  c.on("close", () => {
    if (c !== link) return;
    link = null;
    if (!active()) return leave("连接已断开，请重新加入。");
    s.players[me].online = false;
    render();
    panel.showModal();
    say("正在重连…");
    clearTimeout(timeout);
    timeout = setTimeout(() => leave("房主离线或网络连接中断。"), 16000);
    setTimeout(() => {
      if (peer === owner && !link) connect(name);
    }, 1200);
  });
}
function begin(create, tries = 0) {
  const name = $("nick").value.trim();
  if (!name) return say("请输入昵称");
  code = create
    ? String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))
    : $("code").value.trim();
  if (!/^\d{6}$/.test(code)) return say("请输入六位房间号");
  key = random();
  try {
    localStorage.yachtName = name;
    key = sessionStorage.getItem("seat" + code) || key;
    sessionStorage.setItem("seat" + code, key);
  } catch {}
  soloBackup = { state: s, frame: table.snapshot() };
  host = create;
  $("netOpen").disabled = $("create").disabled = $("join").disabled = true;
  say("正在连接信令服务…");
  const opts = networkOptions();
  let client;
  try {
    client = peer = new Peer(
      create ? prefix + code : "player-" + random(),
      opts,
    );
  } catch {
    return leave("浏览器无法使用 WebRTC");
  }
  timeout = setTimeout(() => leave("连接超时，请检查信令服务及网络"), 20000);
  client.on("open", () => {
    if (client !== peer || s.phase !== "solo") return;
    if (create) {
      clearTimeout(timeout);
      s = {
        ...fresh(),
        players: [player(name)],
        phase: "lobby",
        turn: 0,
        seq: 0,
      };
      me = 0;
      lobby();
    } else connect(name);
  });
  client.on("connection", (c) => {
    if (host && client === peer) accept(c);
    else c.close();
  });
  client.on("error", (e) => {
    if (client !== peer) return;
    if (create && e.type === "unavailable-id" && tries < 3) {
      leave();
      panel.showModal();
      begin(true, tries + 1);
      return;
    }
    if (active() && (host || link?.open)) {
      say("信令服务暂不可用");
      return;
    }
    leave(
      e.type === "peer-unavailable"
        ? "房间不存在或房主已离线"
        : "连接失败，请检查网络。 " + e.type,
    );
  });
  client.on("disconnected", () =>
    setTimeout(() => {
      if (peer === client && client.disconnected && !client.destroyed)
        client.reconnect();
    }, 1600),
  );
  const url = new URL(location.href);
  url.searchParams.set("room", code);
  const web =
    /^https?:$/.test(url.protocol) &&
    !["localhost", "127.0.0.1"].includes(url.hostname);
  $("qr").hidden = true;
  if (web)
    QR.toDataURL(url.href, { margin: 1, width: 240 }).then((src) => {
      if (client === peer) {
        $("qr").src = src;
        $("qr").hidden = false;
      }
    });
  $("copy").onclick = async () => {
    const text = web ? url.href : code;
    try {
      await navigator.clipboard.writeText(text);
      say("已复制");
    } catch {
      say(text);
    }
  };
}
$("create").onclick = () => begin(true);
$("join").onclick = () => begin(false);
render();
const invite = new URL(location.href).searchParams.get("room");
if (/^\d{6}$/.test(invite)) {
  $("code").value = invite;
  panel.showModal();
}
document.getElementById("boot")?.remove();

async function refreshRoutes() {
  if (!panel.open || $("lobby").hidden) return;
  const owner = peer;
  const connections = host
    ? [...seats.values()].map(({ p, conn }) => [p.name, conn])
    : [["房主", link]];
  const lines = await Promise.all(
    connections.map(async ([name, c]) => name + " · " + (await routeLabel(c))),
  );
  if (peer === owner) $("routes").textContent = lines.join("\n");
}
setInterval(refreshRoutes, 2000);
