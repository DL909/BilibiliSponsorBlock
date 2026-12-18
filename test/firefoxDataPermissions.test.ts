import {
    FIREFOX_DATA_PERMISSION_PREFIX,
    hasFirefoxDataPermission,
    requestFirefoxDataPermission,
} from "../src/utils/firefoxDataPermissions";
import { callAPI } from "../src/requests/background-request-proxy";
import { getErrorMessage } from "../src/utils/formating";

let mockIsFirefox = true;
const mockPermissions = {
    getAll: jest.fn(),
    request: jest.fn(),
};

jest.mock("../src/config", () => ({
    __esModule: true,
    default: {
        ready: Promise.resolve(),
        config: { testingServer: false },
        local: {},
    },
}));
jest.mock("../src/config/serverPreferences", () => ({
    getEffectiveServers: () => ({
        primary: "https://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/community",
        mirrors: [],
    }),
}));
jest.mock("../src/utils/", () => ({
    isFirefox: () => mockIsFirefox,
    objectToURI: (url: string) => url,
}));
jest.mock("../src/utils/browserApi", () => ({
    chromeP: {
        permissions: {
            getAll: (...args: unknown[]) => mockPermissions.getAll(...args),
            request: (...args: unknown[]) => mockPermissions.request(...args),
        },
    },
}));
jest.mock("../src/utils/uiLocale", () => ({
    uiMessage: (key: string) => `msg:${key}`,
}));
jest.mock("../src/requests/serverRouter", () => ({ ServerRouter: class { } }));

beforeEach(() => {
    mockIsFirefox = true;
    mockPermissions.getAll.mockReset();
    mockPermissions.request.mockReset();
});

test("local failures and HTTP errors remain distinguishable", () => {
    expect(getErrorMessage(0, "COMMUNITY_STORAGE_UNAVAILABLE")).toBe("msg:communityStorageUnavailable");
    expect(getErrorMessage(0, "COMMUNITY_TIMEOUT")).toBe("msg:communityTimeout");
    expect(getErrorMessage(0, "COMMUNITY_UNREACHABLE")).toBe("msg:communityUnreachable");
    expect(getErrorMessage(503, "")).toContain("503");
    expect(getErrorMessage(503, "")).not.toContain("502");
});

test("non-Firefox browsers always have data permissions", async () => {
    mockIsFirefox = false;
    expect(await hasFirefoxDataPermission("authenticationInfo")).toBe(true);
    expect(await requestFirefoxDataPermission("authenticationInfo")).toBe(true);
    expect(mockPermissions.getAll).not.toHaveBeenCalled();
});

test("Firefox returns false when data_collection omits authenticationInfo", async () => {
    mockPermissions.getAll.mockResolvedValue({ data_collection: ["browsingActivity", "websiteContent"] });
    expect(await hasFirefoxDataPermission("authenticationInfo")).toBe(false);
    expect(await hasFirefoxDataPermission("technicalAndInteraction")).toBe(false);
});

test("Firefox returns true when data_collection includes permission", async () => {
    mockPermissions.getAll.mockResolvedValue({
        data_collection: ["browsingActivity", "websiteContent", "authenticationInfo"],
    });
    mockPermissions.request.mockResolvedValue(true);
    expect(await hasFirefoxDataPermission("authenticationInfo")).toBe(true);
    expect(await requestFirefoxDataPermission("authenticationInfo")).toBe(true);
});

test("Gecko forks without data_collection support in permissions.getAll are not blocked", async () => {
    mockPermissions.getAll.mockResolvedValue({ permissions: ["storage", "scripting"], origins: [] });
    expect(await hasFirefoxDataPermission("authenticationInfo")).toBe(true);
});

test("getAll rejection safely returns false", async () => {
    mockPermissions.getAll.mockRejectedValue(new Error("boom"));
    expect(await hasFirefoxDataPermission("authenticationInfo")).toBe(false);
});

test("requestFirefoxDataPermission prompts without a permission preflight", async () => {
    mockPermissions.getAll.mockResolvedValue({ data_collection: ["browsingActivity"] });
    mockPermissions.request.mockResolvedValue(true);
    expect(await requestFirefoxDataPermission("authenticationInfo")).toBe(true);
    expect(mockPermissions.request).toHaveBeenCalledWith({ data_collection: ["authenticationInfo"] });
    // A preflight await before permissions.request() drops Firefox's user gesture token.
    expect(mockPermissions.getAll).not.toHaveBeenCalled();
});

test("requestFirefoxDataPermission invokes permissions.request synchronously", () => {
    mockPermissions.getAll.mockResolvedValue({ data_collection: ["browsingActivity"] });
    mockPermissions.request.mockResolvedValue(true);
    void requestFirefoxDataPermission("authenticationInfo");
    expect(mockPermissions.request).toHaveBeenCalledTimes(1);
});

test("requestFirefoxDataPermission reports a rejected prompt instead of throwing", async () => {
    mockPermissions.request.mockRejectedValue(new Error("permissions.request may only be called from a user input handler"));
    expect(await requestFirefoxDataPermission("authenticationInfo")).toBe(false);
});

test("missing Firefox contribution permission returns actionable 403 error message", async () => {
    mockPermissions.getAll.mockResolvedValue({ data_collection: ["browsingActivity"] });
    const res = await callAPI("POST", "/api/skipSegments", { videoID: "BV1xx411c7mD", cid: "123", videoDuration: 60, segments: [] });
    expect(res).toEqual({
        status: 403,
        ok: false,
        responseText: `${FIREFOX_DATA_PERMISSION_PREFIX}authenticationInfo`,
    });
    expect(getErrorMessage(res.status, res.responseText)).toBe("msg:firefoxContributionPermissionRequired");
});

test("missing Firefox nickname publish permission returns actionable 403 error message", async () => {
    mockPermissions.getAll.mockResolvedValue({ data_collection: ["browsingActivity", "authenticationInfo"] });
    const res = await callAPI("POST", "/api/publicNickname", { operation: "publish", nickname: "tester" });
    expect(res).toEqual({
        status: 403,
        ok: false,
        responseText: `${FIREFOX_DATA_PERMISSION_PREFIX}personallyIdentifyingInfo`,
    });
    expect(getErrorMessage(res.status, res.responseText)).toBe("msg:firefoxNicknamePermissionRequired");
});
