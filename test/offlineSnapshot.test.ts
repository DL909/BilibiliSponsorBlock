import * as zlib from "node:zlib";
import { ReadableStream as NodeReadableStream, DecompressionStream as NodeDecompressionStream } from "node:stream/web";
import { ActionType, BVID, Category, CID, SponsorSourceType } from "../src/types";
import { extractCsvTextFromBytes, parseSnapshotCsv } from "../src/requests/offlineSnapshot";
import * as offlineSnapshotModule from "../src/requests/offlineSnapshot";
import { getSegmentsBackground } from "../src/requests/background/segmentRequest";

jest.mock("../src/config", () => ({
    __esModule: true,
    default: {
        ready: Promise.resolve(),
        config: {
            enableCache: true,
            muteSegments: false,
            fullVideoSegments: false,
            categorySelections: [{ name: "sponsor" }, { name: "intro" }],
        },
    },
}));
jest.mock("../src/config/categoryConfig", () => ({
    isCategoryEnabled: (c: { name: string }) => c.name === "sponsor",
}));
jest.mock("../src/requests/background-request-proxy", () => ({
    callAPI: jest.fn(),
    getReadOnlyServerAddress: async () => "https://test.invalid/community",
}));
jest.mock("../src/utils/hash", () => ({
    getVideoIDHash: async (v: string) => "hash-" + v.replace(/[^A-Za-z0-9]/g, "").slice(0, 20),
}));
jest.mock("../src/requests/background/backgroundCache", () => {
    const store = new Map<string, unknown>();
    return {
        segmentsCache: {
            get: async (key: string) => store.get(key),
            set: async (key: string, value: unknown) => { store.set(key, value); },
            delete: async (key: string) => { store.delete(key); },
            clear: async () => { store.clear(); },
        },
    };
});

function buildSingleEntryZip(fileName: string, content: Uint8Array, deflate: boolean): Uint8Array {
    const method = deflate ? 8 : 0;
    const payload = deflate ? Uint8Array.from(zlib.deflateRawSync(content)) : content;
    const nameBytes = new TextEncoder().encode(fileName);

    let crc = 0xffffffff;
    for (const value of content) {
        crc ^= value;
        for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    crc = ~crc >>> 0;
    const local = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(8, method, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, payload.byteLength, true);
    localView.setUint32(22, content.byteLength, true);
    localView.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    const cdOffset = local.length + payload.byteLength;
    const cd = new Uint8Array(46 + nameBytes.length);
    const cdView = new DataView(cd.buffer);
    cdView.setUint32(0, 0x02014b50, true);
    cdView.setUint16(4, 20, true);
    cdView.setUint16(6, 20, true);
    cdView.setUint16(10, method, true);
    cdView.setUint32(16, crc, true);
    cdView.setUint32(20, payload.byteLength, true);
    cdView.setUint32(24, content.byteLength, true);
    cdView.setUint16(28, nameBytes.length, true);
    cd.set(nameBytes, 46);

    const eocd = new Uint8Array(22);
    const eocdView = new DataView(eocd.buffer);
    eocdView.setUint32(0, 0x06054b50, true);
    eocdView.setUint16(8, 1, true);
    eocdView.setUint16(10, 1, true);
    eocdView.setUint32(12, cd.length, true);
    eocdView.setUint32(16, cdOffset, true);

    const combined = new Uint8Array(local.length + payload.length + cd.length + eocd.length);
    let offset = 0;
    for (const part of [local, payload, cd, eocd]) {
        combined.set(part, offset);
        offset += part.length;
    }
    return combined;
}

beforeAll(() => {
    if (typeof globalThis.ReadableStream === "undefined") {
        (globalThis as unknown as { ReadableStream: unknown }).ReadableStream = NodeReadableStream;
    }
    if (typeof globalThis.DecompressionStream === "undefined") {
        (globalThis as unknown as { DecompressionStream: unknown }).DecompressionStream = NodeDecompressionStream;
    }
});

test("parseSnapshotCsv validates header, filters bad rows, and deduplicates", () => {
    const csv = [
        "\ufeffvideoID,cid,startTime,endTime,category",
        "BV1MAe8zYEch,31872453235,10.5,25,sponsor\r",
        "BV1MAe8zYEch,31872453235,10.5,25,sponsor",
        "BV1MAe8zYEch,31872453235,30,45,intro",
        "BAD_ID,123,1,2,sponsor",
        "BV1MAe8zYEch,123, ,12,sponsor",
        "BV1MAe8zYEch,123,20,10,sponsor",
        "BV1MAe8zYEch,123,10,20,unknown_cat",
    ].join("\n");

    const parsed = parseSnapshotCsv(csv);
    expect(parsed.segmentCount).toBe(2);
    expect(parsed.duplicateRows).toBe(1);
    expect(parsed.firstInvalidLine).toBe(5);
    expect(parsed.skippedRows).toBe(4);
    expect(parsed.byVideoPart.get("BV1MAe8zYEch:31872453235")).toEqual([
        [10.5, 25, "sponsor"],
        [30, 45, "intro"],
    ]);

    expect(() => parseSnapshotCsv("wrong,header\n")).toThrow(/Invalid CSV header/);
});

test("snapshot diagnostics count exact duplicates separately and retain different parts and categories", () => {
    const data = parseSnapshotCsv([
        "", "videoID,cid,startTime,endTime,category", "",
        "BV1MAe8zYEch,123,10,20,sponsor",
        "BV1MAe8zYEch,123,10.0,20.00,sponsor",
        "BV1MAe8zYEch,123,10,20,intro",
        "BV1MAe8zYEch,124,10,20,sponsor",
        "BV1MAe8zYEch,123,10.01,20,sponsor",
        "truncated", "invalid,1,10,20,intro",
    ].join("\r\n"));
    expect(data).toMatchObject({ segmentCount: 4, duplicateRows: 1, skippedRows: 2, firstInvalidLine: 9 });
    expect(data.byVideoPart.size).toBe(2);
});

test("extractCsvTextFromBytes decodes CSV, stored ZIP, deflated ZIP, and GZIP", async () => {
    const csvText = "videoID,cid,startTime,endTime,category\nBV1MAe8zYEch,31872453235,10,20,sponsor\n";
    const csvBytes = new TextEncoder().encode(csvText);

    expect(await extractCsvTextFromBytes(csvBytes)).toBe(csvText);

    const storedZip = buildSingleEntryZip("public-skip-segments-2026-11-22.csv", csvBytes, false);
    expect(await extractCsvTextFromBytes(storedZip)).toBe(csvText);

    storedZip[30 + "public-skip-segments-2026-11-22.csv".length + 1] ^= 1;
    await expect(extractCsvTextFromBytes(storedZip)).rejects.toThrow();

    const deflatedZip = buildSingleEntryZip("public-skip-segments-2026-11-22.csv", csvBytes, true);
    expect(await extractCsvTextFromBytes(deflatedZip)).toBe(csvText);

    const gzipped = Uint8Array.from(zlib.gzipSync(csvBytes));
    expect(await extractCsvTextFromBytes(gzipped)).toBe(csvText);
});

test.each([408, 429, 502, 503])("falls back to offline snapshot for HTTP %i and filters categories", async status => {
    const lookupSpy = jest.spyOn(offlineSnapshotModule, "lookupOfflineSegments").mockResolvedValue([
        {
            category: "sponsor" as Category,
            segment: [47, 65],
            actionType: ActionType.Skip,
            cid: "31872453235" as CID,
            UUID: "offline-uuid-1" as never,
            source: SponsorSourceType.Server,
        },
        {
            category: "intro" as Category,
            segment: [0, 12],
            actionType: ActionType.Skip,
            cid: "31872453235" as CID,
            UUID: "offline-uuid-2" as never,
            source: SponsorSourceType.Server,
        },
    ]);
    global.fetch = jest.fn(async () => new Response("unavailable", { status })) as unknown as typeof fetch;

    const result = await getSegmentsBackground("BV1MAe8zYEch+31872453235" as never);
    expect(lookupSpy).toHaveBeenCalledWith("BV1MAe8zYEch" as BVID, "31872453235" as CID);
    expect(result.status).toBe(status);
    expect(result.usingCachedSegments).toBe(true);
    expect(result.segments).toHaveLength(1);
    expect(result.segments?.[0].category).toBe("sponsor");
    lookupSpy.mockRestore();
});


test.each(["", "BV1MAe8zYEch,123,10,20,sponsor\nBAD,123,1,2,intro"])(
    "rejects empty or partially invalid data before opening a write transaction", async content => {
        const bytes = new TextEncoder().encode("videoID,cid,startTime,endTime,category\n" + content);
        await expect(offlineSnapshotModule.importOfflineSnapshotBytes(bytes, "invalid.csv")).rejects.toThrow("Invalid snapshot rows");
    }
);

test.each([200, 401, 403, 404])("a definitive response (%i) never revives offline segments", async status => {
    const lookup = jest.spyOn(offlineSnapshotModule, "lookupOfflineSegments").mockResolvedValue([]);
    global.fetch = jest.fn(async () => new Response("[]", { status })) as unknown as typeof fetch;
    await getSegmentsBackground("BV1MAe8zYEch+31872453235" as never, true);
    expect(lookup).not.toHaveBeenCalled();
    lookup.mockRestore();
});
