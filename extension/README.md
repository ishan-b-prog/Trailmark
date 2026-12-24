# Trailmark 1.9

Close your tabs. Keep your progress.

Trailmark is a Chrome and Edge extension. The Vercel site is a sandbox for judges, installation guide and optional local import tool. Data does not sync automatically.

1. Enable Developer mode in chrome://extensions or edge://extensions. Choose Load unpacked and select the extension directory containing manifest.json.
2. Open an article, then open a link in a new tab. Pin Trailmark and choose Open workspace → Tree. Select Save branch and review the checkboxes before confirming. For reading progress first use Live Tabs → Enable site. Link-only pages stay open.
3. Saved → Resume opens key pages. Restore all includes the full session. Expand a session to resume one page.
4. Choose **Saved → Research Replay**. Follow a branch, inspect evidence, revisit rejected options and resume one page. The path follows saved parent links, with disconnected pages shown separately. It does not reconstruct an exact browsing timeline.
5. Under **Saved pages → Edit notes**, link a comparison, record the conclusion and add an open question. Replay shows the linked comparison under its current requirements. In the replay, choose Mark dead end on a page to record why it failed. Existing Inbox highlights with the same URL are labelled separately.
6. On an eligible HTTPS product page choose **Remember price → Allow price checks**. Only opted-in listing URLs are checked on a visit. The browser grants access at site level. This permission does not turn on reading capture. Revisit and open the popup to see Before and Now, or open Compare → Prices on your visits. Choose Forget price to remove the pair and stop checks. You can revoke site access in browser settings. No polling or store-wide search.
7. Price checks require an unambiguous INR price. Listings with multiple prices, changed SKUs, login fields, dynamic content or changed addresses can be skipped. A reload counts as a visit. Verify seller and variant manually. Older manually recorded comparisons stay intact.
8. **Saved → Encrypted backup** creates a passphrase-protected file. Store it separately from your passphrase. Restore with Settings & Backups → Import JSON. Backups omit settings, pending clips and visit-price records. Site access must be granted on each new device. Ordinary data is stored locally in this browser profile, without account sync. Use private vaults for sensitive sessions and export a backup before removing the extension.

### Guided tour and live view

Choose **Take the guided tour** in the popup or **Tour** in the workspace. The web demo has its own Tour. The controls are highlighted as you move through each step.

On https://trailmark-workspace.vercel.app/ open the extension popup and choose **Show live view**. A read-only panel shows eligible tab titles and non-vault session names with page counts. It checks the local extension every three seconds while visible and does not upload this list or merge it into the demo. The panel stops when disconnected or on page reload. Pause, presentation mode and screen lock prevent new updates. Titles can be personal, so disconnect before sharing your screen.

### Reading a book or article

On trusted public HTML pages choose **Live Tabs → Enable site**. Select a unique sentence of at least five characters in a paragraph before saving. If you leave no selection, Trailmark estimates a line near the upper part of the viewport. Save the page and choose **Saved → Saved pages → Resume**. A matching passage turns green for 20 seconds. Repeated or changed passages may fall back to a heading or scroll position. Link-only saves, browser PDF viewers and protected readers cannot restore a line.

Use **More** for per-page controls and **Session tools** for export, checkpoints, merge and reminders. Protected tabs show a reason. For shopping, open a public product listing rather than a private cart, order, checkout or search page.

Run node tests/logic.mjs and, with Playwright and Chromium installed, node tests/workflows.cjs and node tests/branches.cjs from the extension directory. The browser tests simulate Chrome APIs.

**Close your tabs. Keep your progress.**

A local-first Manifest V3 extension for Chrome and Edge. The popup, side panel and workspace run inside the browser. No account, server, AI model, build command or runtime dependency is needed.

## Install in three steps

1. Extract the ZIP into a permanent folder.
2. Open `chrome://extensions` or `edge://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked**, select the folder containing `manifest.json` and pin Trailmark.

**Upgrading an unpacked installation?** Export an encrypted backup from the old extension first. Copy these files into the original folder and use **Reload** on the extension card. A different folder can get a different extension ID and separate data. Keep the old installation until you verify your records. Do not uninstall it to update.

## Try the demo

Open **Open workspace → Saved → Try sample**. Return to Saved, then choose Research Replay under Laptop shortlist. Use the arrow keys to review the evidence and outcome. In **Compare**, change the laptop budget from ₹70,000 to ₹80,000. B and D now qualify. C still has too little memory. Try the software comparison or create your own. Sample notes, amounts, URLs, flags and claims illustrate the workflow. They are not verified research. Loading samples again resets matching sample IDs.

## Daily use

- **Now** groups live tabs across windows. Move a page, drag between groups, rename or lock a group, focus on one group, switch windows or inspect duplicates. Inactive means more than four hours since last access when reported by the browser. Grouping is approximate. Corrections last for this browser session.
- **Research Tree** uses opener IDs. Same-tab navigation on enabled sites contributes to the replay path. Tabs opened before installation, protected transitions and missing openers can leave independent roots. The extension records navigation evidence, not a guess about your intentions.
- **Enable site** grants reading access to that origin. Only enable trusted public sites. Accepting access affects other eligible pages on that site too. Without access a public page can still be saved as a link and stays open.
- **Save & Close** opens a selection review. Use Save group or Save branch for a smaller set. Check the list, save drafts separately and choose **Save only** or **Save & close verified tabs**. The transaction stores pages and edges, then checks each page ID and URL. Closing requires a separate live check for that exact tab. Pinned, playing, blocked, uninspectable and many interactive pages stay open. Custom editors, sudden navigation and browser races make perfect detection impossible.
- **Saved** lets you resume up to six key pages, restore the whole trail or open one page. Existing matching tabs may be reused and repositioned on enabled sites. New pages on enabled sites attempt paragraph, heading, percentage, highlight and video restoration. Scrolling cancels retries. Dynamic layouts, embedded players, PDFs and inaccessible text may only support partial recovery or link-only access. A saved link is not a complete offline copy.
- Expand **Saved pages** to edit notes, unresolved questions and tags, pin key pages, mark progress, log a dead end, save a checkpoint, fork or merge copies, create reminders, watch a passage, export a report, encrypt or forget a trail. The time capsule reopens page lists, not previous website versions. The three optional automatic recovery points cover up to 24 recently used eligible tabs on enabled sites and depend on browser alarms.
- Select text on an enabled site for **Compare** or **Highlight**. Right-click menu actions also work on many public pages. Quick Saved collects clips and highlights. Compare holds up to 20 pending clips. Review the option and attribute, or apply a recognised price, RAM, storage, weight, duration, distance or bundle size directly when compatible. Ambiguous units need your review. Repeated clips from one URL can refer to different product variants.
- **Compare** supports custom minimum, maximum and yes/no rules. Use Edit to select or reject an option and record why. Missing required values cannot qualify. Use a manual veto for unrelated rejections. Restore a previous version from the last 20 changes or fork a comparison. Clipped sources can be monitored and disagreements are flagged. Prices use rupees in the built-in templates. No exchange rates or benefit eligibility are inferred.
- **Reminders** support a date and time, the next site visit or reopening saved pages. Until tonight sets a reminder for 8 pm local time, or tomorrow if that time has passed. The badge counts due reminders. Sleeping devices, browser shutdown and delayed alarms can delay reminders.
- **Monitoring** checks for a saved text passage, not semantic changes. Enable the origin first. On-visit checks inspect available rendered text. A manual check can use an open page or fetch HTML. Daily monitoring is optional, performs cookie-free requests, rejects redirects and can miss dynamic content. Missing text means review the source. It does not automatically change your decision.
- **Search** covers open tabs, saved pages, trails, tags, notes, highlights, decisions and dead ends. Use Ctrl/Cmd+K to focus and Escape to clear. Alt+Shift+T opens the popup and Alt+Shift+P requests the side panel where supported.

## Privacy and storage

- The tabs permission exposes browser metadata for organising tabs. A protective filter excludes known sensitive domains, login and checkout paths, local addresses, unsupported schemes, most query parameters and suspicious text. Search-result links are typically excluded. The filter cannot recognise all private sites, paths, titles, notes or identifiers. Use Pause before personal activity. Incognito is disabled in the manifest.
- Strict mode uses manual selection without automatic lineage or deep capture. Balanced keeps up to 10 navigation steps on enabled sites. Extended keeps up to 50. The Privacy Centre shows inventory, exclusions and site grants. Remove site access there and review browser permissions when changing policies. Presentation mode hides Trailmark's interface and pauses capture. It cannot hide your browser tabs or other apps.
- Public records live in IndexedDB. Temporary mappings use browser session storage. Public records are readable in the local browser profile. Screen lock is an interface guard. Use **New Private** for a protected note or **Move to vault** to encrypt an existing trail. Vaults use Web Crypto, PBKDF2 and AES-GCM. Use a unique passphrase of at least 12 characters. Lost keys are unrecoverable. The original v1.3 vault names may still be visible. Opening links outside a vault pauses capture and exposes them to normal browser history.
- Moving a workspace into a vault disables automatic recovery and removes associated recovery checkpoints. It cannot hide existing open tabs, earlier exports, duplicate trails, other decisions or external history. Vaults lock when the workspace is hidden or idle.
- Recycle Bin supports undo and optional expiry. Forget is permanent and can remove dependent snapshots and entire linked comparisons. Site exclusion and recent forgetting cannot search encrypted payloads, arbitrary handwritten notes or external files. Erase these separately. Delete everything clears Trailmark data including vaults. The browser retains its own permissions and browsing history.
- Export encrypted JSON for portable backups. Plain JSON includes trash and public records. Import only trusted backups. Imports merge matching record IDs, retain current privacy settings and do not restore the pending clip queue. Changed privacy rules can cause an older backup to be rejected. HTML and Markdown reports omit vaults. Use Print → Save as PDF on a report for PDF export.

## Developer checks

Run `node tests/logic.mjs` with Node 22 or newer. The optional `tests/workflows.cjs` needs Playwright and a Chromium binary for development only. Set `CHROME_BIN` to the binary path if needed. It runs the extension UI, IndexedDB and DOM against simulated extension APIs and a synthetic article. See [CHECKS.md](CHECKS.md) for the native smoke checklist.

MIT license. Source code is included.
