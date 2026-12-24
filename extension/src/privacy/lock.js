// A screen lock hides the UI. Only encrypted vaults protect stored content.
import { encryptPayload, decryptPayload } from "./crypto.js";
import { getSettings, saveSettings } from "../db/store.js";
export async function isLocked(settings) {
  if (!settings.lockProof) return false;
  const { until } = await chrome.storage.session.get("until");
  return !until || until <= Date.now();
}
export async function extend(settings) {
  await chrome.storage.session.set({
    until: Date.now() + (settings.autoLockMinutes || 5) * 60000,
  });
}
export async function unlock(pass) {
  const settings = await getSettings();
  if (settings.lockProof) await decryptPayload(settings.lockProof, pass);
  await extend(settings);
}
export async function configure(pass) {
  if (pass && pass.length < 12) throw Error("Use at least 12 characters.");
  const lockProof = pass ? await encryptPayload({ check: true }, pass) : null;
  const s = await saveSettings({ lockProof });
  await extend(s);
}
