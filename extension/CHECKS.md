# Trailmark 1.9 verification notes

## Automated checks
- `node tests/branches.cjs` checks tree selection, Replay, linked decisions, outcomes, listing visits, privacy controls, price parsing and deletion with simulated browser APIs.

- `node tests/logic.mjs` exercises the privacy filter, URL normalization, clipping, unknown attributes, constraint changes, minimum restore and encryption.
- `node tests/workflows.cjs` uses Playwright with Chromium. It exercises the production UI and IndexedDB with simulated extension APIs. It uses synthetic tab metadata, fake close events and local article content. It never opens personal sites.
- Running the checks is optional for users. Installing the extension requires no developer packages.

## Native browser checklist

These are manual acceptance checks, not claims of browser certification. Start with a clean test profile and disposable pages.

1. Load the extension in Chrome and Edge. Inspect the worker for startup errors. Check popup, panel, full workspace and both theme modes.
2. Open a public article and open a link in a new tab. Verify a connected tree. Wait for the background worker to go idle, then reopen the panel and verify the relationship persists.
3. Decline site access. Save a link. Verify the URL is present and its original tab remains open. Grant site access on an ordinary public article, scroll, select a sentence and choose Highlight. Save the branch. Reopen from Saved and check the position and highlight.
4. Open two copies of a disposable page. Add a textarea to one, leave the other static and try Save & Close. Verify the interactive copy stays open. Repeat with a pinned tab, an active player, denied site access and a page that navigates during saving.
5. Use a synthetic checkout path, a test URL with a fake token, and a URL with a fake query. Confirm they are excluded from Saved, search suggestions, snapshots and reports. Test manual exclusions, pause, presentation and site permission revocation.
6. In Compare, change a budget. Check a rejected option that misses two requirements. It must not qualify when only one changes. Save two inconsistent clips against the same attribute and verify the conflict. Restore the previous version.
7. On a test site you control, set a text watch and change the paragraph. Reload and inspect Saved. Turn monitoring off. Test a failed request and an offline visit. Missing text is not proof that a claim changed.
8. Test reminder badges after browser sleep. Check automatic recovery with more than one site. Confirm turning off recovery removes the rotating checkpoints.
9. Move a disposable workspace to a vault. Check the raw public stores, recycle bin and reports for copies. Confirm automatic relocking, wrong passphrase handling, encrypted backup and import into another clean profile.
10. Make a test backup. Check recycle, undo and permanent deletion in separate cases. Confirm the original browser history and previously exported files are unaffected.

## Boundaries

The tree is based on observed openers and enabled-site paths, not a complete browser history. Search uses local text matching. Branch replay opens saved links. Comparisons apply user-confirmed values. No remote inference, full-site archiving, guaranteed draft recovery, automatic merge of all duplicate states, cross-device sync or full PDF viewer integration is provided. The screen lock hides the interface and does not encrypt the whole database. A user with profile access can inspect public data. Privacy filters are conservative heuristics.
Run node tests/tour.cjs from the extension directory inside the full repository for the guided extension and web tour checks. The live view test injects synthetic titles and does not access real tabs.

## 1.9 release assessment

The logic, workflow, branch and tour suites passed on Chromium headless with simulated extension APIs. The workflow suite includes regression checks for clearing both markers on pause, keeping an edited page open after its input disappears and a new document loading at the same address. Production sites, store signing and actual installed-extension behaviour remain unverified. The release environment denied the process socket required to launch full Chrome and Edge. Complete the native checklist before recommending daily use.
