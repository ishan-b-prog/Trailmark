# Trailmark Web

Production app at https://trailmark-workspace.vercel.app/

The public folder contains the entire static site, local typography, icons, sample data and the optional companion extension archive. No environment variables or database required. Deploy the directory containing vercel.json as a Vercel project. For local development run python -m http.server 8080 --directory public and open http://localhost:8080.

## Workspace

- The first visit opens example content. Choose Demo data → Remove sample data. New items are retained. Use Settings to export your own copy before clearing site storage or switching devices.
- Now stores links and uses site and title signals to suggest groups. Drag to another group, edit a single link, or rename a group to merge it. Bookmark a group to create a saved session.
- Saved provides navigation between sessions, notes, highlights and reading history. Continue opens the last incomplete page. On the web, reading progress is updated manually or imported. Browser scroll capture and verified tab closure are handled by the extension.
- Compare supports price history per offer and budget changes. Create one comparison per exact model and variant. Enter the price before additional discounts, delivery and any discount you qualify for. Samples are illustrative. Stock and prices require your verification.
- The browser add-on is optional. Extract public/Trailmark-Companion.zip for the complete extension source, tests and installation guide. Use its popup to select public tabs or review a detected INR product price. Copy and paste into Import, or transfer via JSON. Open a comparison first to receive an offer. No automatic browser-history sync.
- A v1.4 extension JSON import accepts eligible public sessions only. It omits old demo workspaces, private vaults and settings. The original extension profile stays separate.
- Web records use localStorage on this origin. They are not encrypted. Avoid entering confidential material or sharing exported files. Clearing site storage removes web records. The browser contacts the host for static assets and opens external sites when you follow links.

## Assets

DM Sans and Newsreader are bundled with their font licenses. Lucide and Simple Icons attribution and licenses are in public/media. Product and landscape illustrations are illustrative. Store names are used for sample comparisons only.
