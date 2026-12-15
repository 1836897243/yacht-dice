// Use two opposite acceleration peaks so one bump won't spend a roll.
export function setupMotion({ toggle, allowed, start, stop, notice, refresh }) {
  let enabled = false,
    peak,
    gravity,
    moving = false,
    idle,
    probe,
    cooldown = 0,
    last = 0;
  function finish() {
    clearTimeout(idle);
    peak = null;
    if (moving) {
      moving = false;
      cooldown = performance.now() + 1000;
      stop();
    }
  }
  function disable(reason) {
    window.removeEventListener("devicemotion", sample);
    clearTimeout(probe);
    enabled = false;
    finish();
    gravity = null;
    toggle.textContent = "摇一摇 · 关";
    toggle.setAttribute("aria-pressed", "false");
    refresh();
    if (reason) notice(reason + " 仍可按住按钮摇盅。");
  }
  function vec(a) {
    if (!a) return null;
    const v = [a.x, a.y, a.z];
    return v.every(Number.isFinite) ? v : null;
  }
  function sample(e) {
    const now = performance.now();
    let v = vec(e.acceleration);
    const raw = vec(e.accelerationIncludingGravity);
    if (!v && raw) {
      if (!gravity || now - last > 600) gravity = raw.slice();
      gravity = gravity.map((n, i) => n + 0.12 * (raw[i] - n));
      v = raw.map((n, i) => n - gravity[i]);
    }
    if (!v) return;
    last = now;
    clearTimeout(probe);
    if (document.hidden || document.querySelector("dialog[open]"))
      return finish();
    const power = Math.hypot(...v);
    if (!moving) {
      if (now < cooldown || !allowed()) {
        peak = null;
        return;
      }
      if (power < 6) return;
      if (!peak || now - peak.time > 480) {
        peak = { v, time: now };
        return;
      }
      if (
        now - peak.time < 55 ||
        v.reduce((sum, n, i) => sum + n * peak.v[i], 0) >
          -0.35 * power * Math.hypot(...peak.v)
      )
        return;
      moving = true;
      start();
    }
    if (power > 3.5) {
      clearTimeout(idle);
      idle = setTimeout(finish, 440);
    }
  }
  toggle.onclick = async () => {
    if (enabled) return disable();
    const Motion = window.DeviceMotionEvent;
    if (!window.isSecureContext || !Motion)
      return disable(
        "当前环境无法使用运动传感器，请用手机浏览器打开 HTTPS 网页。",
      );
    toggle.disabled = true;
    try {
      if (
        typeof Motion.requestPermission === "function" &&
        (await Motion.requestPermission()) !== "granted"
      )
        return disable("未获得运动权限。");
      enabled = true;
      cooldown = performance.now() + 350;
      toggle.textContent = "摇一摇 · 开";
      toggle.setAttribute("aria-pressed", "true");
      window.addEventListener("devicemotion", sample);
      probe = setTimeout(
        () =>
          disable("未收到传感器数据，请检查浏览器运动权限或通过 HTTPS 打开。"),
        4000,
      );
      refresh();
    } catch {
      disable("运动传感器不可用，请检查浏览器权限。");
    } finally {
      toggle.disabled = false;
    }
  };
  window.addEventListener("blur", finish);
  document.addEventListener("visibilitychange", finish);
  return () => enabled;
}
