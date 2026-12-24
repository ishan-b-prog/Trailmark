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
                visitId:target.tabId,anchorText: "A nice introduction to React",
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
    await click("enable-site");
    await page.waitForSelector("text=Site enabled");
    await click("open-save-sheet");
    await click("save-and-close-confirm");
    await page.waitForSelector("text=Workspace saved & verified");
    assert.deepEqual(
      await page.evaluate(() => mockTabs.map((t) => t.id)),
      [2, 4],
    );
    const rows = await page.evaluate(async () => {
      const db = await import("/src/db/store.js");
      return db.exportAllData();
    });
    assert.equal(rows.pages.length, 2);
    assert.equal(rows.edges.length, 1);
    console.log("PASS verified close, protected duplicate, real edges");
    await tab("saved");
    await page.waitForSelector("summary");
    await page.locator("summary").first().click();
    await page.locator(".tm-tools summary").first().click();
    await click("checkpoint");
    await page.waitForTimeout(150);
    await click("delete-ws");
    await click("restore-trash");
    await page.waitForSelector("text=Workspace restored");
    console.log("PASS checkpoint + recycle");
    await click("load-demo");
    await page.waitForSelector("input[type=range]");
    await page
      .locator("input[type=range]")
      .first()
      .evaluate((el) => {
        el.value = 80000;
        el.dispatchEvent(new Event("change"));
      });
    await page.waitForSelector("text=Reconsider 2 previously");
    await click("open-new-decision");
    await page.fill("#new-dec-title", "Testing");
    await click("create-decision");
    await page.waitForSelector("text=Comparison created");
    await click("open-smart-clip");
    await page.fill("#opt-name", "Test");
    await click("commit-option");
    await page.waitForSelector("text=Incomplete");
    console.log("PASS demo, constraint change, real options and gap detection");
    await tab("saved");
    await page.waitForSelector(".ws-card");
    await click("open-new-private");
    await page.fill("#priv-name", "Hidden");
    await page.fill("#priv-pass", "example-only-12345");
    await page.fill("#priv-notes", "Encrypted sample text");
    await click("create-private");
    await click("unlock-private");
    await page.fill("#secret", "example-only-12345");
    await click("vault-submit");
    await page.waitForSelector("text=Encrypted sample text");
    await click("toggle-pres");
    await page.waitForSelector("text=Exit presentation mode");
    assert(!(await body()).includes("Encrypted sample text"));
    await click("toggle-pres");
    await page.waitForSelector(".ws-card");
    assert(!(await body()).includes("Encrypted sample text"));
    console.log("PASS vault encryption, presentation and relock");
    await tab("compare");
    await page.waitForSelector("#decision-picker");
    await page.selectOption("#decision-picker", "dec_demo_laptop");
    await page.evaluate(async () => {
      const db = await import("/src/db/store.js");
      await db.put("meta", {
        key: "pendingClip",
        value: {
          title: "Laptop F",
          text: "₹76,000",
          url: "https://example.org/laptop",
          at: Date.now(),
        },
      });
    });
    await tab("compare");
    await click("accept-pending-clip");
    assert.equal(await page.inputValue("#opt-0"), "76000");
    await click("commit-option");
    await page
      .locator(".cmp-table")
      .getByText("Laptop F", { exact: true })
      .waitFor();
    await page.waitForSelector("text=Incomplete");
    console.log("PASS pending clip mapped to price");
    await page.evaluate(async () => {
      const db = await import("/src/db/store.js");
      const dump = await db.exportAllData();
      await db.importAllData(JSON.parse(JSON.stringify(dump)));
      const copy = await db.exportAllData();
      if (
        !db.exportAsMarkdown(copy).includes("76000") ||
        !db.exportAsHtmlReport(copy).includes("76000")
      )
        throw Error("Report values missing");
      await db.fork(
        [copy.workspaces.find((w) => w.id === "ws_demo_laptops").id],
        "Copy",
      );
      const bad = structuredClone(copy);
      bad.pages[0].url = "javascript:bad";
      const safe = await db.importAllData(bad).then(
        () => false,
        () => true,
      );
      if (!safe) throw Error("Bad import");
      await db.forgetByHostname("example.org");
      if (
        (await db.getAll("decisions")).some(
          (d) => d.title === "Dev Laptop Selection",
        )
      )
        throw Error("Retained source");
    });
    console.log(
      "PASS backup round trip, import rejection, report values, fork and source deletion",
    );
    await click("open-settings");
    await click("screen-lock");
    await page.fill("#lock-key", "temporary test phrase");
    await click("app-config");
    await click("open-settings");
    await click("lock-now");
    await page.waitForSelector("text=Trailmark is locked");
    assert(!(await body()).includes("Forest photography"));
    await page.fill("#unlock-key", "temporary test phrase");
    await click("app-unlock");
    await page.waitForSelector("[data-tab=saved]");
    console.log("PASS screen lock and unlock");
    // A new document gets a fresh simulated session in this harness.
    await page.evaluate(async () => {
      await (await import("/src/privacy/lock.js")).configure("");
    });
    await page.goto("https://mock.test/src/ui/popup.html");
    await page.waitForSelector("#btn-workspace");
    await page.goto("https://mock.test/src/ui/sidepanel.html");
    await page.waitForSelector("[data-tab=compare]");
    await tab("compare");
    await page.waitForSelector("#decision-picker");
    console.log("PASS toolbar popup and side panel render");
    await page.goto("https://mock.test/src/ui/workspace.html");
    await page.waitForSelector("[data-action=open-save-sheet]");
    const race=await page.evaluate(async()=>{
      const db=await import("/src/db/store.js")
      await db.saveSettings({paused:false,presentationMode:false,privacyMode:"balanced",userExclusions:[],captureSites:["https://dev.example.org/*"]})
      const t=mockTabs[0]
      let calls=0
      chrome.scripting.executeScript=async m=>m.files?[{}]:[{result:{visitId:++calls,anchorText:"same URL, different document"}}]
      const res=await chrome.runtime.sendMessage({type:"VERIFY_SAVE_AND_CLOSE",targets:[{tabId:t.id,url:t.url}],workspaceName:"Reload test",closeAfterSave:true})
      return [res.ok,res.savedCount,res.closedCount,calls>=2,mockTabs.includes(t)]
    })
    assert.deepEqual(race,[true,1,0,true,true])
    console.log("PASS same-address document replacement stays open")
    const article = page;
    await article.route("**/*", (r) =>
      r.fulfill({
        contentType: "text/html",
        body:
          "<h1>Sample article</h1>" +
          Array.from(
            { length: 100 },
            (_, i) =>
              "<p>Paragraph number " +
              i +
              " of this sample article for reading anchors.</p>",
          ).join(""),
      }),
    );
    await article.goto("https://example.org/article");
    await article.addScriptTag({ path: "src/content/capture.js" });
    const snap = await article.evaluate(() => {
      scrollTo(0, 1250);
      return window.__trailmarkCapture.snapshot();
    });
    assert(snap.scrollPercent > 0 && snap.anchorText && !snap.hasDirtyForm);
    await article.evaluate((s) => {
      scrollTo(0, 0);
      window.__trailmarkCapture.restore({ ...s, quotes: [s.anchorText] });
    }, snap);
    await article.waitForTimeout(1950);
    assert(
      await article.evaluate(
        () => scrollY > 500 && CSS.highlights.get("tm-return")?.size===1 && CSS.highlights.get("trailmark")?.size === 1,
      ),
    );
    assert(
      await article.evaluate(() => {
        chrome.runtime.onMessage.fire({type:"STOP_CLIP"})
        if(CSS.highlights.has("tm-return")||CSS.highlights.has("trailmark"))throw Error("Marker survived pause")
        document.body.append(document.createElement("textarea"));
        return window.__trailmarkCapture.snapshot().hasDirtyForm;
      }),
    );
    console.log(
      "PASS actual article DOM, scroll anchor, CSS highlight and editable protection",
    );
    await article.evaluate(()=>{
      window.__trailmarkCapture.enable()
      document.querySelector("textarea")?.remove()
      const editor=document.createElement("input")
      editor.type="search"
      document.body.append(editor)
    })
    await article.locator("input[type=search]").pressSequentially("draft")
    assert(await article.evaluate(()=>{
      document.querySelector("input[type=search]").remove()
      return window.__trailmarkCapture.snapshot().hasDirtyForm
    }))
    console.log("PASS removed input still prevents closing")
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
