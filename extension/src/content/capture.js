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
  function estimate(p) {
    if (!p) return "";
    const r = p.getBoundingClientRect();
    const y = Math.max(r.top + 10, innerHeight * 0.23);
    const x = r.left + Math.min(r.width * 0.2, 80);
    const caret = document.caretPositionFromPoint?.(x, y);
    if (
      caret &&
      caret.offsetNode.nodeType === 3 &&
      p.contains(caret.offsetNode)
    ) {
      const node = caret.offsetNode,
        offset = caret.offset;
      const range = document.createRange();
      const at = (i) => {
        range.setStart(node, i);
        range.collapse(true);
        return range.getBoundingClientRect().top;
      };
      const top = at(offset);
      let first = offset,
        last = offset;
      while (
        first > 0 &&
        offset - first < 120 &&
        Math.abs(at(first - 1) - top) < 3
      )
        first--;
      while (
        last < node.length &&
        last - first < 180 &&
        Math.abs(at(last + 1) - top) < 3
      )
        last++;
      const line = node.data.slice(first, last).trim().replace(/\s+/g, " ");
      if (line.length >= 20) return line;
    }
    return text(p).slice(0, 160);
  }
  let edited=false, pendingRestore;
  // Keep changes made in custom editors even when their input disappears.
  for(const event of ["beforeinput","input","change","drop","paste","compositionstart"]){
    document.addEventListener(event, e=>{ if(e.isTrusted)edited=true },true)
  }
  function snapshot() {
    const sensitive = !!document.querySelector(
      'input[type=password],input[autocomplete^="cc-"],input[autocomplete="one-time-code"]',
    );
    if (sensitive) return { hasDirtyForm: true, sensitive: true };
    const dirty = edited ||
      document.querySelector(
        "iframe,object,embed,canvas,textarea,select,[role=application],[role=combobox],[role=searchbox],[aria-multiline=true],input:not([type=hidden],[type=search]),[contenteditable]:not([contenteditable=false]),[role=textbox]",
      ) || document.designMode === "on";
    const activeCall =
      !!document.querySelector(
        '[aria-label*="microphone" i],[aria-label*="leave call" i]',
      ) ||
      [...document.querySelectorAll("audio,video")].some(
        (v) => !v.paused || v.srcObject,
      );
    const selected = getSelection();
    const block = selected?.anchorNode?.parentElement?.closest(
      "p,li,pre,blockquote",
    );
    const phrase =
      block &&
      safe(block) &&
      selected.rangeCount &&
      block.contains(selected.focusNode)
        ? selected.toString().trim().replace(/\s+/g, " ").slice(0, 180)
        : "";
    const p = blocks("p,li,pre,blockquote")
      .filter(
        (el) =>
          !el.closest("nav,aside,footer,header") &&
          el.getBoundingClientRect().width,
      )
      .find((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.bottom > innerHeight * 0.22 &&
          r.top < innerHeight * 0.7 &&
          text(el).length > 24
        );
      });
    const heading = blocks("h1,h2,h3,h4")
      .filter((el) => el.getBoundingClientRect().top < 160)
      .at(-1);
    const video = document.querySelector("video");
    return {
      visitId: performance.timeOrigin,
      hasDirtyForm: !!dirty,
      activeCall,
      keepOpen: !!document.querySelector("input[type=search],form,dialog[open],audio,video") || [...document.querySelectorAll("*")].some(el=>el.shadowRoot),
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
      anchorText: phrase.length >= 5 ? phrase : estimate(p),
      anchorHeading: heading ? text(heading).slice(0, 120) : "",
      videoTime: video?.currentTime || null,
    };
  }
  function restore(p) {
    pendingRestore?.abort();
    const url = location.href,
      controller = new AbortController();
    pendingRestore=controller;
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
        unique("p,li,pre,blockquote", p.anchorText) ||
        unique("h1,h2,h3,h4", p.anchorHeading);
      if (target) {
        target.scrollIntoView({ block: "center", behavior: "instant" });
        if (
          text(target).includes(p.anchorText) &&
          p.anchorText &&
          globalThis.Highlight
        ) {
          const walker = document.createTreeWalker(
            target,
            NodeFilter.SHOW_TEXT,
          );
          let node,
            source = "",
            map = [];
          while ((node = walker.nextNode())) {
            for (let i = 0; i < node.length; i++) {
              const ch = /\s/.test(node.data[i]) ? " " : node.data[i];
              if (ch === " " && source.endsWith(" ")) continue;
              source += ch;
              map.push([node, i]);
            }
          }
          const pos = source.indexOf(p.anchorText);
          if (pos >= 0 && pos === source.lastIndexOf(p.anchorText)) {
            const range = new Range(),
              end = map[pos + p.anchorText.length - 1];
            range.setStart(...map[pos]);
            range.setEnd(end[0], end[1] + 1);
            if (!document.getElementById("tm-return-style")) {
              const style = document.createElement("style");
              style.id = "tm-return-style";
              style.textContent =
                "::highlight(tm-return){background:#b5f0ad;color:#123a27;text-decoration:underline}";
              document.head.append(style);
            }
            const mark = new Highlight(range);
            CSS.highlights.set("tm-return", mark);
            scrollBy(0, range.getBoundingClientRect().top - innerHeight * 0.28);
            setTimeout(() => {
              if (CSS.highlights.get("tm-return") === mark)
                CSS.highlights.delete("tm-return");
            }, 20000);
          }
        }
      } else if (p.scrollPercent)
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
          const style = document.getElementById("tm-quote-style") || document.createElement("style");
          style.id="tm-quote-style";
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
      pendingRestore?.abort();
      CSS.highlights?.delete("tm-return");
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
