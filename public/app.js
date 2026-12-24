import { tour } from "./tour.js";
import { bindReplay, replayMarkup } from "./replay.js";
import { samples, page } from "./demo.js";
import { group } from "./groups.js";
import {
  evaluateUrlPrivacy as safe,
  escapeHtml as e,
  detectSensitiveText,
} from "./shield.js";
const $ = (s) => document.querySelector(s),
  root = $("#root"),
  dia = $("dialog"),
  uid = () => crypto.randomUUID();
const icon = (n, size = 18) =>
  `<svg width="${size}" height="${size}" aria-hidden="true"><use href="icons.svg#${n}"/></svg>`;
const btn = (a, txt, ic = "", cls = "", id = "", tip = "") =>
  `<button data-action="${a}" data-id="${e(id)}" class="${cls}" title="${e(tip || txt)}" aria-label="${e(tip || txt)}">${ic ? icon(ic) : ""}${e(txt)}</button>`;
const tools = (a, ic, tip, id) => btn(a, "", ic, "tool", id, tip);
const fmt = (n) =>
  "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const age = (t) => {
  const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
  return m < 1
    ? "Just now"
    : m < 60
      ? m + " min ago"
      : m < 1440
        ? Math.floor(m / 60) + " hr ago"
        : m < 2880
          ? "Yesterday"
          : Math.floor(m / 1440) + " days ago";
};
const styles = {
  Development: ["code-xml", "green"],
  Design: ["pen-tool", "purple"],
  Study: ["graduation-cap", "blue"],
  Travel: ["plane", "orange"],
  Shopping: ["shopping-bag", "rose"],
  Reading: ["book-open", "teal"],
  Research: ["microscope", "blue"],
  Entertainment: ["play", "rose"],
  Careers: ["briefcase-business", "teal"],
  Sports: ["trophy", "orange"],
};
const theme = (g) => styles[g] || ["folder", "green"];
const dot = (g) => `<i class="dot ${theme(g)[1]}"></i>`;
const tile = (g) =>
  `<span class="tile ${theme(g)[1]}">${icon(theme(g)[0], 20)}</span>`;
const host = (url) => new URL(url).hostname.replace(/^www\./, "");
const mark = (p) =>
  p.icon && /^[a-z0-9]+$/.test(p.icon) && /^#[a-f0-9]{6}$/i.test(p.color)
    ? `<span class="brandicon" style="--sym:url(media/${p.icon}.svg);--brand:${p.color}"></span>`
    : `<span class="initial">${e(host(p.url)[0].toUpperCase())}</span>`;
const blank = () => ({ tabs: [], saved: [], lists: [], demo: false });
let db,
  active = "Now",
  chosen = "",
  filter = "",
  q = "",
  layout = "grid",
  sub = "Pages",
  undo,
  sort = "total",
  only = false,
  favourites = false;
let timer,
  drag = "";
function toast(msg) {
  clearTimeout(timer);
  $("#toast").textContent = msg;
  $("#toast").className = "show";
  timer = setTimeout(() => ($("#toast").className = ""), 3500);
}
function leaveDemo() {
  db.tabs = db.tabs.filter((p) => !p.sample);
  db.saved = db.saved.filter((w) => !w.sample);
  db.lists = db.lists
    .filter((l) => !l.sample || l.offers.some((o) => !o.sample))
    .map((l) => ({
      ...l,
      sample: false,
      offers: l.offers.filter((o) => !o.sample),
    }));
  db.demo = false;
}
function write() {
  try {
    localStorage.setItem("trailmark.v2", JSON.stringify(db));
    return true;
  } catch {
    toast("Could not save on this device. Export your data before refreshing.");
    return false;
  }
}
function commit(msg) {
  if (write()) toast(msg);
  render();
}
function reset() {
  filter = q = chosen = "";
  sub = "Pages";
  favourites = false;
  only = false;
}
const groups = () => [...new Set(db.tabs.map((t) => t.group))];
const matches = (...values) =>
  values.join(" ").toLowerCase().includes(q.toLowerCase().trim());
const jump = (p, text) =>
  `<a href="${e(p.url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
function empty(title, copy, action, label) {
  return `<div class="empty card">${icon("trees", 38)}<h2>${e(title)}</h2><p>${e(copy)}</p>${btn(action, label, "plus", "primary")}</div>`;
}
function render() {
  const gs = groups();
  const counts = [db.tabs.length, db.saved.length, db.lists.length];
  root.innerHTML = `<aside><div class="logo"><img src="logo.svg" width="36" alt="">Trailmark</div>
 <nav>${["Now", "Saved", "Compare"].map((x, i) => `<button class="${active === x ? "on" : ""}" data-action="nav" data-id="${x}">${icon(["panels-top-left", "bookmark", "columns-3"][i], 19)}${x}<small>${counts[i]}</small></button>`).join("")}</nav>
 <div class="side"><div class="eyebrow">Tab groups</div>${
   gs
     .slice(0, 9)
     .map(
       (g) =>
         `<button data-action="filter" data-id="${e(g)}" class="${filter === g ? "on" : ""}">${dot(g)}${e(g)}<small>${db.tabs.filter((x) => x.group === g).length}</small></button>`,
     )
     .join("") || "<p>Groups appear as you add links.</p>"
 }</div>
 <div class="foot">${btn("extension", "Install extension", "puzzle")}${btn("settings", "Settings & data", "settings-2")}<div class="private">${icon("shield-check", 16)} Local storage</div></div></aside>
 <main><header><div class="search">${icon("search", 18)}<input id="search" aria-label="Search this section" value="${e(q)}" placeholder="Search ${active === "Now" ? "tabs and groups" : active === "Saved" ? "sessions and notes" : "products and stores"}…"><kbd>Ctrl K</kbd></div><div class="row">${btn("tour", "Tour", "", "outline")}${btn("extension", "Get Trailmark", "puzzle", "primary")}${db.demo ? btn("demo", "Demo data", "flask-conical", "sample") : ""}${tools("theme", document.body.className ? "sun" : "moon", "Switch theme")}${tools("settings", "settings-2", "Settings & data")}</div></header><section id="view"></section></main>`;
  view();
}
function startHere() {
  const copy = {
    Now: [
      "Try the web demo",
      "Click Tour to explore the controls. Already installed? Click the pinned Trailmark icon → Show live view.",
    ],
    Saved: [
      "Follow a session",
      "Select a session on the left. Research Replay walks through its saved pages. Resume opens the next page.",
    ],
    Compare: [
      "Explore a sample decision",
      "Change the budget to see which offers qualify. For visit prices, select Remember price in the extension on a supported listing.",
    ],
  }[active];
  if (localStorage["tm.help17." + active]) return "";
  return `<div class="walkthrough"><div><strong>${copy[0]}</strong><p>${copy[1]}</p></div><div class="row">${active === "Now" && db.saved.length ? btn("show-replay", "Try Research Replay", "play", "primary") : ""}${btn("dismiss-help", "Got it", "", "outline")}</div></div>`;
}
function webReplay(w, step = 0) {
  const steps = w.items.map((p, i) => ({
    title: p.title,
    kind: "Page",
    context: host(p.url),
    sections: [
      ["Reading progress", p.progress ? p.progress + "% read" : "Saved link"],
    ],
    page: p,
  }));
  if (w.highlights?.length)
    steps.push({
      title: "Saved highlights",
      kind: "Evidence",
      sections: w.highlights.map((x) => ["Highlight", x]),
    });
  if (w.sample && w.name === "Frontend research") {
    steps.push({
      title: "Measure first",
      kind: "Decision",
      context: "Example research notes",
      sections: [
        [
          "Evidence",
          "The profiler showed that filtering the list took longer than rendering the toolbar.",
        ],
        [
          "Rejected · Memoize every component",
          "The toolbar was already fast. Extra caching would complicate the code.",
        ],
      ],
    });
  }
  steps.push({
    kind: "Outcome",
    title: "Where you left off",
    context: w.name,
    sections: [
      [
        "Conclusion",
        w.conclusion ||
          (w.sample && w.name === "Frontend research"
            ? "Focus the next test on list filtering."
            : ""),
      ],
      ["Open question", w.unresolved],
      ["Next step", w.note || "Add a session note to capture the next step."],
    ],
  });
  form(
    w.name,
    replayMarkup(steps, step, e, (x) =>
      x.page ? jump(x.page, "Open page ↗") : "",
    ),
    "",
  );
  bindReplay(dia, (i) => {
    webReplay(w, i);
    dia.querySelector("[aria-current=step]").focus({ preventScroll: true });
  });
  dia.querySelector("[aria-current=step]").focus({ preventScroll: true });
}
function view() {
  const n = active === "Now",
    s = active === "Saved";
  const title = n
    ? "Your workspace"
    : s
      ? "Saved sessions"
      : "Price comparison";
  const helper = n
    ? `${db.tabs.length} links across ${groups().length} groups`
    : s
      ? "Pick up where you left off."
      : "Compare the full cost across stores.";
  $("#view").innerHTML =
    `<div class="hero"><div><h1>${title}</h1><p>${helper}</p></div></div>${startHere()}${n ? now() : s ? saved() : compare()}`;
}
function now() {
  const list = db.tabs.filter(
    (p) => (!filter || p.group === filter) && matches(p.title, p.group, p.url),
  );
  const gs = [...new Set(list.map((p) => p.group))];
  return `<div class="toolbar"><div class="row"><h2>${filter ? e(filter) : "Tab groups"}</h2>${filter ? btn("reset", "All groups", "x", "quiet") : `<span class="count">${gs.length}</span>`}</div><div class="row">${tools("layout", layout === "grid" ? "list" : "layout-grid", "Change layout")}${btn("import", "Import", "download", "outline")}${btn("add", "Add link", "plus", "primary")}</div></div>
 <div class="grid ${layout}">${
   gs
     .map((g) => {
       const tabs = list.filter((x) => x.group === g);
       return `<article class="card group" data-group="${e(g)}"><div class="row heading">${tile(g)}<h3>${e(g)}</h3><span class="count">${tabs.length}</span><span class="push"></span>${tools("save", "bookmark", "Save session", g)}${tools("manage", "ellipsis", "Manage group", g)}</div>
 ${tabs.map((p) => `<div class="link" draggable="true" data-page="${p.id}">${mark(p)}${jump(p, `<strong>${e(p.title)}</strong><small>${e(host(p.url))}${db.tabs.some((t) => t.id !== p.id && t.url === p.url) ? " · Duplicate" : ""}</small>`)}${tools("edit", "ellipsis", "Edit or move link", p.id)}</div>`).join("")}</article>`;
     })
     .join("") ||
   empty(
     q ? "No matching links" : "Start a group",
     q
       ? "Try a different title or website."
       : "Paste a URL or import a selection from your browser.",
     q ? "reset" : "add",
     q ? "Clear search" : "Add a link",
   )
 }</div>`;
}
function saved() {
  const sessions = db.saved.filter(
    (w) =>
      (!favourites || w.star) &&
      matches(w.name, w.note, ...w.items.map((p) => p.title + " " + p.url)),
  );
  const w = sessions.find((x) => x.id === chosen) || sessions[0];
  return `<div class="toolbar"><div class="row">${btn("all", "All sessions", "", "chip " + (!favourites ? "on" : ""))}${btn("stars", "Starred", "star", "chip " + (favourites ? "on" : ""))}</div>${btn("import", "Import", "download", "outline")}</div>
 ${
   w
     ? `<div class="split"><div class="sessions">${sessions.map((x) => `<button data-action="session" data-id="${x.id}" class="session ${w === x ? "selected" : ""}">${tile(x.items[0]?.group)}<span><strong>${e(x.name)}</strong><small>${x.items.length} pages · ${age(x.at)}</small></span>${x.star ? icon("star", 15) : ""}</button>`).join("")}</div>
 <article class="card details"><div class="heading row"><h2>${e(w.name)}</h2><span class="push"></span>${btn("star", "", "star", w.star ? "tool starred" : "tool", w.id, w.star ? "Unstar" : "Star")}${tools("session-edit", "ellipsis", "Manage session", w.id)}</div>
 <div class="resume"><div class="eyebrow">${icon("flag", 14)} Next step</div><p>${e(w.note || "Resume your last page or leave a note for your next visit.")}</p>
 <div class="row">${w.items.length ? btn("continue", "Resume", "play", "primary", w.id) + btn("replay", "Research Replay", "", "outline", w.id) : ""}${btn("session-edit", "Edit note", "pencil", "quiet", w.id)}</div></div>
 <div class="row subtabs">${["Pages", "Highlights", "History"].map((t) => btn("sub", t + (t === "Pages" ? " (" + w.items.length + ")" : ""), "", t === sub ? "current" : "", t)).join("")}</div>
 ${sub === "Pages" ? w.items.map((p, i) => `<div class="link">${mark(p)}${jump(p, `<strong>${e(p.title)}</strong><small>${e(host(p.url))}</small>`)}${p.progress ? `<span class="meter"><b style="width:${+p.progress}%"></b></span><small>${+p.progress}%</small>` : "<small>Unread</small>"}${tools("progress", "circle-check", "Update progress", w.id + ":" + i)}</div>`).join("") : sub === "History" ? `<p>Saved ${new Date(w.at).toLocaleString()}</p>${(w.history || []).map((x) => `<p>${e(x)}</p>`).join("")}` : `${btn("highlight", "Add highlight", "plus", "outline", w.id)}${(w.highlights || []).map((x) => `<blockquote>${e(x)}</blockquote>`).join("")}`}
 </article></div>`
     : empty(
         "No sessions here",
         "Bookmark a tab group in Now to keep its pages together.",
         "go",
         "Browse groups",
       )
 }`;
}
const total = (o) => o.price + o.delivery - o.discount;
function compare() {
  const lists = db.lists.filter((l) =>
    matches(l.name, l.variant, ...l.offers.map((o) => o.name)),
  );
  const l = lists.find((l) => l.id === chosen) || lists[0];
  if (!l)
    return empty(
      q ? "No results" : "Compare the same item across stores",
      "Track delivery charges and discounts for one variant at a time.",
      q ? "reset" : "product",
      q ? "Clear search" : "Add a product",
    );
  const available = l.offers
      .filter((o) => o.stock)
      .sort((a, b) => total(a) - total(b)),
    best = available[0];
  const offers = l.offers
    .filter((o) => !only || (o.stock && total(o) <= l.budget))
    .sort((a, b) =>
      sort === "total"
        ? Number(b.stock) - Number(a.stock) || total(a) - total(b)
        : b.at - a.at,
    );
  return `<div class="toolbar"><div class="row"><select id="product" aria-label="Choose comparison">${lists.map((x) => `<option value="${x.id}" ${l === x ? "selected" : ""}>${e(x.name)}</option>`).join("")}</select>${tools("product", "plus", "New comparison")}</div><div class="row">${btn("import", "Import", "download", "outline")}${btn("offer", "Add offer", "plus", "primary", l.id)}</div></div>
 <article class="card product row">${l.photo ? '<img alt="Illustrative headphones" src="sound.webp">' : tile("Shopping")}<div class="grow"><h2>${e(l.name)} ${tools("product", "pencil", "Edit product", l.id)}</h2><p>${e(l.variant)} · ${l.offers.length} offers</p>${best ? `<small class="positive">${icon("trending-down", 16)} Best total ${fmt(total(best))} at ${e(best.name)}</small>` : ""}</div>
 <div class="budget"><div class="row">Budget <strong>${fmt(l.budget)}</strong></div><input aria-label="Budget" type="range" id="budget" data-id="${l.id}" min="0" max="${Math.max(l.original * 2, l.budget, 10000, ...l.offers.map(total))}" step="1" value="${l.budget}"><small>${available.filter((o) => total(o) <= l.budget).length} of ${available.length} available offers within budget</small></div></article>
 <div class="toolbar"><div class="row"><h2>Store offers</h2>${l.offers.some((o) => o.sample) ? "<small>Sample prices included</small>" : ""}</div><div class="row"><label class="row"><input type="checkbox" id="only" ${only ? "checked" : ""}> Within budget</label><select id="sort" aria-label="Sort offers"><option value="total">Lowest total</option><option value="new" ${sort === "new" ? "selected" : ""}>Recently updated</option></select></div></div>
 <div class="card scroll"><table><thead><tr>${["Store", "List price", "Delivery", "Discount", "Final price", "Status", ""].map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>
 ${offers
   .map((o) => {
     const n = total(o),
       ok = o.stock && n <= l.budget;
     return `<tr class="${best === o ? "best" : ""}"><td><div class="row"><span class="store">${e(o.name[0])}</span><div>${jump(o, `<strong>${e(o.name)} ${icon("arrow-up-right", 13)}</strong>`)}<small>${o.sample ? "Example · " : ""}${age(o.at)}</small></div></div></td><td>${fmt(o.price)}</td><td>${o.delivery ? fmt(o.delivery) : "Free"}</td><td>${o.discount ? "−" + fmt(o.discount) : "—"}</td><td><strong>${fmt(n)}</strong></td><td><span class="badge ${ok ? "green" : "orange"}">${!o.stock ? "Out of stock" : !ok ? "Over budget" : n > l.original ? "Reconsider" : best === o ? "Best price" : "Within budget"}</span></td><td>${tools("offer", "ellipsis", "Edit offer or view history", l.id + ":" + o.id)}</td></tr>`;
   })
   .join(
     "",
   )}</tbody></table>${!offers.length ? '<p class="pad">No matching offers. Add a price or adjust the budget filter.</p>' : ""}</div>
 <p class="hint">${icon("info", 15)} Totals include delivery and your discounts. Verify the variant and checkout price before buying.</p>`;
}
const field = (name, label, v = "", extra = "required") =>
  `<label>${e(label)}<input name="${name}" value="${e(v)}" maxlength="300" ${extra}></label>`;
const num = (name, label, v, min = 0, max = 1e10) =>
  field(
    name,
    label,
    v,
    `type="number" min="${min}" max="${max}" step="0.01" required`,
  );
function form(title, html, save, fn, del) {
  dia.innerHTML = `<form><div class="row"><h2 class="grow">${e(title)}</h2><button type="button" data-close aria-label="Cancel">${icon("x")}</button></div>${html}<div role="alert" class="danger"></div><div class="row">${del ? '<button type="button" class="danger" data-delete>Delete</button>' : ""}<span class="push"></span>${save ? `<button class="primary">${e(save)}</button>` : ""}</div></form>`;
  const f = dia.querySelector("form");
  dia.querySelector("[data-close]").onclick = () => dia.close();
  if (del)
    dia.querySelector("[data-delete]").onclick = () => {
      if (confirm("Delete this record from this browser?")) {
        del();
        dia.close();
        commit("Deleted");
      }
    };
  f.onsubmit = (ev) => {
    ev.preventDefault();
    try {
      const output = fn?.(Object.fromEntries(new FormData(f)));
      dia.close();
      if (output) commit(output);
    } catch (error) {
      f.querySelector("[role=alert]").textContent = error.message;
    }
  };
  if (!dia.open) dia.showModal();
}
function publicUrl(url) {
  const u = safe(url);
  if (!u.allowed)
    throw Error(
      "Use a public http or https page without personal details or search parameters.",
    );
  return u.cleanUrl;
}
function clean(t) {
  if (!String(t).trim() || detectSensitiveText(t).length)
    throw Error("Enter a non-sensitive name or note.");
  return String(t).trim().slice(0, 1000);
}
function exportFile() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ app: "Trailmark Web", ...db })], {
      type: "application/json",
    }),
  );
  a.download = "Trailmark-workspace.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function offerForm(l, o, source) {
  const item = source || o || {};
  form(
    "Store offer",
    `<p>${e(l.name)} · ${e(l.variant)}. Confirm the same variant and that you qualify for the discount.</p>` +
      field("name", "Store", item.name) +
      field("url", "Product link", item.url, 'type="url" required') +
      num("price", "Price before extra discounts (₹)", item.price, 0.01) +
      num("delivery", "Delivery and fees (₹)", item.delivery || 0) +
      num("discount", "Applicable discount (₹)", item.discount || 0) +
      `<label class="row"><input name="stock" type="checkbox" ${item.stock !== false ? "checked" : ""}> In stock</label>${item.history?.length ? "<strong>Previous total</strong>" : ""}${(
        item.history || []
      )
        .slice(0, 1)
        .map(
          (x) =>
            `<small>${e(new Date(x.at).toLocaleString())} · ${fmt(x.total)}</small>`,
        )
        .join("")}`,
    "Save offer",
    (v) => {
      const next = {
        id: o?.id || uid(),
        name: clean(v.name),
        url: publicUrl(v.url),
        price: +v.price,
        delivery: +v.delivery,
        discount: +v.discount,
        stock: !!v.stock,
        at: Date.now(),
        history: o ? [{ total: total(o), at: o.at }] : [],
      };
      if (next.discount > next.price)
        throw Error("Discount exceeds the listed price.");
      if (o) Object.assign(o, next);
      else l.offers.push(next);
      chosen = l.id;
      q = "";
      only = false;
      return "Offer saved";
    },
    o ? () => (l.offers = l.offers.filter((a) => a !== o)) : null,
  );
}
const valid = (k) => Number.isFinite(k) && k >= 0 && k <= 1e10;
function receive(data) {
  try {
    if (!data || typeof data !== "object") throw Error();
    const incoming = blank();
    let skipped = 0;
    function readPage(p) {
      const url = publicUrl(p.url),
        title = clean(p.title || host(url));
      return {
        ...page(
          title,
          url,
          p.group && p.group !== "General"
            ? clean(p.group)
            : group(host(url), title),
          "",
          "",
          Math.min(
            100,
            Math.max(0, Number(p.progress ?? p.scrollPercent) || 0),
          ),
        ),
        sample: p.sample === true,
      };
    }
    function readPages(list) {
      return list.flatMap((p) => {
        try {
          return [readPage(p)];
        } catch {
          skipped++;
          return [];
        }
      });
    }
    if (data.app === "Trailmark") {
      for (const w of data.workspaces.filter(
        (w) => !w.isPrivate && !String(w.id).startsWith("ws_demo_"),
      )) {
        const items = readPages(
          data.pages.filter((p) => p.workspaceId === w.id),
        );
        if (items.length)
          incoming.saved.push({
            id: uid(),
            name: clean(w.name),
            items,
            note: String(w.futureNote || ""),
            conclusion: String(w.conclusion || ""),
            unresolved: String(w.unresolved || ""),
            at: +w.updatedAt || Date.now(),
            highlights: (data.highlights || [])
              .filter(
                (h) =>
                  h.workspaceId === w.id &&
                  items.some((p) => p.url === h.pageUrl) &&
                  !detectSensitiveText(h.text).length,
              )
              .map((h) => String(h.text)),
          });
      }
    } else if (["Trailmark Web", "Trailmark Companion"].includes(data.app)) {
      incoming.tabs = readPages(data.tabs || []);
      for (const w of data.saved || []) {
        const items = readPages(w.items);
        if (items.length)
          incoming.saved.push({
            id: uid(),
            sample: w.sample === true,
            name: clean(w.name),
            items,
            note: String(w.note || ""),
            at: +w.at || Date.now(),
            star: !!w.star,
            history: (w.history || []).map(String),
            highlights: (w.highlights || []).map(String),
          });
      }
      for (const l of data.lists || []) {
        if (!valid(l.budget)) throw Error();
        const offers = l.offers.map((o) => {
          if (
            ![o.price, o.delivery, o.discount].every(valid) ||
            o.price < 0.01 ||
            o.discount > o.price
          )
            throw Error();
          return {
            sample: o.sample === true,
            name: clean(o.name),
            id: uid(),
            price: o.price,
            delivery: o.delivery,
            discount: o.discount,
            url: publicUrl(o.url),
            stock: !!o.stock,
            at: +o.at || Date.now(),
            history: (o.history || []).map((h) => ({
              at: +h.at,
              total: +h.total,
            })),
          };
        });
        incoming.lists.push({
          sample: l.sample === true,
          id: uid(),
          name: clean(l.name),
          variant: clean(l.variant),
          budget: l.budget,
          original: valid(l.original) ? l.original : l.budget,
          offers,
        });
      }
    } else throw Error();
    if (
      !incoming.tabs.length &&
      !incoming.saved.length &&
      !incoming.lists.length
    )
      throw Error();
    form(
      "Review import",
      `<p>${incoming.tabs.length} links · ${incoming.saved.length} sessions · ${incoming.lists.length} comparisons</p><p>${skipped} links skipped. Private vaults and extension settings stay separate. ${db.demo ? "This removes sample records and keeps your own additions." : "These will be added to your workspace."}</p>`,
      "Import",
      () => {
        if (db.demo) leaveDemo();
        for (const k of ["tabs", "saved", "lists"])
          db[k].unshift(...incoming[k]);
        db.demo = [...db.saved, ...db.lists, ...db.tabs].some((t) => t.sample);
        active = incoming.tabs.length
          ? "Now"
          : incoming.saved.length
            ? "Saved"
            : "Compare";
        reset();
        return "Imported on this device";
      },
    );
  } catch {
    toast("No compatible public data. Choose a Trailmark JSON export.");
  }
}
function controls(a, id) {
  const [key, i] = id.split(":"),
    w = db.saved.find((x) => x.id === key),
    l = db.lists.find((x) => x.id === key),
    t = db.tabs.find((x) => x.id === id);
  switch (a) {
    case "tour":
      tour(
        [
          [
            "Now",
            "header [data-action=extension]",
            "Start with the extension",
            "Get Trailmark downloads the Chrome and Edge extension. Pin it after installing. The workspace here uses separate local data.",
          ],
          [
            "Now",
            ".group",
            "Organise your tabs",
            "Drag a link into another group. Use the bookmark button on a group to create a session.",
          ],
          [
            "Saved",
            ".sessions",
            "Choose a session",
            "Select a session to see its pages and next step. Resume opens your next page.",
          ],
          [
            "Saved",
            "[data-action=replay]",
            "Follow the evidence",
            "Research Replay steps through saved pages, evidence and open questions. Try Frontend research for an example.",
          ],
          [
            "Compare",
            "#budget",
            "Change your budget",
            "Move this slider to see which sample offers fit. For real visit prices, use Remember price on the product page in the extension.",
          ],
          [
            "Now",
            "header [data-action=extension]",
            "See live browser activity",
            "With this page open, click the pinned Trailmark icon → Show live view. This tab can then display eligible open tabs and public saved session titles until you disconnect or reload.",
          ],
        ],
        (tab) => {
          active = tab;
          reset();
          render();
        },
      );
      return;
    case "dismiss-help":
      localStorage["tm.help17." + active] = "yes";
      break;
    case "show-replay": {
      const sample =
        db.saved.find((x) => x.sample && x.name === "Frontend research") ||
        db.saved[0];
      if (!sample) return;
      active = "Saved";
      reset();
      chosen = sample.id;
      render();
      webReplay(sample);
      return;
    }
    case "replay":
      if (w) webReplay(w);
      return;
    case "nav":
      active = id;
      reset();
      break;
    case "go":
      active = "Now";
      reset();
      break;
    case "theme":
      document.body.classList.toggle("dark");
      localStorage.setItem("trailmark.theme", document.body.className);
      break;
    case "layout":
      layout = layout === "grid" ? "list" : "grid";
      break;
    case "filter":
      active = "Now";
      reset();
      filter = id;
      break;
    case "reset":
      reset();
      break;
    case "settings":
    case "demo": {
      form(
        "Settings & data",
        `<p>${db.demo ? "You are exploring an editable sample workspace." : "Your data is stored in this browser profile."} Export a copy before clearing site data.</p>${btn("extension", "Install extension", "puzzle", "outline")}${btn("export", "Export JSON", "download", "outline")}${btn("import", "Import JSON", "plus", "outline")}${btn("start", db.demo ? "Remove sample data" : "Clear local workspace", "", "danger")}`,
        "",
        null,
      );
      dia.querySelectorAll("[data-action]").forEach((b) => {
        b.type = "button";
        b.onclick = () => {
          dia.close();
          controls(b.dataset.action, "");
        };
      });
      return;
    }
    case "start":
      if (db.demo) {
        if (
          confirm(
            "Remove the example records and edits to them? New links, sessions, comparisons and store offers you added will stay.",
          )
        ) {
          leaveDemo();
          reset();
          commit("Example records removed");
        }
        return;
      }
      if (
        confirm(
          "Remove all workspace records from this browser? Download a backup first if needed.",
        )
      ) {
        db = blank();
        active = "Now";
        reset();
        commit("Workspace cleared");
      }
      return;
    case "export":
      exportFile();
      return;
    case "extension":
      form(
        "Install extension",
        `<p>Trailmark runs in Chrome and Edge. Use a test profile and save drafts separately. The demo uses sample data. To display real tab titles temporarily, choose Show live view from the extension.</p><ol><li>Download and extract the ZIP.</li><li>Open chrome://extensions or edge://extensions. Turn on Developer mode and click Load unpacked. Select the extracted folder containing manifest.json.</li><li>Pin Trailmark. Open a link in a new tab, then select Trailmark → Open workspace → Tree → Save branch.</li><li>Choose Saved → Research Replay to see your path, or Resume to open key pages.</li></ol><p>For shopping, open a product page and choose Remember price. Grant access once. Revisit the listing and click Trailmark for Before and Now.</p><a href="Trailmark-Companion.zip" download class="positive">${icon("download")} Download extension · v1.9 beta</a><p><a href="privacy.html" target="_blank" rel="noopener">Read the privacy notice</a></p>`,
        "",
      );
      return;
    case "import": {
      form(
        "Import from Trailmark",
        '<p>Paste a transfer from the browser add-on or choose a JSON file. Offers go to the selected product in Compare.</p><textarea rows="4" name="payload" required placeholder="Paste copied data here"></textarea><button class="outline" type="button" id="choose">Choose JSON file</button>',
        "Review",
        (v) => {
          const data = JSON.parse(v.payload);
          setTimeout(() => loadTransfer(data), 0);
        },
      );
      $("#choose").onclick = () => {
        dia.close();
        $("#file").click();
      };
      return;
    }
    case "add":
    case "edit":
      return form(
        t ? "Edit link" : "Add a link",
        field(
          "url",
          "Public page URL",
          t?.url,
          'required type="url" placeholder="https://…"',
        ) +
          field("title", "Title", t?.title, 'placeholder="Use site name"') +
          field(
            "group",
            "Group",
            t?.group || filter,
            'list="groups" placeholder="Suggest automatically"',
          ) +
          `<datalist id="groups">${groups()
            .map((g) => `<option value="${e(g)}">`)
            .join("")}</datalist>`,
        "Save link",
        (v) => {
          const url = publicUrl(v.url),
            title = clean(v.title || host(url)),
            g = v.group ? clean(v.group) : group(host(url), title);
          if (t)
            Object.assign(t, {
              title,
              url,
              group: g,
              icon: t.url === url ? t.icon : "",
            });
          else db.tabs.unshift(page(title, url, g));
          reset();
          return "Saved in " + g;
        },
        t ? () => (db.tabs = db.tabs.filter((p) => p !== t)) : null,
      );
    case "manage":
      return form(
        "Manage group",
        field("group", "Rename or merge into an existing group", id),
        "Save changes",
        (v) => {
          const g = clean(v.group);
          db.tabs.filter((p) => p.group === id).forEach((p) => (p.group = g));
          reset();
          return "Group updated";
        },
        () => {
          db.tabs = db.tabs.filter((p) => p.group !== id);
          reset();
        },
      );
    case "save":
    case "session-edit":
      return form(
        w ? "Session details" : "Save session",
        field("name", "Session name", w?.name || id) +
          field(
            "note",
            "Next step",
            w?.note,
            'placeholder="Where should you continue?"',
          ),
        "Save session",
        (v) => {
          const name = clean(v.name),
            note = v.note ? clean(v.note) : "";
          const x = w || {
            id: uid(),
            items: structuredClone(db.tabs.filter((p) => p.group === id)),
          };
          if (!w) db.saved.unshift(x);
          Object.assign(x, { name, note, at: Date.now() });
          active = "Saved";
          reset();
          chosen = x.id;
          return "Session saved";
        },
        w ? () => (db.saved = db.saved.filter((s) => s !== w)) : null,
      );
    case "session":
      chosen = id;
      sub = "Pages";
      break;
    case "star":
      w.star = !w.star;
      write();
      break;
    case "stars":
    case "all":
      favourites = a === "stars";
      chosen = "";
      break;
    case "sub":
      sub = id;
      break;
    case "continue": {
      const last =
        w.items.find((p) => p.id === w.last && p.progress < 100) ||
        w.items.find((p) => p.progress < 100) ||
        w.items[0];
      window.open(last.url, "_blank", "noopener,noreferrer");
      w.history = [
        `Opened ${last.title} · ${new Date().toLocaleString()}`,
        ...(w.history || []),
      ].slice(0, 50);
      write();
      break;
    }
    case "progress":
      return form(
        "Reading progress",
        num("value", "Percent read", w.items[i].progress, 0, 100),
        "Update",
        (v) => {
          w.items[i].progress = +v.value;
          w.last = w.items[i].id;
          w.history = [
            w.items[i].title + " · " + v.value + "%",
            ...(w.history || []),
          ];
          return "Progress saved";
        },
      );
    case "highlight":
      return form(
        "Save highlight",
        field("quote", "Passage or note"),
        "Save",
        (v) => {
          w.highlights = [clean(v.quote), ...(w.highlights || [])];
          return "Highlight saved";
        },
      );
    case "product":
      return form(
        l ? "Edit comparison" : "New comparison",
        field("name", "Product", l?.name) +
          field("variant", "Exact model, size and colour", l?.variant) +
          num("budget", "Target budget (₹)", l?.budget || 20000, 1),
        "Save comparison",
        (v) => {
          const x = l || { id: uid(), offers: [], original: +v.budget };
          Object.assign(x, {
            name: clean(v.name),
            variant: clean(v.variant),
            budget: +v.budget,
            photo: l?.name === v.name && l?.photo,
          });
          if (!l) db.lists.unshift(x);
          reset();
          chosen = x.id;
          return "Comparison saved";
        },
        l ? () => (db.lists = db.lists.filter((x) => x !== l)) : null,
      );
    case "offer":
      return offerForm(
        l,
        l.offers.find((o) => o.id === i),
      );
  }
  render();
}
root.onclick = (ev) => {
  const b = ev.target.closest("[data-action]");
  if (b) controls(b.dataset.action, b.dataset.id || "");
};
root.oninput = (ev) => {
  const x = ev.target;
  if (x.id === "search") {
    q = x.value;
    view();
  }
  if (x.id === "budget") {
    const l = db.lists.find((l) => l.id === x.dataset.id);
    l.budget = +x.value;
    x.previousElementSibling.querySelector("strong").textContent = fmt(
      l.budget,
    );
    const temp = document.createElement("template");
    temp.innerHTML = compare();
    x.nextElementSibling.textContent =
      temp.content.querySelector(".budget small").textContent;
    $(".scroll").innerHTML = temp.content.querySelector(".scroll").innerHTML;
  }
};
root.onchange = (ev) => {
  const x = ev.target;
  if (x.id === "product") {
    chosen = x.value;
    only = false;
  } else if (x.id === "sort") sort = x.value;
  else if (x.id === "only") only = x.checked;
  else if (x.id === "budget") write();
  else return;
  view();
};
root.ondragstart = (ev) => {
  drag = ev.target.closest("[data-page]")?.dataset.page;
  ev.dataTransfer.setData("text/plain", drag || "");
};
root.ondragover = (ev) => {
  const g = ev.target.closest("[data-group]");
  if (g && drag) {
    ev.preventDefault();
    g.classList.add("over");
  }
};
root.ondragleave = (ev) =>
  ev.target.closest("[data-group]")?.classList.remove("over");
root.ondrop = (ev) => {
  ev.preventDefault();
  const g = ev.target.closest("[data-group]"),
    p = db.tabs.find((t) => t.id === drag);
  if (g && p) {
    p.group = g.dataset.group;
    commit("Moved to " + p.group);
  }
  drag = "";
};
root.ondragend = () => {
  drag = "";
  document.querySelectorAll(".over").forEach((x) => x.classList.remove("over"));
};
document.onkeydown = (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key === "k" && !dia.open) {
    ev.preventDefault();
    $("#search")?.focus();
  }
};
$("#file").onchange = async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = "";
  if (!f) return;
  try {
    loadTransfer(JSON.parse(await f.text()));
  } catch {
    toast("Could not read the file.");
  }
};
function loadTransfer(data) {
  try {
    if (data.app === "Trailmark Offer") {
      const source = {
        name: host(publicUrl(data.url)),
        url: data.url,
        price: valid(data.price) ? data.price : "",
        stock: data.stock,
      };
      const l = db.lists.find((l) => l.id === chosen) || db.lists[0];
      if (!l || active !== "Compare")
        return toast("Select a product in Compare, then import your offer.");
      return offerForm(l, null, source);
    }
    receive(data);
  } catch {
    toast("Choose a valid Trailmark JSON file.");
  }
}
try {
  db = JSON.parse(localStorage.getItem("trailmark.v2") || "null") || samples();
  document.body.className = localStorage.getItem("trailmark.theme") || "";
  render();
} catch {
  root.innerHTML =
    '<div class="empty"><h2>Workspace unavailable</h2><p>Check browser storage access and reload.</p><button class="primary">Retry</button></div>';
  root.querySelector("button").onclick = () => location.reload();
}
