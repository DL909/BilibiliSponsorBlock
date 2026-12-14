import Config from "../../config";
import { isCategoryEnabled } from "../../config/categoryConfig";
import { ActionType, BVID, Category, CID, NewVideoID, SegmentUUID, SponsorSourceType, SponsorTime, SponsorTimeHashedID } from "../../types";
import { getVideoIDHash } from "../../utils/hash";
import { parseBvidAndCidFromVideoId } from "../../utils/videoIdUtils";
import { callAPI, getReadOnlyServerAddress } from "../background-request-proxy";
import { readResponseText } from "../readResponseText";
import { FetchResponse, SegmentResponse } from "../type/requestType";
import { segmentsCache } from "./backgroundCache";
import { lookupOfflineSegments } from "../offlineSnapshot";

// Exact-segment cache entries carry their fetch time so fresh entries can be
// served without a network round trip; older entries without it are treated
// as stale and refreshed (the 429/5xx fallback below can still use them).
type CachedExactResponse = FetchResponse & { fetchedAt?: number };
const EXACT_CACHE_FRESH_MS = 5 * 60 * 1000;

function isTemporaryFailure(status: number): boolean {
    return status === -1 || status === 0 || status === 408 || status === 429 || (status >= 500 && status <= 599);
}

function getEnabledActionTypes(forceFullVideo = false): ActionType[] {
    const actionTypes = [ActionType.Skip, ActionType.Poi];
    if (Config.config.muteSegments) {
        actionTypes.push(ActionType.Mute);
    }
    if (Config.config.fullVideoSegments || forceFullVideo) {
        actionTypes.push(ActionType.Full);
    }
    return actionTypes;
}

async function fetchSegmentsByHash(
    hashPrefix: string,
    ignoreCache: boolean
): Promise<FetchResponse> {
    if (ignoreCache) {
        await segmentsCache.delete(hashPrefix);
    } else {
        const cachedData = await segmentsCache.get(hashPrefix, true);
        if (cachedData) {
            return cachedData;
        }
    }

    const response = await callAPI("GET", `/api/skipSegments/${hashPrefix}`, {}, ignoreCache);
    if (response.status == 200 || response.status == 404) {
        await segmentsCache.set(hashPrefix, response);
    }
    return response;
}

async function parseExactSegments(
    body: string, bvId: BVID, cid: CID, community: boolean
): Promise<SponsorTime[] | null> {
    const rows: unknown = JSON.parse(body);
    if (!Array.isArray(rows)) return null;
    const segments = await Promise.all(rows.map(async (row): Promise<SponsorTime | null> => {
        if (!row || row.videoID !== bvId || typeof row.category !== "string" || !/^[a-z_]{1,32}$/.test(row.category) ||
            typeof row.startTime !== "number" || typeof row.endTime !== "number" || !Number.isFinite(row.startTime) ||
            !Number.isFinite(row.endTime) || row.startTime < 0) return null;
        const action = community ? row.actionType as ActionType : ActionType.Skip;
        if (!Object.values(ActionType).includes(action) ||
            ((action === ActionType.Poi || action === ActionType.Full) ? row.startTime !== row.endTime : row.endTime <= row.startTime)) return null;
        if (community && (typeof row.UUID !== "string" || !/^[A-Za-z0-9_-]{12,220}$/.test(row.UUID))) return null;
        return {
            category: row.category as Category,
            segment: action === ActionType.Poi ? [row.startTime] : [row.startTime, row.endTime],
            actionType: action,
            cid,
            UUID: (community ? row.UUID : await getVideoIDHash(JSON.stringify([bvId, cid, row.startTime, row.endTime, row.category]))) as SegmentUUID,
            source: SponsorSourceType.Server,
        };
    }));
    const seen = new Set<string>();
    const valid = segments.filter((row): row is SponsorTime => {
        if (!row) return false;
        const key = JSON.stringify([row.UUID, row.category, row.actionType, row.segment]);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    return rows.length && !valid.length ? null : valid;
}

function exactSegmentResult(
    rawSegments: SponsorTime[], categories: string[], status: number, usingCachedSegments = false
): SegmentResponse {
    const actions = getEnabledActionTypes();
    const segments = rawSegments
        .filter(segment => categories.includes(segment.category) && actions.includes(segment.actionType))
        .sort((a, b) => a.segment[0] - b.segment[0]);
    return { status, rawSegments, segments, usingCachedSegments };
}

async function fetchReadOnlySegments(
    address: string, bvId: BVID, cid: CID, categories: string[], ignoreCache: boolean,
    portSource?: string, playerDuration?: number, privateTab = false
): Promise<SegmentResponse> {
    const community = address.endsWith("/community");
    const url = new URL(address + "/api/segments");
    url.search = new URLSearchParams({ bv: bvId, cid }).toString();
    if (community && /^[A-Za-z0-9_-]{11}$/.test(portSource || "") && Number.isFinite(playerDuration) && playerDuration > 0) {
        url.searchParams.set("source", portSource);
        url.searchParams.set("duration", String(playerDuration));
    }

    // Isolate servers, video parts and confirmed reupload matching inputs.
    const key = privateTab || !Config.config.enableCache ? null : "exact:" + await getVideoIDHash(url.href);

    // Serve fresh cache entries directly: SPA back/forward and multi-tab
    // viewing shouldn't re-hit the worker for the same video part.
    if (key && !ignoreCache) {
        const snapshot = await segmentsCache.get(key, true) as CachedExactResponse | undefined;
        if (snapshot?.fetchedAt && Date.now() - snapshot.fetchedAt < EXACT_CACHE_FRESH_MS) {
            try {
                const raw = await parseExactSegments(snapshot.responseText, bvId, cid, community);
                if (raw?.length) return exactSegmentResult(raw, categories, 200, true);
            } catch {
                await segmentsCache.delete(key);
            }
        }
    }

    let status: number;
    try {
        const response = await fetch(url, {
            credentials: "omit",
            referrerPolicy: "no-referrer",
            redirect: "error",
            cache: privateTab ? "no-store" : ignoreCache ? "reload" : "default",
            signal: AbortSignal.timeout(6000),
        });
        status = response.status;
        if (response.ok) {
            const body = await readResponseText(response, 128 * 1024);
            const raw = await parseExactSegments(body, bvId, cid, community);
            if (raw) {
                if (key) {
                    if (raw.length) {
                        await segmentsCache.set(key, { responseText: body, status: 200, ok: true, fetchedAt: Date.now() } as CachedExactResponse);
                    } else {
                        await segmentsCache.delete(key);
                    }
                }
                return exactSegmentResult(raw, categories, raw.length ? 200 : 404);
            }
            status = 502;
        }
    } catch {
        status = 502;
    }

    if (key && (status === 404 || status === 401 || status === 403)) {
        await segmentsCache.delete(key);
    }
    if (key && !ignoreCache && isTemporaryFailure(status)) {
        const snapshot = await segmentsCache.get(key, true);
        if (snapshot) {
            try {
                const raw = await parseExactSegments(snapshot.responseText, bvId, cid, community);
                if (raw?.length) return exactSegmentResult(raw, categories, status, true);
            } catch {
                await segmentsCache.delete(key);
            }
        }
    }
    if (isTemporaryFailure(status)) {
        const offlineRaw = await lookupOfflineSegments(bvId, cid);
        if (offlineRaw.length) {
            return exactSegmentResult(offlineRaw, categories, status, true);
        }
    }
    return { segments: null, status };
}

// Backs the content-side clearSegmentsCache(). With a videoID, drops that
// video's hash bucket and its plain exact entry; exact entries keyed with
// reupload-matching parameters can't be recomputed here and age out on
// their own (5 min fresh window, 1 h TTL). Without a videoID, clears all.
export async function clearSegmentsCacheBackground(videoID?: string): Promise<void> {
    if (!videoID) {
        await segmentsCache.clear();
        return;
    }
    const { bvId, cid } = parseBvidAndCidFromVideoId(videoID as NewVideoID);
    if (!bvId) return;
    await segmentsCache.delete((await getVideoIDHash(bvId)).slice(0, 4));
    const address = await getReadOnlyServerAddress();
    if (address && cid) {
        const url = new URL(address + "/api/segments");
        url.search = new URLSearchParams({ bv: bvId, cid }).toString();
        await segmentsCache.delete("exact:" + await getVideoIDHash(url.href));
    }
}

export async function getSegmentsBackground(
    videoID: NewVideoID,
    ignoreCache = false, portSource?: string, playerDuration?: number, privateTab = false
): Promise<SegmentResponse> {
    const { bvId, cid } = parseBvidAndCidFromVideoId(videoID);
    if (!bvId) {
        return { segments: null, status: 404 };
    }

    const categories: string[] = Config.config.categorySelections.filter(isCategoryEnabled).map((category) => category.name);
    const address = await getReadOnlyServerAddress();
    if (address) return cid ? fetchReadOnlySegments(address, bvId, cid, categories, ignoreCache, portSource, playerDuration, privateTab) : { segments: null, status: 404 };
    const hashPrefix = (await getVideoIDHash(bvId)).slice(0, 4);
    const response = await fetchSegmentsByHash(hashPrefix, ignoreCache);

    const responseSegments: SegmentResponse = { segments: null, status: response.status };
    if (!response?.ok) {
        if (cid && isTemporaryFailure(response.status)) {
            const offlineRaw = await lookupOfflineSegments(bvId, cid);
            if (offlineRaw.length) {
                return exactSegmentResult(offlineRaw, categories, response.status, true);
            }
        }
        return responseSegments;
    }

    const allSegments: SponsorTimeHashedID[] = JSON.parse(response?.responseText);

    for (const segmentResponse of allSegments) {
        const segment = segmentResponse.segments
            ?.filter(
                (segment: SponsorTime) =>
                    getEnabledActionTypes().includes(segment.actionType) && categories.includes(segment.category)
            )
            ?.map((segment: SponsorTime) => ({
                ...segment,
                source: SponsorSourceType.Server,
            }))
            ?.sort((a: SponsorTime, b: SponsorTime) => a.segment[0] - b.segment[0]);

        if (bvId == segmentResponse.videoID) {
            responseSegments.segments = segment;
            responseSegments.rawSegments = segmentResponse.segments?.map(s => ({ ...s, source: SponsorSourceType.Server }));
        }
    }

    return responseSegments;
}
