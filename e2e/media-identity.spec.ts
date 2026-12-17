import { expect, test } from "./fixtures/extension";
import { defaultMockBvid, defaultMockCid, getMockVideoTime, routeMockBilibiliVideoPage, setMockVideoTime } from "./support/bilibiliPage";
import { writeSyncStorage } from "./support/extensionStorage";
import { routeMockSponsorSegments, type MockSponsorSegment } from "./support/sponsorBlockApi";
import { waitForBilibiliContentScript } from "./support/submissionNotice";

test("reconciles a reused video's identity when metadata follows an early navigation signal", async ({
    extensionPage: page, sendContentMessage,
}) => {
    await routeMockBilibiliVideoPage(page);
    await page.goto(`https://www.bilibili.com/video/${defaultMockBvid}/`);
    await waitForBilibiliContentScript(page, sendContentMessage);
    await expect(page.locator("#bsbPlayerButtonContainer")).toHaveCount(1);
    await page.evaluate(({ bvid, cid }) => {
        const pageWindow = window as unknown as {
            __INITIAL_STATE__?: unknown;
            player: { getManifest: () => { bvid: string; cid: string; p: number } };
        };
        delete pageWindow.__INITIAL_STATE__;
        pageWindow.player.getManifest = () => ({ bvid, cid, p: 1 });
        history.pushState(null, "", "?p=2");
    }, { bvid: defaultMockBvid, cid: defaultMockCid });
    expect((await sendContentMessage<{ videoID: string }>({ message: "getVideoID" })).videoID)
        .toBe(`${defaultMockBvid}+${defaultMockCid}`);
    await page.evaluate((bvid) => {
        const pageWindow = window as unknown as {
            player: { getManifest: () => { bvid: string; cid: string; p: number } };
        };
        pageWindow.player.getManifest = () => ({ bvid, cid: "654321", p: 2 });
        document.querySelector("video").dispatchEvent(new Event("loadedmetadata"));
    }, defaultMockBvid);
    await expect.poll(async () => (await sendContentMessage<{ videoID: string }>({ message: "getVideoID" })).videoID)
        .toBe(`${defaultMockBvid}+654321`);
    await page.evaluate(({ bvid, cid }) => {
        const w = window as unknown as { player: { getManifest: () => { bvid: string; cid: string; p: number } } };
        w.player.getManifest = () => ({ bvid, cid, p: 1 });
        history.pushState(null, "", "?p=1");
        document.querySelector("video").dispatchEvent(new Event("loadedmetadata"));
    }, { bvid: defaultMockBvid, cid: defaultMockCid });
    await expect.poll(async () => (await sendContentMessage<{ videoID: string }>({ message: "getVideoID" })).videoID)
        .toBe(`${defaultMockBvid}+${defaultMockCid}`);
    await expect(page.locator("#bsbPlayerButtonContainer")).toHaveCount(1);
});

test("tracks consecutive video switches without replacing the player", async ({ extensionPage: page, sendContentMessage }) => {
    await routeMockBilibiliVideoPage(page);
    await page.goto(`https://www.bilibili.com/video/${defaultMockBvid}/`);
    await waitForBilibiliContentScript(page, sendContentMessage);
    for (const bvid of ["BV1cNYP6wEiB", "BV1inJc6jERA"]) {
        await page.evaluate(({ bvid, cid }) => {
            const w = window as unknown as {
                __INITIAL_STATE__: { bvid: string; cid: string };
                player: { getManifest: () => { bvid: string; cid: string; p: number } };
            };
            Object.assign(w.__INITIAL_STATE__, { bvid, cid });
            w.player.getManifest = () => ({ bvid, cid, p: 1 });
            history.pushState(null, "", `/video/${bvid}/`);
            document.querySelector("video").dispatchEvent(new Event("loadedmetadata"));
        }, { bvid, cid: defaultMockCid });
        await expect.poll(async () => (await sendContentMessage<{ videoID: string }>({ message: "getVideoID" })).videoID)
            .toBe(`${bvid}+${defaultMockCid}`);
        await expect(page.locator("#bsbPlayerButtonContainer")).toHaveCount(1);
    }
});

for (const mode of ["legacy", "rules"] as const) {
    test(mode + ": collection switches replace popup intervals and skip targets when first page state persists", async ({
        extensionPage: page, extensionContext, extensionServiceWorker, sendContentMessage,
    }) => {
        await writeSyncStorage(extensionServiceWorker, { skipOnSeekToSegment: true, skipEngineMode: mode });
        const episodes = [
            { bvid: defaultMockBvid, cid: defaultMockCid, start: 10 },
            { bvid: "BV1BLPLzAEM3", cid: "654321", start: 30 },
            { bvid: "BV1inJc6jERA", cid: "789012", start: null },
        ];
        const responses = episodes.map(({ bvid, cid, start }) => ({
            videoID: bvid,
            segments: start === null ? [] : [{
                segment: [start, start + 10], UUID: "episode-" + cid, cid,
                category: "sponsor", actionType: "skip", videoDuration: 120,
            } satisfies MockSponsorSegment],
        }));
        for (const { videoID, segments } of responses) await routeMockSponsorSegments(extensionContext, videoID, segments);
        await extensionContext.route("https://bsbsb.top/api/skipSegments/**", route => route.fulfill({ json: responses }));
        await routeMockBilibiliVideoPage(page, { currentTime: 0, paused: false });
        await page.goto("https://www.bilibili.com/video/" + defaultMockBvid + "/");
        await waitForBilibiliContentScript(page, sendContentMessage);
        const popupIntervals = async () => {
            const info = await sendContentMessage<{ sponsorTimes: { segment: number[] }[] }>({
                message: "isInfoFound", updating: false,
            }).catch(() => undefined);
            return info?.sponsorTimes?.map(item => item.segment);
        };
        const selectEpisode = async (index: number) => {
            await page.evaluate(({ bvid, cid }) => {
                const w = window as unknown as { player: { getManifest: () => unknown } };
                history.pushState(null, "", "/zh-Hans/video/" + bvid + "?spm_id_from=333.788.videopod.sections");
                w.player.getManifest = () => ({ bvid, cid, p: 1 });
                document.querySelector("video").dispatchEvent(new Event("loadedmetadata"));
            }, episodes[index]);
        };
        await expect.poll(popupIntervals).toEqual([[10, 20]]);
        await selectEpisode(1);
        await expect.poll(popupIntervals).toEqual([[30, 40]]);
        await setMockVideoTime(page, 11, true);
        await expect.poll(() => getMockVideoTime(page)).toBeGreaterThan(11.3);
        expect(await getMockVideoTime(page)).toBeLessThan(20);
        await setMockVideoTime(page, 31, true);
        // Normal playback needs nine seconds to reach 40. Only a skip should pass.
        await expect.poll(() => getMockVideoTime(page), { timeout: 4000 }).toBeGreaterThanOrEqual(40);
        await selectEpisode(2);
        await expect.poll(popupIntervals).toEqual([]);
        await expect(page.locator("[id^='sponsorSkipNoticeContainer']")).toHaveCount(0);
        await selectEpisode(0);
        await expect.poll(popupIntervals).toEqual([[10, 20]]);
        await expect(page.locator("#bsbPlayerButtonContainer")).toHaveCount(1);
    });
}

test("closing a video tab leaves the next video's controls usable", async ({
    extensionPage: page, extensionContext, sendContentMessage,
}) => {
    await routeMockBilibiliVideoPage(page);
    await page.goto(`https://www.bilibili.com/video/${defaultMockBvid}/`);
    await waitForBilibiliContentScript(page, sendContentMessage);
    const next = await extensionContext.newPage();
    await page.close();
    const bvid = "BV1cNYP6wEiB";
    await routeMockBilibiliVideoPage(next, { bvid });
    await next.goto(`https://www.bilibili.com/video/${bvid}/`);
    expect((await waitForBilibiliContentScript(next, sendContentMessage)).videoID).toBe(`${bvid}+${defaultMockCid}`);
    await expect(next.locator("#bsbPlayerButtonContainer")).toHaveCount(1);
});
