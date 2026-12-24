# Trailmark privacy notice

Version 1.9 public beta · 24 December 2026

Trailmark works without an account. The browser extension and the web demo have separate storage. There is no project analytics or advertising service.

## What stays in the browser

- The extension reads tab metadata across open windows to organise pages. This includes titles, URLs, tab relationships, timestamps and activity. The tabs permission allows access to sensitive metadata before filtering. Exclusions are imperfect. Incognito is disabled.
- Sessions, page links, notes, selected text, reminders, decision records and recovery copies can be stored in IndexedDB. Temporary tab relationships and settings for the current session use browser session storage. Strict mode reduces automatic tracking. Pause tracking before opening sensitive material. Use separate profiles for confidential work.
- Reading capture needs site access. It can read visible text, scroll position, playback position and page structure on eligible pages on that origin. Clipping saves text you choose. Avoid highlighting confidential details. The extension checks for some forms and sensitive fields but cannot detect every draft, login or private page.
- Remember price requests site permission. It records up to two successful INR checks per opted-in listing, its address, times and product identifier when available. It checks on visits, without scheduled price crawling.
- Normal records and web demo data are readable in the browser profile. The screen lock hides the interface. Private vaults and encrypted backups use passphrase-based encryption. Keep your passphrase separately. There is no recovery service.
- The web demo uses localStorage and example records. Live view is optional and read-only. The extension displays eligible tab titles and non-vault session names and counts on the project demo page. This is visible to people viewing your screen. It does not sync your records to a cloud database. Disconnect or reload to end the view.

## Network and sharing

Vercel serves the demo and downloads. Visiting it sends normal web requests, including IP and browser information, to the host. See [Vercel's privacy policy](https://vercel.com/legal/privacy-policy). Opening a page contacts its site. Enabling a background passage check can send the saved URL to its original site even when the page is closed. These checks omit credentials. Use manual checks for sensitive links.

Exports, clipboard transfers and GitHub issues leave your private workspace. Plain JSON can contain notes, links, highlights and deleted records. Do not publish backups, screenshots of real tabs or identifying browser logs.

## Controls and deletion

Use Privacy Centre to pause, exclude a domain or forget recent records. Revoke site access in the extension or browser. Use Forget price to remove a listing. Deleted sessions can remain in the recycle bin until permanently removed. In Settings & Backups, delete extension data to clear the local database. Clear web data separately through Settings & data on the demo. Delete exported copies separately. Clearing Trailmark does not clear browser history or other devices.

For private reporting see [SECURITY.md](SECURITY.md).
