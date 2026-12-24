// Injected in the isolated world only after a site grant.
(() => {
  if (window.__trailmarkCapture) {
    window.__trailmarkCapture.enable();
    return;
  }
  const editable =
    "input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox],form";
  const safe = (el) =>
    el && !el.closest(editable) && !el.querySelector(editable);
  const text = (el) => (el.innerText || "").trim().replace(/\s+/g, " ");
  const blocks = (q) => Array.from(document.querySelectorAll(q)).filter(safe);
  function snapshot() {
    const sensitive = !!document.querySelector(
      'input[type=password],input[autocomplete^="cc-"],input[autocomplete="one-time-code"]',
    );
    if (sensitive) return { hasDirtyForm: true, sensitive: true };
    const dirty =
      document.querySelector(
        "iframe,object,embed,canvas,textarea,select,input:not([type=hidden],[type=search]),[contenteditable]:not([contenteditable=false]),[role=textbox]",
      ) || document.designMode === "on";
    const activeCall =
      !!document.querySelector(
        '[aria-label*="microphone" i],[aria-label*="leave call" i]',
      ) ||
      [...document.querySelectorAll("audio,video")].some(
        (v) => !v.paused || v.srcObject,
      );
    const p = blocks("p,li,pre").find((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 30 && r.top < innerHeight * 0.7 && text(el).length > 24;
    });
    const heading = blocks("h1,h2,h3,h4")
      .filter((el) => el.getBoundingClientRect().top < 160)
      .at(-1);
    const video = document.querySelector("video");
    return {
      hasDirtyForm: !!dirty,
      activeCall,
      keepOpen: !!document.querySelector("input[type=search]"),
      scrollPercent: Math.round(
        100 *
          Math.min(
            1,
            Math.max(
              0,
              scrollY /
                Math.max(
                  1,
                  document.documentElement.scrollHeight - innerHeight,
                ),
            ),
          ),
      ),
      anchorText: p ? text(p).slice(0, 220) : "",
      anchorHeading: heading ? text(heading).slice(0, 120) : "",
      videoTime: video?.currentTime || null,
    };
  }
  function restore(p) {
    const url = location.href,
      controller = new AbortController();
    for (const k of ["wheel", "touchstart", "keydown", "pointerdown"])
      addEventListener(k, () => controller.abort(), {
        signal: controller.signal,
        passive: true,
      });
    function apply(last) {
      if (!active || controller.signal.aborted || location.href !== url) return;
      const unique = (q, t) => {
        if (!t) return;
        const a = blocks(q).filter((el) => text(el).includes(t));
        if (a.length === 1) return a[0];
      };
      const target =
        unique("p,li,pre", p.anchorText) ||
        unique("h1,h2,h3,h4", p.anchorHeading);
      if (target)
        target.scrollIntoView({ block: "start", behavior: "instant" });
      else if (p.scrollPercent)
        scrollTo(
          0,
          ((document.documentElement.scrollHeight - innerHeight) *
            p.scrollPercent) /
            100,
        );
      const video = document.querySelector("video");
      if (
        video &&
        p.videoTime &&
        video.readyState &&
        video.paused &&
        video.duration >= p.videoTime
      )
        video.currentTime = p.videoTime;
      if (last && p.quotes?.length && globalThis.Highlight) {
        const ranges = [];
        for (const quote of p.quotes) {
          if (!quote) continue;
          const walker = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT,
          );
          let el, range;
          while ((el = walker.nextNode())) {
            if (
              !safe(el.parentElement) ||
              el.parentElement.closest("script,style,noscript")
            )
              continue;
            const i = el.data.indexOf(quote);
            if (i < 0) continue;
            if (range || el.data.lastIndexOf(quote) !== i) {
              range = null;
              break;
            }
            range = new Range();
            range.setStart(el, i);
            range.setEnd(el, i + quote.length);
          }
          if (range) ranges.push(range);
        }
        if (ranges.length) {
          CSS.highlights.set("trailmark", new Highlight(...ranges));
          const style = document.createElement("style");
          style.textContent =
            "::highlight(trailmark){background:#fce589;color:#162920}";
          document.head.append(style);
        }
      }
    }
    apply(false);
    setTimeout(() => apply(false), 500);
    setTimeout(() => {
      apply(true);
      controller.abort();
    }, 1700);
  }
  let active = true;
  window.__trailmarkCapture = {
    snapshot,
    restore,
    enable: () => {
      active = true;
      initial = location.href;
    },
  };
  chrome.runtime.onMessage.addListener((m) => {
    if (m.type === "STOP_CLIP") {
      active = false;
      pill?.remove();
      CSS.highlights?.delete("trailmark");
    }
  });
  let initial = location.href;
  let pill;
  document.addEventListener("pointerup", (e) => {
    if (
      document.querySelector(
        'input[type=password],input[autocomplete^="cc-"],input[autocomplete="one-time-code"]',
      )
    )
      return;
    if (!active || !e.isTrusted || e.target === pill) return;
    pill?.remove();
    const sel = getSelection();
    if (
      location.href !== initial ||
      !sel?.rangeCount ||
      sel.isCollapsed ||
      e.target.closest(editable) ||
      document.activeElement?.closest(editable)
    )
      return;
    const range = sel.getRangeAt(0),
      parent = range.commonAncestorContainer;
    if (!safe(parent.nodeType === 1 ? parent : parent.parentElement)) return;
    const value = sel.toString().trim();
    if (!value || value.length > 1000) return;
    pill = document.createElement("div");
    pill.style.cssText =
      "position:fixed;z-index:2147483647;left:" +
      Math.max(0, Math.min(innerWidth - 200, e.clientX)) +
      "px;top:" +
      Math.max(0, Math.min(innerHeight - 48, e.clientY + 12)) +
      "px";
    const shadow = pill.attachShadow({ mode: "closed" });
    for (const label of ["Compare", "Highlight", "×"]) {
      const b = document.createElement("button");
      b.textContent = label;
      b.style.cssText =
        "font:600 13px system-ui;padding:9px;background:#14543d;color:white;border:0;border-radius:7px;cursor:pointer";
      b.onclick = async (ev) => {
        if (!ev.isTrusted) return;
        if (label === "×") {
          pill.remove();
          return;
        }
        try {
          const res = await chrome.runtime.sendMessage({
            type: "PAGE_CLIP",
            text: value,
            highlight: label === "Highlight",
          });
          b.textContent = res.ok ? "Saved" : "Blocked";
        } catch {
          b.textContent = "Unavailable";
        }
        const old = pill;
        setTimeout(() => old.remove(), 950);
      };
      shadow.append(b);
    }
    document.body.append(pill);
  });
})();
