import {
  escapeHtml as e,
  evaluateUrlPrivacy as safe,
} from "../privacy/shield.js";
import { getSettings } from "../db/store.js";
import { isLocked } from "../privacy/lock.js";
export function shareControls(tab) {
  const area = document.getElementById("share-panel");
  const status = (msg) =>
    (document.getElementById("popup-msg").textContent = msg);
  const eligible = async () => {
    const settings = await getSettings();
    return (
      !settings.paused &&
      !settings.presentationMode &&
      !(await isLocked(settings))
    );
  };
  function attach(provider) {
    area.insertAdjacentHTML(
      "beforeend",
      '<p class="small">Share only with your own Trailmark workspace. Copy and paste into Import, or download JSON.</p><div class="btn-row"><button class="btn" id="copy">Copy</button><button class="btn" id="json">Download JSON</button></div>',
    );
    for (const id of ["json", "copy"])
      document.getElementById(id).onclick = async () => {
        try {
          if (!(await eligible())) throw Error();
          const text = JSON.stringify(provider());
          if (id === "copy") {
            await navigator.clipboard.writeText(text);
            status("Copied. Paste into Import in the web app.");
          } else {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([text], { type: "application/json" }),
            );
            a.download = "Trailmark-transfer.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2500);
          }
        } catch {
          status("Check the selection or use Download JSON.");
        }
      };
  }
  document.getElementById("share-tabs").onclick = async () => {
    if (!(await eligible())) return;
    const { tabs = [] } = await chrome.runtime.sendMessage({
      type: "GET_LIVE_TABS",
    });
    const list = tabs.filter((t) => t.allowed);
    area.innerHTML =
      '<div class="pick">' +
      (list
        .map(
          (t, i) =>
            `<label><input type="checkbox" value="${i}">${e(t.title)} · ${e(t.hostname)}</label>`,
        )
        .join("") || "No eligible pages.") +
      "</div>";
    if (list.length)
      attach(() => {
        const tabs = Array.from(
          area.querySelectorAll(":checked"),
          (x) => list[x.value],
        ).map((t) => ({ title: t.title, url: t.url, group: t.suggestedGroup }));
        if (!tabs.length) throw Error();
        return { app: "Trailmark Companion", tabs };
      });
  };
  document.getElementById("share-offer").onclick = async () => {
    const s = await getSettings(),
      ev = safe(tab.url, s);
    if (
      !ev.allowed ||
      !(await eligible()) ||
      tab.incognito ||
      ev.restricted ||
      tab.pendingUrl
    )
      return status("Protected page. Try a public product link.");
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [tab.url],
        func: (expected) => {
          if (
            location.href !== expected ||
            document.querySelector(
              'input[type=password],input[autocomplete^="cc-"],input[autocomplete=one-time-code]',
            )
          )
            return null;
          const matches = new Set();
          const add = (v, c) => {
            const n = Number(String(v).replace(/,/g, ""));
            if (c === "INR" && n > 0 && n <= 100000000) matches.add(n);
          };
          for (const tag of document.querySelectorAll(
            'script[type="application/ld+json"]',
          )) {
            try {
              const data = JSON.parse(tag.textContent);
              for (const item of [].concat(data?.["@graph"] || data)) {
                if (![].concat(item?.["@type"]).includes("Product")) continue;
                for (const offer of [].concat(item.offers || []))
                  add(offer.price, offer.priceCurrency);
              }
            } catch {}
          }
          add(
            document.querySelector('meta[property="product:price:amount"]')
              ?.content,
            document.querySelector('meta[property="product:price:currency"]')
              ?.content,
          );
          const product = document.querySelector(
            "#corePrice_feature_div .a-price .a-offscreen,[itemprop=price],.pdp-price",
          );
          if (product) {
            const v = product.textContent.match(/₹\s*([\d,]+(?:\.\d+)?)/);
            if (v) add(v[1], "INR");
          }
          return [...matches].slice(0, 5);
        },
      });
      if (!result) throw Error();
      area.innerHTML = `<label class="small">Verify the price for ${e(ev.hostname)} in rupees<input type="number" step=".01" min=".01" class="input" id="rupees" value="${result.length === 1 ? result[0] : ""}"></label><div class="small">${result.length > 1 ? "Multiple prices detected. Enter the correct variant price." : !result.length ? "No INR price detected. Enter it manually." : "Check the model and exclude EMI instalments."}</div>`;
      attach(() => {
        const price = +document.getElementById("rupees").value;
        if (price <= 0) throw Error();
        return { app: "Trailmark Offer", price, url: ev.cleanUrl };
      });
    } catch {
      status("Could not inspect this page. Add an offer manually in Compare.");
    }
  };
}
