import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { dashboard, labels } from "../site/dashboard.mjs";
import { apiBase } from "../site/health-check.mjs";

test("community trends and CSV agree for every locale, including gaps and zeroes", async t => {
    const browser = await chromium.launch({channel: "chromium"});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport: {width: 320, height: 700}});
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const base = "https://dashboard.example/";
    const trend = Array.from({length: 14}, (_, index) => {
        const day = new Date(Date.UTC(2026, 11, 1 + index)).toISOString().slice(0, 10);
        if (index < 4) return {day, available: false};
        return {day, available: true, submissions: index, contributors: 1, skips: 0, savedMs: 0};
    });
    trend.at(-1).skips = 2;
    trend.at(-1).savedMs = 90000;
    const data = {
        today: "2026-12-14", trend, categories: {sponsor: 390064, poi_highlight: 1},
        totals: {segments: 390065, contributors: 1, skips: 2, savedMs: 90000},
    };
    let locale, invalid = false;
    await page.route("**/*", route => {
        const url = route.request().url();
        if (url === base) return route.fulfill({contentType: "text/html", body: dashboard(locale)});
        if (url === apiBase + "overview") return route.fulfill({
            headers: {"Access-Control-Allow-Origin": "*"},
            json: invalid ? {...data, categories: {intro: 2}} : data,
        });
        const asset = url.slice(base.length);
        if (url.startsWith(base) && ["theme.js", "community-stats.js", "health-check.mjs"].includes(asset)) {
            return route.fulfill({contentType: "text/javascript", path: fileURLToPath(new URL("../site/" + asset, import.meta.url))});
        }
        return route.abort();
    });
    for (locale of Object.keys(labels)) {
        invalid = false;
        await page.goto(base);
        await page.waitForSelector("#categories progress");
        assert.deepEqual(await page.locator("#daily dd").allTextContents(), ["13", "2", "1.5", "1"]);
        assert.equal(await page.locator("#totals dd").count(), 4);
        const categories = page.locator("#categories li");
        assert.match(await categories.first().textContent(), /390,064 · >99\.9%$/);
        assert.match(await categories.last().textContent(), /1 · <0\.1%$/);
        assert.equal(await categories.last().locator("progress").getAttribute("aria-valuetext"), "1 · <0.1%");
        await page.locator("details summary").click();
        for (const days of [7, 14]) {
            await page.selectOption("#range", String(days));
            for (const metric of ["submissions", "skips", "savedMs", "contributors"]) {
                await page.selectOption("#metric", metric);
                assert.equal(await page.locator("#chart li").count(), days);
                assert.equal(await page.locator("#chart progress").count(), Math.min(days, 10));
                assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320));
            }
            assert.equal(await page.locator("tbody tr").count(), days);
            const pending = page.waitForEvent("download", {timeout: 5000});
            await page.click("#export-trend");
            const download = await pending;
            assert.equal(download.suggestedFilename(), "community-" + trend.at(-days).day + "-" + data.today + ".csv");
            const rows = (await readFile(await download.path(), "utf8")).trim().split("\r\n");
            assert.equal(rows.length, days + 1);
            assert.equal(rows[0].split(",").length, 5);
            assert.ok(rows[0].includes("UTC+8"));
            if (days === 14) assert.equal(rows[1], "2026-12-01,,,,");
            assert.equal(rows.at(-2), "2026-12-13,12,1,0,0.0");
            assert.equal(rows.at(-1), "2026-12-14,13,1,2,1.5");
        }
        invalid = true;
        await page.click("#refresh");
        await page.waitForFunction(() => {
            const hint = document.querySelector('[role="status"]');
            return hint.textContent.includes(hint.dataset.error);
        });
        assert.equal(await page.locator("#categories progress").count(), 2);
    }
    invalid = false;
    for (const [segments, sponsor, intro, expectation] of [
        [1000, 999, 1, ["999 · 99.9%", "1 · 0.1%"]],
        [1000, 1000, 0, ["1,000 · 100%", "0 · 0%"]],
        [0, 0, 0, ["0", "0"]],
    ]) {
        data.totals.segments = segments;
        data.categories = { sponsor, intro };
        await page.goto(base);
        await page.waitForSelector("#categories progress");
        assert.deepEqual(await page.locator("#categories progress").evaluateAll(bars =>
            bars.map(bar => bar.getAttribute("aria-valuetext"))), expectation);
    }
    assert.deepEqual(errors, []);
});
