import { NewVideoID, BVID, CID } from "../types";
import { CalculateAvidToBvid } from "./bvidAvidUtils";

export type VideoRoute = { bvid: BVID; page: number };

/** Bilibili can add a language prefix on the first in-page episode switch. */
export function playbackPath(pathname: string): string {
    return pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2,4})?(?=\/(?:video|list)\/)/i, "");
}

/** Only bind playback to an explicit video route. Festival and bangumi pages have their own IDs. */
export function getVideoRoute(url: string): VideoRoute | null {
    let location: URL;
    try {
        location = new URL(url);
    } catch {
        return null;
    }
    if (location.hostname !== "www.bilibili.com") return null;
    const path = playbackPath(location.pathname);
    const pathID = path.match(/^\/video\/(BV1[\da-zA-Z]{9}|av\d+)(?:\/|$)/)?.[1];
    const id = pathID ?? (path.startsWith("/list/") ? location.searchParams.get("bvid") : null);
    const aid = id?.startsWith("av") ? Number(id.slice(2)) : 0;
    const bvid = Number.isSafeInteger(aid) && aid > 0 ? CalculateAvidToBvid(aid) : id;
    if (!bvid || !/^BV1[\da-zA-Z]{9}$/.test(bvid)) return null;
    const page = Number(location.searchParams.get("p"));
    return { bvid: bvid as BVID, page: Number.isSafeInteger(page) && page > 0 ? page : 1 };
}

export function parseBvidAndCidFromVideoId(videoId: NewVideoID): { bvId: BVID; cid: CID | null } {
    if (!videoId) {
        return { bvId: null as unknown as BVID, cid: null };
    }
    const [bvId, cid = null] = videoId.split("+") as [BVID, CID?];
    return { bvId, cid };
}
