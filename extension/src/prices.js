import { getById, getSettings, openDB } from "./db/store.js";
import { evaluateUrlPrivacy, detectSensitiveText } from "./privacy/shield.js";
import { isLocked } from "./privacy/lock.js";
export const priceKey = (url) => "listing:" + url;
export const pattern = (url) => new URL(url).origin + "/*";
export async function eligible(t) {
  const s = await getSettings();
  if (
    !t ||
    t.incognito ||
    t.pendingUrl ||
    t.audible ||
    t.pinned ||
    s.paused ||
    s.presentationMode ||
    s.privacyMode === "strict" ||
    (await isLocked(s))
  )
    return;
  const ev = evaluateUrlPrivacy(t.url, s);
  if (!ev.allowed || ev.restricted || !ev.cleanUrl.startsWith("https://"))
    return;
  return ev.cleanUrl;
}
// Runs in the isolated world on the selected product page only.
export function readPrice(expected) {
  if (
    location.href !== expected ||
    document.querySelector(
      "input[type=password],input[autocomplete^=cc-],input[autocomplete=one-time-code]",
    )
  )
    return null;
  const prices = new Set(),
    skus = new Set();
  function add(v, c) {
    const n = Number(String(v).replace(/,/g, ""));
    if (c === "INR" && n > 0 && n <= 1e8) prices.add(Math.round(n * 100) / 100);
  }
  for (const tag of document.querySelectorAll(
    'script[type="application/ld+json"]',
  )) {
    try {
      const data = JSON.parse(tag.textContent);
      for (const item of [].concat(data?.["@graph"] || data)) {
        if (![].concat(item?.["@type"]).includes("Product")) continue;
        if (item.sku) skus.add(String(item.sku));
        for (const offer of [].concat(item.offers || []))
          add(offer.price, offer.priceCurrency);
      }
    } catch {}
  }
  const meta = (k) =>
    document.querySelector('meta[property="product:price:' + k + '"]')?.content;
  add(meta("amount"), meta("currency"));
  for (const el of document.querySelectorAll(
    "#corePrice_feature_div .a-price .a-offscreen,[itemprop=price],.pdp-price",
  )) {
    const m = el.textContent.match(/₹\s*([\d,]+(?:\.\d+)?)/);
    if (m) add(m[1], "INR");
  }
  if (prices.size !== 1 || skus.size > 1) return null;
  return {
    amount: [...prices][0],
    sku: [...skus][0] || "",
    visit: performance.timeOrigin,
  };
}
export async function observe(t, initial = false) {
  const url = await eligible(t);
  if (!url) return;
  const key = priceKey(url);
  if (!initial && !(await getById("meta", key))) return;
  if (!(await chrome.permissions.contains({ origins: [pattern(url)] }))) return;
  const [{ result: r }] = await chrome.scripting.executeScript({
    target: { tabId: t.id },
    args: [t.url],
    func: readPrice,
  });
  if (
    !r ||
    !Number.isFinite(r.amount) ||
    r.amount <= 0 ||
    !Number.isFinite(r.visit) ||
    r.sku.length > 80 ||
    detectSensitiveText(r.sku).length
  )
    return;
  const live = await chrome.tabs.get(t.id);
  if (live.url !== t.url || (await eligible(live)) !== url) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("meta", "readwrite"),
      store = tx.objectStore("meta"),
      req = store.get(key);
    let result;
    req.onsuccess = () => {
      const old = req.result?.value;
      if (!old && !initial) return;
      if (old && old.sku !== r.sku) return;
      if (old && r.visit <= old.visit) {
        if (r.visit === old.visit) result = old;
        return;
      }
      result = {
        url,
        ...r,
        at: Date.now(),
        before: old?.amount,
        previousAt: old?.at,
      };
      store.put({ key, value: result });
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error);
  });
}
export function comparison(x) {
  const fmt = (n) => "₹" + n.toLocaleString("en-IN"),
    date = (at) =>
      new Date(at).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      });
  return `<div class="pair"><span>Before<b>${x.before ? fmt(x.before) : "—"}</b><small>${x.before ? date(x.previousAt) : "First visit"}</small></span><span>Now<b>${fmt(x.amount)}</b><small>${date(x.at)}</small></span></div>`;
}
