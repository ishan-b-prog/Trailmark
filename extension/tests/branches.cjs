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
    await page.evaluate(() =>
      chrome.tabs.onCreated.fire({ ...mockTabs[2], openerTabId: 1 }),
    );
    await click("refresh");
    await page.waitForTimeout(350);
    await page.click("[data-now-view=tree]");
    await page.click(".joint");
    assert.equal(await page.locator(".jump:visible").count(), 2);
    await page.click(".joint");
    await click("branch");
    assert.equal(await page.locator(".target").count(), 2);
    console.log("PASS tree folds and limits selection to descendants");
    await click("close-modal");
    await tab("saved");
    await click("load-demo");
    await page.waitForSelector("input[type=range]");
    await tab("saved");
    await page.click("[data-action=replay][data-id=ws_demo_laptops]");
    await page.click('[data-step="1"]');
    assert.match(await page.innerText(".replay article"), /16 GB/);
    await page.click('[data-step="3"]');
    assert.match(
      await page.innerText(".replay article"),
      /Rejected · Laptop B/,
    );
    await page.waitForTimeout(2800);
    if (process.env.SCREEN) await page.screenshot({ path: process.env.SCREEN });
    await page.click(".rnext");
    assert.match(await page.innerText(".replay article"), /battery/);
    await page.click(".replay [data-action=edit-ws]");
    await page.fill("#ws-outcome", "Tested the shortlist");
    await click("update-ws");
    await page.click("[data-action=replay][data-id=ws_demo_laptops]");
    await page.click('[data-step="4"]');
    assert.match(
      await page.innerText(".replay article"),
      /Tested the shortlist/,
    );
    await click("close-modal");
    await page.click("[data-action=replay][data-id=ws_demo_forest]");
    assert.match(await page.innerText(".replay"), /Dead end/i);
    assert.doesNotMatch(await page.innerText(".replay"), /Laptop/);
    console.log(
      "PASS replay, evidence, rejections, unresolved questions, conclusions, isolation",
    );
    await page.goto("https://mock.test/src/ui/popup.html");
    await page.evaluate(() => {
      window.reading = { amount: 21000, visit: 1, sku: "blue" };
      chrome.scripting.executeScript = async () => [{ result: reading }];
    });
    await page.click("#share-offer");
    await page.click("#track");
    await page.waitForSelector(".pair");
    assert.match(await body(), /First visit/);
    const prices = await page.evaluate(async () => {
      const { observe, priceKey } = await import("/src/prices.js");
      const { getById, saveSettings, forgetByHostname } =
        await import("/src/db/store.js");
      const t = mockTabs[0];
      const check = async () => await observe(t);
      const same = await check();
      reading = { amount: 19000, visit: 2, sku: "blue" };
      const second = await check();
      reading = { amount: 18000, visit: 3, sku: "blue" };
      const third = await check();
      reading = { amount: 12000, visit: 4, sku: "red" };
      const variant = await check();
      await saveSettings({ paused: true });
      const paused = await check();
      await saveSettings({ paused: false });
      const deleted = await forgetByHostname("dev.example.org");
      const gone = await getById("meta", priceKey(t.url));
      return [
        same.before,
        second.before,
        third.before,
        third.amount,
        variant,
        paused,
        !!gone,
      ];
    });
    assert.deepEqual(prices, [
      undefined,
      21000,
      19000,
      18000,
      undefined,
      undefined,
      false,
    ]);
    console.log(
      "PASS first visit, two price rotation, duplicate visit, variant, pause, forget site",
    );
    const parsed = await page.evaluate(async () => {
      const { readPrice } = await import("/src/prices.js");
      const meta = document.createElement("script");
      meta.type = "application/ld+json";
      meta.textContent = JSON.stringify({
        "@type": "Product",
        sku: "blue",
        offers: { price: "21,000", priceCurrency: "INR" },
      });
      document.head.append(meta);
      const clean = readPrice(location.href);
      const node = document.createElement("span");
      node.className = "pdp-price";
      node.textContent = "₹18,999";
      document.body.append(node);
      const ambiguous = readPrice(location.href);
      node.remove();
      const field = document.createElement("input");
      field.type = "password";
      document.body.append(field);
      const sensitive = readPrice(location.href);
      field.remove();
      meta.remove();
      return [clean.amount, ambiguous, sensitive];
    });
    assert.deepEqual(parsed, [21000, null, null]);
    console.log(
      "PASS structured INR price, multiple price rejection, sensitive DOM rejection",
    );
    await page.goto("https://mock.test/src/ui/workspace.html");
    await page.waitForSelector("[data-action=enable-site]");
    await page.evaluate(async () => {
      const { observe } = await import("/src/prices.js");
      const t = mockTabs[0];
      let result = { amount: 21000, visit: 10, sku: "blue" };
      chrome.scripting.executeScript = async () => [{ result }];
      await observe(t, true);
      result = { amount: 19800, visit: 11, sku: "blue" };
      chrome.tabs.onUpdated.fire(t.id, { status: "complete" }, t);
    });
    await page.waitForFunction(async () => {
      const { getById } = await import("/src/db/store.js");
      return (
        (await getById("meta", "listing:" + mockTabs[0].url))?.value.amount ===
        19800
      );
    });
    await tab("compare");
    await page.click("section.private-hide summary");
    assert.match(await page.innerText(".pair"), /21,000/);
    assert.match(await page.innerText(".pair"), /19,800/);
    await click("forget-price");
    await page.waitForSelector(".pair", { state: "detached" });
    console.log(
      "PASS tab completion updates price, comparison display and deletion",
    );
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
