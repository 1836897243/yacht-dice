import { Peer } from "peerjs";
const $ = (id) => document.getElementById(id);
const storageKey = "yacht-network-v1";
const presets = [
  ["PeerJS Cloud", "https://0.peerjs.com/"],
  ["Google STUN", "stun:stun.l.google.com:19302"],
  ["Cloudflare STUN", "stun:stun.cloudflare.com:3478"],
];
const defaults = {
  signal: import.meta.env.VITE_SIGNAL_URL || presets[0][1],
  stun: presets
    .slice(1)
    .map((x) => x[1])
    .join("\n"),
};
function options({ signal, stun, turn = "", username = "", credential = "" }) {
  let u;
  try {
    u = new URL(signal);
  } catch {
    throw Error("请输入完整的 PeerServer 地址。");
  }
  const secure = u.protocol === "https:";
  if (
    (!secure &&
      !(
        u.protocol === "http:" &&
        location.protocol !== "https:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)
      )) ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.port === "0"
  )
    throw Error("信令地址请使用 HTTPS，不要包含账号、参数或片段。");
  const servers = [];
  for (const [lines, relay] of [
    [stun, false],
    [turn, true],
  ]) {
    const urls = [...new Set(lines.split(/\s+/).filter(Boolean))];
    if (urls.length > 6) throw Error("每类最多添加 6 个地址。");
    for (const url of urls) {
      const m =
        /^(stun|turn|turns):([\w.-]+|\[[\da-fA-F:]+\])(?::(\d{1,5}))?(\?transport=(?:udp|tcp))?$/.exec(
          url,
        );
      if (
        !m ||
        (m[1] !== "stun") !== relay ||
        (!relay && m[4]) ||
        (m[3] && (+m[3] < 1 || +m[3] > 65535))
      )
        throw Error(
          (relay ? "TURN" : "STUN") + " 地址格式有误，请检查协议、主机和端口。",
        );
      if (relay && (!username || !credential))
        throw Error("请填写 TURN 用户名和临时密码。");
      servers.push(relay ? { urls: url, username, credential } : { urls: url });
    }
  }
  return {
    host: u.hostname,
    port: Number(u.port) || (secure ? 443 : 80),
    path: u.pathname,
    secure,
    config: { iceServers: servers },
  };
}
let saved = { ...defaults };
try {
  const data = JSON.parse(localStorage.getItem(storageKey));
  if (data) {
    const { signal, stun } = data;
    options({ signal, stun });
    saved = { signal, stun };
  }
} catch {}
export const networkOptions = () => options(saved);
const dialog = $("network"),
  status = $("netResult");
const fields = ["signal", "stun", "turn", "username", "credential"];
const groups = {};
function picker(id, title, items, multi = false) {
  const box = document.createElement("details");
  box.name = "providers";
  const head = document.createElement("summary"),
    search = document.createElement("input");
  search.type = "search";
  search.placeholder = "搜索" + title + "或地址";
  search.setAttribute("aria-label", search.placeholder);
  box.append(head, search);
  const rows = items.map(([name, address]) => {
    const row = document.createElement("label"),
      input = document.createElement("input");
    input.type = multi ? "checkbox" : "radio";
    input.name = id;
    input.value = address;
    row.append(input, name);
    if (address.includes(":")) {
      const small = document.createElement("small");
      small.textContent = address;
      row.append(small);
    }
    box.append(row);
    input.onchange = () => {
      if (!multi) box.open = false;
      if (id === "signal") {
        $("custom").open = address === "custom";
        if (address !== "custom") $("signal").value = address;
        if (address === "custom") $("signal").focus();
      }
      update();
    };
    return { row, input, name };
  });
  const empty = document.createElement("p");
  empty.textContent = "没有匹配项";
  box.append(empty);
  search.oninput = () => {
    for (const { row } of rows)
      row.hidden = !row.textContent
        .toLowerCase()
        .includes(search.value.trim().toLowerCase());
    empty.hidden = rows.some((r) => !r.row.hidden);
  };
  box.ontoggle = () => {
    if (!box.open) {
      search.value = "";
      search.oninput();
    }
  };
  $("choices").append(box);
  function update() {
    const selected = rows.filter((r) => r.input.checked);
    head.textContent =
      title + " · " + (selected.map((r) => r.name).join("、") || "未选择");
    if (id === "turn")
      $("relay").hidden = selected[0]?.input.value !== "custom";
  }
  groups[id] = {
    set(values) {
      box.open = false;
      search.value = "";
      search.oninput();
      for (const { input } of rows)
        input.checked = values.includes(input.value);
      update();
    },
    get() {
      return rows.filter((r) => r.input.checked).map((r) => r.input.value);
    },
  };
}
picker("signal", "信令", [presets[0], ["自定义", "custom"]]);
picker(
  "stun",
  "STUN",
  presets.slice(1).map(([name, url]) => [name.split(" ")[0], url]),
  true,
);
picker("turn", "TURN", [
  ["关闭", "off"],
  ["自定义中继", "custom"],
]);
function fill(config) {
  for (const id of fields) $(id).value = config[id] || "";
  const urls = config.stun.split(/\s+/).filter(Boolean);
  $("stun").value = urls
    .filter((url) => !presets.some((p) => p[1] === url))
    .join("\n");
  groups.stun.set(urls);
  groups.signal.set([
    config.signal === presets[0][1] ? config.signal : "custom",
  ]);
  groups.turn.set([config.turn ? "custom" : "off"]);
  $("custom").open = false;
  status.textContent = "";
}
$("signal").oninput = () => groups.signal.set(["custom"]);
function read() {
  const c = Object.fromEntries(
    fields.map((id) => [
      id,
      id === "credential" ? $(id).value : $(id).value.trim(),
    ]),
  );
  if (groups.signal.get()[0] !== "custom") c.signal = presets[0][1];
  c.stun = [...groups.stun.get(), c.stun].join("\n").trim();
  if ($("relay").hidden) c.turn = c.username = c.credential = "";
  else if (!c.turn) throw Error("请填写 TURN 地址。");
  return c;
}
$("netOpen").onclick = () => {
  fill(saved);
  dialog.showModal();
  dialog.scrollTop = 0;
};
$("netReset").onclick = () => {
  fill(defaults);
  status.textContent = "已填入默认配置，点击保存生效。";
};
$("netClose").onclick = () => dialog.close();
$("netSave").onclick = () => {
  try {
    const c = read();
    options(c);
    saved = c;
    let note = "设置已保存。好友请使用相同的信令地址。";
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ signal: c.signal, stun: c.stun }),
      );
    } catch {
      note = "浏览器限制本地存储，设置仅本次有效。";
    }
    if (c.turn) note += " TURN 仅本次有效。";
    $("status").textContent = note;
    dialog.close();
  } catch (e) {
    status.textContent = e.message;
  }
};
// Use a temporary peer and an unconnected data channel to check candidate gathering.
let pending;
function testSignal(opts, signal) {
  return new Promise((resolve) => {
    let peer,
      done = false;
    const end = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      peer?.destroy();
      resolve(result);
    };
    const timer = setTimeout(() => end("超时"), 9000);
    signal.addEventListener("abort", () => end("已取消"), { once: true });
    try {
      peer = new Peer(
        "dice-test-" + crypto.getRandomValues(new Uint32Array(3)).join("-"),
        { ...opts, config: { iceServers: [] } },
      );
      peer.on("open", () => end("已连接"));
      peer.on("error", (e) => end("失败（" + e.type + "）"));
    } catch {
      end("浏览器不支持");
    }
  });
}
function testIce(server, signal) {
  return new Promise((resolve) => {
    let pc;
    const end = (text) => {
      clearTimeout(timer);
      if (pc) {
        pc.onicecandidate = null;
        pc.close();
      }
      resolve(text);
    };
    const timer = setTimeout(() => end("超时"), 9000);
    signal.addEventListener("abort", () => end("已取消"), { once: true });
    try {
      pc = new RTCPeerConnection({ iceServers: [server] });
      const type = server.username ? "relay" : "srflx";
      pc.onicecandidate = ({ candidate }) => {
        if (!candidate) end("未检测到候选地址");
        else if (
          candidate.type === type ||
          candidate.candidate.includes(" typ " + type + " ")
        )
          end("可用");
      };
      pc.createDataChannel("probe");
      pc.createOffer()
        .then((o) => pc.setLocalDescription(o))
        .catch(() => end("检测失败"));
    } catch {
      end("配置或浏览器不支持");
    }
  });
}
function cancel() {
  pending?.abort();
  pending = null;
  $("netTest").disabled = false;
}
dialog.onclose = () => {
  cancel();
  $("credential").value = "";
};
dialog.oninput = () => {
  cancel();
  status.textContent = "";
};

$("netReset").addEventListener("click", cancel);
$("netTest").onclick = async () => {
  let opts;
  try {
    opts = options(read());
  } catch (e) {
    status.textContent = e.message;
    return;
  }
  const task = (pending = new AbortController());
  $("netTest").disabled = true;
  status.textContent = "检测中，最长约 9 秒…";
  const results = await Promise.all([
    testSignal(opts, task.signal),
    ...opts.config.iceServers.map((s) => testIce(s, task.signal)),
  ]);
  if (pending !== task) return;
  status.textContent = [
    "信令：" + results[0],
    ...opts.config.iceServers.map((s, i) => s.urls + "　" + results[i + 1]),
    "仅检测本机，实际联机还取决于对方网络。",
  ].join("\n");
  pending = null;
  $("netTest").disabled = false;
};
