import { isLocked } from "../privacy/lock.js";
import { observe } from "../prices.js";
import { group as suggestGroup } from "../groups.js";
/**
 * Trailmark — Manifest V3 Background Service Worker
 * Privacy-first event handling, trusted storage lock, context menus,
 * verified save & close, research lineage breaking on private transitions,
 * alarms/reminders, and strict runtime message validation.
 */
import {
  evaluateUrlPrivacy,
  normalizeUrlForDuplicate,
  detectSensitiveText,
} from "../privacy/shield.js";
import {
  uid,
  getAll,
  put,
  getSettings,
  saveSettings,
  verifiedSaveWorkspace,
  forgetLastMinutes,
  forgetByHostname,
} from "../db/store.js";

import { getById, remove, batch, purge } from "../db/store.js";
import { minimum, tags } from "../logic.js";
const session = chrome.storage.session;
const key = (id) => "tab:" + id;
const get = async (k) => (await session.get(k))[k];
const stopped = (s) => s.paused || s.presentationMode;
const valid = (t, s) =>
  !t.incognito && !stopped(s) && evaluateUrlPrivacy(t.url, s).allowed;
const cleanTitle = (t, ev) =>
  detectSensitiveText(t.title).length
    ? ev.hostname
    : (t.title || ev.hostname).slice(0, 180);
const origin = (url) => new URL(url).origin + "/*";
const enabled = async (url, s) =>
  s.privacyMode !== "strict" &&
  s.captureSites?.includes(origin(url)) &&
  (await chrome.permissions.contains({ origins: [origin(url)] }));
const note = (section = "compare") =>
  chrome.runtime.sendMessage({ type: "DATA_UPDATED", section }).catch(() => {});
const busy = new Set();
async function initSecurityAndMenus() {
  try {
    if (chrome.storage?.local?.setAccessLevel) {
      await chrome.storage.local.setAccessLevel({
        accessLevel: "TRUSTED_CONTEXTS",
      });
    }
  } catch {
    // Older Chromium fallback
  }

  try {
    if (chrome.sidePanel?.setPanelBehavior) {
      await chrome.sidePanel.setPanelBehavior({
        openPanelOnActionClick: false,
      });
    }
  } catch {
    // Browser without sidePanel API
  }

  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "tm_clip_selection",
      title: "Clip to Trailmark",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: "tm_save_highlight",
      title: "Save highlight to Trailmark",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: "tm_save_page",
      title: "Save this page to Trailmark",
      contexts: ["page"],
    });
  });

  // Periodic reminder reconciliation
  chrome.alarms.create("tm_check_reminders", { periodInMinutes: 1 });
}

chrome.runtime.onInstalled.addListener(initSecurityAndMenus);
chrome.runtime.onStartup.addListener(initSecurityAndMenus);

chrome.commands.onCommand.addListener((cmd, t) => {
  if (cmd === "open_side_panel" && t?.windowId)
    chrome.sidePanel?.open({ windowId: t.windowId }).catch(() => {});
});
async function clearTransient(preserveClips = false) {
  const sessionData = await session.get(null);
  // Clips and reading markers can also exist on already-open restored tabs.
  const tabs=await chrome.tabs.query({})
  await Promise.all(tabs.filter(t=>!t.incognito && /^https?:/.test(t.url||"")).map(t=>
    chrome.tabs.sendMessage(t.id,{type:"STOP_CLIP"}).catch(()=>{})
  ))
  await session.remove(Object.keys(sessionData).filter((k) => k !== "until"));
  if (!preserveClips) await remove("meta", "pendingClip");
  await chrome.action.setBadgeText({ text: "" });
}
chrome.permissions.onRemoved.addListener(async ({ origins }) => {
  if (!origins) return;
  for (const row of await getAll("meta"))
    if (
      row.key.startsWith("listing:") &&
      origins.includes(origin(row.value.url))
    )
      await remove("meta", row.key);
  const s = await getSettings();
  await saveSettings({
    captureSites: (s.captureSites || []).filter((x) => !origins.includes(x)),
  });
  await clearTransient();
  note();
});
// Preserve only approved origins in the live session. Other opener edges use tab IDs.
let queue = Promise.resolve();
function enqueue(fn) {
  queue = queue.then(fn).catch(() => {});
}
chrome.tabs.onCreated.addListener((t) =>
  enqueue(async () => {
    if (t.incognito || !t.openerTabId) return;
    const s = await getSettings();
    if (stopped(s) || s.privacyMode === "strict") return;
    const parent = await chrome.tabs.get(t.openerTabId);
    if (valid(parent, s))
      await session.set({ [key(t.id)]: { parent: parent.id } });
  }),
);
chrome.tabs.onRemoved.addListener((id) =>
  enqueue(async () => {
    await session.remove([key(id), "restore:" + id]);
    const data = await session.get(null);
    for (const [k, v] of Object.entries(data))
      if (k.startsWith("tab:") && v.parent === id)
        await session.set({ [k]: { ...v, parent: null } });
  }),
);
async function inspectLiveTabs() {
  const s = await getSettings();
  if (stopped(s)) return [];
  const tabs = await chrome.tabs.query({}),
    cache = await session.get(null),
    out = [],
    counts = new Map();
  for (const t of tabs) {
    if (t.incognito || t.url?.startsWith(chrome.runtime.getURL(""))) continue;
    const ev = evaluateUrlPrivacy(t.url, s);
    if (
      cache[key(t.id)]?.sensitive ||
      !ev.allowed ||
      t.audible ||
      t.pinned ||
      t.pendingUrl
    ) {
      out.push({
        tabId: t.id,
        windowId: t.windowId,
        allowed: false,
        status: "protected",
        title: "Protected page",
        hostname: "",
        reason: !ev.allowed
          ? ev.reason
          : t.pinned
            ? "Pinned · unpin to include"
            : t.audible
              ? "Playing audio · pause to include"
              : t.pendingUrl
                ? "Page still loading"
                : "Sensitive form detected",
        suggestedGroup: "Protected",
      });
      continue;
    }
    const title = cleanTitle(t, ev),
      duplicateKey = normalizeUrlForDuplicate(ev.cleanUrl);
    counts.set(duplicateKey, (counts.get(duplicateKey) || 0) + 1);
    const record = cache[key(t.id)] || {};
    out.push({
      tabId: t.id,
      windowId: t.windowId,
      allowed: true,
      active: t.active,
      lastAccessed: t.lastAccessed || 0,
      title,
      hostname: ev.hostname,
      url: ev.cleanUrl,
      duplicateKey,
      status:
        record.snap && record.url === ev.cleanUrl ? "partial" : "link_only",
      canCapture: !ev.restricted && (await enabled(t.url, s)),
      parentId: s.privacyMode === "strict" ? null : record.parent,
      trail: record.trail || [],
      suggestedGroup: suggestGroup(ev.hostname, title),
    });
  }
  for (const t of out.filter((t) => t.allowed)) {
    t.isDuplicate = counts.get(t.duplicateKey) > 1;
    const parent = out.find((p) => p.allowed && p.tabId === t.parentId);
    if (parent) {
      if (
        t.suggestedGroup.toLowerCase() ===
        t.hostname.replace(/^www\./, "").split(".")[0]
      )
        t.suggestedGroup = parent.suggestedGroup;
      t.intent = "Opened from " + parent.hostname;
    } else {
      t.parentId = null;
      t.intent = t.trail.length
        ? "Previously visited " + t.trail.at(-1).hostname
        : "";
    }
  }
  return out;
}
async function run(tabId, func, args = []) {
  const [r] = await chrome.scripting.executeScript({
    target: { tabId },
    func,
    args,
  });
  return r?.result;
}
async function snapshot(t, s) {
  if (
    !valid(t, s) ||
    !(await enabled(t.url, s)) ||
    evaluateUrlPrivacy(t.url, s).restricted
  )
    return null;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: t.id },
      files: ["src/content/capture.js"],
    });
    const result = await run(
      t.id,
      (url) =>
        location.href === url ? window.__trailmarkCapture.snapshot() : null,
      [t.url],
    );
    if (!result) return null;
    for (const f of ["anchorText", "anchorHeading"])
      if (detectSensitiveText(result[f]).length) result[f] = "";
    return result;
  } catch {
    return null;
  }
}
async function visit(t, complete) {
  if (t.url === "about:blank") {
    await session.remove(key(t.id));
    return;
  }
  const s = await getSettings(),
    k = key(t.id),
    prev = (await get(k)) || {};
  if (!valid(t, s)) {
    if (prev.url)
      chrome.tabs.sendMessage(t.id, { type: "STOP_CLIP" }).catch(() => {});
    await session.remove([k, "restore:" + t.id]);
    for (const [id, v] of Object.entries(await session.get(null)))
      if (id.startsWith("tab:") && v.parent === t.id)
        await session.set({ [id]: { ...v, parent: null } });
    return;
  }
  const ev = evaluateUrlPrivacy(t.url, s);
  const allowed = (await enabled(t.url, s)) && !ev.restricted;
  const row = { parent: prev.parent };
  if (allowed) {
    row.url = ev.cleanUrl;
    row.hostname = ev.hostname;
    row.title = cleanTitle(t, ev);
    row.trail = prev.trail || [];
    if (prev.url && prev.url !== row.url)
      row.trail = [
        ...row.trail,
        {
          url: prev.url,
          title: prev.title,
          hostname: prev.hostname,
          at: Date.now(),
        },
      ].slice(s.privacyMode === "extended" ? -50 : -10);
    if (complete) {
      const snap = await snapshot(t, s);
      if (snap?.sensitive) {
        await session.set({ [k]: { sensitive: true } });
        await session.remove("restore:" + t.id);
        return;
      }
      if (snap && !snap.hasDirtyForm && !snap.activeCall) row.snap = snap;
    } else if (prev.url === ev.cleanUrl) row.snap = prev.snap;
  }
  if (s.privacyMode !== "strict") await session.set({ [k]: row });
  if (!complete) return;
  await observe(t).catch(() => {});
  const restoreKey = "restore:" + t.id;
  const pending = await get(restoreKey);
  if (pending) {
    await session.remove(restoreKey);
    if (
      allowed &&
      pending.url === ev.cleanUrl &&
      Date.now() - pending.at < 120000
    ) {
      await run(
        t.id,
        (url, p) =>
          location.href === url && window.__trailmarkCapture?.restore(p),
        [t.url, pending],
      ).catch(() => {});
    }
  }
  for (const r of await getAll("reminders"))
    if (!r.done && r.hostname === ev.hostname && !r.dueAt)
      await put("reminders", { ...r, dueAt: Date.now() });
  if (allowed)
    for (const p of await getAll("pages"))
      if (
        p.url === ev.cleanUrl &&
        ["visit", "background"].includes(p.monitorTier)
      )
        await check(p, t).catch(() => {});
  await badge();
}
chrome.tabs.onUpdated.addListener((id, c, t) => {
  if (c.url || c.status === "complete")
    enqueue(() => visit(t, t.status === "complete"));
});
chrome.tabs.onActivated.addListener(({ tabId, windowId }) =>
  enqueue(async () => {
    const activeKey = "active:" + windowId;
    const previousTabId = await get(activeKey);
    const s0 = await getSettings();
    if (stopped(s0) || s0.privacyMode === "strict") return;
    await session.set({ [activeKey]: tabId });
    if (previousTabId) {
      const t = await chrome.tabs.get(previousTabId).catch(() => null);
      if (t && !valid(t, s0)) return;
      if (t && (await get(key(previousTabId)))) {
        const s = await getSettings(),
          snap = await snapshot(t, s);
        if (
          snap &&
          !snap.hasDirtyForm &&
          !snap.activeCall &&
          evaluateUrlPrivacy(t.url, s).cleanUrl === (await get(key(t.id)))?.url
        )
          await session.set({
            [key(t.id)]: { ...(await get(key(t.id))), snap },
          });
      }
    }
  }),
);
function pageFrom(t, snap) {
  return {
    id: uid("pg"),
    url: t.url,
    title: t.title,
    hostname: t.hostname,
    status: snap ? (snap.anchorText ? "captured" : "partial") : "link_only",
    lastVisit: t.lastAccessed || Date.now(),
    intent: t.intent || "",
    trail: t.trail || [],
    anchorHeading: snap?.anchorHeading || "",
    anchorText: snap?.anchorText || "",
    scrollPercent: snap?.scrollPercent || 0,
    videoTime: snap?.videoTime ?? null,
    essential: !!t.active,
    readState: snap?.scrollPercent ? "partial" : "unexplored",
    monitorTier: "manual",
    savedAt: Date.now(),
  };
}
async function save(m) {
  const s = await getSettings();
  if (stopped(s)) throw Error("Capture paused");
  const selected = (await inspectLiveTabs()).filter(
    (t) =>
      t.allowed &&
      m.targets?.some((x) => x.tabId === t.tabId && x.url === t.url),
  );
  const rows = [];
  for (const t of selected) {
    const current = await chrome.tabs.get(t.tabId).catch(() => null);
    if (
      !current ||
      current.pinned ||
      current.audible ||
      current.pendingUrl ||
      evaluateUrlPrivacy(current.url, s).cleanUrl !== t.url
    )
      continue;
    const snap = await snapshot(current, s);
    const lastSeen = await get(key(t.tabId));
    if (snap?.sensitive || snap?.activeCall) continue;
    if (snap?.hasDirtyForm) {
      if (
        /^((www\.)?geeksforgeeks\.org|(www\.)?amazon\.(in|com|co\.uk|de|ca|com\.au))$/.test(
          t.hostname,
        )
      )
        rows.push({
          t,
          page: pageFrom(t, null),
          raw: current.url,
          canClose: false,
        });
      continue;
    }
    const checkpoint =
      lastSeen?.url === t.url &&
      !lastSeen.snap?.hasDirtyForm &&
      !lastSeen.snap?.activeCall
        ? lastSeen.snap
        : null;
    rows.push({
      t,
      page: pageFrom(t, snap || checkpoint),
      raw: current.url,
      visitId:snap?.visitId,
      canClose: Number.isFinite(snap?.visitId) && !snap.keepOpen,
    });
  }
  if (!rows.length) throw Error("No eligible pages. All tabs remain open.");
  const latest = await getSettings();
  if (
    stopped(latest) ||
    rows.some((x) => !evaluateUrlPrivacy(x.raw, latest).allowed)
  )
    throw Error("Privacy settings changed. Review again.");
  const pages = rows.map((r) => r.page);
  const edges = rows.flatMap(({ t, page }) => {
    const parent = rows.find((x) => x.t.tabId === t.parentId);
    return parent
      ? [
          {
            fromPageId: parent.page.id,
            toPageId: page.id,
            via: "Opened from this tab",
          },
        ]
      : [];
  });
  const recent = [...rows].sort(
    (a, b) => b.t.lastAccessed - a.t.lastAccessed,
  )[0].page;
  recent.essential = true;
  const { workspace } = await verifiedSaveWorkspace({
    workspace: {
      name: m.workspaceName?.trim() || "Saved session",
      tags: tags(pages),
      whereStopped: recent.title,
      futureNote: m.futureNote || "",
      unresolved: m.unresolved || "",
      isPrivate: false,
    },
    pages,
    edges,
  });
  let closedCount = 0;
  if (m.closeAfterSave)
    for (const { t, raw, canClose, page, visitId } of rows) {
      if (!canClose) continue;
      try {
        const now = await getSettings(),
          current = await chrome.tabs.get(t.tabId);
        if (stopped(now) || current.url !== raw || !valid(current, now))
          continue;
        const check = await snapshot(current, now);
        if (!check || check.visitId!==visitId || check.keepOpen || check.hasDirtyForm || check.activeCall)
          continue;
        if (
          stopped(await getSettings()) ||
          !(await getById("workspaces", workspace.id)) ||
          (await getById("pages", page.id))?.url !== page.url
        )
          continue;
        const last = await chrome.tabs.get(t.tabId);
        if (
          last.url !== raw ||
          last.pinned ||
          last.audible ||
          last.pendingUrl ||
          last.status !== "complete"
        )
          continue;
        // Final check after storage I/O. Never use cached approval to close a new document.
        const finalSettings=await getSettings()
        if(!valid(last,finalSettings)||!await enabled(raw,finalSettings))continue
        const final=await run(t.tabId,(url)=>location.href===url?window.__trailmarkCapture?.snapshot():null,[raw])
        if(!final||final.visitId!==visitId||final.hasDirtyForm||final.sensitive||final.activeCall||final.keepOpen)continue
        await chrome.tabs.remove(t.tabId);
        closedCount++;
      } catch {
        /* Tabs can disappear during verification. */
      }
    }
  return {
    workspace,
    savedCount: pages.length,
    closedCount,
    protectedCount:
      m.targets.length - (m.closeAfterSave ? closedCount : pages.length),
  };
}
async function restore(m) {
  const s = await getSettings();
  if (stopped(s)) throw Error("Resume Trailmark first");
  const targets = m.minimumOnly ? minimum(m.pages) : m.pages;
  const existing = await chrome.tabs.query({}),
    used = new Set(),
    hl = await getAll("highlights");
  let count = 0,
    first;
  for (const p of targets) {
    const ev = evaluateUrlPrivacy(p.url, s);
    if (!ev.allowed) continue;
    const open = existing.find(
      (t) =>
        !used.has(t.id) &&
        evaluateUrlPrivacy(t.url, s).cleanUrl === ev.cleanUrl &&
        !t.incognito,
    );
    if (open) {
      if (
        !open.pinned &&
        !open.audible &&
        !open.pendingUrl &&
        (await enabled(open.url, s))
      ) {
        const snap = await snapshot(open, s);
        if (snap && !snap.hasDirtyForm && !snap.activeCall)
          await run(
            open.id,
            (url, p) =>
              location.href === url && window.__trailmarkCapture?.restore(p),
            [
              open.url,
              {
                anchorText: p.anchorText,
                anchorHeading: p.anchorHeading,
                scrollPercent: p.scrollPercent,
                quotes: hl.filter((h) => h.pageId === p.id).map((h) => h.text),
              },
            ],
          ).catch(() => {});
      }
      used.add(open.id);
      first ??= open;
      count++;
      continue;
    }
    const t = await chrome.tabs.create({ url: "about:blank", active: false });
    first ??= t;
    if (!ev.restricted && (await enabled(p.url, s))) {
      await session.set({
        ["restore:" + t.id]: {
          url: ev.cleanUrl,
          at: Date.now(),
          anchorText: p.anchorText,
          anchorHeading: p.anchorHeading,
          scrollPercent: p.scrollPercent,
          videoTime: p.videoTime,
          quotes: hl
            .filter((h) => h.pageId === p.id || h.pageUrl === p.url)
            .map((h) => h.text),
        },
      });
    }
    await chrome.tabs.update(t.id, { url: ev.cleanUrl });
    count++;
  }
  for (const r of await getAll("reminders"))
    if (
      !r.done &&
      !r.hostname &&
      !r.dueAt &&
      targets.some((x) => x.workspaceId === r.workspaceId)
    )
      await put("reminders", { ...r, dueAt: Date.now() });
  await badge();
  if (first) {
    await chrome.tabs.update(first.id, { active: true });
    await chrome.windows.update(first.windowId, { focused: true });
  }
  return { restoredCount: count };
}
async function check(p, t) {
  const s = await getSettings();
  const text = (p.monitoredSnippet || p.anchorText || "").trim();
  if (
    stopped(s) ||
    !text ||
    !evaluateUrlPrivacy(p.url, s).allowed ||
    !(await enabled(p.url, s))
  )
    throw Error("Enable site access and select a passage first.");
  let found;
  if (t) {
    found = await run(
      t.id,
      (url, x) =>
        location.href !== url
          ? null
          : document.body?.innerText.replace(/\s+/g, " ").includes(x),
      [t.url, text],
    );
  } else {
    const response = await fetch(p.url, {
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(8000),
    });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("text/html")
    )
      throw Error("Could not verify. Revisit the source.");
    const html = await response.text();
    found = html
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .includes(text);
  }
  if (typeof found !== "boolean") throw Error("Cannot verify");
  const fresh = await getById("pages", p.id);
  if (
    !fresh ||
    fresh.monitoredSnippet !== p.monitoredSnippet ||
    fresh.monitorTier !== p.monitorTier ||
    stopped(await getSettings())
  )
    throw Error("Monitoring stopped");
  await put("pages", {
    ...fresh,
    lastVerifiedAt: Date.now(),
    unverified: false,
    changeDetected: !found,
  });
  return { changed: !found, lastVerifiedAt: Date.now() };
}
async function badge() {
  const s = await getSettings();
  const due = stopped(s)
    ? 0
    : (await getAll("reminders")).filter(
        (r) => !r.done && r.dueAt && r.dueAt <= Date.now(),
      ).length;
  await chrome.action.setBadgeText({ text: due ? String(due) : "" });
}
chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== "tm_check_reminders") return;
  await badge();
  const s = await getSettings();
  if (stopped(s)) return;
  if (s.recovery && s.privacyMode !== "strict") await rollingCheckpoint(s);
  for (const p of (await getAll("pages"))
    .filter(
      (p) =>
        p.monitorTier === "background" &&
        Date.now() - (p.lastAttempt || 0) > 86400000,
    )
    .slice(0, 3)) {
    if (!(await getById("pages", p.id))) continue;
    await put("pages", { ...p, lastAttempt: Date.now() });
    await check(p).catch(async () => {
      const stored = await getById("pages", p.id);
      if (stored && stored.monitorTier === "background")
        await put("pages", { ...stored, unverified: true });
    });
  }
  if (s.retentionDays) {
    const cutoff = Date.now() - s.retentionDays * 86400000;
    for (const t of await getAll("recycleBin"))
      if (t.deletedAt < cutoff) await remove("recycleBin", t.id);
  }
});
async function clip(t, kind, text) {
  const s = await getSettings(),
    ev = evaluateUrlPrivacy(t.url, s);
  if (
    t.pendingUrl ||
    !valid(t, s) ||
    ev.restricted ||
    detectSensitiveText(text).length
  )
    throw Error("Protected selection");
  const title = cleanTitle(t, ev),
    url = ev.cleanUrl;
  if (kind === "tm_clip_selection") {
    if (!text) return;
    const old = await getById("meta", "pendingClip");
    await put("meta", {
      key: "pendingClip",
      value: {
        text: text.slice(0, 500),
        url,
        title,
        at: Date.now(),
        queue: old?.value
          ? [...(old.value.queue || []), { ...old.value, queue: [] }].slice(-19)
          : [],
      },
    });
  } else {
    const id = "ws_inbox",
      ws = await getById("workspaces", id);
    const pg =
      (await getAll("pages")).find(
        (p) => p.url === url && p.workspaceId === id,
      ) ||
      pageFrom({ url, title, hostname: ev.hostname }, await snapshot(t, s));
    const update = {
      pages: [
        {
          ...pg,
          workspaceId: id,
          readState: text ? "saved_findings" : pg.readState,
        },
      ],
      workspaces: [
        {
          id,
          name: "Quick Saved",
          createdAt: Date.now(),
          ...ws,
          updatedAt: Date.now(),
          pageCount:
            (await getAll("pages")).filter(
              (p) => p.workspaceId === id && p.id !== pg.id,
            ).length + 1,
        },
      ],
    };
    if (text)
      update.highlights = [
        {
          id: uid("hl"),
          workspaceId: id,
          pageId: pg.id,
          pageUrl: url,
          pageTitle: title,
          text: text.slice(0, 1000),
          createdAt: Date.now(),
        },
      ];
    await batch(update);
  }
  note(kind === "tm_clip_selection" ? "compare" : "saved");
}
chrome.contextMenus.onClicked.addListener((i, t) => {
  if (!t || i.pageUrl !== t.url || i.editable || i.frameId > 0 || t.incognito)
    return;
  if (i.menuItemId === "tm_clip_selection")
    chrome.sidePanel?.open({ windowId: t.windowId }).catch(() => {});
  enqueue(async () => {
    if (
      i.selectionText &&
      !(await run(
        t.id,
        () =>
          !document.activeElement?.matches(
            "input,textarea,[contenteditable],[role=textbox]",
          ) &&
          !getSelection()?.anchorNode?.parentElement?.closest(
            "[contenteditable],form",
          ),
      ))
    )
      return;
    if ((await get(key(t.id)))?.sensitive) return;
    await clip(t, i.menuItemId, i.selectionText?.trim());
  });
});
async function route(m, sender) {
  if (sender.id !== chrome.runtime.id) throw Error("Unsupported request");
  if (m.type === "LIVE_VIEW") {
    const s = await getSettings();
    if (
      !sender.tab ||
      sender.tab.incognito ||
      sender.frameId !== 0 ||
      sender.tab.url !== sender.url ||
      !sender.url.startsWith("https://trailmark-workspace.vercel.app/") ||
      stopped(s) ||
      (await isLocked(s))
    )
      throw Error("Disconnected");
    const tabs = (await inspectLiveTabs())
      .filter((t) => t.allowed && t.tabId !== sender.tab.id)
      .map((t) => t.title);
    const saved = (await getAll("workspaces"))
      .filter((w) => !w.isPrivate)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((w) => w.name + " · " + (w.pageCount || 0) + " pages");
    return { tabs, saved };
  }
  if (m.type === "PAGE_CLIP" && sender.tab && sender.frameId === 0) {
    const t = await chrome.tabs.get(sender.tab.id);
    if (
      sender.url !== t.url ||
      !(await enabled(t.url, await getSettings())) ||
      !m.text
    )
      throw Error("Site disabled");
    return clip(
      t,
      m.highlight ? "tm_save_highlight" : "tm_clip_selection",
      m.text,
    );
  }
  if (!sender.url?.startsWith(chrome.runtime.getURL("src/ui/")))
    throw Error("Unsupported request");
  switch (m.type) {
    case "CHECKPOINT_NOW":
      await rollingCheckpoint(await getSettings());
      return {};
    case "ACTIVATE":
      await visit(await chrome.tabs.get(m.id), true);
      return {};
    case "GET_LIVE_TABS":
      await queue;
      return { tabs: await inspectLiveTabs() };
    case "VERIFY_SAVE_AND_CLOSE":
      if (busy.size) throw Error("Save in progress");
      busy.add(1);
      try {
        return await save(m);
      } finally {
        busy.clear();
      }
    case "RESTORE_PAGES":
      return restore(m);
    case "RESET_SESSION":
      await queue;
      await clearTransient(true);
      return {};
    case "BADGE":
      await badge();
      return {};
    case "FORGET_RECENT":
      await queue;
      await clearTransient();
      return { removed: await forgetLastMinutes(15) };
    case "FORGET_SITE": {
      const host = new URL(
        "https://" + m.hostname.replace(/^https?:\/\//, ""),
      ).hostname
        .toLowerCase()
        .replace(/^www\./, "");
      const s = await getSettings();
      await saveSettings({
        userExclusions: [...new Set([...s.userExclusions, host])],
        captureSites: (s.captureSites || []).filter((o) => {
          const h = new URL(o).hostname;
          return h !== host && !h.endsWith("." + host);
        }),
      });
      await queue;
      await clearTransient();
      return { removed: await forgetByHostname(host) };
    }
    case "RECHECK_PAGE_CHANGE": {
      const p = await getById("pages", m.pageId);
      const t = (await chrome.tabs.query({})).find(
        (t) => evaluateUrlPrivacy(t.url).cleanUrl === p.url,
      );
      return check(p, t);
    }
    default:
      throw Error("Unknown action");
  }
}
chrome.runtime.onMessage.addListener((m, s, reply) => {
  route(m, s).then(
    (x) => reply({ ok: true, ...x }),
    (e) => reply({ ok: false, error: e.message }),
  );
  return true;
});

// Three rotating recovery points, limited to explicit grants and opted-in public pages.
async function rollingCheckpoint(s) {
  if (!s.recovery || stopped(s) || s.privacyMode === "strict") return;
  const pages = [];
  for (const tab of (await inspectLiveTabs())
    .filter((t) => t.allowed && t.canCapture)
    .sort((a, b) => b.lastAccessed - a.lastAccessed)
    .slice(0, 24)) {
    const t = await chrome.tabs.get(tab.tabId).catch(() => null);
    if (
      !t ||
      t.status !== "complete" ||
      evaluateUrlPrivacy(t.url, s).cleanUrl !== tab.url
    )
      continue;
    const snap = await snapshot(t, s);
    if (snap && !snap.hasDirtyForm && !snap.activeCall)
      pages.push(pageFrom(tab, snap));
  }
  const now = await getSettings();
  if (
    !pages.length ||
    stopped(now) ||
    !now.recovery ||
    pages.some((p) => !evaluateUrlPrivacy(p.url, now).allowed)
  )
    return;
  const old = (await getAll("snapshots"))
    .filter((x) => x.rolling)
    .sort((a, b) => b.createdAt - a.createdAt);
  const signature = (ps) =>
    JSON.stringify(ps.map((p) => [p.url, p.scrollPercent, p.videoTime]));
  if (old.length && signature(old[0].pagesPreview) === signature(pages)) return;
  await batch(
    {
      snapshots: [
        {
          id: uid("recover"),
          rolling: true,
          label: "Automatic recovery",
          pageIds: pages.map((p) => p.id),
          pagesPreview: pages,
          createdAt: Date.now(),
        },
      ],
    },
    { snapshots: old.slice(2).map((x) => x.id) },
  );
}
