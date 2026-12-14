import { expect, test } from "./fixtures/extension";
import { writeSyncStorage } from "./support/extensionStorage";
import { openRealBilibiliPage } from "./support/realBilibili";
import { waitForBilibiliContentScript } from "./support/submissionNotice";

for (const mode of ["legacy", "rules"] as const) {
    test("@real skips the sample sponsor break with one notice in " + mode + " mode", async ({
        extensionPage: page, extensionServiceWorker: worker, sendContentMessage,
    }, testInfo) => {
        testInfo.setTimeout(90_000);
        await writeSyncStorage(worker, { trackViewCount: false, skipNoticeDuration: 15, disableSkipping: false, skipEngineMode: mode });
        await openRealBilibiliPage(page, testInfo, "https://www.bilibili.com/video/BV1fVySYpEtH/?t=47");
        await waitForBilibiliContentScript(page, sendContentMessage);
        const video = page.locator("video").first();
        await expect.poll(() => video.evaluate(v => v.readyState)).toBeGreaterThanOrEqual(2);
        await page.bringToFront();
        await video.evaluate(v => { v.muted = true; v.currentTime = 47; });
        await expect.poll(() => video.evaluate(async v => {
            if (v.paused) {
                try {
                    await v.play();
                } catch (error) {
                    // The player can pause its first attempt while the seek is settling.
                    if (error instanceof DOMException && error.name === "AbortError") return false;
                    throw error;
                }
            }
            return !v.paused;
        }), { timeout: 8_000 }).toBe(true);
        const notices = page.locator(".sponsorSkipMessage");
        await expect(notices.first()).toBeVisible({ timeout: 12_000 });
        await expect(notices).toHaveCount(1);
        const after = await video.evaluate(v => v.currentTime);
        expect(after).toBeGreaterThanOrEqual(65);
        console.log("[media-storm] elapsed=" + after.toFixed(3) + " notices=" + await notices.count());
    });
}
