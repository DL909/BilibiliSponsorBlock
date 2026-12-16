import {
    attachCommunityIdentity, extractCommunityIdentity, pickCommunityIdentity,
    readCommunityIdentity, restoreBackup, validateCommunityIdentity, communityTokenKey, identityFingerprint, skipHistory,
} from "../src/utils/communityIdentity";
import { callAPI, getReadOnlyServerAddress, importCommunityIdentity, readCommunitySummary } from "../src/requests/background-request-proxy";

jest.mock("../src/config", () => ({ __esModule: true, default: {
    ready: Promise.resolve(), config: {}, local: {},
} }));
let mockPrimary = "https://test.invalid/community";
jest.mock("../src/config/serverPreferences", () => ({
    getEffectiveServers: () => ({ primary: mockPrimary }),
}));
jest.mock("../src/utils/", () => ({ isFirefox: () => false, objectToURI: (url: string) => url }));
jest.mock("../src/utils/firefoxDataPermissions", () => ({
    hasFirefoxDataPermission: async () => true,
}));
jest.mock("../src/requests/serverRouter", () => ({ ServerRouter: class { } }));

const TOKEN = "123e4567-e89b-42d3-a456-426614174000";
const BASE = "https://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/community";

let storage: Record<string, unknown>;

beforeEach(() => {
    storage = {};
    (global as unknown as { chrome: unknown }).chrome = {
        storage: {
            local: {
                get: async (keys: string | string[] | null) => {
                    if (keys === null) return { ...storage };
                    const list = Array.isArray(keys) ? keys : [keys];
                    return Object.fromEntries(list.filter((k) => k in storage).map((k) => [k, storage[k]]));
                },
                set: async (items: Record<string, unknown>) => { Object.assign(storage, items); },
                remove: async (keys: string | string[]) => {
                    for (const key of Array.isArray(keys) ? keys : [keys]) delete storage[key];
                },
            },
        },
    };
});

test("identity survives export, wipe and import", async () => {
    storage = {
        bsbCommunityInstallToken: TOKEN,
        [`communityLocalName:${BASE}`]: "测试用户",
        [`bsbCommunityInstallToken:https://other.example/community`]: "123e4567-e89b-42d3-a456-426614174001",
        unsubmittedSegments: { BV1test: [] },
        someUnrelatedKey: "keep me out",
    };
    const identity = await readCommunityIdentity();
    expect(identity).toEqual({
        bsbCommunityInstallToken: TOKEN,
        [`communityLocalName:${BASE}`]: "测试用户",
        [`bsbCommunityInstallToken:https://other.example/community`]: "123e4567-e89b-42d3-a456-426614174001",
    });

    // Export file round-trips through JSON, like the real download/upload.
    const exported = attachCommunityIdentity({ unsubmittedSegments: { BV1test: [] } }, identity);
    const parsed = JSON.parse(JSON.stringify(exported));
    const { config, identity: imported } = extractCommunityIdentity(parsed);
    expect(config).toEqual({ unsubmittedSegments: { BV1test: [] } });
    expect(imported).toEqual(identity);

    // Fresh install: storage wiped, import must restore the same identity.
    storage = {};
    expect(await importCommunityIdentity(imported)).toBe(true);
    expect(await readCommunityIdentity()).toEqual(identity);
});

test("old exports without the identity field import cleanly", async () => {
    const parsed = JSON.parse(JSON.stringify({ unsubmittedSegments: {}, alreadyInstalled: true }));
    const { config, identity } = extractCommunityIdentity(parsed);
    expect(config).toEqual(parsed);
    expect(identity).toEqual({});
    expect(await importCommunityIdentity(identity)).toBe(false);
    expect(storage).toEqual({});
});

test("1.0.6 main backups keep local history but cannot assert a community submission count", async () => {
    const { config, identity } = extractCommunityIdentity({
        userID: "old-id", skipCount: 22, minutesSaved: 18.7, sponsorTimesContributed: 14,
    });
    expect(config).toEqual({ userID: "old-id", skipCount: 22, minutesSaved: 18.7 });
    expect(identity).toEqual({});
    expect(skipHistory(config)).toEqual({ skipCount: 22, minutesSaved: 18.7 });
    expect(skipHistory({ skipCount: 0, minutesSaved: 0 })).toEqual({ skipCount: 0, minutesSaved: 0 });
    for (const invalid of [-1, Number.NaN, Infinity, "14", null]) {
        expect(skipHistory({ skipCount: 0, minutesSaved: invalid })).toBeNull();
        expect(() => extractCommunityIdentity({ skipCount: invalid, minutesSaved: 0 })).toThrow();
    }
});

test("flat snapshots never put identity fields into sync and a nickname cannot replace credentials", async () => {
    const name = "communityLocalName:" + BASE;
    const { config, identity } = extractCommunityIdentity({ bsbCommunityInstallToken: TOKEN, [name]: "Saved", darkMode: true });
    expect(config).toEqual({ darkMode: true });
    expect(identity).toEqual({ bsbCommunityInstallToken: TOKEN, [name]: "Saved" });
    storage = { ...identity };
    expect(await importCommunityIdentity({ [name]: "Not a credential" })).toBe(false);
    expect(storage).toEqual(identity);
    expect(() => extractCommunityIdentity({ bsbCommunityInstallToken: "damaged" })).toThrow();
});

test("scoped transfers leave other servers intact and verify the active server", async () => {
    const key = communityTokenKey(mockPrimary);
    const old = { bsbCommunityInstallToken: TOKEN, ["communityLocalName:" + BASE]: "Original" };
    storage = { ...old, ["communityLocalName:" + mockPrimary]: "Outdated" };
    const changed = "123e4567-e89b-42d3-a456-426614174999";
    expect(await importCommunityIdentity({ [key]: changed }, BASE)).toBe(false);
    expect(await importCommunityIdentity({ bsbCommunityInstallToken: changed }, mockPrimary)).toBe(false);
    expect(await importCommunityIdentity({ [key]: changed, bsbCommunityInstallToken: changed }, mockPrimary)).toBe(true);
    expect(storage).toEqual({ ...old, [key]: changed });
    const code = await identityFingerprint(BASE, TOKEN);
    expect(code).toMatch(/^[A-F0-9]{4}(-[A-F0-9]{4}){2}$/);
    expect(await identityFingerprint(BASE, TOKEN)).toBe(code);
    expect(await identityFingerprint(mockPrimary, TOKEN)).not.toBe(code);
    expect(await identityFingerprint(BASE, changed)).not.toBe(code);
});

test("inspecting an empty installation never mints a new identity or talks to the network", async () => {
    const network = jest.spyOn(globalThis, "fetch");
    try {
        mockPrimary = "https://empty.invalid/community";
        expect((await readCommunitySummary(BASE)).ok).toBe(false);
        expect((await readCommunitySummary(mockPrimary)).ok).toBe(false);
        expect(storage).toEqual({});
        expect(network).not.toHaveBeenCalled();
    } finally {
        network.mockRestore();
        mockPrimary = "https://test.invalid/community";
    }
});

test("an old server response cannot replace restored statistics", async () => {
    const key = communityTokenKey(mockPrimary);
    await importCommunityIdentity({ [key]: TOKEN });
    const mock = jest.spyOn(globalThis, "fetch").mockImplementationOnce(async () => {
        await importCommunityIdentity({ [key]: "123e4567-e89b-42d3-a456-426614174789" });
        return Response.json({ lifetime: { submissions: 0, skips: 0, savedMs: 0 } });
    });
    try {
        expect((await readCommunitySummary(mockPrimary)).ok).toBe(false);
        expect(mock).toHaveBeenCalledTimes(1);
    } finally {
        mock.mockRestore();
    }
});

test("malformed identity entries are dropped, valid ones kept", async () => {
    const identity = validateCommunityIdentity({
        bsbCommunityInstallToken: "not-a-uuid",
        [`bsbCommunityInstallToken:${BASE}`]: TOKEN,
        [`communityLocalName:${BASE}`]: "x".repeat(129),
        "communityLocalName:https://other.example/community": "正常名字",
        userID: "should-not-pass",
        "communityLocalName:": 42,
    });
    expect(identity).toEqual({
        [`bsbCommunityInstallToken:${BASE}`]: TOKEN,
        "communityLocalName:https://other.example/community": "正常名字",
    });
    expect(await importCommunityIdentity(identity)).toBe(true);
    expect(storage["bsbCommunityInstallToken"]).toBeUndefined();
    expect(storage[`bsbCommunityInstallToken:${BASE}`]).toBe(TOKEN);
});

test("non-object identity input is rejected without touching storage", async () => {
    for (const bad of [null, undefined, "token", 42, [TOKEN]]) {
        expect(validateCommunityIdentity(bad)).toEqual({});
        expect(await importCommunityIdentity(bad)).toBe(false);
    }
    expect(storage).toEqual({});
});

test("export without identity stays in the old format", () => {
    const localExport = { unsubmittedSegments: {} };
    expect(attachCommunityIdentity(localExport, {})).toBe(localExport);
    expect(pickCommunityIdentity({ bsbCommunityInstallToken: "bad", other: 1 })).toEqual({});
});

test("importing a backup removes stale community identity keys from the target browser", async () => {
    storage = {
        bsbCommunityInstallToken: "123e4567-e89b-42d3-a456-426614174999",
        [`communityLocalName:${BASE}`]: "旧设备昵称",
        "communityLocalName:https://other.example/community": "其他服务器旧名",
        unsubmittedSegments: { BV1keep: [] },
    };
    const nextToken = TOKEN;
    expect(await importCommunityIdentity({ bsbCommunityInstallToken: nextToken })).toBe(true);
    expect(storage).toEqual({
        bsbCommunityInstallToken: nextToken,
        unsubmittedSegments: { BV1keep: [] },
    });
});

test("top-level raw identity keys are stripped on both attach and extract", () => {
    const identity = { bsbCommunityInstallToken: TOKEN, [`communityLocalName:${BASE}`]: "官方名" };
    const attached = attachCommunityIdentity(
        { darkMode: true, bsbCommunityInstallToken: "123e4567-e89b-42d3-a456-426614174999", [`communityLocalName:${BASE}`]: "旧名" },
        identity
    );
    expect(attached).toEqual({ darkMode: true, __communityIdentity: identity });

    const extracted = extractCommunityIdentity({
        darkMode: true,
        bsbCommunityInstallToken: "123e4567-e89b-42d3-a456-426614174999",
        [`communityLocalName:${BASE}`]: "旧名",
        __communityIdentity: identity,
    });
    expect(extracted.config).toEqual({ darkMode: true });
    expect(extracted.identity).toEqual(identity);
});

test("rejects an incomplete identity before it can replace a valid token", () => {
    expect(() => extractCommunityIdentity({
        __communityIdentity: { bsbCommunityInstallToken: "incomplete", [`communityLocalName:${BASE}`]: "valid name" },
    })).toThrow();
});

test("a settings storage failure stops the import before changing identity", async () => {
    const restore = jest.fn().mockResolvedValue(true);
    jest.spyOn(chrome.storage.local, "set").mockImplementationOnce(() => Promise.reject(new Error("quota")));
    await expect(restoreBackup(chrome.storage.local, { darkMode: true }, restore)).rejects.toThrow("quota");
    expect(restore).not.toHaveBeenCalled();
});

test("a failed identity restore rolls back only the imported settings", async () => {
    storage = { darkMode: true, unsubmittedSegments: { BV1keep: [] } };
    const settings = { darkMode: false, skipCount: 100 };
    await expect(restoreBackup(chrome.storage.local, settings, async () => {
        expect(storage).toMatchObject(settings);
        return false;
    })).rejects.toThrow("Identity restore failed");
    expect(storage).toEqual({ darkMode: true, unsubmittedSegments: { BV1keep: [] } });
});

test("failed writes keep the previous identity, and a retry can still succeed", async () => {
    const previous = { bsbCommunityInstallToken: TOKEN, [`communityLocalName:${BASE}`]: "previous" };
    storage = { ...previous };
    jest.spyOn(chrome.storage.local, "set").mockImplementationOnce(() => Promise.reject(new Error("quota exceeded")));
    const incoming = { bsbCommunityInstallToken: "123e4567-e89b-42d3-a456-426614174001" };
    await expect(importCommunityIdentity(incoming)).rejects.toThrow("quota exceeded");
    expect(storage).toEqual(previous);
    await expect(importCommunityIdentity(incoming)).resolves.toBe(true);
    expect(storage).toEqual(incoming);
});

test("failure to clean stale names rolls back overwritten and newly added identity keys", async () => {
    const previous = { bsbCommunityInstallToken: TOKEN, [`communityLocalName:${BASE}`]: "previous" };
    storage = { ...previous };
    jest.spyOn(chrome.storage.local, "remove").mockImplementationOnce(() => Promise.reject(new Error("remove failed")));
    await expect(importCommunityIdentity({
        bsbCommunityInstallToken: "123e4567-e89b-42d3-a456-426614174001",
        "communityLocalName:https://test.invalid/community": "new",
    })).rejects.toThrow("remove failed");
    expect(storage).toEqual(previous);
});

test("a pending first-use token write cannot overwrite an imported identity", async () => {
    const key = "bsbCommunityInstallToken:https://test.invalid/community";
    const original = chrome.storage.local.set;
    let release: () => void;
    let start: () => void;
    const started = new Promise<void>(resolve => { start = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    jest.spyOn(chrome.storage.local, "set").mockImplementationOnce(async (items) => {
        start();
        await gate;
        await original(items);
    });
    const requests: string[] = [];
    const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
        requests.push(JSON.parse(init.body as string).token);
        return new Response("{}");
    });
    try {
        const first = callAPI("GET", "/api/contributionStats");
        await started;
        const imported = importCommunityIdentity({ [key]: TOKEN });
        release();
        await Promise.all([first, imported]);
        await callAPI("GET", "/api/contributionStats");
        expect(storage[key]).toBe(TOKEN);
        expect(requests).toHaveLength(2);
        expect(requests[1]).toBe(TOKEN);
    } finally {
        release();
        fetchMock.mockRestore();
    }
});

test("Firefox submissions use promise-based storage and reuse a persisted install token", async () => {
    const before = Object.getOwnPropertyDescriptor(globalThis, "browser");
    const local = chrome.storage.local;
    const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json([]));
    try {
        mockPrimary = BASE;
        Object.defineProperty(globalThis, "browser", { configurable: true, value: { storage: { local } } });
        Object.defineProperty(chrome.storage, "local", { value: { get: () => undefined, set: () => undefined } });
        await importCommunityIdentity({ bsbCommunityInstallToken: TOKEN });
        for (const endpoint of ["/api/skipSegments", "/api/voteOnSponsorTime?UUID=abc&type=1"]) {
            expect((await callAPI("POST", endpoint)).status).toBe(200);
        }
        expect(fetchMock.mock.calls.map(call => JSON.parse(call[1].body as string).token)).toEqual([TOKEN, TOKEN]);
        expect((await readCommunityIdentity()).bsbCommunityInstallToken).toBe(TOKEN);
    } finally {
        mockPrimary = "https://test.invalid/community";
        if (before) Object.defineProperty(globalThis, "browser", before);
        else Reflect.deleteProperty(globalThis, "browser");
        fetchMock.mockRestore();
    }
});

test("identity storage failure never sends a submission or reports HTTP 502", async () => {
    const fetchMock = jest.spyOn(globalThis, "fetch");
    try {
        mockPrimary = "https://unavailable.invalid/community";
        jest.spyOn(chrome.storage.local, "get").mockImplementationOnce(() => Promise.reject(new Error("storage unavailable")));
        expect(await callAPI("POST", "/api/skipSegments")).toEqual({
            status: 0, ok: false, responseText: "COMMUNITY_STORAGE_UNAVAILABLE",
        });
        expect(fetchMock).not.toHaveBeenCalled();
    } finally {
        mockPrimary = "https://test.invalid/community";
        fetchMock.mockRestore();
    }
});

test.each([
    ["http://192.168.2.8:8765/readonly", true],
    ["http://localhost:8765/readonly", true],
    ["http://192.168.2.8:8765/community", false],
    ["http://public.invalid/readonly", false],
    ["http://user@localhost/readonly", false],
])("routes %s to the exact segment API only when permitted", async (address, supported) => {
    try {
        mockPrimary = address as string;
        expect(await getReadOnlyServerAddress()).toBe(supported ? address : null);
        if (supported) expect((await callAPI("POST", "/api/skipSegments")).status).toBe(405);
    } finally {
        mockPrimary = "https://test.invalid/community";
    }
});
