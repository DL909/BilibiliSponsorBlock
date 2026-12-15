import { ActionType, BVID, Category, CID, SegmentUUID, SponsorSourceType, SponsorTime } from "../types";

const DB_NAME = "bsb_offline_snapshot";
const DB_VERSION = 1;
const STORE_VIDEOS = "videos";
const STORE_META = "meta";
const META_KEY = "snapshot";
export const MAX_SNAPSHOT_BYTES = 128 * 1024 * 1024;
const ALLOWED_CATEGORIES = new Set<string>([
    "sponsor",
    "selfpromo",
    "interaction",
    "intro",
    "outro",
    "preview",
    "padding",
    "filler",
    "music_offtopic",
]);

export interface OfflineSnapshotMeta {
    id: string;
    sourceName: string;
    importedAt: number;
    segmentCount: number;
    videoCount: number;
    duplicateRows?: number;
}

type CompactSegment = [number, number, string];

interface OfflineVideoRecord {
    k: string;
    s: CompactSegment[];
}

export interface ParsedSnapshotData {
    byVideoPart: Map<string, CompactSegment[]>;
    segmentCount: number;
    skippedRows: number;
    duplicateRows: number;
    firstInvalidLine?: number;
}

export class InvalidSnapshotRowsError extends Error {
    constructor(readonly count: number, readonly line: number) {
        super("Invalid snapshot rows");
    }
}

function deterministicUuid(bvId: string, cid: string, start: number, end: number, category: string): SegmentUUID {
    const json = JSON.stringify([bvId, cid, start, end, category, "skip"]);
    const utf8 = new TextEncoder().encode(json);
    let binary = "";
    for (let i = 0; i < utf8.length; i++) {
        binary += String.fromCharCode(utf8[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") as SegmentUUID;
}

async function decompressStreamBytes(payload: Uint8Array, format: "gzip" | "deflate-raw"): Promise<Uint8Array> {
    if (typeof DecompressionStream !== "function" || typeof ReadableStream !== "function") {
        throw new Error("DecompressionStream is unavailable in this runtime");
    }
    const source = new ReadableStream<Uint8Array>({
        start(controller) {
            controller.enqueue(payload);
            controller.close();
        },
    });
    const reader = source.pipeThrough(new DecompressionStream(format) as unknown as TransformStream<Uint8Array, Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    let chunk = await reader.read();
    while (!chunk.done) {
        const value = chunk.value;
        total += value.byteLength;
        if (total > MAX_SNAPSHOT_BYTES) {
            await reader.cancel();
            throw new Error("Archive entry exceeds maximum size");
        }
        chunks.push(value);
        chunk = await reader.read();
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return merged;
}

function crc32(data: Uint8Array): number {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let entry = i;
        for (let bit = 0; bit < 8; bit++) entry = (entry >>> 1) ^ (entry & 1 ? 0xedb88320 : 0);
        table[i] = entry;
    }
    let result = 0xffffffff;
    for (const byte of data) result = (result >>> 8) ^ table[(result ^ byte) & 0xff];
    return (result ^ 0xffffffff) >>> 0;
}

function findZipEocd(view: DataView, length: number): number {
    const minOffset = Math.max(0, length - 65557);
    for (let offset = length - 22; offset >= minOffset; offset--) {
        if (view.getUint32(offset, true) === 0x06054b50) {
            return offset;
        }
    }
    throw new Error("Invalid ZIP archive (missing central directory)");
}

async function extractFirstCsvFromZip(bytes: Uint8Array): Promise<string> {
    if (bytes.byteLength < 22) {
        throw new Error("Invalid ZIP archive");
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const eocdOffset = findZipEocd(view, bytes.byteLength);
    const entryCount = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    const decoder = new TextDecoder("utf-8", { fatal: false });

    for (let i = 0; i < entryCount; i++) {
        if (cdOffset + 46 > bytes.byteLength || view.getUint32(cdOffset, true) !== 0x02014b50) {
            throw new Error("Corrupt ZIP central directory entry");
        }
        const compressionMethod = view.getUint16(cdOffset + 10, true);
        const checksum = view.getUint32(cdOffset + 16, true);
        const compressedSize = view.getUint32(cdOffset + 20, true);
        const uncompressedSize = view.getUint32(cdOffset + 24, true);
        const fileNameLen = view.getUint16(cdOffset + 28, true);
        const extraLen = view.getUint16(cdOffset + 30, true);
        const commentLen = view.getUint16(cdOffset + 32, true);
        const localHeaderOffset = view.getUint32(cdOffset + 42, true);
        const nameBytes = bytes.subarray(cdOffset + 46, cdOffset + 46 + fileNameLen);
        const fileName = decoder.decode(nameBytes);
        cdOffset += 46 + fileNameLen + extraLen + commentLen;

        if (!fileName.toLowerCase().endsWith(".csv") || fileName.includes("..")) {
            continue;
        }
        if (uncompressedSize > MAX_SNAPSHOT_BYTES || compressedSize > MAX_SNAPSHOT_BYTES) {
            throw new Error("CSV archive entry exceeds size limit");
        }
        if (localHeaderOffset + 30 > bytes.byteLength || view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
            throw new Error("Corrupt ZIP local file header");
        }
        const localNameLen = view.getUint16(localHeaderOffset + 26, true);
        const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const dataEnd = dataStart + compressedSize;
        if (dataEnd > bytes.byteLength) {
            throw new Error("Truncated ZIP archive entry");
        }
        const compressedPayload = bytes.subarray(dataStart, dataEnd);
        let rawBytes: Uint8Array;
        if (compressionMethod === 0) {
            rawBytes = compressedPayload;
        } else if (compressionMethod === 8) {
            rawBytes = await decompressStreamBytes(compressedPayload, "deflate-raw");
        } else {
            throw new Error(`Unsupported ZIP compression method: ${compressionMethod}`);
        }
        if (rawBytes.length !== uncompressedSize || crc32(rawBytes) !== checksum) {
            throw new Error("CSV checksum or size mismatch");
        }
        return new TextDecoder("utf-8", { fatal: true }).decode(rawBytes);
    }

    throw new Error("No CSV file found inside ZIP archive");
}

export async function extractCsvTextFromBytes(bytes: Uint8Array): Promise<string> {
    if (bytes.byteLength > MAX_SNAPSHOT_BYTES) throw new Error("File exceeds size limit");
    if (bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
        return extractFirstCsvFromZip(bytes);
    }
    if (bytes.byteLength >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
        const plain = await decompressStreamBytes(bytes, "gzip");
        return new TextDecoder("utf-8", { fatal: true }).decode(plain);
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function parseSnapshotCsv(csvText: string): ParsedSnapshotData {
    const cleanText = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;
    const lines = cleanText.split(/\r?\n/);
    let headerIndex = 0;
    while (headerIndex < lines.length && lines[headerIndex].trim() === "") {
        headerIndex++;
    }
    if (headerIndex >= lines.length || lines[headerIndex].trim() !== "videoID,cid,startTime,endTime,category") {
        throw new Error("Invalid CSV header: expected videoID,cid,startTime,endTime,category");
    }

    const byVideoPart = new Map<string, CompactSegment[]>();
    let segmentCount = 0;
    let skippedRows = 0;
    let firstInvalidLine: number | undefined;

    for (let i = headerIndex + 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const parts = line.split(",");
        const [videoID, cid, rawStart, rawEnd, category] = parts;
        const startTime = Number(rawStart);
        const endTime = Number(rawEnd);
        if (
            parts.length !== 5 ||
            !/^BV[A-Za-z0-9]{10}$/.test(videoID) ||
            !/^[1-9][0-9]{0,19}$/.test(cid) ||
            !rawStart.trim() || !rawEnd.trim() ||
            !Number.isFinite(startTime) ||
            !Number.isFinite(endTime) ||
            startTime < 0 ||
            endTime <= startTime ||
            !ALLOWED_CATEGORIES.has(category)
        ) {
            firstInvalidLine ??= i + 1;
            skippedRows++;
            continue;
        }
        const key = `${videoID}:${cid}`;
        let list = byVideoPart.get(key);
        if (!list) {
            list = [];
            byVideoPart.set(key, list);
        }
        list.push([startTime, endTime, category]);
        segmentCount++;
    }

    // Allocate a temporary set only for parts with more than one interval.
    let duplicateRows = 0;
    for (const [key, list] of byVideoPart) {
        if (list.length < 2) continue;
        const seen = new Set<string>();
        const unique = list.filter(row => {
            const id = row.join(",");
            if (seen.has(id)) return false;
            seen.add(id);
            return true;
        });
        duplicateRows += list.length - unique.length;
        byVideoPart.set(key, unique);
    }
    return { byVideoPart, segmentCount: segmentCount - duplicateRows, skippedRows, duplicateRows, firstInvalidLine };
}

function openSnapshotDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") {
            reject(new Error("IndexedDB unavailable"));
            return;
        }
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE_VIDEOS)) {
                db.createObjectStore(STORE_VIDEOS, { keyPath: "k" });
            }
            if (!db.objectStoreNames.contains(STORE_META)) {
                db.createObjectStore(STORE_META, { keyPath: "id" });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
    });
}

function txDone(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new DOMException("IndexedDB transaction aborted", "AbortError"));
        tx.onerror = event => reject(tx.error ?? (event.target as IDBRequest)?.error ?? new DOMException("IndexedDB transaction failed"));
    });
}

export async function getOfflineSnapshotMeta(): Promise<OfflineSnapshotMeta | null> {
    const db = await openSnapshotDb();
    try {
        const tx = db.transaction(STORE_META, "readonly");
        const req = tx.objectStore(STORE_META).get(META_KEY);
        await txDone(tx);
        return req.result ?? null;
    } finally {
        db.close();
    }
}

export async function clearOfflineSnapshot(): Promise<void> {
    if (typeof indexedDB === "undefined") return;
    const db = await openSnapshotDb();
    try {
        const tx = db.transaction([STORE_VIDEOS, STORE_META], "readwrite");
        tx.objectStore(STORE_VIDEOS).clear();
        tx.objectStore(STORE_META).clear();
        await txDone(tx);
    } finally {
        db.close();
    }
}

export async function importOfflineSnapshotBytes(
    bytes: Uint8Array,
    sourceName: string,
    onProgress?: (writtenVideos: number, totalVideos: number) => void
): Promise<OfflineSnapshotMeta> {
    const csvText = await extractCsvTextFromBytes(bytes);
    const parsed = parseSnapshotCsv(csvText);
    if (parsed.skippedRows) throw new InvalidSnapshotRowsError(parsed.skippedRows, parsed.firstInvalidLine);
    if (!parsed.segmentCount) throw new Error("Invalid snapshot rows");
    const db = await openSnapshotDb();
    try {
        const meta: OfflineSnapshotMeta = {
            id: META_KEY,
            sourceName,
            importedAt: Date.now(),
            segmentCount: parsed.segmentCount,
            videoCount: parsed.byVideoPart.size,
            duplicateRows: parsed.duplicateRows,
        };
        // Keep the replacement atomic. Queue a bounded batch while the transaction is active.
        const tx = db.transaction([STORE_VIDEOS, STORE_META], "readwrite");
        const done = txDone(tx);
        const store = tx.objectStore(STORE_VIDEOS);
        const entries = parsed.byVideoPart.entries();
        let written = 0;
        const writeBatch = () => {
            try {
                if (written) onProgress?.(written, meta.videoCount);
                if (written === meta.videoCount) {
                    tx.objectStore(STORE_META).put(meta);
                    return;
                }
                const end = Math.min(written + 2000, meta.videoCount);
                while (written < end) {
                    const [k, s] = entries.next().value;
                    const request = store.put({ k, s } satisfies OfflineVideoRecord);
                    written++;
                    if (written === end) request.onsuccess = writeBatch;
                }
            } catch {
                tx.abort();
            }
        };
        store.clear().onsuccess = writeBatch;
        await done;
        return meta;
    } finally {
        db.close();
    }
}

export async function exportOfflineSnapshotCsv(): Promise<{ csv: string; meta: OfflineSnapshotMeta } | null> {
    if (typeof indexedDB === "undefined") return null;
    const db = await openSnapshotDb();
    try {
        const tx = db.transaction([STORE_META, STORE_VIDEOS], "readonly");
        const done = txDone(tx);
        const metaRequest = tx.objectStore(STORE_META).get(META_KEY);
        const store = tx.objectStore(STORE_VIDEOS);
        const lines: string[] = ["videoID,cid,startTime,endTime,category"];
        const readBatch = (after?: string) => {
            const req = store.getAll(after ? IDBKeyRange.lowerBound(after, true) : undefined, 2000);
            req.onsuccess = () => {
                const rows = req.result as OfflineVideoRecord[];
                for (const { k, s } of rows) {
                    const key = k.replace(":", ",");
                    for (const segment of s) lines.push(key + "," + segment.join(","));
                }
                if (rows.length === 2000) readBatch(rows[rows.length - 1].k);
            };
        };
        readBatch();
        await done;
        const meta = metaRequest.result as OfflineSnapshotMeta | undefined;
        if (!meta?.segmentCount) return null;
        if (lines.length !== meta.segmentCount + 1) throw new Error("Incomplete snapshot");
        return { csv: lines.join("\n") + "\n", meta };
    } finally {
        db.close();
    }
}

export async function lookupOfflineSegments(bvId: BVID, cid: CID): Promise<SponsorTime[]> {
    if (typeof indexedDB === "undefined") return [];
    try {
        const db = await openSnapshotDb();
        try {
            const tx = db.transaction(STORE_VIDEOS, "readonly");
            const store = tx.objectStore(STORE_VIDEOS);
            const record = await new Promise<OfflineVideoRecord | undefined>((resolve, reject) => {
                const req = store.get(`${bvId}:${cid}`);
                req.onsuccess = () => resolve(req.result as OfflineVideoRecord | undefined);
                req.onerror = () => reject(req.error);
            });
            await txDone(tx);
            if (!record?.s?.length) return [];
            return record.s.map(([startTime, endTime, category]) => ({
                category: category as Category,
                segment: [startTime, endTime],
                actionType: ActionType.Skip,
                cid,
                UUID: deterministicUuid(bvId, cid, startTime, endTime, category),
                source: SponsorSourceType.Server,
            }));
        } finally {
            db.close();
        }
    } catch {
        return [];
    }
}
