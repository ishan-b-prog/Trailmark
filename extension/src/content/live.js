// Injected via activeTab only after the user explicitly requests a live view.
(() => {
  if (
    location.origin !== "https://trailmark-workspace.vercel.app" ||
    top !== self
  )
    return;
  window.__tmDisconnect?.();
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = `:host{all:initial;position:fixed;z-index:2147483647;right:16px;bottom:16px;width:min(410px,94vw);color:#17392d;font:15px/1.5 system-ui}
 section{border-radius:16px;background:#fafbf8;box-shadow:0 10px 48px #051d1b55;overflow:hidden}
 header{padding:20px;background:#123e30;color:white}
 button{float:right;padding:8px 12px;border:none;background:#dbf2ca;color:#143d32;border-radius:8px;cursor:pointer}
 strong{display:block;font:24px Georgia;margin-bottom:4px}
 article{max-height:57vh;overflow:auto;padding:0 20px 18px}
 h3{font-size:14px;color:#216348}p{margin:0;border-top:1px solid #dce3db;padding:10px 0;overflow-wrap:anywhere}small{display:block;opacity:.8}`;
  const panel = document.createElement("section");
  panel.innerHTML =
    "<header><button>Disconnect</button><strong>Live workspace</strong><small>This tab only · Read only</small></header><article>Connecting…</article>";
  root.append(style, panel);
  document.body.append(host);
  const body = panel.querySelector("article");
  let timer,
    last,
    stopped = false;
  function stop() {
    stopped = true;
    clearTimeout(timer);
    host.remove();
    chrome.runtime.onMessage.removeListener?.(onPrivacy);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", stop);
  }
  function onPrivacy(m){if(m.type==="STOP_CLIP")stop()}
  chrome.runtime.onMessage.addListener(onPrivacy)
  window.__tmDisconnect = stop;
  panel.querySelector("button").onclick = stop;
  function visibility() {
    if (document.hidden) {
      body.replaceChildren();
      last = null;
    } else update();
  }
  function row(tag, s) {
    const el = document.createElement(tag);
    el.textContent = s;
    body.append(el);
  }
  async function update() {
    clearTimeout(timer);
    if (stopped || document.hidden) return;
    try {
      const msg = await chrome.runtime.sendMessage({ type: "LIVE_VIEW" });
      if (!msg?.ok) return stop();
      if (stopped || document.hidden) return;
      const next = JSON.stringify(msg);
      if (last !== next) {
        const y = body.scrollTop;
        last = next;
        body.replaceChildren();
        for (const [label, items] of [
          ["Open tabs", msg.tabs],
          ["Saved sessions", msg.saved],
        ]) {
          row("h3", label + " · " + items.length);
          if (!items.length) row("small", "Nothing to show yet");
          for (const item of items) row("p", item);
        }
        body.scrollTop = y;
      }
      clearTimeout(timer);
      timer = setTimeout(update, 3000);
    } catch {
      stop();
    }
  }
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("pagehide", stop);
  update();
})();
