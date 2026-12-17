import { expect, test } from "./fixtures/extension";
import { openRealBilibiliPage } from "./support/realBilibili";
import { waitForBilibiliContentScript } from "./support/submissionNotice";

test.use({ locale: "zh-CN" });

test("@real collection keeps the extension on the selected episode without a page reload", async ({
    extensionPage: page, sendContentMessage,
}, testInfo) => {
    testInfo.setTimeout(90000);
    const dismiss = page.locator(".bili-mini-close-icon");
    await page.addLocatorHandler(dismiss, () => dismiss.click());
    const episodes = ["BV1BLPLzAEM3", "BV1d7PfzSEnX", "BV1qxfCBhE4m", "BV1BLPLzAEM3"];
    await openRealBilibiliPage(page, testInfo, "https://www.bilibili.com/video/" + episodes[0] + "/");
    await waitForBilibiliContentScript(page, sendContentMessage);
    await expect(page.locator("#bsbPlayerButtonContainer")).toHaveCount(1);
    const firstDocument = await page.evaluateHandle(() => document);
    for (const [index, bvid] of episodes.entries()) {
        if (index) {
            await page.locator('.video-pod__item[data-key="' + bvid + '"]').first().click({ timeout: 12000 });
            await expect(page).toHaveURL(new RegExp("/video/" + bvid));
        }
        const readPlayer = () => page.evaluate(() => {
            const w = window as unknown as { player?: { getManifest?: () => { bvid: string; cid: string } } };
            const info = w.player?.getManifest?.();
            return { bvid: info?.bvid, cid: info?.cid };
        });
        await expect.poll(readPlayer, { timeout: 15000 }).toMatchObject({ bvid });
        const { cid } = await readPlayer();
        expect(Number(cid)).toBeGreaterThan(0);
        if (process.env.BSB_E2E_LIVE_API === "1") {
            const url = "https://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/community/api/segments";
            const response = await page.request.get(url, { params: { bv: bvid, cid } });
            expect(response.ok()).toBe(true);
            const segments: { startTime: number; endTime: number; category: string }[] = await response.json();
            const intervals = segments.filter(item => item.category === "sponsor")
                .map(item => [item.startTime, item.endTime]).sort();
            expect(intervals.length).toBeGreaterThan(0);
            await expect.poll(async () => {
                const info = await sendContentMessage<{ sponsorTimes: { segment: number[]; category: string }[] }>({
                    message: "isInfoFound", updating: false,
                }).catch(() => undefined);
                return info?.sponsorTimes?.filter(item => item.category === "sponsor").map(item => item.segment).sort();
            }).toEqual(intervals);
            console.log("Matched popup sponsor intervals", intervals);
        }
        await expect.poll(async () => (await sendContentMessage<{ videoID: string }>({ message: "getVideoID" })).videoID)
            .toBe(bvid + "+" + cid);
        expect(await firstDocument.evaluate(doc => doc === document)).toBe(true);
        console.log("Matched player and extension", new URL(page.url()).pathname, cid);
    }
});
