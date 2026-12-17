import type { NewVideoID } from "../types";
import { CalculateAvidToBvid } from "../utils/bvidAvidUtils";
import type { VideoRoute } from "../utils/videoIdUtils";
import { getCidFromBvIdPage } from "./cidListMap";

type Manifest = ReturnType<NonNullable<Window["player"]["getManifest"]>>;

export function readPlaybackIdentity({ bvid, page }: VideoRoute, manifest: Manifest | null): NewVideoID | null {
    const aid = Number(manifest?.aid);
    const playing = manifest?.bvid || (Number.isSafeInteger(aid) && aid > 0 ? CalculateAvidToBvid(aid) : null);
    const valid = (cid: unknown) => /^[1-9]\d*$/.test(String(cid)) ? (bvid + "+" + cid) as NewVideoID : null;
    // The initial Vue state can stay on the first episode for the entire tab.
    if (playing === bvid && Number(manifest.p || 1) === page) {
        const liveID = valid(manifest.cid);
        if (liveID) return liveID;
    }
    const mapped = getCidFromBvIdPage(bvid, page);
    if (mapped) return valid(mapped);
    const initial = window.__INITIAL_STATE__;
    if (initial?.bvid === bvid && page === 1 && playing !== bvid) {
        return valid(initial.cid);
    }
    return null;
}
