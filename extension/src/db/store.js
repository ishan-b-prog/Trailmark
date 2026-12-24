import { evaluateUrlPrivacy } from "../privacy/shield.js";
/**
 * Trailmark — Local IndexedDB Storage Layer
 * Versioned schema, permanent internal UUIDs, transactional writes,
 * recycle bin / undo support, and zero external requests.
 */

const DB_NAME = "TrailmarkDB";
const DB_VERSION = 1;

export const STORES = [
  "workspaces",
  "pages",
  "edges",
  "highlights",
  "decisions",
  "deadEnds",
  "reminders",
  "snapshots",
  "recycleBin",
  "meta",
];

let dbPromise = null;

export function uid(prefix = "tm") {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("workspaces")) {
        const ws = db.createObjectStore("workspaces", { keyPath: "id" });
        ws.createIndex("updatedAt", "updatedAt");
      }
      if (!db.objectStoreNames.contains("pages")) {
        const p = db.createObjectStore("pages", { keyPath: "id" });
        p.createIndex("workspaceId", "workspaceId");
        p.createIndex("hostname", "hostname");
        p.createIndex("savedAt", "savedAt");
      }
      if (!db.objectStoreNames.contains("edges")) {
        const ed = db.createObjectStore("edges", { keyPath: "id" });
        ed.createIndex("workspaceId", "workspaceId");
      }
      if (!db.objectStoreNames.contains("highlights")) {
        const h = db.createObjectStore("highlights", { keyPath: "id" });
        h.createIndex("workspaceId", "workspaceId");
        h.createIndex("pageId", "pageId");
      }
      if (!db.objectStoreNames.contains("decisions")) {
        const d = db.createObjectStore("decisions", { keyPath: "id" });
        d.createIndex("updatedAt", "updatedAt");
      }
      if (!db.objectStoreNames.contains("deadEnds")) {
        const de = db.createObjectStore("deadEnds", { keyPath: "id" });
        de.createIndex("hostname", "hostname");
      }
      if (!db.objectStoreNames.contains("reminders")) {
        db.createObjectStore("reminders", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("snapshots")) {
        const s = db.createObjectStore("snapshots", { keyPath: "id" });
        s.createIndex("workspaceId", "workspaceId");
      }
      if (!db.objectStoreNames.contains("recycleBin")) {
        db.createObjectStore("recycleBin", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAll(storeName) {
  const db = await openDB();
  const tx = db.transaction(storeName, "readonly");
  return reqToPromise(tx.objectStore(storeName).getAll());
}

export async function getById(storeName, id) {
  const db = await openDB();
  const tx = db.transaction(storeName, "readonly");
  return reqToPromise(tx.objectStore(storeName).get(id));
}

export async function put(storeName, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
  });
}

export async function putMany(storeName, values) {
  if (!values || values.length === 0) return [];
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    for (const v of values) store.put(v);
    tx.oncomplete = () => resolve(values);
    tx.onerror = () => reject(tx.error);
  });
}

export async function remove(storeName, id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearStore(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllData() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, "readwrite");
    for (const s of STORES) tx.objectStore(s).clear();
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export const DEFAULT_SETTINGS = {
  theme: "light", // 'light' | 'dark' | 'system'
  privacyMode: "balanced", // 'strict' | 'balanced' | 'extended'
  paused: false,
  presentationMode: false,
  saveRawSearchQueries: false,
  autoLockMinutes: 0,
  userExclusions: [],
  permittedMonitorOrigins: [],
  demoLoaded: false,
};

export async function getSettings() {
  const rec = await getById("meta", "settings");
  return { ...DEFAULT_SETTINGS, ...(rec?.value || {}) };
}

export async function saveSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await put("meta", { key: "settings", value: next });
  return next;
}

/**
 * Transactional Verified Save for a workspace and its pages.
 * Verifies persistence by reading back the saved count inside a follow-up check.
 */
export async function verifiedSaveWorkspace({
  workspace,
  pages = [],
  edges = [],
  createSnapshot = true,
}) {
  const db = await openDB();
  const now = Date.now();
  const ws = {
    ...workspace,
    id: workspace.id || uid("ws"),
    updatedAt: now,
    createdAt: workspace.createdAt || now,
    pageCount: pages.length,
  };

  const normalizedPages = pages.map((p) => ({
    ...p,
    id: p.id || uid("pg"),
    workspaceId: ws.id,
    savedAt: p.savedAt || now,
  }));

  const normalizedEdges = edges.map((e) => ({
    ...e,
    id: e.id || uid("ed"),
    workspaceId: ws.id,
  }));

  await new Promise((resolve, reject) => {
    const stores = ["workspaces", "pages", "edges", "snapshots"];
    const tx = db.transaction(stores, "readwrite");
    tx.objectStore("workspaces").put(ws);
    const pStore = tx.objectStore("pages");
    for (const p of normalizedPages) pStore.put(p);
    const eStore = tx.objectStore("edges");
    for (const e of normalizedEdges) eStore.put(e);
    if (createSnapshot) {
      tx.objectStore("snapshots").put({
        id: uid("snap"),
        workspaceId: ws.id,
        label: `Saved ${new Date(now).toLocaleString()}`,
        createdAt: now,
        pageIds: normalizedPages.map((p) => p.id),
        pagesPreview: normalizedPages,
      });
    }
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });

  // Verify saved record exists before caller closes any tab
  const verifyWs = await getById("workspaces", ws.id);
  const allPages = await getAll("pages");
  const savedForWs = allPages.filter((p) => p.workspaceId === ws.id);
  const verified =
    Boolean(verifyWs) &&
    normalizedPages.every((np) =>
      savedForWs.some((sp) => sp.id === np.id && sp.url === np.url),
    );
  if (!verified) {
    throw new Error("Save verification failed — keeping tabs open for safety.");
  }
  return { workspace: ws, pages: normalizedPages, verified: true };
}

// Atomic changes keep related rows together, including on quota failure.
export async function batch(write = {}, erase = {}) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, "readwrite");
    tx.oncomplete = () => resolve(true);
    tx.onabort = () => reject(tx.error || new Error("No changes committed"));
    try {
      for (const [name, ids] of Object.entries(erase))
        for (const id of ids) tx.objectStore(name).delete(id);
      for (const [name, rows] of Object.entries(write))
        for (const row of rows) tx.objectStore(name).put(row);
    } catch (e) {
      tx.abort();
      reject(e);
    }
  });
}
const related = ["pages", "edges", "highlights", "snapshots", "reminders"];
export async function bundle(workspaceId) {
  const workspace = await getById("workspaces", workspaceId);
  if (!workspace) throw Error("Workspace no longer exists");
  const payload = { workspace };
  for (const key of related)
    payload[key] = (await getAll(key)).filter(
      (r) => r.workspaceId === workspaceId,
    );
  return payload;
}
export async function moveWorkspaceToRecycleBin(
  workspaceId,
  permanent = false,
) {
  const payload = await bundle(workspaceId);
  const trash = {
    id: uid("trash"),
    type: "workspace",
    title: payload.workspace.name,
    deletedAt: Date.now(),
    payload,
  };
  const erase = { workspaces: [workspaceId] };
  for (const key of related) erase[key] = payload[key].map((r) => r.id);
  await batch(permanent ? {} : { recycleBin: [trash] }, erase);
  return trash;
}
export async function restoreFromRecycleBin(id) {
  const item = await getById("recycleBin", id);
  if (!item) return false;
  const write = { workspaces: [item.payload.workspace] };
  for (const k of related) write[k] = item.payload[k] || [];
  return batch(write, { recycleBin: [id] });
}
export async function fork(ids, name) {
  const pieces = await Promise.all(ids.map(bundle));
  const id = uid("ws"),
    now = Date.now();
  const base = pieces[0].workspace;
  if (pieces.some((x) => x.workspace.isPrivate))
    throw Error("Unlock privately instead");
  const pages = [],
    edges = [],
    highlights = [];
  for (const part of pieces) {
    const map = new Map(part.pages.map((p) => [p.id, uid("pg")]));
    const clone = (x) => ({ ...x, id: uid("row"), workspaceId: id });
    pages.push(...part.pages.map((p) => ({ ...clone(p), id: map.get(p.id) })));
    edges.push(
      ...part.edges.map((e) => ({
        ...clone(e),
        fromPageId: map.get(e.fromPageId),
        toPageId: map.get(e.toPageId),
      })),
    );
    highlights.push(
      ...part.highlights.map((h) => ({
        ...clone(h),
        pageId: map.get(h.pageId),
      })),
    );
  }
  await batch({
    workspaces: [
      {
        ...base,
        id,
        name,
        createdAt: now,
        updatedAt: now,
        pageCount: pages.length,
        tags: [...new Set(pieces.flatMap((p) => p.workspace.tags || []))],
        futureNote: pieces
          .map((p) => p.workspace.futureNote)
          .filter(Boolean)
          .join(" · "),
        unresolved: pieces
          .map((p) => p.workspace.unresolved)
          .filter(Boolean)
          .join(" · "),
      },
    ],
    pages,
    edges,
    highlights,
  });
}
// Forget also clears derived data. Encrypted vaults cannot be inspected by this routine.
export async function purge({ host, cutoff, id }) {
  const data = await exportAllData(true);
  const hit = (r) => {
    if (cutoff)
      return (
        Math.max(
          r.savedAt || 0,
          r.updatedAt || 0,
          r.createdAt || 0,
          r.deletedAt || 0,
          r.triedAt || 0,
          r.at || 0,
        ) >= cutoff
      );
    if (id) return r.id === id || r.pageId === id;
    let h = r.hostname;
    try {
      h = new URL(r.url || r.pageUrl).hostname;
    } catch {}
    return !!host && (h === host || h?.endsWith("." + host));
  };
  const erase = {},
    write = { workspaces: [] };
  const pages = data.pages.filter(hit),
    ids = new Set(pages.map((p) => p.id)),
    ws = new Set(pages.map((p) => p.workspaceId));
  const drop = (k, f) => (erase[k] = data[k].filter(f).map((x) => x.id));
  if (cutoff)
    for (const w of data.workspaces)
      if (!w.isPrivate && w.createdAt >= cutoff) ws.add(w.id);
  drop("pages", hit);
  drop("edges", (e) => ids.has(e.fromPageId) || ids.has(e.toPageId) || hit(e));
  drop("highlights", (h) => ids.has(h.pageId) || hit(h));
  drop(
    "snapshots",
    (s) => ws.has(s.workspaceId) || hit(s) || (s.pagesPreview || []).some(hit),
  );
  drop("reminders", (r) => ws.has(r.workspaceId) || hit(r));
  drop("deadEnds", hit);
  drop(
    "recycleBin",
    (t) =>
      !t.payload.workspace.isPrivate &&
      (hit(t) ||
        (t.payload.pages || []).some(hit) ||
        (t.payload.highlights || []).some(hit)),
  );
  erase.workspaces = [];
  write.pages = [];
  for (const w of data.workspaces.filter((w) => ws.has(w.id))) {
    const left = data.pages.filter(
      (p) => p.workspaceId === w.id && !ids.has(p.id),
    );
    if (!left.length) erase.workspaces.push(w.id);
    else {
      write.workspaces.push({
        ...w,
        pageCount: left.length,
        whereStopped: "",
        tags: [],
        description: "",
      });
      write.pages.push(...left.map((p) => ({ ...p, intent: "", trail: [] })));
    }
  }
  if (host || cutoff)
    write.pages.push(
      ...data.pages
        .filter(
          (p) =>
            !ws.has(p.workspaceId) &&
            (p.trail?.some(hit) || p.intent?.includes(host)),
        )
        .map((p) => ({ ...p, trail: [], intent: "" })),
    );
  drop(
    "decisions",
    (d) =>
      hit(d) ||
      d.alternatives.some((a) => hit(a) || (a.sources || []).some(hit)) ||
      d.history?.some((v) => v.alternatives?.some((a) => a.sources?.some(hit))),
  );
  erase.meta = data.meta
    .filter(
      (m) =>
        (m.key === "pendingClip" || m.key.startsWith("listing:")) &&
        hit(m.value),
    )
    .map((m) => m.key);
  await batch(write, erase);
  return Object.values(erase).flat().length;
}
export const forgetLastMinutes = (m) =>
  purge({ cutoff: Date.now() - m * 60000 });
export const forgetByHostname = (host) => purge({ host });
export async function getDataInventory() {
  const [
    workspaces,
    pages,
    highlights,
    decisions,
    deadEnds,
    reminders,
    snapshots,
    recycleBin,
  ] = await Promise.all([
    getAll("workspaces"),
    getAll("pages"),
    getAll("highlights"),
    getAll("decisions"),
    getAll("deadEnds"),
    getAll("reminders"),
    getAll("snapshots"),
    getAll("recycleBin"),
  ]);
  let estimatedBytes = 0;
  try {
    const blob = JSON.stringify({
      workspaces,
      pages,
      highlights,
      decisions,
      deadEnds,
      reminders,
      snapshots,
    });
    estimatedBytes = new Blob([blob]).size;
  } catch {
    estimatedBytes = 0;
  }
  return {
    workspaces: workspaces.length,
    privateWorkspaces: workspaces.filter((w) => w.isPrivate).length,
    pages: pages.length,
    highlights: highlights.length,
    decisions: decisions.length,
    deadEnds: deadEnds.length,
    reminders: reminders.length,
    snapshots: snapshots.length,
    recycleBin: recycleBin.length,
    estimatedBytes,
  };
}

export async function exportAllData(internal = false) {
  const out = {
    exportedAt: new Date().toISOString(),
    app: "Trailmark",
    version: "1.7.0",
  };
  for (const s of STORES) {
    out[s] = await getAll(s);
  }
  if (!internal) out.meta = [];
  return out;
}

export async function importAllData(dump) {
  if (dump?.app !== "Trailmark" || !Array.isArray(dump.workspaces))
    throw Error("Invalid backup");
  const settings = await getSettings();
  const validate = (v, depth = 0) => {
    if (depth > 18) throw Error("Invalid nesting");
    if (!v || typeof v !== "object") return;
    for (const [k, x] of Object.entries(v)) {
      if (["__proto__", "constructor", "prototype"].includes(k))
        throw Error("Invalid field");
      if (
        (k === "id" || k.endsWith("Id") || k === "key") &&
        x != null &&
        !/^[\w.-]{1,150}$/.test(String(x))
      )
        throw Error("Invalid ID");
      if (
        ["min", "max", "step", "pageCount"].includes(k) &&
        !Number.isFinite(Number(x))
      )
        throw Error("Invalid numeric field");
      if (["url", "pageUrl"].includes(k) && x) {
        const ev = evaluateUrlPrivacy(x, settings);
        if (!ev.allowed) throw Error("Blocked address in backup");
        v[k] = ev.cleanUrl;
      }
      validate(x, depth + 1);
    }
  };
  const write = {};
  for (const k of STORES.filter((s) => s !== "meta")) {
    if (!Array.isArray(dump[k])) throw Error("Incomplete backup");
    validate(dump[k]);
    for (const r of dump[k]) {
      if (typeof r?.id !== "string") throw Error("Missing ID");
      if (k === "pages" && typeof r.title !== "string")
        throw Error("Invalid page");
      if (k === "workspaces" && typeof r.name !== "string")
        throw Error("Invalid workspace");
      if (
        k === "decisions" &&
        (!Array.isArray(r.alternatives) || !Array.isArray(r.constraints))
      )
        throw Error("Invalid comparison");
    }
    write[k] = dump[k];
  }
  return batch(write);
}

export function exportAsMarkdown({
  workspaces,
  pages,
  highlights,
  decisions,
  deadEnds,
}) {
  const lines = [
    "# Trailmark Research Export",
    "",
    `Exported: ${new Date().toLocaleString()}`,
    "",
  ];
  for (const ws of workspaces.filter((w) => !w.isPrivate)) {
    lines.push(`## Workspace: ${ws.name}`);
    if (ws.futureNote) lines.push(`> Note for future me: ${ws.futureNote}`);
    if (ws.whereStopped)
      lines.push(`- **Where you stopped:** ${ws.whereStopped}`);
    if (ws.unresolved) lines.push(`- **Still unresolved:** ${ws.unresolved}`);
    const wsPages = pages.filter((p) => p.workspaceId === ws.id);
    lines.push("", "### Saved Pages");
    for (const p of wsPages) {
      lines.push(
        `- [${p.title || p.url}](${p.url}) — *${p.status}*${p.intent ? ` (${p.intent})` : ""}`,
      );
    }
    const wsHl = highlights.filter((h) => h.workspaceId === ws.id);
    if (wsHl.length) {
      lines.push("", "### Highlights");
      for (const h of wsHl) lines.push(`- "${h.text}"`);
    }
    lines.push("");
  }
  if (decisions.length) {
    lines.push("## Decisions");
    for (const d of decisions) {
      lines.push(`### ${d.title} (${d.category})`);
      for (const opt of d.alternatives || []) {
        lines.push(
          `- **${opt.name}** — ${opt.originalDecision || opt.status || "undecided"} · ${JSON.stringify(opt.values || {})}${opt.reason ? `: ${opt.reason}` : ""}`,
        );
      }
      lines.push("");
    }
  }
  if (deadEnds.length) {
    lines.push("## Dead Ends");
    for (const de of deadEnds) {
      lines.push(`- **${de.title}** — Rejected: ${de.reason}`);
    }
  }
  return lines.join("\n");
}

/**
 * Generate a clean, standalone, printable HTML Research Report
 * styled in Trailmark's calm green theme (no external requests).
 */
export function exportAsHtmlReport({
  workspaces,
  pages,
  highlights,
  decisions,
  deadEnds,
}) {
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const pubWs = workspaces.filter((w) => !w.isPrivate);
  const wsHtml = pubWs
    .map((ws) => {
      const wsPages = pages.filter((p) => p.workspaceId === ws.id);
      const wsHl = highlights.filter((h) => h.workspaceId === ws.id);
      return `
      <section class="card">
        <h2>${esc(ws.name)}</h2>
        ${ws.futureNote ? `<p class="note"><strong>Note for future me:</strong> ${esc(ws.futureNote)}</p>` : ""}
        ${ws.whereStopped ? `<p><strong>Where you stopped:</strong> ${esc(ws.whereStopped)}</p>` : ""}
        ${ws.unresolved ? `<p><strong>Still unresolved:</strong> ${esc(ws.unresolved)}</p>` : ""}
        ${wsPages.length ? `<h3>Saved Pages (${wsPages.length})</h3><ul>${wsPages.map((p) => `<li><a href="${esc(p.url)}">${esc(p.title || p.url)}</a> <span class="badge">${esc(p.status)}</span>${p.intent ? ` — <em>${esc(p.intent)}</em>` : ""}</li>`).join("")}</ul>` : ""}
        ${wsHl.length ? `<h3>Highlights (${wsHl.length})</h3>${wsHl.map((h) => `<blockquote>${esc(h.text)}</blockquote>`).join("")}` : ""}
      </section>
    `;
    })
    .join("");

  const decHtml = decisions
    .map(
      (d) => `
    <section class="card">
      <h2>${esc(d.title)} <span class="badge">${esc(d.category)}</span></h2>
      <p>${esc(d.summary || "")}</p>
      <table>
        <thead><tr><th>Option</th><th>Original Decision</th><th>Notes</th></tr></thead>
        <tbody>${(d.alternatives || []).map((a) => `<tr><td><strong>${esc(a.name)}</strong></td><td>${esc(a.originalDecision || a.status || "shortlisted")}</td><td>${esc(a.note || "")} ${esc(JSON.stringify(a.values || {}))}</td></tr>`).join("")}</tbody>
      </table>
    </section>
  `,
    )
    .join("");

  const deHtml = deadEnds.length
    ? `<section class="card"><h2>Dead Ends (${deadEnds.length})</h2><ul>${deadEnds.map((de) => `<li><strong>${esc(de.title)}</strong> — ${esc(de.reason)}</li>`).join("")}</ul></section>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Trailmark Research Report</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; background: #f6f8f6; color: #122119; margin: 0; padding: 36px 20px; line-height: 1.55; }
  .wrap { max-width: 820px; margin: 0 auto; }
  header { margin-bottom: 28px; padding-bottom: 16px; border-bottom: 2px solid #e4f2ea; }
  h1 { margin: 0; font-size: 28px; color: #134e35; letter-spacing: -0.02em; }
  .meta { color: #64786c; font-size: 13px; margin-top: 6px; }
  .card { background: #fff; border-radius: 14px; padding: 20px 24px; margin-bottom: 18px; box-shadow: 0 1px 3px rgba(18,33,25,0.06); }
  h2 { margin: 0 0 8px; font-size: 19px; color: #122119; }
  h3 { margin: 16px 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; color: #1b6b4a; }
  a { color: #1b6b4a; text-decoration: none; } a:hover { text-decoration: underline; }
  .note { background: #e4f2ea; padding: 10px 14px; border-radius: 8px; }
  blockquote { margin: 8px 0; padding: 8px 14px; border-left: 3px solid #1b6b4a; background: #f6f8f6; color: #43574b; }
  .badge { font-size: 11px; background: #e4f2ea; color: #134e35; padding: 2px 8px; border-radius: 99px; font-weight: 600; vertical-align: middle; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13.5px; }
  th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #e6ece7; }
  th { background: #f1f5f1; color: #43574b; }
  @media print { body { background: #fff; padding: 0; } .card { box-shadow: none; border: 1px solid #dce5de; } }
</style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>Trailmark Research Report</h1>
      <div class="meta">Generated ${esc(new Date().toLocaleString())} · Local-first export (private encrypted vaults excluded)</div>
    </header>
    ${wsHtml || "<p>No public workspaces exported.</p>"}
    ${decHtml}
    ${deHtml}
  </div>
</body>
</html>`;
}
