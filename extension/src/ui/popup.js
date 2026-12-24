import { shareControls } from "./share.js";
import { isLocked } from "../privacy/lock.js";
import { icons } from "./icons.js";
import {
  evaluateUrlPrivacy,
  getStatusMeta,
  escapeHtml,
} from "../privacy/shield.js";
import { getAll, getSettings, saveSettings } from "../db/store.js";

const root = document.getElementById("popup-root");

async function applyTheme() {
  const s = await getSettings();
  document.documentElement.dataset.theme =
    s.theme === "dark" ? "dark" : "light";
  document.body.classList.toggle(
    "presentation-mode",
    Boolean(s.presentationMode),
  );
  return s;
}

async function render() {
  const settings = await applyTheme();
  if (await isLocked(settings)) {
    root.innerHTML =
      '<strong>Trailmark is locked</strong><button class="btn btn-primary">Unlock in workspace</button>';
    root.querySelector("button").onclick = () =>
      chrome.tabs.create({
        url: chrome.runtime.getURL("src/ui/workspace.html"),
      });
    return;
  }
  const [tabs, workspaces, activeTabs] = await Promise.all([
    chrome.tabs.query({}),
    getAll("workspaces"),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);
  const activeTab = activeTabs[0];
  const ev = evaluateUrlPrivacy(activeTab?.url || "", {
    userExclusions: settings.userExclusions,
  });
  const meta = getStatusMeta(activeTab?.audible ? "protected" : ev.status);

  const publicWs = workspaces
    .filter((w) => !w.isPrivate)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const latest =
    settings.presentationMode || settings.paused ? null : publicWs[0];
  if (settings.presentationMode || settings.paused) ev.allowed = false;
  const broadcast = async () => {
    await chrome.runtime.sendMessage({ type: "RESET_SESSION" });
    new BroadcastChannel("trailmark-updates").postMessage("privacy");
  };

  root.innerHTML = `
    <div class="flex-between">
      <div class="brand">
        <span class="brand-dot">${icons.logo(13)}</span>
        <span>Trailmark</span>
      </div>
      <div class="icon-actions">
        <button class="icon-btn ${settings.paused ? "danger-active" : ""}" id="btn-pause" title="${settings.paused ? "Resume tracking" : "Pause Trailmark"}">
          ${settings.paused ? icons.play(14) : icons.pause(14)}
        </button>
        <button class="icon-btn ${settings.presentationMode ? "active" : ""}" id="btn-pres" title="Presentation Mode">
          ${icons.eyeOff(14)}
        </button>
        <button class="icon-btn" id="btn-theme" title="Toggle theme">
          ${settings.theme === "dark" ? icons.sun(14) : icons.moon(14)}
        </button>
      </div>
    </div>

    <div class="popup-status ${ev.allowed ? "ok" : "prot"}">
      <span class="status-dot ${ev.allowed ? (ev.status === "partial" ? "amber" : "green") : "red"}"></span>
      <div style="min-width:0;flex:1;">
        <div class="popup-status-title">${ev.allowed ? `${activeTab.audible ? "Protected" : "Current page"} · ${escapeHtml(ev.hostname)}` : "Privacy protection active"}</div>
        <div class="popup-status-sub">${escapeHtml(ev.allowed ? (activeTab?.title || ev.hostname).slice(0, 46) : "Trailmark isn't saving this page.")}</div>
      </div>
    </div>

    <div class="stat-row">
      <div class="stat-chip">
        <div class="stat-num">${tabs.filter((t) => !t.incognito).length}</div>
        <div class="stat-lbl">Open tabs</div>
      </div>
      <div class="stat-chip">
        <div class="stat-num private-hide">${workspaces.length}</div>
        <div class="stat-lbl">Workspaces</div>
      </div>
      <div class="stat-chip">
        <div class="stat-num">${settings.paused ? "Off" : "On"}</div>
        <div class="stat-lbl">Tracking</div>
      </div>
    </div>

    <div class="popup-actions">
      <button class="btn btn-primary" id="btn-save-close">${icons.save(14)} Save &amp; Close</button>
      <button class="btn" id="btn-sidepanel">${icons.panel(14)} Side Panel</button>
      <button class="btn" id="btn-workspace">${icons.expand(14)} Full Workspace</button>
      <button class="btn" id="btn-continue" ${latest ? "" : "disabled"}>${icons.play(14)} Continue</button>
    </div>

    ${
      latest
        ? `
      <div class="popup-latest private-hide">
        <div class="eyebrow">Latest workspace</div>
        <div style="font-weight:600;font-size:13px;margin-top:2px;">${escapeHtml(latest.name)}</div>
        <div class="subtle small" style="margin-top:1px;">${escapeHtml((latest.whereStopped || `${latest.pageCount || 0} saved pages`).slice(0, 72))}</div>
      </div>
    `
        : `
      <div class="subtle small" style="text-align:center;padding:2px 0;">
        Your browser remembers URLs. <strong style="color:var(--text);">Trailmark remembers why.</strong>
      </div>
    `
    }
    <div class="eyebrow">Trailmark Web</div><div class="btn-row"><button class="btn" id="share-tabs">Select tabs</button><button class="btn" id="share-offer">Capture price</button></div><div id="share-panel"></div>
<div id="popup-msg" class="small muted" style="text-align:center;min-height:16px;"></div>
  `;

  shareControls(activeTab);
  document.getElementById("btn-pause").onclick = async () => {
    await saveSettings({ paused: !settings.paused });
    await broadcast();
    render();
  };
  document.getElementById("btn-pres").onclick = async () => {
    await saveSettings({ presentationMode: !settings.presentationMode });
    await broadcast();
    render();
  };
  document.getElementById("btn-theme").onclick = async () => {
    await saveSettings({ theme: settings.theme === "dark" ? "light" : "dark" });
    render();
  };

  // FIX: Call chrome.sidePanel.open() DIRECTLY inside the user-gesture click handler
  // (routing through service worker drops the gesture token and closes the popup silently).
  document.getElementById("btn-sidepanel").onclick = () => {
    const msg = document.getElementById("popup-msg");
    if (chrome.sidePanel?.open && activeTab?.windowId) {
      chrome.sidePanel
        .open({ windowId: activeTab.windowId })
        .then(() => window.close())
        .catch(() => {
          // Fallback: open directly for current window query
          chrome.windows.getCurrent((win) => {
            if (win?.id) {
              chrome.sidePanel
                .open({ windowId: win.id })
                .then(() => window.close())
                .catch(() => {
                  msg.textContent =
                    "Side panel unavailable — opening workspace…";
                  chrome.tabs.create({
                    url: chrome.runtime.getURL("src/ui/workspace.html"),
                  });
                  window.close();
                });
            }
          });
        });
    } else {
      chrome.tabs.create({
        url: chrome.runtime.getURL("src/ui/workspace.html"),
      });
      window.close();
    }
  };

  document.getElementById("btn-workspace").onclick = () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("src/ui/workspace.html") });
    window.close();
  };

  document.getElementById("btn-continue").onclick = async () => {
    const pages = (await getAll("pages")).filter(
      (p) => p.workspaceId === latest.id,
    );
    await chrome.runtime.sendMessage({
      type: "RESTORE_PAGES",
      pages,
      minimumOnly: true,
    });
    window.close();
  };
  document.getElementById("btn-save-close").onclick = () => {
    chrome.tabs.create({
      url: chrome.runtime.getURL("src/ui/workspace.html#save"),
    });
    window.close();
  };
}
render();
