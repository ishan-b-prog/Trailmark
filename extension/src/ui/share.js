import {
  eligible as priceURL,
  observe,
  pattern,
  priceKey,
  comparison,
} from "../prices.js";
import { getById, remove } from "../db/store.js";
import { escapeHtml as e } from "../privacy/shield.js";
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
  const price = document.getElementById("share-offer"),
    box = document.getElementById("before-after");
  async function setup() {
    const url = await priceURL(tab);
    if (!url) {
      price.hidden = true;
      return;
    }
    const key = priceKey(url);
    const show = async (initial) => {
      const row = await observe(tab, initial).catch(() => null);
      const existing = await getById("meta", key);
      if (!box.isConnected) return;
      box.innerHTML = row
        ? comparison(row)
        : '<p class="small">No single INR price could be verified. Check the variant, allow site access and retry once the page loads.</p>';
      if (existing) {
        box.innerHTML +=
          '<button class="btn btn-sm" id="stop-price">Forget price</button>';
        box.querySelector("#stop-price").onclick = async () => {
          await remove("meta", key);
          box.innerHTML = "";
          price.hidden = false;
          price.textContent = "Remember price";
        };
      }
      price.hidden = !!row;
    };
    price.onclick = () => {
      box.innerHTML =
        '<p class="small">Remember this listing? The browser asks for site access. Trailmark checks this product URL only when you visit. Only two prices stay on this device.</p><button class="btn btn-primary" id="track">Allow price checks</button>';
      box.querySelector("#track").onclick = async () => {
        if (
          !(await chrome.permissions
            .request({ origins: [pattern(url)] })
            .catch(() => false))
        ) {
          box.textContent = "Access declined. Price checks are off.";
          return;
        }
        await show(true);
      };
    };
    if (await getById("meta", key)) await show(false);
  }
  setup().catch(() => {
    price.hidden = true;
  });
}
