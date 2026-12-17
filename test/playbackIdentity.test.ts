/** @jest-environment jsdom */
import { readPlaybackIdentity } from "../src/document/playbackIdentity";
import type { AID, BVID, CID } from "../src/types";
import { getVideoRoute } from "../src/utils/videoIdUtils";

const first = "BV1BLPLzAEM3" as BVID;
const second = "BV1d7PfzSEnX" as BVID;
const manifest = { aid: null, bvid: second, cid: "36592421943" as CID, p: 1 };

describe("collection playback identity", () => {
    beforeEach(() => {
        window.__INITIAL_STATE__ = {
            bvid: first, cid: "36389522796",
            videoData: { pages: [{ page: 1, cid: "36389522796" }, { page: 2, cid: "76543" }] },
        } as unknown as Window["__INITIAL_STATE__"];
    });
    afterEach(() => { delete window.__INITIAL_STATE__; });

    test.each(["", "/zh-Hans", "/zh-Hant", "/en", "/ja"])("recognizes %s video routes", prefix => {
        const route = getVideoRoute("https://www.bilibili.com" + prefix + "/video/" + second + "?spm_id_from=333.788");
        expect(route).toEqual({ bvid: second, page: 1 });
        expect(readPlaybackIdentity(route, manifest)).toBe(second + "+36592421943");
    });

    test("does not carry over another episode or accept a missing CID", () => {
        const route = getVideoRoute("https://www.bilibili.com/list/42?bvid=" + second);
        expect(readPlaybackIdentity(route, null)).toBeNull();
        expect(readPlaybackIdentity(route, { ...manifest, bvid: first })).toBeNull();
        expect(readPlaybackIdentity(route, { ...manifest, cid: null })).toBeNull();
    });

    test("uses the requested part from its own page list while the manifest is stale", () => {
        const route = getVideoRoute("https://www.bilibili.com/video/" + first + "/?p=2");
        expect(readPlaybackIdentity(route, { ...manifest, bvid: first, cid: "36389522796" as CID })).toBe(first + "+76543");
        expect(readPlaybackIdentity({ ...route, page: 3 }, null)).toBeNull();
    });

    test("matches an aid-only manifest and leaves other page types to their own parsers", () => {
        const av = getVideoRoute("https://www.bilibili.com/video/av170001/");
        expect(readPlaybackIdentity(av, { ...manifest, aid: "170001" as AID, bvid: null })).toBe("BV17x411w7KC+36592421943");
        expect(getVideoRoute("https://example.com/video/" + second)).toBeNull();
        expect(getVideoRoute("https://www.bilibili.com/bangumi/play/ep1?bvid=" + first)).toBeNull();
    });
});
