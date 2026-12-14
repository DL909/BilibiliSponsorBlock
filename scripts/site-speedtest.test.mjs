import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { speedtestPage } from "../site/speedtest.mjs";

test("node tests respect local mirror selection and copy only usable results", async t => {
    const browser = await chromium.launch({channel: "chromium"});
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
    const base = "https://speedtest.example/";
    const requests = [];
    await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.href === base) return route.fulfill({ contentType: "text/html", body: speedtestPage("zh-CN") });
        const name = url.pathname.slice(1);
        if (url.origin + "/" === base && ["speedtest.js", "theme.js"].includes(name)) {
            return route.fulfill({contentType: "text/javascript", path: fileURLToPath(new URL("../site/" + name, import.meta.url))});
        }
        if (!url.pathname.includes("/api/")) return route.abort();
        requests.push(url.hostname);
        const segments = [{videoID:"BV111421b7mp", startTime:1, endTime:3}];
        return route.fulfill({
            json: url.pathname.endsWith("/ready") ? {ready:true} : url.hostname === "empty.example" ? [] : segments,
            headers: {"Access-Control-Allow-Origin":"*"},
        });
    });
    // Simulate a browser without clipboard access and read the manual copy field.
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {value: undefined}));
    await page.goto(base);
    await page.waitForSelector("#speedtestBody tr[data-fastest]");
    assert.equal(requests.length, 2);
    assert.ok(!requests.includes("127.0.0.1"));
    await page.check("#includeLocal");
    await page.waitForSelector("#speedtestBody tr:nth-child(2)");
    assert.equal(requests.filter(host => host === "127.0.0.1").length, 2);
    await page.fill("#customNodeUrl", "http://10.0.example.org/readonly");
    await page.click("#addNodeForm button");
    assert.ok(await page.locator("#customNodeUrl").evaluate(input => !input.checkValidity()));
    assert.ok(!requests.includes("10.0.example.org"));
    await page.fill("#customNodeUrl", "https://empty.example/readonly");
    await page.click("#addNodeForm button");
    await page.waitForSelector("#speedtestBody [data-state=offline]");
    await page.click("#copyJson");
    const list = JSON.parse(await page.locator("#speedtestStatus textarea").inputValue());
    assert.equal(list.schemaVersion, 4);
    assert.equal(list.nodes.length, 2);
    assert.ok(list.nodes.every(node => !node.address.includes("empty.example")));
    assert.ok(list.nodes[0].lookupMs <= list.nodes[1].lookupMs);
    await page.click("#resetNodes");
    await page.waitForSelector("#speedtestBody tr:only-child");
    assert.equal(await page.isChecked("#includeLocal"), false);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320));
});
