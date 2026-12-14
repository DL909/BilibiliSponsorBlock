import { readFile } from "node:fs/promises";
import { test, expect } from "./fixtures/extension";
import { writeSyncStorage } from "./support/extensionStorage";
import { routeMockBilibiliVideoPage, setMockVideoTime, getMockVideoTime } from "./support/bilibiliPage";
import { waitForBilibiliContentScript } from "./support/submissionNotice";

test("@local-server keeps the previous snapshot on a failed replacement and skips only during outages", async ({
    extensionId, extensionPage: page, extensionServiceWorker: worker, extensionContext, sendContentMessage,
}) => {
    test.setTimeout(180_000);
    const root = "http://127.0.0.1:9891/community";
    const bvid = "BV1fVySYpEtH", cid = "26453804472";
    const header = "videoID,cid,startTime,endTime,category\n";
    const csv = (name: string, data: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(header + data) });
    const archive = process.env.BSB_SNAPSHOT_20261212;
    const count = archive ? 389978 : 1;
    await worker.evaluate(() => chrome.storage.local.set({ communityUiLanguage: "en" }));
    await writeSyncStorage(worker, {
        serverPreferences: { migratedFrom: "0.16.0", primary: root, followOfficial: false, excludedIds: [], added: [] },
        categorySelections: [{ name: "sponsor", option: 2 }], trackViewCount: false,
    });
    await page.goto(`chrome-extension://${extensionId}/options/options.html#experiment`);
    const input = page.locator("#offlineSnapshotFileInput");
    const status = page.locator("#offlineSnapshotStatus");
    const exportBtn = page.locator("#exportOfflineSnapshotBtn");
    const clear = page.locator("#clearOfflineSnapshotBtn");
    await expect(status).toHaveAttribute("aria-busy", "false");
    await input.setInputFiles(archive ?? csv("ok.csv", `${bvid},${cid},51.138,65.063,sponsor\n`));
    const hasSnapshot = async () => {
        await expect(status).toHaveAttribute("aria-busy", "false", { timeout: 90_000 });
        await expect(status).toContainText(count.toLocaleString("en-US"));
        await expect(clear).toBeEnabled();
    };
    await hasSnapshot();
    const initial = await status.textContent();
    await input.setInputFiles(csv("empty.csv", ""));
    await hasSnapshot();
    await expect(status).toHaveText(initial);

    // Fail after the first batch was written. A clear-then-commit import would lose the old pack.
    await page.evaluate(() => {
        const original = IDBObjectStore.prototype.put;
        let writes = 0;
        IDBObjectStore.prototype.put = function (...args: Parameters<typeof original>) {
            if (this.name === "videos" && ++writes === 2001) {
                IDBObjectStore.prototype.put = original;
                throw new DOMException("out of space", "QuotaExceededError");
            }
            return original.apply(this, args);
        };
    });
    const more = Array.from({ length: 2100 }, (_, i) => `${bvid},${i + 1},10,15,sponsor\n`).join("");
    await input.setInputFiles(csv("too-large.csv", more));
    await hasSnapshot();
    await page.reload();
    await hasSnapshot();
    await expect(status).toHaveText(initial);
    const downloadReady = page.waitForEvent("download", { timeout: 60_000 });
    await exportBtn.click();
    const download = await downloadReady;
    const text = await readFile(await download.path(), "utf8");
    expect(text.split("\n").length - 2).toBe(count);
    expect(text.includes(`${bvid},${cid},51.138,65.063,sponsor`)).toBe(true);
    page.once("dialog", dialog => dialog.dismiss());
    await clear.click();
    await expect(status).toHaveText(initial);

    let outage = true;
    await extensionContext.route(root + "/api/segments?*", route => route.fulfill({
        status: outage ? 503 : 200, json: [], headers: { "Cache-Control": "no-store" },
    }));
    await routeMockBilibiliVideoPage(page, { bvid, cid, currentTime: 49, paused: true });
    const check = async (expectedStatus: number, found: boolean) => {
        await page.goto("https://www.bilibili.com/video/" + bvid + "/");
        await waitForBilibiliContentScript(page, sendContentMessage);
        await expect.poll(async () => {
            const r = await sendContentMessage<{ status: number; found: boolean; usingCachedSegments: boolean }>({
                message: "isInfoFound", updating: false,
            });
            return r && [r.status, r.found, Boolean(r.usingCachedSegments)];
        }).toEqual([expectedStatus, found, found]);
    };
    await check(503, true);
    // Cross the segment boundary during playback. A manual seek inside it may opt out of skipping.
    await setMockVideoTime(page, 49);
    await page.locator('video').first().evaluate((v: HTMLVideoElement) => v.play());
    await expect.poll(() => getMockVideoTime(page)).toBeGreaterThanOrEqual(65);
    outage = false;
    await check(404, false);
});
