import { tour } from "./tour.js";
import { bindReplay, replayMarkup } from "./replay.js";
import { stepsFor } from "./steps.js";
import { comparison } from "../prices.js";
import { isLocked, extend, unlock, configure } from "../privacy/lock.js";
import {
  minimum,
  evaluateAlternative,
  tags,
  infer,
  template,
} from "../logic.js";
import {
  bundle,
  batch,
  purge,
  verifiedSaveWorkspace,
  fork,
} from "../db/store.js";
import { evaluateUrlPrivacy } from "../privacy/shield.js";
/**
 * Trailmark — UI Controller (Calm Green 60-30-10 Design System)
 * Implements:
 *   - 3 Rules: One Primary CTA · Spacing > Borders (8px scale) · 60-30-10 Green Palette
 *   - 4 States: Loading (Skeleton) · Empty (Illustrated) · Error (Recover) · Success (Confirm)
 */
import { icons } from "./icons.js";
import { graphics } from "./graphics.js";
import {
  escapeHtml,
  getStatusMeta,
  detectSensitiveText,
} from "../privacy/shield.js";
import { encryptPayload, decryptPayload } from "../privacy/crypto.js";
import {
  uid,
  getAll,
  put,
  remove,
  clearAllData,
  getSettings,
  saveSettings,
  moveWorkspaceToRecycleBin,
  restoreFromRecycleBin,
  getDataInventory,
  exportAllData,
  importAllData,
  exportAsMarkdown,
  exportAsHtmlReport,
  getById,
} from "../db/store.js";
import { loadDemoData } from "../db/seed.js";

const appEl = document.getElementById("app");
const isWorkspaceMode = appEl.dataset.mode === "workspace";

const state = {
  loading: true,
  error: null,
  successBanner: null,
  tab: "now",
  nowView: "tabs",
  query: "",
  settings: {
    theme: "light",
    paused: false,
    presentationMode: false,
    privacyMode: "balanced",
  },
  liveTabs: [],
  groupOverrides: {},
  lockedGroups: new Set(),
  workspaces: [],
  pages: [],
  edges: [],
  highlights: [],
  decisions: [],
  deadEnds: [],
  reminders: [],
  snapshots: [],
  pendingClip: null,
  recycleBin: [],
  selectedDecisionId: null,
  unlockedPrivate: {},
  modal: null,
};

let toastTimer = null;
function showToast(msg) {
  const existing = document.querySelector(".toast");
  if (existing) existing.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 2800);
}

function setSuccess(title, desc) {
  const banner = (state.successBanner = { title, desc });
  setTimeout(() => {
    if (state.successBanner !== banner) return;
    state.successBanner = null;
    document
      .querySelector("[data-action=dismiss-success]")
      ?.closest(".callout")
      ?.remove();
  }, 6000);
}

function downloadFile(filename, content, mime = "application/json") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function timeAgo(ts) {
  if (!ts) return "";
  const diff = Math.max(0, Date.now() - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function dotClass(status) {
  if (status === "captured") return "green";
  if (status === "partial") return "amber";
  if (status === "protected") return "red";
  return "gray";
}

function hostInitial(host, title) {
  return (
    (host || title || "?").replace(/^www\./, "").charAt(0) || "?"
  ).toUpperCase();
}

async function refreshData() {
  state.loading = true;
  state.error = null;
  appEl.replaceChildren();

  try {
    state.settings = await getSettings();
    state.locked = await isLocked(state.settings);
    if (state.locked) return;
    document.documentElement.dataset.theme =
      state.settings.theme === "dark" ? "dark" : "light";
    document.body.classList.toggle(
      "presentation-mode",
      Boolean(state.settings.presentationMode),
    );

    const [
      workspaces,
      pages,
      edges,
      highlights,
      decisions,
      deadEnds,
      reminders,
      snapshots,
      recycleBin,
      clipRec,
    ] = await Promise.all([
      getAll("workspaces"),
      getAll("pages"),
      getAll("edges"),
      getAll("highlights"),
      getAll("decisions"),
      getAll("deadEnds"),
      getAll("reminders"),
      getAll("snapshots"),
      getAll("recycleBin"),
      getById("meta", "pendingClip"),
    ]);

    state.listings = (await getAll("meta"))
      .filter((x) => x.key.startsWith("listing:"))
      .sort((a, b) => b.value.at - a.value.at);
    state.workspaces = workspaces.sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
    );
    state.pages = pages;
    state.edges = edges;
    state.highlights = highlights;
    state.decisions = decisions.sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
    );
    state.deadEnds = deadEnds.sort(
      (a, b) => (b.triedAt || 0) - (a.triedAt || 0),
    );
    state.reminders = reminders;
    state.snapshots = (snapshots || []).sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    );
    state.pendingClip = clipRec?.value || null;
    state.recycleBin = recycleBin.sort(
      (a, b) => (b.deletedAt || 0) - (a.deletedAt || 0),
    );

    if (!current() && state.decisions.length > 0) {
      state.selectedDecisionId = state.decisions[0].id;
    }

    try {
      const res = await chrome.runtime.sendMessage({ type: "GET_LIVE_TABS" });
      if (res?.ok) state.liveTabs = res.tabs || [];
      const { groups, locks } = await chrome.storage.session.get([
        "groups",
        "locks",
      ]);
      state.groupOverrides = groups || {};
      state.lockedGroups = new Set(locks || []);
      if (!state.started) {
        state.started = true;
        if (location.hash === "#save") {
          state.modal = "saveSheet";
          state.scope = state.liveTabs
            .filter((t) => t.allowed)
            .map((t) => t.tabId);
        }
        if (location.hash === "#tree") state.nowView = "tree";
        if (location.hash.startsWith("#replay/")) {
          state.tab = "saved";
          state.editId = decodeURIComponent(location.hash.slice(8));
          state.modal = "replay";
          state.step = 0;
        }
        if (location.hash.startsWith("#compare/")) {
          state.tab = "compare";
          state.selectedDecisionId = location.hash.split("/")[1];
        }
        if (location.hash === "#tour") {
          history.replaceState(null, "", location.pathname);
          setTimeout(startTour, 100);
        }
        if (location.hash === "#saved") state.tab = "saved";
        if (state.pendingClip && !location.hash) state.tab = "compare";
      }
    } catch {
      state.liveTabs = [];
    }
  } catch (err) {
    state.error = {
      title: "Could not load your saved data",
      desc: "Your browser storage may be busy or locked. Nothing was deleted—try again.",
    };
  } finally {
    state.loading = false;
    render();
  }
}

function getCrossProjectMatches() {
  const matches = [];
  const pub = state.workspaces.filter((w) => !w.isPrivate);
  for (let i = 0; i < pub.length; i++) {
    for (let j = i + 1; j < pub.length; j++) {
      const aTags = new Set(pub[i].tags || []);
      const shared = (pub[j].tags || []).filter((t) => aTags.has(t));
      if (shared.length > 0) matches.push({ a: pub[i], b: pub[j], shared });
    }
  }
  return matches;
}

const esc = escapeHtml;
const el = (id) => document.getElementById(id);
const value = (id) => el(id)?.value?.trim() || "";
const current = () =>
  state.decisions.find((d) => d.id === state.selectedDecisionId);
const send = (type, data = {}) => chrome.runtime.sendMessage({ type, ...data });
const sync = new BroadcastChannel("trailmark-updates");
const button = (a, text, id = "") =>
  `<button class="btn btn-sm" data-action="${a}" data-id="${esc(id)}">${esc(text)}</button>`;
const line = (label, body) =>
  `<label class="field">${esc(label)}${body}</label>`;
const input = (id, v = "", type = "text") =>
  `<input class="input" type="${type}" id="${id}" value="${esc(v)}" step="any">`;
const select = (id, items, selected) =>
  `<select id="${id}" class="select">${items.map(([key, label]) => `<option value="${esc(key)}" ${String(key) === String(selected) ? "selected" : ""}>${esc(label)}</option>`).join("")}</select>`;
const dialog = (title, body) =>
  `<div class="backdrop" data-close-modal><div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h3>${esc(title)}</h3>${button("close-modal", "Cancel")}</div>${body}</div></div>`;
function editor() {
  const d = current(),
    clip = state.useClip ? state.pendingClip : null;
  const a = d.alternatives.find((a) => a.id === state.editId);
  const guess = infer(clip?.text || "");
  const items = d.alternatives.map((a) => [a.id, a.name]);
  return dialog(
    "Option & evidence",
    `
 ${
   clip
     ? `<div class="small">${esc(clip.title)} · ${esc(clip.text)}</div>${line("Apply to", select("clip-target", [["", "New option"], ...items], a?.id))}
 ${line("Source field", select("source-key", [["", "Note only"], ...d.constraints.map((r) => [r.key, r.label])], guess.key))}`
     : ""
 }
 ${line("Name", input("opt-name", a?.name || clip?.title))}
 ${d.constraints
   .map((r, i) => {
     const raw = a?.values?.[r.key];
     const v = r.key === guess.key ? guess.value : raw === "Unknown" ? "" : raw;
     return line(
       r.label +
         " " +
         (r.unit || "") +
         (raw != null && r.key === guess.key && raw !== v
           ? " · replaces " + raw
           : ""),
       r.type === "bool"
         ? select(
             "opt-" + i,
             [
               ["", "Unknown"],
               ["true", "Yes"],
               ["false", "No"],
             ],
             v,
           )
         : input("opt-" + i, v ?? "", "number"),
     );
   })
   .join("")}
 ${line(
   "Decision",
   select(
     "verdict",
     [
       ["shortlisted", "Considering"],
       ["selected", "Selected"],
       ["rejected", "Rejected by requirements"],
       ["ruled", "Ruled out for another reason"],
     ],
     a?.manualVeto ? "ruled" : a?.originalDecision,
   ),
 )}
 ${line("Notes or reason", input("why", a?.note || clip?.text))}
 <div class="btn-row">${button("commit-option", "Save option")}${a ? button("remove-option", "Remove option", a.id) : ""}</div>`,
  );
}
function remember(d, label) {
  d.history = [
    ...(d.history || []),
    {
      label,
      at: Date.now(),
      constraints: structuredClone(d.constraints),
      alternatives: structuredClone(d.alternatives),
    },
  ].slice(-20);
}
async function saveDecision(d) {
  d.updatedAt = Date.now();
  await put("decisions", d);
  state.modal = null;
  state.tab = "compare";
  await refreshData();
}
async function consumeClip() {
  const queue = [...(state.pendingClip?.queue || [])];
  if (!queue.length) return remove("meta", "pendingClip");
  const last = queue.pop();
  await put("meta", { key: "pendingClip", value: { ...last, queue } });
}
function optionsHistory(d) {
  return `<div class="btn-row">${button("rule", "Add requirement")}${button("open-smart-clip", "Add option")}${button("clone-decision", "Fork comparison")}${button("remove-decision", "Delete comparison")}</div>
 <details class="panel pad"><summary>Decision history · ${(d.history || []).length}</summary>${(
   d.history || []
 )
   .map(
     (h, i) =>
       `<div class="list-row">${esc(h.label)} · ${esc(new Date(h.at).toLocaleString())} ${h.constraints ? button("revert", "Restore", i) : ""}</div>`,
   )
   .reverse()
   .join("")}</details>`;
}
function sourceDetails(a) {
  return (a.sources || [])
    .map((s) => {
      const conflict =
        !s.offer &&
        s.key &&
        a.sources.some((x) => x.key === s.key && x.value !== s.value);
      const changed = state.pages.some(
        (p) => p.url === s.url && p.changeDetected,
      );
      return `<div class="small"><a class="link-accent" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.text)}</a> · ${timeAgo(s.at)} ${conflict ? "· Conflicting values" : ""} ${changed ? "· Review changed source" : ""} ${button("watch-clip", "Watch passage", s.id)}</div>`;
    })
    .join("");
}
function renderDetails(w, pages) {
  const others = state.workspaces.filter((x) => !x.isPrivate && x.id !== w.id);
  return `<details class="pad panel"><summary>Saved pages · ${pages.length}</summary>
 <div class="btn-row">${button("edit-ws", "Edit notes", w.id)}<details class="tm-tools"><summary>Session tools</summary><div class="tm-menu">${button("report", "Export trail", w.id)}${button("checkpoint", "Checkpoint", w.id)}${button("fork", "Fork", w.id)}${button("snooze", "Until tonight", w.id)}${button("resume-reminder", "On resume", w.id)}${button("seal", "Move to vault", w.id)}${button("forget-ws", "Forget trail", w.id)}
 ${
   others.length
     ? `<div class="btn-row">${select(
         "merge-" + w.id,
         others.map((x) => [x.id, x.name]),
       )}${button("merge", "Merge as copy", w.id)}</div>`
     : ""
 }
 </div></details></div>
 ${pages
   .slice()
   .sort((a, b) => a.savedAt - b.savedAt)
   .map((p) => {
     const hls = state.highlights.filter((h) => h.pageId === p.id);
     return `<div class="entry tm-entry"><strong>${esc(p.title)}</strong>
 <div class="small muted">${esc(getStatusMeta(p.status).label)} · ${p.status === "link_only" ? "Reading position unavailable" : (+p.scrollPercent || 0) + "% read"}${p.intent ? " · " + esc(p.intent) : ""} ${p.videoTime ? "· Video " + Math.floor(p.videoTime) + "s" : ""}</div>
 ${p.anchorText ? `<p class="small">${esc(p.anchorText)}</p>` : ""}
 ${hls.map((h) => `<blockquote>${esc(h.text)} ${button("drop-hl", "Remove", h.id)}</blockquote>`).join("")}
 ${(p.trail || []).length ? `<details><summary>Replay path</summary>${p.trail.map((t) => `<p><a target="_blank" rel="noreferrer" href="${esc(t.url)}">${esc(t.title)}</a> · ${timeAgo(t.at)}</p>`).join("")}</details>` : ""}
 <div class="btn-row">${button("read", p.status === "link_only" ? "Open page" : "Resume", p.id)}<details class="tm-tools"><summary>More</summary><div class="tm-menu">${button("essential", p.essential ? "Unpin" : "Pin", p.id)}${button("complete", p.readState === "complete" ? "Mark unread" : "Done", p.id)}${button("dead-page", "Dead end", p.id)}${!state.settings.captureSites?.includes(new URL(p.url).origin + "/*") && !evaluateUrlPrivacy(p.url).restricted ? button("enable-saved", "Enable site", p.id) : ""}${button("watch", "Monitor", p.id)}${button("site-remind", "On visit", p.id)}${button("forget-page", "Forget", p.id)}</div></details></div>
 ${p.monitoredSnippet ? `<p class="small">Watching “${esc(p.monitoredSnippet)}” · ${esc(p.monitorTier)} · ${p.unverified ? "Last check failed" : p.changeDetected ? "Passage missing, review source" : p.lastVerifiedAt ? "Found " + timeAgo(p.lastVerifiedAt) : "Not checked yet"} <button class="btn btn-sm" data-action="recheck-page" data-page-id="${p.id}">Check now</button></p>` : ""}
 </div>`;
   })
   .join("")}</details>`;
}
const folded = new Set();
function liveTree() {
  const list = state.liveTabs.filter(
    (t) =>
      t.allowed &&
      (!state.focus ||
        (state.groupOverrides[t.tabId] || t.suggestedGroup) === state.focus),
  );
  const ids = new Set(list.map((t) => t.tabId)),
    seen = new Set(),
    children = new Map();
  for (const t of list) {
    const parent = ids.has(t.parentId) ? t.parentId : null;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(t);
  }
  function node(t, depth = 0) {
    if (seen.has(t.tabId) || depth > 80) return "";
    seen.add(t.tabId);
    const before = seen.size;
    const nested = (children.get(t.tabId) || [])
      .map((x) => node(x, depth + 1))
      .join("");
    const count = seen.size - before + 1;
    return `<div class="twig private-hide">
      <div class="station">
        ${nested ? `<button class="joint" data-fold="${t.tabId}" aria-label="Toggle branch" aria-expanded="${!folded.has(t.tabId)}">${folded.has(t.tabId) ? "+" : "−"}</button>` : '<i class="leaf"></i>'}
        <button class="jump" data-action="focus-tab" data-tab-id="${t.tabId}">${esc(t.title)}<small>${esc(t.hostname)} · ${t.canCapture ? "Site enabled" : "Link only"}</small></button>
        ${button("branch", nested ? "Save branch · " + count : "Save page", t.tabId)}
      </div>
      <div class="limb" ${folded.has(t.tabId) ? "hidden" : ""}>${nested}</div></div>`;
  }
  const roots = [...(children.get(null) || [])].sort(
    (a, b) => Number(children.has(b.tabId)) - Number(children.has(a.tabId)),
  );
  const html = [...roots, ...list].map((x) => node(x)).join("");
  return `<section class="atlas panel"><div class="maphead"><strong>Open trails</strong><span>${list.length} pages</span></div>
  <p class="subtle">${state.settings.privacyMode === "strict" ? "Strict mode keeps each tab separate." : "Click a title to switch tabs. For reading progress, go to Live Tabs → Enable site."}</p>
  ${html || "Open a public page to start a trail."}</section>`;
}
function recall() {
  const results = [];
  for (const t of state.liveTabs.filter((t) => t.allowed)) {
    const dead = state.deadEnds.find(
      (d) => d.url === t.url || d.title.toLowerCase() === t.title.toLowerCase(),
    );
    const pg = state.pages.find((p) => p.url === t.url);
    const ws = state.workspaces.find(
      (w) =>
        !w.isPrivate &&
        (w.id === pg?.workspaceId ||
          w.tags?.filter((x) => tags([t]).includes(x)).length >= 2),
    );
    if (dead || ws)
      results.push(
        `<div class="entry">${esc(t.title)}<p class="small">${dead ? "Tried before · " + esc(dead.reason) : "Related trail · " + esc(ws.name)}</p>${ws ? button("find-ws", "View trail", ws.id) : ""}</div>`,
      );
  }
  return results.length
    ? `<details class="panel pad" open><summary>Seen before · ${results.length}</summary>${results.join("")}</details>`
    : "";
}
function extraModal() {
  const d = current(),
    w = state.workspaces.find((w) => w.id === state.editId);
  if (state.modal === "replay") {
    if (!w || w.isPrivate)
      return dialog(
        "Session unavailable",
        "Open a saved public session to replay it.",
      );
    const steps = stepsFor(w, state);
    return `<div class="backdrop" data-close-modal><div class="modal private-hide" role="dialog" aria-modal="true" aria-label="Research Replay">
      <div class="modal-head"><h3>${esc(w.name)}</h3>${button("close-modal", "Done")}</div>
      ${replayMarkup(steps, state.step, esc, (step) => {
        if (step.page)
          return (
            button("read", "Resume this page", step.page) +
            button("dead-page", "Mark dead end", step.page)
          );
        if (step.decision)
          return button("replay-decision", "View comparison", step.decision);
        return (
          button("edit-ws", "Edit outcome & link comparison", w.id) +
          `<button class="btn btn-primary" data-action="restore-min" data-ws-id="${esc(w.id)}">Resume key pages</button>`
        );
      })}
      <div class="small subtle">Follows saved links by branch. Use ← and → to move between steps.</div>
    </div></div>`;
  }
  if (state.modal === "smartClip")
    return d
      ? editor()
      : dialog(
          "Create a comparison first",
          button("open-new-decision", "New comparison"),
        );
  if (state.modal === "rule")
    return dialog(
      "Requirement",
      line("Attribute", input("attr")) +
        line(
          "Test",
          select("rule-type", [
            ["max", "Maximum"],
            ["min", "Minimum"],
            ["bool", "Required"],
          ]),
        ) +
        line("Limit", input("limit", 10, "number")) +
        line("Unit", input("unit")) +
        button("rule-add", "Add"),
    );
  if (state.modal === "edit-ws")
    return dialog(
      "Smart Return",
      line("Name", input("ws-name", w.name)) +
        line("Conclusion", input("ws-outcome", w.conclusion)) +
        line(
          "Linked comparison",
          select(
            "ws-decision",
            [["", "None"], ...state.decisions.map((x) => [x.id, x.title])],
            w.decisionId,
          ),
        ) +
        line("Note for future me", input("ws-note", w.futureNote)) +
        line("Still unresolved", input("ws-next", w.unresolved)) +
        line(
          "Tags, separated by commas",
          input("ws-tags", w.tags?.join(", ")),
        ) +
        button("update-ws", "Save changes", w.id),
    );
  if (state.modal === "watch")
    return dialog(
      "Monitor a passage",
      line("Exact passage", input("watch-text", state.watch.text)) +
        line(
          "Check",
          select("tier", [
            ["visit", "On visit"],
            ["background", "Daily public HTML request and on visit"],
            ["manual", "Manual only"],
            ["off", "Stop monitoring"],
          ]),
        ) +
        '<div class="small">Daily checks contact this website without cookies. Missing text can also mean the layout changed.</div>' +
        button("set-watch", "Save preference"),
    );
  if (state.modal === "vault")
    return dialog(
      "Private workspace",
      line("Passphrase", input("secret", "", "password")) +
        '<div class="small">Moving a trail encrypts its saved pages and notes. Existing backups, browser history and separate comparisons remain outside the vault.</div>' +
        button("vault-submit", state.seal ? "Encrypt & move" : "Unlock", w.id),
    );
  if (state.modal === "remind")
    return dialog(
      "Reminder",
      line("What to remember", input("rem-title")) +
        line("Local time", input("rem-time", "", "datetime-local")) +
        button("rem-save", "Schedule"),
    );
  if (state.modal === "screen-lock")
    return dialog(
      "Screen lock",
      line("Passphrase", input("lock-key", "", "password")) +
        '<div class="small">Hides the interface after inactivity. Use encrypted workspaces for confidential material. Losing the passphrase can lock you out. Keep a backup.</div>' +
        button(
          "app-config",
          state.settings.lockProof
            ? "Verify and disable"
            : "Enable screen lock",
        ),
    );
  if (state.modal === "backup")
    return dialog(
      "Encrypted backup",
      '<p class="small">Stored on this device. Keep the file and passphrase separately. Import the file through Settings → Import JSON. Site permissions and price checks do not transfer.</p>' +
        line(
          "Passphrase · 12 or more characters",
          input("backup-pass", "", "password"),
        ) +
        (state.importing
          ? ""
          : line(
              "Confirm passphrase",
              input("backup-confirm", "", "password"),
            )) +
        button(
          "backup-go",
          state.importing ? "Decrypt and import" : "Download encrypted copy",
        ),
    );
}
async function requestSite(url) {
  const site = new URL(url).origin + "/*";
  if (
    !evaluateUrlPrivacy(url, state.settings).allowed ||
    state.settings.privacyMode === "strict" ||
    state.settings.paused
  )
    throw Error("Switch to Balanced and resume tracking first.");
  if (!(await chrome.permissions.request({ origins: [site] })))
    throw Error("Access declined. Link only.");
  const s = await getSettings();
  await saveSettings({
    captureSites: [...new Set([...(s.captureSites || []), site])],
  });
}
/* ---------------- 4 UI STATES HELPERS ---------------- */

function renderSkeletonState() {
  return `
    ${state.focus ? button("show-all", "Exit focus") : ""}${recall()}
 <div class="small muted">Inactive over 4 hours · ${state.liveTabs.filter((t) => t.allowed && !t.active && t.lastAccessed && Date.now() - t.lastAccessed > 14400000).length} · Enable a site for reading position, Smart Clip and verified closing.</div>
 <div class="kpi-grid">
      <div class="skeleton-card"><div class="skel w-40"></div><div class="skel tall w-65"></div></div>
      <div class="skeleton-card"><div class="skel w-40"></div><div class="skel tall w-65"></div></div>
      <div class="skeleton-card"><div class="skel w-40"></div><div class="skel tall w-65"></div></div>
    </div>
    <div class="skeleton-card">
      <div class="skel w-40"></div>
      <div class="skel w-90"></div>
      <div class="skel w-65"></div>
      <div class="skel w-90"></div>
    </div>
  `;
}

function renderErrorState() {
  return `
    <div class="state-empty">
      ${graphics.errorState()}
      <h3>${escapeHtml(state.error.title)}</h3>
      <p>${escapeHtml(state.error.desc)}</p>
      <button class="btn btn-primary" data-action="refresh">Try Again</button>
    </div>
  `;
}

/* ---------------- SHELLS ---------------- */

function renderWorkspaceSidebar() {
  const s = state.settings;
  const pubWs = state.workspaces.filter((w) => !w.isPrivate).slice(0, 6);

  return `
    <aside class="sidebar">
      <div class="sidebar-brand">
        <div class="brand">
          <span class="brand-dot">${icons.logo(14)}</span>
          <span>Trailmark</span>
        </div>
        <button class="btn" data-action="show-guide" title="Guided tour">Tour</button>
        <button class="icon-btn" data-action="toggle-theme" title="Switch Light / Dark mode">
          ${s.theme === "dark" ? icons.sun(15) : icons.moon(15)}
        </button>
      </div>

      <div class="search-box">
        <span class="search-icon">${icons.search(14)}</span>
        <input id="universal-search" class="search-input" type="search" placeholder="Search everything…" value="${escapeHtml(state.query)}" />
      </div>

      <nav class="side-nav">
        <button class="side-nav-item ${state.tab === "now" ? "active" : ""}" data-tab="now">
          <span class="side-nav-left">${icons.layers(15)} Now</span>
          <span class="nav-count">${state.liveTabs.length}</span>
        </button>
        <button class="side-nav-item ${state.tab === "saved" ? "active" : ""}" data-tab="saved">
          <span class="side-nav-left">${icons.bookmark(15)} Saved</span>
          <span class="nav-count">${state.workspaces.length}</span>
        </button>
        <button class="side-nav-item ${state.tab === "compare" ? "active" : ""}" data-tab="compare">
          <span class="side-nav-left">${icons.scale(15)} Compare</span>
          <span class="nav-count">${state.decisions.length}</span>
        </button>
      </nav>

      ${
        pubWs.length > 0
          ? `
        <div class="sidebar-section private-hide">
          <div class="sidebar-label">SAVED SESSIONS</div>
          ${pubWs
            .map(
              (w) => `
            <button class="side-ws-btn" data-action="find-ws" data-id="${w.id}">
              <span class="ws-dot"></span>
              <span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(w.name)}</span>
            </button>
          `,
            )
            .join("")}
        </div>
      `
          : ""
      }

      <div class="sidebar-footer">
        <div class="privacy-pill">
          <span class="status-dot ${s.paused ? "amber" : "green"}" style="margin-top:0;"></span>
          <span>${s.paused ? "Tracking paused" : "Local-first · Protected"}</span>
        </div>
        <div class="btn-row" style="justify-content:space-between;padding:2px 2px 0;">
          <button class="icon-btn ${s.paused ? "danger-active" : ""}" data-action="toggle-pause" title="${s.paused ? "Resume" : "Pause tracking"}">
            ${s.paused ? icons.play(15) : icons.pause(15)}
          </button>
          <button class="icon-btn ${s.presentationMode ? "active" : ""}" data-action="toggle-pres" title="Presentation Mode">
            ${icons.eyeOff(15)}
          </button>
          <button class="icon-btn" data-action="open-privacy" title="Privacy Centre">
            ${icons.shield(15)}
          </button>
          <button class="icon-btn" data-action="open-settings" title="Settings & Backups">
            ${icons.settings(15)}
          </button>
        </div>
      </div>
    </aside>
  `;
}

function renderWorkspaceHero() {
  const info = {
    now: {
      title: "Your workspace",
      sub: "Follow the links between your tabs.",
    },
    saved: {
      title: "Saved sessions",
      sub: "Pick up where you stopped—without reopening everything.",
    },
    compare: {
      title: "Compare",
      sub: "Track reasoning and reconsider options when criteria change.",
    },
  }[state.tab];

  let actions = "";
  if (state.tab === "now") {
    actions = `
      <div class="segmented">
        <button class="seg-btn ${state.nowView === "tabs" ? "active" : ""}" data-now-view="tabs">Live Tabs</button>
        <button class="seg-btn ${state.nowView === "tree" ? "active" : ""}" data-now-view="tree">Tree</button>
      </div>
      <button class="btn btn-quiet btn-sm" data-action="refresh">${icons.refresh(13)} Refresh</button>
      <button class="btn btn-primary btn-sm" data-action="open-save-sheet">${icons.save(13)} Save &amp; Close</button>
    `;
  } else if (state.tab === "saved") {
    actions = `
      <button class="btn btn-quiet btn-sm" data-action="open-new-private">${icons.lock(12)} New Private</button>
      ${button("backup", "Encrypted backup")}
      <button class="btn btn-sm" data-action="load-demo">${icons.plus(13)} Try sample</button>
    `;
  } else {
    actions = `
      <button class="btn btn-quiet btn-sm" data-action="open-dead-end">Dead End</button>
      <button class="btn btn-quiet btn-sm" data-action="open-smart-clip">${icons.plus(13)} Smart Clip</button>
      <button class="btn btn-primary btn-sm" data-action="open-new-decision">${icons.plus(13)} New Comparison</button>
    `;
  }

  return `
    <header class="ws-hero">
      ${graphics.heroTrail()}
      <div class="ws-hero-text">
        <h1 class="page-title">${info.title}</h1>
        <p class="page-sub">${info.sub}</p>
      </div>
      <div class="ws-hero-actions">${actions}</div>
    </header>
  `;
}

function renderSidepanelHeader() {
  const s = state.settings;
  return `
    <header class="sp-header">
      <div class="sp-top">
        <div class="brand">
          <span class="brand-dot">${icons.logo(13)}</span>
          <span>Trailmark</span>
        </div>
        <div class="icon-actions">
          <button class="icon-btn ${s.paused ? "danger-active" : ""}" data-action="toggle-pause" title="Pause">${s.paused ? icons.play(14) : icons.pause(14)}</button>
          <button class="icon-btn ${s.presentationMode ? "active" : ""}" data-action="toggle-pres" title="Presentation Mode">${icons.eyeOff(14)}</button>
          <button class="icon-btn" data-action="open-privacy" title="Privacy Centre">${icons.shield(14)}</button>
          <button class="icon-btn" data-action="toggle-theme" title="Theme">${s.theme === "dark" ? icons.sun(14) : icons.moon(14)}</button>
          <button class="icon-btn" data-action="open-full" title="Open Full Workspace">${icons.expand(14)}</button>
          <button class="icon-btn" data-action="open-settings" title="Settings">${icons.settings(14)}</button>
        </div>
      </div>
      <div class="search-box">
        <span class="search-icon">${icons.search(14)}</span>
        <input id="universal-search" class="search-input" type="search" placeholder="Search tabs, saved, decisions…" value="${escapeHtml(state.query)}" />
      </div>
      <nav class="sp-tabs"><button class="sp-tab" data-action="show-guide">Tour</button>
        <button class="sp-tab ${state.tab === "now" ? "active" : ""}" data-tab="now">Now <span class="nav-count">${state.liveTabs.length}</span></button>
        <button class="sp-tab ${state.tab === "saved" ? "active" : ""}" data-tab="saved">Saved <span class="nav-count">${state.workspaces.length}</span></button>
        <button class="sp-tab ${state.tab === "compare" ? "active" : ""}" data-tab="compare">Compare <span class="nav-count">${state.decisions.length}</span></button>
      </nav>
    </header>
  `;
}

/* ---------------- VIEWS ---------------- */

function renderSearchResults() {
  const q = state.query.trim().toLowerCase();
  if (!q) return "";

  const tabs = state.liveTabs.filter(
    (t) =>
      t.allowed &&
      `${t.title} ${t.hostname} ${t.suggestedGroup}`.toLowerCase().includes(q),
  );
  const wss = state.workspaces.filter(
    (w) =>
      !w.isPrivate &&
      `${w.name} ${w.description || ""} ${w.futureNote || ""} ${w.unresolved || ""} ${w.tags?.join(" ") || ""} ${w.whereStopped || ""}`
        .toLowerCase()
        .includes(q),
  );
  const pgs = state.pages.filter((p) => {
    const ws = state.workspaces.find((w) => w.id === p.workspaceId);
    return (
      ws &&
      !ws.isPrivate &&
      `${p.title} ${p.url} ${p.intent || ""} ${p.anchorText || ""}`
        .toLowerCase()
        .includes(q)
    );
  });
  const hls = state.highlights.filter((h) =>
    (h.text || "").toLowerCase().includes(q),
  );
  const des = state.deadEnds.filter((d) =>
    `${d.title} ${d.reason}`.toLowerCase().includes(q),
  );
  const comparisons = state.decisions.filter((d) =>
    JSON.stringify([d.title, d.summary, d.alternatives])
      .toLowerCase()
      .includes(q),
  );
  const total =
    comparisons.length +
    tabs.length +
    wss.length +
    pgs.length +
    hls.length +
    des.length;

  return `
    <div class="panel private-hide">
      <div class="panel-header">
        <div class="panel-title">Search results <span class="nav-count">${total}</span></div>
        <button class="btn btn-sm btn-quiet" data-action="clear-search">Clear</button>
      </div>
      ${total === 0 ? `<div class="list-row"><span class="muted small">No matches for "${escapeHtml(state.query)}". Protected and encrypted workspaces are excluded.</span></div>` : ""}
      ${comparisons.map((d) => button("find-decision", d.title, d.id)).join("")}
 ${des
   .map(
     (d) => `
        <div class="list-row">
          <div class="list-row-left">
            <span class="status-dot red" style="margin-top:0;"></span>
            <div style="min-width:0;"><div class="row-title">Dead end: ${escapeHtml(d.title)}</div><div class="row-sub">${escapeHtml(d.reason)}</div></div>
          </div>
          <span class="badge red">Failed before</span>
        </div>
      `,
   )
   .join("")}
      ${wss
        .map(
          (w) => `
        <div class="list-row">
          <div class="list-row-left"><span class="ws-dot"></span><div style="min-width:0;"><div class="row-title">${escapeHtml(w.name)}</div><div class="row-sub">${Number(w.pageCount) || 0} pages</div></div></div>
          <button class="btn btn-sm btn-quiet" data-action="find-ws" data-id="${w.id}">Open</button>
        </div>
      `,
        )
        .join("")}
      ${pgs
        .map(
          (p) => `
        <div class="list-row">
          <div class="list-row-left">
            <span class="favicon-box">${escapeHtml(hostInitial(p.hostname, p.title))}</span>
            <div style="min-width:0;"><a class="row-title link-accent" href="${escapeHtml(p.url)}" target="_blank" rel="noopener">${escapeHtml(p.title)}</a><div class="row-sub">${escapeHtml(p.hostname)}${p.intent ? ` · ${escapeHtml(p.intent)}` : ""}</div></div>
          </div>
          <span class="badge">Saved</span>
        </div>
      `,
        )
        .join("")}
      ${hls.map((h) => `<div class="list-row"><span class="small">"${escapeHtml(h.text)}"</span></div>`).join("")}
      ${tabs
        .map(
          (t) => `
        <div class="list-row">
          <div class="list-row-left"><span class="favicon-box">${escapeHtml(hostInitial(t.hostname, t.title))}</span><div style="min-width:0;"><div class="row-title">${escapeHtml(t.title)}</div><div class="row-sub">${escapeHtml(t.hostname)}</div></div></div>
          <button class="btn btn-sm" data-action="focus-tab" data-tab-id="${t.tabId}">Open</button>
        </div>
      `,
        )
        .join("")}
    </div>
  `;
}

function renderNowTab() {
  const s = state.settings;
  const dupCount = state.liveTabs.filter((t) => t.isDuplicate).length;
  const protCount = state.liveTabs.filter((t) => !t.allowed).length;

  const grouped = new Map();
  for (const t of state.liveTabs) {
    const g = t.allowed
      ? state.groupOverrides[t.tabId] || t.suggestedGroup
      : "Protected";
    if (state.focus && g !== state.focus) continue;
    if (!grouped.has(g)) grouped.set(g, []);
    grouped.get(g).push(t);
  }

  return `
    ${
      s.paused
        ? `
      <div class="callout warn">
        <div class="callout-left">
          <span class="status-dot amber"></span>
          <div><div class="callout-title">Tracking is paused</div><div class="callout-desc">Navigation and lineage capture stay stopped until you resume.</div></div>
        </div>
        <button class="btn btn-sm" data-action="toggle-pause">Resume</button>
      </div>
    `
        : ""
    }

    ${
      !isWorkspaceMode
        ? `
      <div class="flex-between">
        <div class="segmented">
          <button class="seg-btn ${state.nowView === "tabs" ? "active" : ""}" data-now-view="tabs">Tabs</button>
          <button class="seg-btn ${state.nowView === "tree" ? "active" : ""}" data-now-view="tree">Tree</button>
        </div>
        <button class="btn btn-sm btn-primary" data-action="open-save-sheet">${icons.save(13)} Save &amp; Close</button>
      </div>
    `
        : ""
    }

    ${state.focus ? button("show-all", "Exit focus") : ""}${recall()}
 <div class="small muted">Inactive over 4 hours · ${state.liveTabs.filter((t) => t.allowed && !t.active && t.lastAccessed && Date.now() - t.lastAccessed > 14400000).length} · Enable a site for reading position, Smart Clip and verified closing.</div>
 <div class="kpi-grid">
      <div class="kpi-card"><span class="kpi-label">Open tabs</span><span class="kpi-val">${state.liveTabs.length}</span></div>
      <div class="kpi-card"><span class="kpi-label">Duplicates</span><span class="kpi-val">${dupCount}</span></div>
      <div class="kpi-card"><span class="kpi-label">Protected</span><span class="kpi-val">${protCount}</span></div>
    </div>

    ${
      state.nowView === "tabs"
        ? `
      ${
        grouped.size === 0
          ? `
        <div class="state-empty">
          ${graphics.emptyTabs()}
          <h3>Your tab space is calm</h3>
          <p>Open a few websites to group them automatically, or load demo workspaces to preview Trailmark right away.</p>
          <button class="btn btn-primary" data-action="load-demo">Try sample data</button>
        </div>
      `
          : `
        <div class="stack">
          ${[...grouped.entries()]
            .map(([gName, tabs]) => {
              const isLocked = state.lockedGroups.has(gName);
              const isProt = gName === "Protected";
              return `
              <div class="panel" data-drop-group="${escapeHtml(gName)}">
                <div class="panel-header">
                  <div class="panel-title">
                    <span class="status-dot ${isProt ? "red" : "green"}" style="margin-top:0;"></span>
                    <span>${escapeHtml(gName)}</span>
                    <span class="nav-count">${tabs.length}</span>
                    ${isLocked ? `<span class="badge green">${icons.lock(11)} Locked</span>` : ""}
                  </div>
                  ${
                    !isProt
                      ? `
                    <button class="btn btn-sm btn-quiet" data-action="toggle-lock-group" data-group="${escapeHtml(gName)}">
                      ${isLocked ? "Unlock" : "Lock"}
                    </button>
                  `
                      : `<span class="badge">Excluded safely</span>`
                  }
                </div>
                ${!isProt ? `<div class="btn-row pad">${button("save-group", "Save group", gName)}${button("focus-group", "Focus", gName)}${button("rename-group", "Rename", gName)}</div>` : ""}
 ${tabs
   .map((t) => {
     const meta = getStatusMeta(t.status);
     return `
                    <div class="list-row" draggable="${t.allowed ? "true" : "false"}" data-tab-id="${t.tabId}">
                      <div class="list-row-left">
                        <span class="favicon-box">${isProt ? icons.shield(13) : escapeHtml(hostInitial(t.hostname, t.title))}</span>
                        <div style="min-width:0;flex:1;">
                          <div class="row-title ${t.allowed ? "" : "private-hide"}">${escapeHtml(t.title)}</div>
                          <div class="row-sub">
                            ${t.allowed ? escapeHtml(t.hostname) : escapeHtml(t.reason)}
                            ${t.intent ? ` · ${escapeHtml(t.intent)}` : ""}
                          </div>
                        </div>
                      </div>
                      <div class="btn-row" style="flex-shrink:0;">
                        ${t.allowed && !t.active && t.lastAccessed && Date.now() - t.lastAccessed > 14400000 ? '<span class="badge">Inactive</span>' : ""}
 ${t.allowed && !t.canCapture && !evaluateUrlPrivacy(t.url).restricted ? button("enable-site", "Enable site", t.tabId) : ""}
 ${t.allowed ? button("move-tab", "Move", t.tabId) : ""}${t.isDuplicate ? `<span class="badge amber">Duplicate</span>` : ""}
                        <span class="badge ${t.status === "captured" ? "green" : t.status === "partial" ? "amber" : t.status === "protected" ? "red" : ""}">${t.canCapture ? "Site enabled" : meta.label}</span>
                        ${t.allowed ? `<button class="icon-btn" title="Switch to tab" data-action="focus-tab" data-tab-id="${t.tabId}">${icons.play(13)}</button>` : ""}
                      </div>
                    </div>
                  `;
   })
   .join("")}
              </div>
            `;
            })
            .join("")}
        </div>
        <div class="subtle small">Drag eligible tabs between groups to fix automatic grouping. Protected pages stay excluded.</div>
      `
      }
    `
        : renderResearchTree()
    }
  `;
}

function renderResearchTree() {
  const roots = state.pages.filter((p) => {
    const ws = state.workspaces.find((w) => w.id === p.workspaceId);
    return ws && !ws.isPrivate && !state.edges.some((e) => e.toPageId === p.id);
  });

  if (!roots.length) return liveTree();
  const visited = new Set();
  const branch = (page, depth = 0) => {
    if (depth > 75 || visited.has(page.id)) return "";
    visited.add(page.id);
    if (depth > 75) return "";
    const children = state.edges
      .filter((e) => e.fromPageId === page.id)
      .map((e) => ({
        edge: e,
        node: state.pages.find((p) => p.id === e.toPageId),
      }))
      .filter((x) => x.node && x.node.workspaceId === page.workspaceId);
    return `
      <div class="${depth > 0 ? "tree-node" : "tree-card"} private-hide">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="status-dot ${dotClass(page.status)}" style="margin-top:0;"></span>
          <a class="row-title link-accent" href="${escapeHtml(page.url)}" target="_blank" rel="noopener">${escapeHtml(page.title)}</a>
        </div>
        <div class="row-sub" style="margin-left:16px;">
          ${escapeHtml(page.hostname)}${page.intent ? ` · ${escapeHtml(page.intent)}` : ""}${page.anchorHeading ? ` · § ${escapeHtml(page.anchorHeading)}` : ""}
        </div>
        ${children
          .map(
            ({ edge, node }) => `
          <div class="subtle small" style="margin:6px 0 0 16px;">↳ ${escapeHtml(edge.via || "Linked")}</div>
          ${branch(node, depth + 1)}
        `,
          )
          .join("")}
      </div>
    `;
  };

  return `<div class="stack">${liveTree()}${state.workspaces
    .filter((w) => !w.isPrivate)
    .map((w) => {
      const trees = roots.filter((r) => r.workspaceId === w.id);
      return trees.length
        ? `<details class="panel pad private-hide"><summary>Saved · ${esc(w.name)}</summary><button class="btn btn-primary" data-action="restore-min" data-ws-id="${esc(w.id)}">Resume key pages</button>${trees.map((r) => branch(r)).join("")}</details>`
        : "";
    })
    .join("")}</div>`;
}

function renderSavedTab() {
  const cross = getCrossProjectMatches();
  const changed = state.pages.filter((p) => p.changeDetected);

  return `
    ${
      changed.length > 0
        ? `
      <div class="callout warn private-hide">
        <div class="callout-left">
          <span class="status-dot amber"></span>
          <div>
            <div class="callout-title">Review evidence · ${escapeHtml(changed[0].title)}</div>
            <div class="callout-desc">${escapeHtml(changed[0].monitoredSnippet || "Saved section updated")}</div>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-sm btn-quiet" data-action="recheck-page" data-page-id="${changed[0].id}">${icons.refresh(12)} Recheck</button>
          <button class="btn btn-sm" data-action="ack-change" data-page-id="${changed[0].id}">Mark reviewed</button>
        </div>
      </div>
    `
        : ""
    }

    ${
      cross.length > 0
        ? `
      <div class="callout success private-hide">
        <div class="callout-left">
          <span class="status-dot green"></span>
          <div>
            <div class="callout-title">Cross-project discovery</div>
            <div class="callout-desc"><strong>${escapeHtml(cross[0].a.name)}</strong> and <strong>${escapeHtml(cross[0].b.name)}</strong> share research tags: ${escapeHtml(cross[0].shared.join(", "))}.</div>
          </div>
        </div>
      </div>
    `
        : ""
    }

    ${
      state.workspaces.length === 0
        ? `
      <div class="state-empty">
        ${graphics.emptySaved()}
        <h3>No saved workspaces yet</h3>
        <p>Your saved research stays on your device. Save open tabs safely or load sample workspaces to explore Smart Return.</p>
        <button class="btn btn-primary" data-action="load-demo">Try sample sessions</button>
      </div>
    `
        : `
      <div class="ws-grid">
        ${state.workspaces
          .map((ws) => {
            if (ws.isPrivate) {
              const unlocked = state.unlockedPrivate[ws.id];
              return `
              <div class="ws-card">
                <div class="ws-card-top">
                  <div class="ws-card-head">
                    <div>
                      <div class="ws-card-title">${icons.lock(14)} ${escapeHtml(ws.name)}</div>
                      <div class="ws-card-stats">AES-GCM-256 encrypted vault</div>
                    </div>
                    <button class="icon-btn" data-action="delete-ws" data-ws-id="${ws.id}" title="Move to recycle bin">${icons.trash(14)}</button>
                  </div>
                <div class="ws-detail-list">
                    <div class="ws-detail-item">${unlocked ? esc([unlocked.name, unlocked.notes, unlocked.workspace?.name, unlocked.workspace?.futureNote, unlocked.workspace?.unresolved, ...(unlocked.pages || []).map((p) => p.title + " · " + p.url), ...(unlocked.highlights || []).map((h) => h.text)].filter(Boolean).join(" • ")) : "Excluded from search and reports. Backups contain ciphertext."}</div>
                  </div>
                </div>
                <div class="ws-card-foot">
                  ${unlocked?.pages?.length ? button("open-vault-pages", "Open links outside vault", ws.id) : ""}
${
  unlocked
    ? `<button class="btn btn-sm btn-quiet" data-action="lock-private" data-ws-id="${ws.id}">Lock now</button>`
    : `<button class="btn btn-sm" data-action="unlock-private" data-ws-id="${ws.id}">Unlock vault</button>`
}
                </div>
              </div>
            `;
            }

            const wsPages = state.pages.filter((p) => p.workspaceId === ws.id);
            const hlCount = state.highlights.filter(
              (h) => h.workspaceId === ws.id,
            ).length;
            const unreadCount = wsPages.filter(
              (p) => p.readState === "unexplored",
            ).length;
            const keyCount = minimum(wsPages).length;

            return `
            <div id="w-${ws.id}" class="ws-card private-hide">
              <div class="ws-card-top">
                <div class="ws-card-head">
                  <div style="min-width:0;">
                    <div class="ws-card-title">
                      <span class="ws-dot"></span>
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(ws.name)}</span>
                    </div>
                    <div class="ws-card-stats">${wsPages.length} pages · ${hlCount} highlights · ${unreadCount} unread · ${timeAgo(ws.updatedAt)}</div>
                  </div>
                  <button class="icon-btn" data-action="delete-ws" data-ws-id="${ws.id}" title="Move to recycle bin">${icons.trash(14)}</button>
                </div>

              <div class="ws-card-foot">
                <button class="btn btn-sm btn-primary" data-action="restore-min" data-ws-id="${ws.id}">Resume · ${keyCount} key page${keyCount === 1 ? "" : "s"}</button>
                ${button("replay", "Research Replay", ws.id)}
                <button class="btn btn-sm btn-quiet" data-action="restore-all" data-ws-id="${ws.id}">Restore all</button>
              </div>
                <div class="ws-detail-list">

${ws.futureNote ? `<div class="ws-detail-item"><div class="eyebrow">Note for future me</div>${escapeHtml(ws.futureNote)}</div>` : ""}
                  ${ws.whereStopped ? `<div class="ws-detail-item"><div class="eyebrow">Where you stopped</div>${escapeHtml(ws.whereStopped)}</div>` : ""}
                  ${ws.unresolved ? `<div class="ws-detail-item"><div class="eyebrow">Still unresolved</div>${escapeHtml(ws.unresolved)}</div>` : ""}
 ${renderDetails(ws, wsPages)}
                </div>
              </div>

            </div>
          `;
          })
          .join("")}
      </div>
    `
    }

    ${
      state.reminders.length > 0 || state.workspaces.length > 0
        ? `
      <div class="panel private-hide">
        <div class="panel-header">
          <div class="panel-title">Contextual Reminders <span class="nav-count">${state.reminders.filter((r) => !r.done).length}</span></div>
          <button class="btn btn-sm btn-quiet" data-action="add-reminder">${icons.plus(12)} Add</button>
        </div>
        ${
          state.reminders.length === 0
            ? `<div class="list-row"><span class="muted small">No reminders yet. Add a time or workspace reminder.</span></div>`
            : state.reminders
                .map(
                  (r) => `
          <div class="list-row">
            <div class="list-row-left">
              <span class="status-dot ${r.done ? "gray" : "green"}" style="margin-top:0;"></span>
              <div style="min-width:0;">
                <div class="row-title" style="${r.done ? "text-decoration:line-through;opacity:0.6;" : ""}">${escapeHtml(r.title)}</div>
                <div class="row-sub">${!r.done && r.dueAt && r.dueAt <= Date.now() ? "Due · " : ""}${escapeHtml(r.trigger || "Reminder")}</div>
              </div>
            </div>
            <div class="btn-row">
              <button class="btn btn-sm btn-quiet" data-action="toggle-reminder" data-id="${r.id}">${r.done ? "Undo" : "Done"}</button>
              <button class="icon-btn" data-action="delete-reminder" data-id="${r.id}" title="Delete">${icons.trash(13)}</button>
            </div>
          </div>
        `,
                )
                .join("")
        }
      </div>
    `
        : ""
    }

    ${
      state.snapshots.length > 0
        ? `
      <div class="panel private-hide">
        <div class="panel-header">
          <div class="panel-title">Time Capsule Checkpoints <span class="nav-count">${state.snapshots.length}</span></div>
        </div>
        ${state.snapshots
          .map(
            (sn) => `
          <div class="list-row">
            <div class="list-row-left">
              <span class="favicon-box">${icons.refresh(13)}</span>
              <div style="min-width:0;">
                <div class="row-title">${escapeHtml(sn.label)}</div>
                <div class="row-sub">${(sn.pageIds || []).length} pages preserved · ${timeAgo(sn.createdAt)}</div>
              </div>
            </div>
            <button class="btn btn-sm btn-quiet" data-action="reopen-snapshot" data-id="${sn.id}">Reopen</button>${button("del-snapshot", "Remove", sn.id)}
          </div>
        `,
          )
          .join("")}
      </div>
    `
        : ""
    }

    ${
      state.recycleBin.length > 0
        ? `
      <div class="panel">
        <div class="panel-header"><div class="panel-title">Recycle Bin <span class="nav-count">${state.recycleBin.length}</span></div></div>
        ${state.recycleBin
          .map(
            (r) => `
          <div class="list-row">
            <span class="small">${escapeHtml(r.title)} · deleted ${timeAgo(r.deletedAt)}</span>
            <button class="btn btn-sm btn-quiet" data-action="restore-trash" data-trash-id="${r.id}">${icons.undo(12)} Restore</button>${button("purge-trash", "Delete forever", r.id)}
          </div>
        `,
          )
          .join("")}
      </div>
    `
        : ""
    }
  `;
}

function renderCompareTab() {
  const dec =
    state.decisions.find((d) => d.id === state.selectedDecisionId) ||
    state.decisions[0];

  return `
    ${state.listings?.length ? `<section class="panel pad private-hide"><div class="panel-title">Prices on your visits</div><p class="small">Last two successful checks per listing. Open a listing to check again.</p>${state.listings.map(({ key, value: x }) => `<details class="entry"><summary>${esc(x.url)}</summary>${comparison(x)}<a href="${esc(x.url)}" target="_blank" rel="noreferrer" class="btn btn-sm">Visit listing</a> ${button("forget-price", "Forget price", key)}</details>`).join("")}</section>` : ""}
    ${!isWorkspaceMode ? button("open-dead-end", "Log dead end") : ""}
    ${
      state.pendingClip
        ? `
      <div class="callout success private-hide">
        <div class="callout-left">
          <span class="status-dot green"></span>
          <div>
            <div class="callout-title">Smart Clip (${(state.pendingClip.queue?.length || 0) + 1}) from ${escapeHtml(state.pendingClip.title)}</div>
            <div class="callout-desc">"${escapeHtml(state.pendingClip.text.slice(0, 140))}"</div>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-sm btn-primary" data-action="accept-pending-clip">Review</button>
${dec?.constraints.some((r) => r.key === infer(state.pendingClip.text).key) ? button("quick-clip", "Use " + infer(state.pendingClip.text).key) : ""}
          <button class="btn btn-sm btn-quiet" data-action="dismiss-pending-clip">Dismiss</button>
        </div>
      </div>
    `
        : ""
    }
    ${
      !dec
        ? `
      <div class="state-empty">
        ${graphics.emptyCompare()}
        <h3>Compare anything, not just shopping</h3>
        <p>Evaluate software libraries, laptops, colleges, travel plans, or custom options—and reconsider rejected choices automatically.</p>
        <div class="btn-row" style="justify-content:center;">
          <button class="btn btn-primary" data-action="load-demo">Try sample comparisons</button>
          <button class="btn btn-quiet" data-action="open-new-decision">Create Manually</button>
        </div>
      </div>
    `
        : (() => {
            const evaluated = dec.alternatives.map((alt) => ({
              alt,
              eval: evaluateAlternative(alt, dec.constraints || []),
            }));
            const reconsidered = evaluated.filter((x) => x.eval.reconsidered);

            return `
        <div class="flex-between" style="flex-wrap:wrap;gap:12px;">
          <div class="btn-row">
            <select id="decision-picker" class="select" style="width:auto;min-width:240px;font-weight:500;">
              ${state.decisions.map((d) => `<option value="${d.id}" ${d.id === dec.id ? "selected" : ""}>${escapeHtml(d.title)} — ${escapeHtml(d.category)}</option>`).join("")}
            </select>
            <span class="badge green">${escapeHtml(dec.category)}</span>
          </div>
          ${
            !isWorkspaceMode
              ? `
            <div class="btn-row">
              <button class="btn btn-sm btn-quiet" data-action="open-smart-clip">${icons.plus(12)} Clip</button>
              <button class="btn btn-sm btn-primary" data-action="open-new-decision">New</button>
            </div>
          `
              : ""
          }
        </div>

        ${
          reconsidered.length > 0
            ? `
          <div class="callout success private-hide">
            <div class="callout-left">
              <span class="status-dot green"></span>
              <div>
                <div class="callout-title">Reconsider ${reconsidered.length} previously rejected option${reconsidered.length === 1 ? "" : "s"}</div>
                <div class="callout-desc"><strong>${reconsidered.map((x) => escapeHtml(x.alt.name)).join(", ")}</strong> now meet${reconsidered.length === 1 ? "s" : ""} your revised constraints.</div>
              </div>
            </div>
          </div>
        `
            : ""
        }

        ${
          (dec.conflicts || []).length > 0
            ? `
          <div class="callout warn private-hide">
            <div class="callout-left">
              <span class="status-dot amber"></span>
              <div>
                <div class="callout-title">Conflicting evidence · ${escapeHtml(dec.conflicts[0].field)}</div>
                <div class="callout-desc">${escapeHtml(dec.conflicts[0].sourceA)} vs. ${escapeHtml(dec.conflicts[0].sourceB)}</div>
              </div>
            </div>
          </div>
        `
            : ""
        }

        ${optionsHistory(dec)}<div class="cmp-layout private-hide">
          <div class="cmp-sidebar">
            <div>
              <div class="eyebrow">Constraints</div>
              <div class="small muted" style="margin-top:2px;">Move a slider to recalculate options live.</div>
            </div>
            ${(dec.constraints || [])
              .map((c, idx) => {
                if (c.type === "bool") {
                  return `
                  <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
                    <input type="checkbox" data-constraint-idx="${idx}" data-ctype="bool" ${c.value ? "checked" : ""} />
                    <span>${escapeHtml(c.label)}</span>${button("remove-rule", "Remove", idx)}
                  </label>
                `;
                }
                const fmt =
                  c.unit === "₹"
                    ? `₹${Number(c.value).toLocaleString("en-IN")}`
                    : `${c.value} ${c.unit || ""}`.trim();
                return `
                <div>
                  <div class="range-row"><span>${escapeHtml(c.label)}</span>${button("remove-rule", "Remove", idx)}<strong>${escapeHtml(fmt)}</strong></div>
                  <input type="range" min="${+c.min}" max="${+c.max}" step="${+c.step}" value="${+c.value}" aria-label="${esc(c.label)}" data-constraint-idx="${idx}" data-ctype="num" />
                </div>
              `;
              })
              .join("")}
          </div>

          <div class="panel">
            <div class="panel-header">
              <div class="panel-title">${escapeHtml(dec.title)}</div>

              <span class="small subtle">${dec.alternatives.length} options</span>
            </div>
            <div class="table-wrap">
              <table class="cmp-table">
                <thead>
                  <tr><th>Option</th><th>Attributes</th><th>Status</th><th>Reasoning</th></tr>
                </thead>
                <tbody>
                  ${evaluated
                    .map(({ alt, eval: ev }) => {
                      const attrs = Object.entries(alt.values || {})
                        .map(([k, v]) => {
                          const gap = v === "Unknown" || v === "" || v === null;
                          const disp = gap
                            ? `<span class="badge amber">Unknown</span>`
                            : k === "price"
                              ? `₹${Number(v).toLocaleString("en-IN")}`
                              : typeof v === "boolean"
                                ? v
                                  ? "Yes"
                                  : "No"
                                : escapeHtml(v);
                          return `<div><span class="subtle">${esc(dec.constraints.find((r) => r.key === k)?.label || k)}:</span> ${disp}</div>`;
                        })
                        .join("");
                      const badge = alt.manualVeto
                        ? '<span class="badge">Ruled out</span>'
                        : !ev.meetsAll && !ev.blocked
                          ? '<span class="badge amber">Incomplete</span>'
                          : ev.reconsidered
                            ? `<span class="badge green">Reconsider</span>`
                            : ev.meetsAll
                              ? `<span class="badge">Eligible</span>`
                              : `<span class="badge red">Blocked</span>`;
                      return `
                      <tr class="${ev.reconsidered ? "reconsider-row" : ""}">
                        <td><strong>${escapeHtml(alt.name)}</strong><div class="small">${esc(alt.originalDecision)}</div>${button("edit-option", "Edit", alt.id)}${sourceDetails(alt)}</td>
                        <td class="small">${attrs}</td>
                        <td>${badge}</td>
                        <td class="small muted">${ev.meetsAll ? escapeHtml(alt.note || "Meets all constraints.") : escapeHtml(ev.failed.join("; "))}</td>
                      </tr>
                    `;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
          })()
    }

    ${
      state.deadEnds.length > 0
        ? `
      <div class="panel private-hide">
        <div class="panel-header"><div class="panel-title">Dead-End Memory <span class="nav-count">${state.deadEnds.length}</span></div></div>
        ${state.deadEnds
          .map(
            (de) => `
          <div class="list-row">
            <div class="list-row-left">
              <span class="status-dot red" style="margin-top:0;"></span>
              <div style="min-width:0;"><div class="row-title">${escapeHtml(de.title)}</div><div class="row-sub">Rejected ${timeAgo(de.triedAt)} · ${escapeHtml(de.reason)}</div></div>
            </div>
            <button class="icon-btn" data-action="delete-dead-end" data-id="${de.id}" title="Remove">${icons.trash(13)}</button>
          </div>
        `,
          )
          .join("")}
      </div>
    `
        : ""
    }
  `;
}

function renderModal() {
  if (!state.modal) return "";
  const extra = extraModal();
  if (extra) return extra;

  if (state.modal === "saveSheet") {
    const eligible = state.liveTabs.filter(
      (t) => t.allowed && (!state.scope || state.scope.includes(t.tabId)),
    );
    const prot = state.liveTabs.filter((t) => !t.allowed || t.pinned);
    return `
      <div class="backdrop" data-close-modal="1">
        <div class="modal">
          <div class="modal-head"><h3>Verified Save &amp; Close</h3><button class="icon-btn" data-action="close-modal">${icons.close(16)}</button></div>
          <div class="small muted">Save drafts first. Some editors can hide unsaved changes. Choose Save only when unsure. Link-only tabs stay open.</div>
          <div class="btn-row">
            <span class="badge green">${eligible.length} eligible</span>
            <span class="badge red">${prot.length} protected</span>
          </div>
          <div class="pick">${eligible.map((t) => `<label><input type="checkbox" class="target" value="${t.tabId}" ${state.settings.privacyMode === "strict" ? "" : "checked"}>${esc(t.title)} · ${t.canCapture ? "Check before closing" : "Link only"}</label>`).join("")}</div>
 ${line("Still to check", input("next-task"))}
 <div class="field"><label>Workspace name</label><input id="save-ws-name" class="input" value="Session ${new Date().toLocaleDateString()}" /></div>
          <div class="field"><label>Note for future me (optional)</label><textarea id="save-ws-note" class="textarea" placeholder="What to pick up next time…"></textarea></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button class="btn btn-primary" data-action="save-only">Save only</button>
            <button class="btn" data-action="save-and-close-confirm">Save &amp; close verified tabs</button>
          </div>
        </div>
      </div>
    `;
  }

  if (state.modal === "privacy") {
    return `
      <div class="backdrop" data-close-modal="1">
        <div class="modal">
          <div class="modal-head"><h3>Privacy Centre</h3><button class="icon-btn" data-action="close-modal">${icons.close(16)}</button></div>
          <div class="small muted">Your saved research stays on your device. Incognito is disabled, and sensitive sites are excluded by default.</div>
          <div class="small">${(state.settings.captureSites || []).map((o) => button("revoke", "Revoke " + o, o)).join("")}${state.settings.userExclusions.map((o) => button("allow-again", "Remove exclusion " + o, o)).join("")}</div>
<div id="privacy-inventory"  class="popup-latest small">Loading inventory…</div>
          <div class="stack" style="gap:8px;">
            <button class="btn" data-action="toggle-pause">${state.settings.paused ? "Resume Trailmark" : "Pause Trailmark"}</button>
            <button class="btn" data-action="toggle-pres">${state.settings.presentationMode ? "Exit Presentation Mode" : "Turn on Presentation Mode"}</button>
            <button class="btn" data-action="forget-15">Forget last 15 minutes</button>
            <div class="flex-between" style="gap:8px;">
              <input id="exclude-host-input" class="input" placeholder="Exclude site (e.g. mybank.com)" />
              <button class="btn" data-action="exclude-site">Exclude</button>
            </div>
            <button class="btn btn-danger" data-action="delete-everything">Delete everything stored</button>
          </div>
        </div>
      </div>
    `;
  }

  if (state.modal === "settings") {
    return `
      <div class="backdrop" data-close-modal="1">
        <div class="modal">
          <div class="modal-head"><h3>Settings &amp; Backups</h3><button class="icon-btn" data-action="close-modal">${icons.close(16)}</button></div>
          <div class="field">
            <label>Privacy mode</label>
            <select id="setting-privacy-mode" class="select">
              <option value="strict" ${state.settings.privacyMode === "strict" ? "selected" : ""}>Strict (manual save, minimal tracking)</option>
              <option value="balanced" ${state.settings.privacyMode === "balanced" ? "selected" : ""}>Balanced (Default — protective exclusions)</option>
              <option value="extended" ${state.settings.privacyMode === "extended" ? "selected" : ""}>Extended (longer navigation history on enabled sites)</option>
            </select>
          </div>
          <div class="divider"></div>
          <div class="eyebrow">Backups &amp; Exports</div>
<label class="small"><input type="checkbox" id="recovery" ${state.settings.recovery ? "checked" : ""}> Auto recovery · last 3 checkpoints of up to 24 enabled, eligible tabs. Stored locally outside vaults. Turning off removes auto checkpoints.</label>
${button("screen-lock", state.settings.lockProof ? "Disable screen lock" : "Set screen lock")}${state.settings.lockProof ? button("lock-now", "Lock now") : ""}
${line(
  "Idle lock",
  select(
    "idle",
    [
      [1, "1 minute"],
      [5, "5 minutes"],
      [15, "15 minutes"],
    ],
    state.settings.autoLockMinutes || 5,
  ),
)}
${line(
  "Empty trash after",
  select(
    "retention",
    [
      [0, "Keep until deleted"],
      [7, "7 days"],
      [30, "30 days"],
    ],
    state.settings.retentionDays || 0,
  ),
)}
${button("backup", "Encrypted backup")}
<div class="small">Plain JSON includes public research, trash and encrypted vaults. Reports include public data only. Import trusted files only.</div>
          <div class="btn-row">
            <button class="btn btn-sm" data-action="export-json">${icons.download(13)} Export JSON</button>
            <button class="btn btn-sm" data-action="export-md">${icons.download(13)} Markdown</button>
            <button class="btn btn-sm" data-action="export-html">${icons.download(13)} HTML Report</button>
            <label class="btn btn-sm" style="cursor:pointer;">Import JSON<input id="import-json-file" type="file" accept=".json" class="hidden" /></label>
          </div>
          <div class="divider"></div>
          <div class="eyebrow">Demo &amp; Reset</div>
          <div class="btn-row">
            <button class="btn btn-sm btn-primary" data-action="load-demo">Try sample data</button>
            <button class="btn btn-sm btn-danger" data-action="delete-everything">Reset All Data</button>
          </div>
        </div>
      </div>
    `;
  }

  if (state.modal === "newDecision") {
    return `
      <div class="backdrop" data-close-modal="1">
        <div class="modal">
          <div class="modal-head"><h3>New Comparison</h3><button class="icon-btn" data-action="close-modal">${icons.close(16)}</button></div>
          <div class="field"><label>Category</label><select id="new-dec-cat" class="select"><option>Software Library</option><option>Product</option><option>College</option><option>Travel</option><option>Custom</option></select></div>
          <div class="field"><label>Title</label><input id="new-dec-title" class="input" placeholder="e.g. Database Choice or M.Tech Colleges" /></div>
          <div class="field"><label>Summary</label><input id="new-dec-summary" class="input" placeholder="What are you evaluating?" /></div>
          <button class="btn btn-primary" data-action="create-decision">Create Comparison</button>
        </div>
      </div>
    `;
  }

  if (state.modal === "deadEnd") {
    return `
      <div class="backdrop" data-close-modal="1">
        <div class="modal">
          <div class="modal-head"><h3>Log a Dead End</h3><button class="icon-btn" data-action="close-modal">${icons.close(16)}</button></div>
          <div class="field"><label>Approach tried</label><input id="de-title" class="input" placeholder="e.g. Library X on Android 12" /></div>
          <div class="field"><label>Why it didn't work</label><textarea id="de-reason" class="textarea" placeholder="So you don't repeat this later…"></textarea></div>
          <button class="btn btn-primary" data-action="save-dead-end">Save Dead End</button>
        </div>
      </div>
    `;
  }

  if (state.modal === "newPrivate") {
    return `
      <div class="backdrop" data-close-modal="1">
        <div class="modal">
          <div class="modal-head"><h3>Create Private Workspace</h3><button class="icon-btn" data-action="close-modal">${icons.close(16)}</button></div>
          <div class="callout warn"><div class="small">Encrypted locally with <strong>AES-GCM-256</strong>. Forgotten passphrases cannot be recovered.</div></div>
          <div class="field"><label>Name</label><input id="priv-name" class="input" placeholder="e.g. Job Applications" /></div>
          <div class="field"><label>Private notes</label><textarea id="priv-notes" class="textarea" placeholder="Confidential research…"></textarea></div>
          <div class="field"><label>Passphrase (min 12 chars)</label><input id="priv-pass" type="password" class="input" /></div>
          <button class="btn btn-primary" data-action="create-private">Encrypt &amp; Save</button>
        </div>
      </div>
    `;
  }

  return "";
}

function render() {
  if (state.locked) {
    document.querySelector("#tm-tour")?.remove();
    state.unlockedPrivate = {};
    state.query = "";
    state.successBanner = null;
    state.modal = null;
    document.querySelector(".toast")?.remove();
    appEl.innerHTML = dialog(
      "Trailmark is locked",
      line("Screen lock passphrase", input("unlock-key", "", "password")) +
        button("app-unlock", "Unlock"),
    );
    appEl.querySelector("[data-action=close-modal]").remove();
    bindEvents();
    return;
  }
  if (state.settings.presentationMode) {
    document.querySelector("#tm-tour")?.remove();
    state.unlockedPrivate = {};
    state.modal = null;
    state.query = "";
    state.successBanner = null;
    document.querySelector(".toast")?.remove();
    appEl.innerHTML = `<div class="panel pad" style="margin:24px"><h2>Presentation mode</h2><p>Trailmark is hidden. Capture is paused.</p>${button("toggle-pres", "Exit presentation mode")}</div>`;
    bindEvents();
    return;
  }
  let content = "";
  if (state.loading) {
    content = renderSkeletonState();
  } else if (state.error) {
    content = renderErrorState();
  } else {
    if (state.successBanner) {
      content += `
        <div class="callout success">
          <div class="callout-left">
            <span class="status-dot green"></span>
            <div>
              <div class="callout-title">${escapeHtml(state.successBanner.title)}</div>
              <div class="callout-desc">${escapeHtml(state.successBanner.desc)}</div>
            </div>
          </div>
          <button class="icon-btn" data-action="dismiss-success" title="Dismiss">${icons.close(14)}</button>
        </div>
      `;
    }
    if (
      !localStorage["intro18." + state.tab] &&
      !state.query &&
      !state.settings.presentationMode
    )
      content += `<div class="guide"><button class="btn btn-sm" id="guide">Got it</button><strong>${
        {
          now: "1 · Start with two linked tabs",
          saved: "2 · Retrace a session",
          compare: "3 · Remember a price",
        }[state.tab]
      }</strong><div>${
        {
          now: "Click Tour for a walkthrough. Open a link in a new tab. In Tree, choose Save branch, review the pages and name the session. Next, open Saved. Link-only tabs stay open.",
          saved:
            "Choose Research Replay to retrace a branch or Resume for key pages. Use Edit notes to link a comparison and record your conclusion.",
          compare:
            "On a product page, click Trailmark → Remember price. Revisit it and open Trailmark to see Before and Now. Comparisons below are separate decisions.",
        }[state.tab]
      }</div></div>`;
    if (state.query.trim()) content += renderSearchResults();
    else if (state.tab === "now") content += renderNowTab();
    else if (state.tab === "saved") content += renderSavedTab();
    else content += renderCompareTab();
  }

  if (isWorkspaceMode) {
    appEl.className = "ws-shell";
    appEl.innerHTML = `
      ${renderWorkspaceSidebar()}
      <div class="ws-main">
        ${renderWorkspaceHero()}
        <main class="ws-content">${content}</main>
      </div>
      ${renderModal()}
    `;
  } else {
    appEl.className = "sp-shell";
    appEl.innerHTML = `
      ${renderSidepanelHeader()}
      <main class="sp-main">${content}</main>
      ${renderModal()}
    `;
  }

  bindEvents();

  if (state.modal === "privacy") {
    getDataInventory().then((inv) => {
      const box = document.getElementById("privacy-inventory");
      if (!box) return;
      box.innerHTML = `
        <div class="eyebrow" style="margin-bottom:3px;">What Trailmark Knows About Me</div>
        <div>${inv.workspaces} workspaces (${inv.privateWorkspaces} encrypted) · ${inv.pages} pages · ${inv.highlights} highlights</div>
        <div>${inv.decisions} decisions · ${inv.deadEnds} dead ends · ${inv.reminders} reminders · ${inv.snapshots} checkpoints · ${inv.recycleBin} in trash</div>
        <div class="subtle" style="margin-top:3px;">${(inv.estimatedBytes / 1024).toFixed(1)} KB local · local storage estimate · Website checks contact sources when enabled</div>
      `;
    });
  }
}

function bindEvents() {
  bindReplay(appEl, (i) => {
    state.step = i;
    render();
    appEl.querySelector("[aria-current=step]")?.focus({ preventScroll: true });
  });
  document.querySelectorAll("[data-fold]").forEach(
    (b) =>
      (b.onclick = () => {
        const id = +b.dataset.fold;
        folded.has(id) ? folded.delete(id) : folded.add(id);
        b.parentNode.nextElementSibling.hidden = folded.has(id);
        b.textContent = folded.has(id) ? "+" : "−";
        b.setAttribute("aria-expanded", String(!folded.has(id)));
      }),
  );
  const guide = document.querySelector("#guide");
  if (guide)
    guide.onclick = () => {
      localStorage["intro18." + state.tab] = "done";
      guide.parentNode.remove();
    };
  const searchEl = document.getElementById("universal-search");
  if (searchEl) {
    searchEl.oninput = (e) => {
      const pos = e.target.selectionStart;
      state.query = e.target.value;
      render();
      const next = document.getElementById("universal-search");
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    };
  }

  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.onclick = () => {
      state.tab = b.dataset.tab;
      state.query = "";
      refreshData();
    };
  });
  document.querySelectorAll("[data-now-view]").forEach((b) => {
    b.onclick = () => {
      state.nowView = b.dataset.nowView;
      if (state.nowView === "tree") state.focus = null;
      render();
    };
  });
  if (el("recovery"))
    el("recovery").onchange = async (e) => {
      const recovery = e.target.checked;
      await saveSettings({ recovery });
      if (recovery) await send("CHECKPOINT_NOW");
      else
        await batch(
          {},
          {
            snapshots: state.snapshots
              .filter((x) => x.rolling)
              .map((x) => x.id),
          },
        );
      await refreshData();
    };
  if (el("idle"))
    el("idle").onchange = () =>
      saveSettings({ autoLockMinutes: +value("idle") });
  if (el("retention"))
    el("retention").onchange = () =>
      saveSettings({ retentionDays: +value("retention") });
  if (el("source-key"))
    el("source-key").onchange = () => {
      const i = current().constraints.findIndex(
        (r) => r.key === value("source-key"),
      );
      const n = state.pendingClip.text
        .replace(/,/g, "")
        .match(/\d+(?:\.\d+)?/g);
      if (i >= 0 && n?.length === 1 && el("opt-" + i).type === "number")
        el("opt-" + i).value = n[0];
    };
  if (el("clip-target"))
    el("clip-target").onchange = () => {
      state.editId = value("clip-target");
      render();
    };
  const picker = document.getElementById("decision-picker");
  if (picker)
    picker.onchange = (e) => {
      state.selectedDecisionId = e.target.value;
      render();
    };

  document.querySelectorAll("[data-constraint-idx]").forEach((el) => {
    const fn = async () => {
      const dec = state.decisions.find(
        (d) => d.id === state.selectedDecisionId,
      );
      if (!dec) return;
      const idx = Number(el.dataset.constraintIdx);
      remember(dec, "Before changing " + dec.constraints[idx].label);
      dec.constraints[idx].value =
        el.dataset.ctype === "bool" ? el.checked : Number(el.value);
      dec.updatedAt = Date.now();
      await put("decisions", dec);
      render();
    };
    el.oninput = () => {
      if (el.type !== "range") return;
      const d = current(),
        r = d.constraints[+el.dataset.constraintIdx],
        old = r.value;
      el.parentElement.querySelector("strong").textContent =
        el.value + " " + (r.unit || "");
      r.value = +el.value;
      const preview = document.createElement("template");
      preview.innerHTML = renderCompareTab();
      r.value = old;
      const table = document.querySelector(".cmp-table tbody");
      if (table)
        table.innerHTML =
          preview.content.querySelector(".cmp-table tbody").innerHTML;
    };
    el.onchange = fn;
  });

  let draggedTabId = null;
  document.querySelectorAll('.list-row[draggable="true"]').forEach((row) => {
    row.ondragstart = () => {
      draggedTabId = Number(row.dataset.tabId);
      row.classList.add("dragging");
    };
    row.ondragend = () => row.classList.remove("dragging");
  });
  document.querySelectorAll("[data-drop-group]").forEach((box) => {
    const target = box.dataset.dropGroup;
    if (target === "Protected") return;
    box.ondragover = (e) => {
      e.preventDefault();
      box.classList.add("drag-over");
    };
    box.ondragleave = () => box.classList.remove("drag-over");
    box.ondrop = (e) => {
      e.preventDefault();
      box.classList.remove("drag-over");
      if (
        draggedTabId &&
        !state.lockedGroups.has(target) &&
        !state.lockedGroups.has(
          state.groupOverrides[draggedTabId] ||
            state.liveTabs.find((t) => t.tabId === draggedTabId)
              ?.suggestedGroup,
        )
      ) {
        state.groupOverrides[draggedTabId] = target;
        persistGroups();
        showToast(`Moved to "${target}"`);
        render();
      }
    };
  });

  document.querySelectorAll("[data-close-modal]").forEach((bg) => {
    bg.onclick = (e) => {
      if (e.target === bg) {
        state.modal = null;
        render();
      }
    };
  });

  const pSel = document.getElementById("setting-privacy-mode");
  if (pSel)
    pSel.onchange = async () => {
      state.settings = await saveSettings({ privacyMode: pSel.value });
      await reset();
      showToast(`Privacy mode: ${pSel.value}`);
    };

  const imp = document.getElementById("import-json-file");
  if (imp) {
    imp.onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        if (
          !confirm(
            "Merge this trusted backup? Matching records will be replaced.",
          )
        )
          return;
        const data = JSON.parse(await f.text());
        if (data.ct) {
          state.importing = data;
          state.modal = "backup";
          render();
          return;
        }
        await importAllData(data);
        state.modal = null;
        setSuccess(
          "Backup restored",
          "Your saved workspaces and decisions are imported.",
        );
        await refreshData();
      } catch {
        showToast(
          "Could not read that backup file. Please choose a valid Trailmark JSON export.",
        );
      }
    };
  }

  document.querySelectorAll("[data-action]").forEach((btn) => {
    btn.onclick = async () => {
      const act = btn.dataset.action;
      const id = btn.dataset.id || "",
        p = state.pages.find((x) => x.id === id),
        w = state.workspaces.find((x) => x.id === id),
        t = state.liveTabs.find((x) => x.tabId === +id),
        d = current();
      try {
        switch (act) {
          case "forget-price":
            if (state.listings.some((row) => row.key === id)) {
              await remove("meta", id);
              await refreshData();
              showToast("Price checks stopped and both prices removed.");
            }
            break;
          case "replay":
            state.modal = "replay";
            state.editId = id;
            state.step = 0;
            render();
            appEl
              .querySelector("[aria-current=step]")
              ?.focus({ preventScroll: true });
            break;
          case "replay-decision":
            state.modal = null;
          case "find-decision":
            state.selectedDecisionId = id;
            state.query = "";
            state.tab = "compare";
            render();
            break;
          case "screen-lock":
            state.modal = "screen-lock";
            render();
            break;
          case "app-config": {
            const pass = el("lock-key").value;
            if (state.settings.lockProof) {
              await unlock(pass);
              await configure("");
            } else {
              if (!pass) throw Error("Enter a passphrase.");
              await configure(pass);
            }
            state.modal = null;
            sync.postMessage("privacy");
            await refreshData();
            break;
          }
          case "lock-now":
            await chrome.storage.session.remove("until");
            sync.postMessage("privacy");
            state.locked = true;
            render();
            break;
          case "app-unlock":
            await unlock(el("unlock-key").value);
            sync.postMessage("privacy");
            await refreshData();
            break;
          case "enable-saved":
            await requestSite(p.url);
            await refreshData();
            break;
          case "enable-site":
            await requestSite(t.url);
            await send("ACTIVATE", { id: t.tabId });
            await refreshData();
            break;
          case "revoke":
            await saveSettings({
              captureSites: state.settings.captureSites.filter((o) => o !== id),
            });
            await chrome.permissions.remove({ origins: [id] });
            await send("RESET_SESSION");
            sync.postMessage("privacy");
            await refreshData();
            break;
          case "allow-again":
            await saveSettings({
              userExclusions: state.settings.userExclusions.filter(
                (x) => x !== id,
              ),
            });
            await refreshData();
            break;
          case "show-all":
            state.focus = null;
            render();
            break;
          case "focus-group":
            state.focus = id;
            render();
            break;
          case "rename-group": {
            const name = prompt("Group name", id)?.trim();
            if (!name || name === "Protected" || state.lockedGroups.has(id))
              break;
            for (const tab of state.liveTabs.filter(
              (x) =>
                x.allowed &&
                (state.groupOverrides[x.tabId] || x.suggestedGroup) === id,
            ))
              state.groupOverrides[tab.tabId] = name;
            await persistGroups();
            state.focus = null;
            render();
            break;
          }
          case "move-tab": {
            const group = prompt("Move to a new or existing group")?.trim();
            if (
              group &&
              group !== "Protected" &&
              !state.lockedGroups.has(group) &&
              !state.lockedGroups.has(
                state.groupOverrides[id] || t.suggestedGroup,
              )
            ) {
              state.groupOverrides[id] = group;
              await persistGroups();
              render();
            }
            break;
          }
          case "save-group":
          case "branch":
          case "open-save-sheet": {
            const include = new Set();
            if (act === "branch") {
              include.add(+id);
              for (let changed = true; changed;) {
                changed = false;
                for (const x of state.liveTabs)
                  if (
                    x.allowed &&
                    (!state.focus ||
                      (state.groupOverrides[x.tabId] || x.suggestedGroup) ===
                        state.focus) &&
                    include.has(x.parentId) &&
                    !include.has(x.tabId)
                  ) {
                    include.add(x.tabId);
                    changed = true;
                  }
              }
            }
            state.scope = state.liveTabs
              .filter(
                (x) =>
                  x.allowed &&
                  (act === "branch"
                    ? include.has(x.tabId)
                    : act === "save-group"
                      ? (state.groupOverrides[x.tabId] || x.suggestedGroup) ===
                        id
                      : !state.focus ||
                        (state.groupOverrides[x.tabId] || x.suggestedGroup) ===
                          state.focus),
              )
              .map((x) => x.tabId);
            state.modal = "saveSheet";
            render();
            break;
          }
          case "find-ws":
            state.tab = "saved";
            state.query = "";
            render();
            el("w-" + id)?.scrollIntoView();
            break;
          case "read": {
            const result = await send("RESTORE_PAGES", { pages: [p] });
            if (!result.restoredCount)
              showToast(result.error || "Page excluded by privacy rules.");
            break;
          }
          case "essential":
          case "complete":
            await put(
              "pages",
              act === "essential"
                ? { ...p, essential: !p.essential }
                : {
                    ...p,
                    readState:
                      p.readState === "complete" ? "unexplored" : "complete",
                  },
            );
            await refreshData();
            break;
          case "drop-hl":
            await remove("highlights", id);
            await refreshData();
            break;
          case "forget-page":
            if (
              confirm("Permanently forget this saved page and its checkpoints?")
            ) {
              await purge({ id });
              await send("RESET_SESSION");
              sync.postMessage("privacy");
              await refreshData();
            }
            break;
          case "forget-ws":
            if (
              confirm("Permanently forget this trail, including its snapshots?")
            ) {
              await moveWorkspaceToRecycleBin(id, true);
              await send("RESET_SESSION");
              sync.postMessage("privacy");
              await refreshData();
            }
            break;
          case "purge-trash":
            if (confirm("Permanently delete this backup?")) {
              await remove("recycleBin", id);
              await refreshData();
            }
            break;
          case "edit-ws":
            state.editId = id;
            state.modal = act;
            render();
            break;
          case "update-ws":
            await put("workspaces", {
              ...w,
              name: value("ws-name") || w.name,
              conclusion: value("ws-outcome"),
              decisionId: value("ws-decision"),
              futureNote: value("ws-note"),
              unresolved: value("ws-next"),
              tags: value("ws-tags")
                .toLowerCase()
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
              updatedAt: Date.now(),
            });
            state.modal = null;
            await refreshData();
            break;
          case "report": {
            const payload = await bundle(id);
            downloadFile(
              "Trailmark-report.html",
              exportAsHtmlReport({
                ...payload,
                workspaces: [w],
                decisions: [],
                deadEnds: [],
              }),
              "text/html",
            );
            break;
          }
          case "checkpoint": {
            const pages = state.pages.filter((p) => p.workspaceId === id);
            await put("snapshots", {
              id: uid("snap"),
              workspaceId: id,
              label: w.name,
              createdAt: Date.now(),
              pageIds: pages.map((p) => p.id),
              pagesPreview: pages,
            });
            await refreshData();
            break;
          }
          case "fork":
          case "merge": {
            const name = prompt(
              "New trail name",
              w.name + (act === "fork" ? " · Fork" : " · Merged"),
            )?.trim();
            if (name) {
              await fork(
                act === "fork" ? [id] : [id, value("merge-" + id)],
                name,
              );
              await refreshData();
            }
            break;
          }
          case "dead-page": {
            const reason = prompt("Why did this approach fail?")?.trim();
            if (reason) {
              await put("deadEnds", {
                id: uid("de"),
                pageId: p.id,
                title: p.title,
                url: p.url,
                hostname: p.hostname,
                reason,
                triedAt: Date.now(),
              });
              await refreshData();
              showToast("Recorded in Dead Ends");
            }
            break;
          }
          case "watch":
          case "watch-clip": {
            const source =
              act === "watch"
                ? p
                : d.alternatives
                    .flatMap((a) => a.sources || [])
                    .find((s) => s.id === id);
            state.watch = {
              page: p,
              url: source.url,
              text:
                source.text ||
                source.monitoredSnippet ||
                source.anchorText ||
                state.highlights.find((h) => h.pageId === id)?.text ||
                "",
              title: source.title,
            };
            state.modal = "watch";
            render();
            break;
          }
          case "set-watch": {
            const { page, url, title } = state.watch,
              mode = value("tier"),
              text = value("watch-text");
            if (mode !== "off") {
              if (
                text.length < 4 ||
                detectSensitiveText(text).length ||
                !evaluateUrlPrivacy(url, state.settings).allowed
              )
                throw Error("Select a longer, non-sensitive passage.");
              await requestSite(url);
            }
            const update = {
              monitoredSnippet: mode === "off" ? "" : text,
              monitorTier: mode,
              changeDetected: false,
              lastVerifiedAt: 0,
              lastAttempt: 0,
            };
            if (page) await put("pages", { ...page, ...update });
            else if (mode !== "off")
              await verifiedSaveWorkspace({
                workspace: { name: "Evidence · " + title },
                pages: [
                  {
                    id: uid("pg"),
                    url,
                    title,
                    hostname: new URL(url).hostname,
                    status: "link_only",
                    ...update,
                  },
                ],
              });
            state.modal = null;
            await refreshData();
            break;
          }
          case "rem-save":
          case "site-remind":
          case "snooze":
          case "resume-reminder": {
            const date = new Date();
            date.setHours(20, 0, 0, 0);
            if (+date < Date.now()) date.setDate(date.getDate() + 1);
            const dueAt =
              act === "snooze"
                ? +date
                : act === "rem-save"
                  ? Date.parse(value("rem-time"))
                  : 0;
            const title =
              act === "rem-save"
                ? value("rem-title")
                : prompt("Reminder", p?.title || w?.name)?.trim();
            if (!title) break;
            if (act === "rem-save" && !(dueAt > Date.now()))
              throw Error("Choose a future time.");
            await put("reminders", {
              id: uid("rem"),
              createdAt: Date.now(),
              workspaceId: p?.workspaceId || w?.id,
              hostname: p?.hostname,
              title,
              dueAt,
              trigger: dueAt
                ? new Date(dueAt).toLocaleString()
                : p
                  ? "On visit · " + p.hostname
                  : "On resume · " + w.name,
              done: false,
            });
            state.modal = null;
            await refreshData();
            showToast("Reminder saved");
            break;
          }
          case "clone-decision": {
            const name = prompt("Comparison name", d.title + " · Copy")?.trim();
            if (name) {
              const copy = { ...d, id: uid("dec"), title: name, history: [] };
              state.selectedDecisionId = copy.id;
              await saveDecision(copy);
            }
            break;
          }
          case "rule":
            state.modal = "rule";
            render();
            break;
          case "rule-add": {
            const label = value("attr"),
              type = value("rule-type"),
              v = Number(value("limit"));
            if (!label || !Number.isFinite(v))
              throw Error("Enter an attribute and limit.");
            remember(d, "Before adding " + label);
            d.constraints.push({
              label,
              type,
              key: uid("field"),
              unit: value("unit"),
              value: type === "bool" ? true : v,
              min: Math.min(0, v * 2),
              max: Math.max(10, v * 2),
              step: 0.01,
            });
            await saveDecision(d);
            break;
          }
          case "remove-rule":
            remember(d, "Before removing requirement");
            d.constraints.splice(+id, 1);
            await saveDecision(d);
            break;
          case "remove-decision":
            if (confirm("Delete this comparison and its history?")) {
              await remove("decisions", d.id);
              state.selectedDecisionId = null;
              await refreshData();
            }
            break;
          case "revert": {
            const prev = d.history[+id];
            remember(d, "Before restore");
            d.constraints = structuredClone(prev.constraints);
            d.alternatives = structuredClone(prev.alternatives);
            await saveDecision(d);
            break;
          }
          case "open-smart-clip":
          case "edit-option":
          case "accept-pending-clip": {
            if (!d) {
              state.modal = "newDecision";
              render();
              break;
            }
            state.useClip = act === "accept-pending-clip";
            state.editId = state.useClip
              ? d.alternatives.find((a) =>
                  a.sources?.some((s) => s.url === state.pendingClip.url),
                )?.id
              : id;
            state.modal = "smartClip";
            render();
            break;
          }
          case "remove-option":
            remember(d, "Before removing option");
            d.alternatives = d.alternatives.filter((a) => a.id !== id);
            await saveDecision(d);
            break;
          case "commit-option": {
            const name = value("opt-name"),
              note = value("why");
            if (
              !name ||
              detectSensitiveText(note).length ||
              detectSensitiveText(name).length
            )
              throw Error("Enter a name and avoid sensitive information.");
            const old = d.alternatives.find((a) => a.id === state.editId);
            const values = { ...old?.values };
            d.constraints.forEach((r, i) => {
              const raw = value("opt-" + i);
              values[r.key] = !raw
                ? "Unknown"
                : r.type === "bool"
                  ? raw === "true"
                  : Number(raw);
            });
            const verdict = value("verdict");
            const a = {
              ...old,
              id: old?.id || uid("alt"),
              name,
              note,
              values,
              originalDecision: verdict === "ruled" ? "rejected" : verdict,
              manualVeto: verdict === "ruled",
            };
            if (state.useClip) {
              const { text, url, title, at } = state.pendingClip,
                key = value("source-key");
              a.sources = [
                ...(a.sources || []),
                {
                  text,
                  url,
                  title,
                  at,
                  key,
                  value: values[key],
                  id: uid("src"),
                },
              ];
            }
            remember(d, "Before saving " + name);
            if (old) Object.assign(old, a);
            else d.alternatives.push(a);
            await put("decisions", { ...d, updatedAt: Date.now() });
            if (state.useClip) await consumeClip();
            state.modal = null;
            state.tab = "compare";
            await refreshData();
            break;
          }
          case "seal":
          case "unlock-private":
            state.seal = act === "seal";
            state.editId = id || btn.dataset.wsId;
            state.modal = "vault";
            render();
            break;
          case "vault-submit": {
            const secret = el("secret").value;
            if (state.seal) {
              if (secret.length < 12)
                throw Error("Use at least 12 characters.");
              const payload = await bundle(id);
              const encrypted = await encryptPayload(payload, secret);
              const erase = {};
              for (const [k, v] of Object.entries(payload))
                if (k !== "workspace") erase[k] = v.map((r) => r.id);
              erase.snapshots.push(
                ...state.snapshots
                  .filter(
                    (x) =>
                      x.rolling &&
                      x.pagesPreview.some((p) =>
                        payload.pages.some((page) => page.url === p.url),
                      ),
                  )
                  .map((x) => x.id),
              );
              await saveSettings({ recovery: false });
              await batch(
                {
                  workspaces: [
                    {
                      id,
                      isPrivate: true,
                      name: "Private workspace",
                      encrypted,
                      createdAt: w.createdAt,
                      updatedAt: Date.now(),
                    },
                  ],
                },
                erase,
              );
              await send("RESET_SESSION");
              sync.postMessage("privacy");
            } else
              state.unlockedPrivate[id] = await decryptPayload(
                w.encrypted,
                secret,
              );
            state.modal = null;
            await refreshData();
            break;
          }
          case "del-snapshot":
            await remove("snapshots", id);
            await refreshData();
            break;
          case "backup":
            state.importing = null;
            state.modal = "backup";
            render();
            break;
          case "backup-go": {
            const pass = el("backup-pass").value;
            if (state.importing) {
              await importAllData(await decryptPayload(state.importing, pass));
              state.importing = null;
            } else {
              if (pass.length < 12) throw Error("Use at least 12 characters.");
              if (pass !== el("backup-confirm").value)
                throw Error("Passphrases do not match.");
              downloadFile(
                "Trailmark-encrypted.json",
                JSON.stringify(
                  await encryptPayload(await exportAllData(), pass),
                ),
              );
            }
            state.modal = null;
            await refreshData();
            break;
          }

          case "dismiss-success":
            state.successBanner = null;
            render();
            break;
          case "toggle-pause":
            await saveSettings({ paused: !state.settings.paused });
            await reset();
            break;
          case "toggle-pres":
            await saveSettings({
              presentationMode: !state.settings.presentationMode,
            });
            await reset();
            break;
          case "show-guide":
            startTour();
            break;
          case "toggle-theme":
            state.settings = await saveSettings({
              theme: state.settings.theme === "dark" ? "light" : "dark",
            });
            document.documentElement.dataset.theme = state.settings.theme;
            render();
            break;
          case "open-privacy":
            state.modal = "privacy";
            render();
            break;
          case "open-settings":
            state.modal = "settings";
            render();
            break;

          case "open-new-decision":
            state.modal = "newDecision";
            render();
            break;
          case "open-new-private":
            state.modal = "newPrivate";
            render();
            break;

          case "quick-clip": {
            const { text, title, url, at } = state.pendingClip;
            const guess = infer(text);
            const r = d.constraints.find((c) => c.key === guess.key);
            if (!r) throw Error("Choose a matching attribute.");
            const old = d.alternatives.find((a) =>
              a.sources?.some((x) => x.url === url),
            );
            if (old?.values?.[r.key] != null && old.values[r.key] !== "Unknown")
              throw Error("Existing value. Choose Review to compare first.");
            const a = old || {
              id: uid("alt"),
              name: title,
              values: {},
              sources: [],
              originalDecision: "shortlisted",
            };
            remember(d, "Before clipping " + r.label);
            a.values[r.key] = guess.value;
            a.sources.push({
              id: uid("src"),
              url,
              title,
              text,
              at,
              key: r.key,
              value: guess.value,
            });
            if (!old) d.alternatives.push(a);
            await put("decisions", { ...d, updatedAt: Date.now() });
            await consumeClip();
            await refreshData();
            break;
          }
          case "open-dead-end":
            state.modal = "deadEnd";
            render();
            break;
          case "close-modal":
            state.modal = null;
            render();
            break;
          case "clear-search":
            state.query = "";
            render();
            break;
          case "jump-saved":
            state.query = "";
            state.tab = "saved";
            render();
            break;
          case "refresh":
            await refreshData();
            showToast("Refreshed");
            break;
          case "open-full":
            chrome.tabs.create({
              url: chrome.runtime.getURL("src/ui/workspace.html"),
            });
            break;
          case "focus-tab": {
            const tab = await chrome.tabs.update(+btn.dataset.tabId, {
              active: true,
            });
            await chrome.windows.update(tab.windowId, { focused: true });
            break;
          }
          case "toggle-lock-group": {
            const g = btn.dataset.group;
            state.lockedGroups.has(g)
              ? state.lockedGroups.delete(g)
              : state.lockedGroups.add(g);
            await persistGroups();
            render();
            break;
          }
          case "save-only":
          case "save-and-close-confirm": {
            const name =
              document.getElementById("save-ws-name")?.value || "Saved Session";
            const note = document.getElementById("save-ws-note")?.value || "";
            const targets = Array.from(
              document.querySelectorAll(".target:checked"),
              (box) => state.liveTabs.find((t) => t.tabId === +box.value),
            ).filter(Boolean);
            if (!targets.length) throw Error("Choose at least one tab");
            btn.disabled = true;
            const res = await chrome.runtime.sendMessage({
              type: "VERIFY_SAVE_AND_CLOSE",
              workspaceName: name,
              targets,
              unresolved: value("next-task"),
              closeAfterSave: act === "save-and-close-confirm",
              futureNote: note,
            });
            state.modal = null;
            if (res?.ok)
              setSuccess(
                "Workspace saved & verified",
                `Saved ${res.savedCount} tabs (${res.closedCount} closed, ${res.protectedCount} protected kept open).`,
              );
            else
              showToast(
                res?.error || "Could not save tabs — nothing was closed.",
              );
            await refreshData();
            break;
          }
          case "restore-min":
          case "restore-all": {
            for (const r of state.reminders.filter(
              (r) =>
                r.workspaceId === btn.dataset.wsId &&
                !r.done &&
                !r.dueAt &&
                !r.hostname,
            )) {
              await put("reminders", { ...r, dueAt: Date.now() });
              showToast(r.title);
            }
            await send("BADGE");
            const wsPages = state.pages.filter(
              (p) => p.workspaceId === btn.dataset.wsId,
            );
            const res = await chrome.runtime.sendMessage({
              type: "RESTORE_PAGES",
              pages: wsPages,
              minimumOnly: act === "restore-min",
            });
            if (!res?.ok) throw Error(res?.error || "Unable to restore");
            showToast(
              res.restoredCount
                ? `Resumed ${res.restoredCount} tab(s), including any already open.`
                : "No eligible pages. Check site exclusions.",
            );
            break;
          }
          case "delete-ws":
            await moveWorkspaceToRecycleBin(btn.dataset.wsId);
            showToast("Moved to Recycle Bin — you can restore it anytime.");
            await refreshData();
            break;
          case "restore-trash":
            await restoreFromRecycleBin(btn.dataset.trashId);
            setSuccess(
              "Workspace restored",
              "All pages and highlights are back in Saved.",
            );
            await refreshData();
            break;
          case "ack-change": {
            const pg = state.pages.find((p) => p.id === btn.dataset.pageId);
            if (pg) {
              pg.changeDetected = false;
              await put("pages", pg);
              showToast("Marked as reviewed.");
              await refreshData();
            }
            break;
          }
          case "forget-15": {
            if (
              !confirm(
                "Delete recent saves, clips and recently edited comparisons? Encrypted vaults and external backups stay intact.",
              )
            )
              break;
            const res = await chrome.runtime.sendMessage({
              type: "FORGET_RECENT",
              minutes: 15,
            });
            if (!res.ok) throw Error(res.error);
            showToast(`Forgot ${res?.removed || 0} recent item(s).`);
            await refreshData();
            break;
          }
          case "exclude-site": {
            const host = document
              .getElementById("exclude-host-input")
              ?.value?.trim();
            if (
              !host ||
              !confirm(
                "Exclude this site and delete matching saved pages, checkpoints and linked comparisons? External copies and vaults stay intact.",
              )
            )
              return;
            const res = await chrome.runtime.sendMessage({
              type: "FORGET_SITE",
              hostname: host,
              exclude: true,
            });
            if (!res.ok) throw Error("Invalid address");
            showToast(`Excluded ${host} (${res?.removed || 0} removed).`);
            await refreshData();
            break;
          }
          case "delete-everything":
            if (
              !confirm(
                "Permanently delete all Trailmark records including vaults?",
              )
            )
              break;
            await clearAllData();
            await chrome.storage.session.clear();
            await reset();
            state.modal = null;
            state.selectedDecisionId = null;
            showToast("All local data cleared.");
            await refreshData();
            break;
          case "export-json":
            downloadFile(
              `trailmark-backup-${new Date().toISOString().slice(0, 10)}.json`,
              JSON.stringify(await exportAllData(), null, 2),
            );
            showToast("JSON backup downloaded.");
            break;
          case "export-html":
            downloadFile(
              `trailmark-report-${new Date().toISOString().slice(0, 10)}.html`,
              exportAsHtmlReport(state),
              "text/html",
            );
            showToast("Printable HTML report downloaded.");
            break;
          case "recheck-page": {
            showToast("Checking source safely…");
            const res = await chrome.runtime.sendMessage({
              type: "RECHECK_PAGE_CHANGE",
              pageId: btn.dataset.pageId,
            });
            if (res?.ok)
              setSuccess(
                res.changed
                  ? "Passage missing · verify manually"
                  : "Passage found",
                `Checked ${new Date(res.lastVerifiedAt).toLocaleTimeString()}.`,
              );
            else
              showToast(
                res?.error || "Could not verify — previous state kept.",
              );
            await refreshData();
            break;
          }
          case "add-reminder":
            state.modal = "remind";
            render();
            break;
          case "toggle-reminder": {
            const r = state.reminders.find((x) => x.id === btn.dataset.id);
            if (r) {
              r.done = !r.done;
              await put("reminders", r);
              await send("BADGE");
              await refreshData();
            }
            break;
          }
          case "delete-reminder":
            await remove("reminders", btn.dataset.id);
            await send("BADGE");
            await refreshData();
            break;
          case "reopen-snapshot": {
            const sn = state.snapshots.find((x) => x.id === btn.dataset.id);
            if (!sn) return;
            const pages = sn.pagesPreview || [];
            const res = await chrome.runtime.sendMessage({
              type: "RESTORE_PAGES",
              pages,
              minimumOnly: false,
            });
            if (!res?.ok) throw Error(res?.error || "Unable to restore");
            showToast(
              `Reopened ${res?.restoredCount || 0} tab(s) from checkpoint.`,
            );
            break;
          }
          case "dismiss-pending-clip":
            await consumeClip();
            await refreshData();
            break;
          case "export-md":
            downloadFile(
              `trailmark-report-${new Date().toISOString().slice(0, 10)}.md`,
              exportAsMarkdown(state),
              "text/markdown",
            );
            showToast("Markdown report downloaded.");
            break;
          case "load-demo":
            if (
              state.settings.demoLoaded &&
              !confirm("Reset the sample records?")
            )
              break;
            await loadDemoData();
            state.selectedDecisionId = "dec_demo_laptop";
            state.tab = "compare";
            state.modal = null;
            setSuccess(
              "Demo workspaces loaded",
              "Open Compare and drag the Max Budget slider to see Constraint-Aware Reconsideration in action.",
            );
            await refreshData();
            break;
          case "create-decision": {
            const title = document
              .getElementById("new-dec-title")
              ?.value?.trim();
            if (!title) return;
            const dec = {
              id: uid("dec"),
              title,
              category:
                document.getElementById("new-dec-cat")?.value || "Custom",
              summary:
                document.getElementById("new-dec-summary")?.value?.trim() || "",
              updatedAt: Date.now(),
              constraints: template(value("new-dec-cat")),
              conflicts: [],
              alternatives: [],
              history: [{ at: Date.now(), label: "Created" }],
            };
            await put("decisions", dec);
            state.selectedDecisionId = dec.id;
            state.modal = null;
            state.tab = "compare";
            setSuccess(
              "Comparison created",
              "Use Smart Clip to add options and evaluate them here.",
            );
            await refreshData();
            break;
          }
          case "save-dead-end": {
            const title = document.getElementById("de-title")?.value?.trim();
            const reason = document.getElementById("de-reason")?.value?.trim();
            if (!title || !reason) return;
            await put("deadEnds", {
              id: uid("de"),
              title,
              reason,
              hostname: "",
              url: "",
              triedAt: Date.now(),
            });
            state.modal = null;
            showToast("Dead end saved.");
            await refreshData();
            break;
          }
          case "delete-dead-end":
            await remove("deadEnds", btn.dataset.id);
            await refreshData();
            break;
          case "create-private": {
            const name = document.getElementById("priv-name")?.value?.trim();
            const notes =
              document.getElementById("priv-notes")?.value?.trim() || "";
            const pass = document.getElementById("priv-pass")?.value || "";
            if (!name || pass.length < 12) {
              showToast("Enter a name and passphrase (min 12 chars).");
              return;
            }
            const encrypted = await encryptPayload(
              { name, notes, createdAt: Date.now() },
              pass,
            );
            await put("workspaces", {
              id: uid("ws_priv"),
              name: "Private workspace",
              isPrivate: true,
              encrypted,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              pageCount: 0,
              tags: [],
            });
            state.modal = null;
            state.tab = "saved";
            setSuccess(
              "Private vault created",
              "Encrypted locally with AES-GCM-256.",
            );
            await refreshData();
            break;
          }
          case "open-vault-pages": {
            if (
              !confirm(
                "Opened links will be visible in your browser and its history. Trailmark capture will pause. Continue?",
              )
            )
              break;
            const urls = state.unlockedPrivate[id].pages
              .map((p) => evaluateUrlPrivacy(p.url, state.settings))
              .filter((e) => e.allowed);
            await saveSettings({ paused: true });
            await reset();
            for (const e of urls)
              await chrome.tabs.create({ url: e.cleanUrl, active: false });
            break;
          }
          case "lock-private":
            delete state.unlockedPrivate[btn.dataset.wsId];
            render();
            break;
        }
      } catch (err) {
        showToast(err?.message || "Unable to complete request. Try again.");
      }
    };
  });
}
async function persistGroups() {
  await chrome.storage.session.set({
    groups: state.groupOverrides,
    locks: [...state.lockedGroups],
  });
}
async function reset() {
  state.unlockedPrivate = {};
  state.modal = null;
  state.query = "";
  state.successBanner = null;
  state.focus = null;
  await send("RESET_SESSION");
  sync.postMessage("privacy");
  await refreshData();
}
sync.onmessage = () => {
  appEl.replaceChildren();
  state.unlockedPrivate = {};
  state.modal = null;
  state.successBanner = null;
  state.query = "";
  refreshData();
};
let lastActive = Date.now(),
  lastExtended = 0,
  timer;
for (const event of ["pointerdown", "keydown"])
  document.addEventListener(event, async () => {
    lastActive = Date.now();
    if (
      !state.locked &&
      state.settings.lockProof &&
      lastActive - lastExtended > 3000
    ) {
      lastExtended = lastActive;
      if (await isLocked(state.settings)) {
        state.locked = true;
        render();
      } else await extend(state.settings);
    }
  });
setInterval(async () => {
  if (
    !state.locked &&
    state.settings.lockProof &&
    (await isLocked(state.settings))
  ) {
    state.locked = true;
    render();
  }
  if (
    Object.keys(state.unlockedPrivate).length &&
    Date.now() - lastActive > (state.settings.autoLockMinutes || 5) * 60000
  ) {
    state.unlockedPrivate = {};
    render();
  }
}, 10000);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && Object.keys(state.unlockedPrivate).length) {
    state.unlockedPrivate = {};
    render();
  } else if (!document.hidden && !state.modal) refreshData();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    state.modal = null;
    state.query = "";
    render();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "k") {
    e.preventDefault();
    el("universal-search")?.focus();
  }
});
function updateLive() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (
      state.locked ||
      state.settings.presentationMode ||
      state.tab !== "now" ||
      state.modal ||
      state.query ||
      state.loading ||
      document.hidden ||
      document.querySelector(".dragging")
    )
      return;
    const res = await send("GET_LIVE_TABS");
    if (res.ok && !state.modal && state.tab === "now" && !state.query) {
      state.liveTabs = res.tabs;
      render();
    }
  }, 500);
}
chrome.tabs.onCreated.addListener(updateLive);
chrome.tabs.onRemoved.addListener(updateLive);
chrome.tabs.onUpdated.addListener((id, c) => {
  if (c.status === "complete" || c.url || "audible" in c) updateLive();
});
chrome.runtime.onMessage.addListener((m) => {
  if (m.type === "DATA_UPDATED" && !state.modal) {
    state.tab = m.section || "compare";
    refreshData();
  }
});
refreshData();

function startTour() {
  if (state.locked || state.settings.presentationMode) return;
  tour(
    [
      [
        "now",
        '[data-now-view="tabs"]',
        "Your open tabs",
        "Live Tabs groups related pages. Drag a tab into another group to correct it. A protected row explains why the page was excluded.",
      ],
      [
        "now",
        '[data-action="enable-site"],[data-now-view="tabs"].unused',
        "Remember a reading position",
        "Use Enable site on a trusted article. Select a unique sentence before saving to mark it in green on return. Otherwise Trailmark estimates your place.",
      ],
      [
        "tree",
        '[data-action="branch"]',
        "Save one branch",
        "Open a link in a new tab to create a branch. Click − to fold it. Save branch selects the parent and its descendants.",
      ],
      [
        "tree",
        '[data-action="open-save-sheet"]',
        "Review before closing",
        "Save & Close opens a checklist. Name the session and add a question. Link-only tabs stay open.",
      ],
      [
        "saved",
        '[data-action="restore-min"],[data-action="load-demo"]',
        "Resume your work",
        "Resume opens key pages. Expand Saved pages to open just one. More contains Pin, Done and reminders. Try sample creates practice sessions.",
      ],
      [
        "saved",
        '[data-action="replay"]',
        "Research Replay",
        "Follow the saved path step by step. Use Edit notes to add your conclusion and link a comparison. Mark dead ends so you remember why a page failed.",
      ],
      [
        "compare",
        '[data-action="open-new-decision"]',
        "Revisit a decision",
        "New Comparison lets you set requirements. Change a budget to see what qualifies again. For shopping, click Remember price in the toolbar popup on a product page.",
      ],
      [
        "saved",
        '[data-action="backup"]',
        "Keep a portable copy",
        "Encrypted backup saves a file on your computer. Keep the passphrase separately. On the Vercel demo, open the extension popup and choose Show live view for this tab.",
      ],
    ],
    (tab) => {
      state.query = "";
      state.tab = tab === "tree" ? "now" : tab;
      state.nowView = tab === "tree" ? "tree" : "tabs";
      render();
    },
  );
}
