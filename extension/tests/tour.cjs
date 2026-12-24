const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("path");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN || undefined,
    args: ["--no-sandbox", "--disable-gpu", "--single-process", "--no-zygote"],
  });
  try {
    const page = await b.newPage();
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error("PAGEERROR", e);
    });
    page.on("console", (e) => {
      if (e.type() === "error") console.log(e.text());
    });
    page.setDefaultTimeout(16000);
    await page.route("**/*", (r) =>
      r.fulfill({
        path: path.join(process.cwd(), new URL(r.request().url()).pathname),
      }),
    );
    await page.addInitScript(() => {
      const listener = () => {
        const list = [];
        return {
          addListener: (f) => list.push(f),
          fire: (...args) => list.map((f) => f(...args)),
        };
      };
      const tabs = ["guide", "guide", "tutorial", "checkout"].map((p, i) => ({
        id: i + 1,
        url: "https://dev.example.org/" + p,
        title: "Learning React " + p,
        windowId: 1,
        status: "complete",
        lastAccessed: Date.now(),
      }));
      const data = {};
      const onMessage = listener();
      const url = (x) => "https://mock.test/" + x;
      const mock = {
        runtime: {
          onMessage,
          onInstalled: listener(),
          onStartup: listener(),
          id: "tm",
          getURL: url,
          sendMessage: (m) =>
            new Promise((resolve) =>
              onMessage.fire(
                m,
                { id: "tm", url: url("src/ui/workspace.html") },
                resolve,
              ),
            ),
        },
        action: { setBadgeText: async () => {} },
        commands: { onCommand: listener() },
        alarms: { onAlarm: listener() },
        contextMenus: { onClicked: listener() },
        permissions: {
          contains: async () => true,
          request: async () => true,
          onRemoved: listener(),
        },
        scripting: {
          executeScript: async ({ target }) => [
            {
              result: {
                anchorText: "A nice introduction to React",
                scrollPercent: 60,
                hasDirtyForm: target.tabId === 2,
              },
            },
          ],
        },
        storage: {
          session: {
            set: async (obj) => Object.assign(data, obj),
            get: async () => data,
            clear: async () => Object.keys(data).forEach((k) => delete data[k]),
            remove: async (keys) =>
              [keys].flat().forEach((k) => delete data[k]),
          },
        },
        tabs: {
          sendMessage: async () => {},
          onCreated: listener(),
          onRemoved: listener(),
          onUpdated: listener(),
          onActivated: listener(),
          query: async () => tabs,
          get: async (id) => tabs.find((t) => t.id === id),
          remove: async (id) =>
            tabs.splice(
              tabs.findIndex((t) => t.id === id),
              1,
            ),
        },
      };
      window.chrome = mock;
      window.mockTabs = tabs;
    });
    await page.route("**/{workspace,sidepanel}.html", async (r) =>
      r.fulfill({
        contentType: "text/html",
        body: require("fs")
          .readFileSync(
            "src/ui/" + new URL(r.request().url()).pathname.split("/").at(-1),
            "utf8",
          )
          .replace(
            '<script type="module"',
            '<script type="module" src="../background/service-worker.js"></script><script type="module"',
          ),
      }),
    );
    await page.goto("https://mock.test/src/ui/workspace.html");
    const click = async (a) =>
      page
        .locator('[data-action="' + a + '"]')
        .first()
        .click();
    const tab = async (t) => page.click('[data-tab="' + t + '"]');
    const body = () => page.innerText("body");
    page.on("dialog", (d) => d.accept(d.defaultValue() || "OK"));
    await page.waitForSelector("[data-action=enable-site]");
    await click("show-guide");
    for (let i = 0; i < 8; i++) {
      await page.waitForSelector("#next-tour");
      if (i === 2 && process.env.SCREEN_DIR)
        await page.screenshot({
          path: process.env.SCREEN_DIR + "/Trailmark-Tour.png",
        });
      await page.click("#next-tour");
    }
    await click("load-demo");
    await page.waitForSelector("input[type=range]");
    await tab("saved");
    await page.locator(".ws-detail-list summary").first().click();
    await page.waitForTimeout(2800);
    if (process.env.SCREEN_DIR)
      await page.screenshot({
        path: process.env.SCREEN_DIR + "/Trailmark-Saved.png",
      });
    await page.route("https://trailmark-workspace.vercel.app/**", (r) =>
      r.fulfill({
        path: path.join(
          process.cwd(),
          "../public",
          new URL(r.request().url()).pathname,
        ),
      }),
    );
    await page.goto("https://trailmark-workspace.vercel.app/index.html");
    await page.click("header [data-action=tour]");
    for (let i = 0; i < 6; i++) await page.click("#next-tour");
    await page.evaluate(() => {
      const attach = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function (opts) {
        window.testRoot = attach.call(this, opts);
        return testRoot;
      };
      window.titles = ["Initial"];
      chrome.runtime.sendMessage = async () => ({
        ok: true,
        tabs: titles,
        saved: ["Sample session"],
      });
    });
    await page.addScriptTag({ path: "src/content/live.js" });
    await page.waitForFunction(() => testRoot.textContent.includes("Initial"));
    await page.evaluate(() => (titles = ["Updated"]));
    await page.waitForFunction(() => testRoot.textContent.includes("Updated"));
    await page.evaluate(() => testRoot.querySelector("button").click());
    assert.deepEqual(errors, []);
    console.log("PASS tours and live panel update");
  } finally {
    await b.close();
  }
})();
