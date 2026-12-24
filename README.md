# Trailmark

**Close your tabs. Keep your progress.**

Trailmark is a local-first Chrome and Edge extension for returning to research. Save related pages as a branch, mark where you stopped and replay the evidence behind a decision.

**v1.9.0 · Public beta** | [Try the web demo](https://trailmark-workspace.vercel.app/) | [Privacy](PRIVACY.md) | [Security](SECURITY.md) | [Changes](CHANGELOG.md)

![Saved sessions with reading notes, Resume and Research Replay](docs/Trailmark-Saved.png)

## Try it in two minutes

1. Open the [demo](https://trailmark-workspace.vercel.app/) and choose **Tour**. The sample workspace runs separately from your browser tabs.
2. In **Saved**, select **Frontend research → Research Replay** to explore an example decision.
3. In **Compare**, change the example budget to see which offers become eligible. The prices are illustrative.

## Install the extension for testing

1. Download this repository using **Code → Download ZIP** and extract it. Alternatively, download the [extension ZIP](https://trailmark-workspace.vercel.app/Trailmark-Companion.zip) and extract it separately.
2. Open `chrome://extensions` or `edge://extensions`. Enable **Developer mode** and choose **Load unpacked**.
3. Select the **extension** directory from the repository, or the extracted extension folder containing `manifest.json`. Pin Trailmark, open it and choose **Take the guided tour**.

No installation scripts, accounts or API keys are required. Use a test profile for your first run. This is a developer preview distributed as source. If updating an existing unpacked copy, export an encrypted backup first, replace the files in the same directory and click Reload.

![Guided tour of the tree controls](docs/Trailmark-Tour.png)

## Try a real research session

- **Now** — Open a public article and open a link in a new tab. Choose Tree → Save branch. Review the selection, name the session and choose Save only.
- **Saved** — Resume key pages or open Research Replay. Expand Saved pages → Edit notes to add a conclusion, link a comparison or record the next question.
- **Reading** — Choose Live Tabs → Enable site on a trusted article. Select a unique sentence before saving. When you return, a matching passage is highlighted briefly. Without a selection the extension estimates your position.
- **Shopping** — Select Remember price on an eligible product page. On your next visit, open the extension to compare the two most recent verified INR readings. Check seller and variant yourself. No store-wide price crawler is involved.
- **Live view** — On the demo site, click the pinned extension → Show live view. It displays open titles and saved session names in a temporary, read-only panel. Disconnect before sharing your screen.

## Limits and privacy

Use **Save only** for drafts, meetings and sensitive work. Tab checks cannot guarantee recovery of unsaved application state. Pages with changing layouts, protected readers, virtualised feeds and PDFs may restore as links only. URL and field filters can miss sensitive content. Regular records are local and readable by someone with profile access. Keep real tabs and backups out of public issues.

Read the [extension guide](extension/README.md), [privacy notice](PRIVACY.md), [security guidance](SECURITY.md) and [verification checklist](extension/CHECKS.md).

## Repository

| Path | Purpose |
| --- | --- |
| extension/ | Manifest V3 source, icons and regression tests |
| public/ | Static web demo and matching extension download |
| docs/ | Screenshots using example data |
| vercel.json | Static deployment settings and response headers |

For local preview run `python -m http.server 8080 --directory public`. Live view is restricted to the official demo origin. For release tests see [CHECKS.md](extension/CHECKS.md).

## Licence

Original code is under the [MIT licence](LICENSE). Third-party asset licences and attribution are listed in [NOTICE.md](NOTICE.md). Brand names identify sample services and do not imply endorsement.
