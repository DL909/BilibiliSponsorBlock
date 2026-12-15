/** @jest-environment jsdom */
const mockConfig = {
    ready: Promise.resolve(),
    config: { communityUpdateCadence: "daily", dismissedUpdateTag: "" },
    local: {},
};

jest.mock("../src/config", () => ({ __esModule: true, default: mockConfig }));

import { dismissPopupUpdate, getPopupUpdate, inspectExtensionReleases, inspectRelease, setupGitHubUpdate } from "../src/options/githubUpdate";
import { version } from "../manifest/manifest.json";

beforeEach(() => {
    mockConfig.config.communityUpdateCadence = "daily";
    mockConfig.config.dismissedUpdateTag = "";
});

test("the Chrome store build uses browser-managed updates without checking GitHub", async () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "chrome");
    const id = "jknlpoolafhfiiokeflifkdkdpngmbbe";
    const get = jest.fn();
    Object.defineProperty(globalThis, "chrome", {
        configurable: true,
        value: {
            runtime: { id, getManifest: () => ({ update_url: "https://clients2.google.com/service/update2/crx" }) },
            storage: { local: { get } },
            i18n: { getMessage: (key: string) => key },
        },
    });
    try {
        document.body.innerHTML = '<div><button id="communityUpdateCheck"></button><div class="community-update-cadence"><select id="communityUpdateCadence"></select></div><span id="communityUpdateStatus"></span><a id="communityUpdateDownload" hidden></a><details></details></div>';
        setupGitHubUpdate();
        const link = document.querySelector<HTMLAnchorElement>("#communityUpdateDownload");
        expect(link.href).toBe("https://chromewebstore.google.com/detail/" + id);
        expect(link.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>("#communityUpdateCheck").hidden).toBe(true);
        expect(document.querySelector<HTMLElement>(".community-update-cadence").hidden).toBe(true);
        expect(await getPopupUpdate()).toBeNull();
        expect(get).not.toHaveBeenCalled();
    } finally {
        if (previous) Object.defineProperty(globalThis, "chrome", previous);
        else Reflect.deleteProperty(globalThis, "chrome");
        document.body.replaceChildren();
    }
});

test("the Firefox store build links to AMO and uses browser-managed updates", async () => {
    const previousChrome = Object.getOwnPropertyDescriptor(globalThis, "chrome");
    const previousBrowser = Object.getOwnPropertyDescriptor(globalThis, "browser");
    const get = jest.fn();
    Object.defineProperty(globalThis, "browser", {
        configurable: true,
        value: { runtime: { getBrowserInfo: jest.fn() } },
    });
    Object.defineProperty(globalThis, "chrome", {
        configurable: true,
        value: {
            runtime: { id: "bilibili-sponsorblock-community@yingluom.github.io", getManifest: () => ({}) },
            storage: { local: { get } },
            i18n: { getMessage: (key: string) => key },
        },
    });
    try {
        document.body.innerHTML = '<div><button id="communityUpdateCheck"></button><div class="community-update-cadence"><select id="communityUpdateCadence"></select></div><span id="communityUpdateStatus"></span><a id="communityUpdateDownload" hidden></a><details></details></div>';
        setupGitHubUpdate();
        const link = document.querySelector<HTMLAnchorElement>("#communityUpdateDownload");
        expect(link.href).toBe("https://addons.mozilla.org/firefox/addon/bilibilisponsorblock-community/");
        expect(link.textContent).toBe("communityFirefoxStoreLink");
        expect(link.hidden).toBe(false);
        expect(document.querySelector<HTMLButtonElement>("#communityUpdateCheck").hidden).toBe(true);
        expect(document.querySelector<HTMLElement>("#communityUpdateStatus").textContent).toBe("communityFirefoxStoreUpdates");
        expect(document.querySelector<HTMLElement>(".community-update-cadence").hidden).toBe(true);
        expect(document.querySelector("details").hidden).toBe(true);
        expect(await getPopupUpdate()).toBeNull();
        expect(get).not.toHaveBeenCalled();
    } finally {
        if (previousChrome) Object.defineProperty(globalThis, "chrome", previousChrome);
        else Reflect.deleteProperty(globalThis, "chrome");
        if (previousBrowser) Object.defineProperty(globalThis, "browser", previousBrowser);
        else Reflect.deleteProperty(globalThis, "browser");
        document.body.replaceChildren();
    }
});

test("the Edge store build uses browser-managed updates without checking GitHub", async () => {
    const previousChrome = Object.getOwnPropertyDescriptor(globalThis, "chrome");
    const get = jest.fn();
    Object.defineProperty(globalThis, "chrome", {
        configurable: true,
        value: {
            runtime: {
                id: "edge-store-test-id",
                getManifest: () => ({ update_url: "https://edge.microsoft.com/extensionwebstorebase/v1/crx" }),
            },
            storage: { local: { get } },
            i18n: { getMessage: (key: string) => key },
        },
    });
    try {
        document.body.innerHTML = '<div><button id="communityUpdateCheck"></button><div class="community-update-cadence"><select id="communityUpdateCadence"></select></div><span id="communityUpdateStatus"></span><a id="communityUpdateDownload" href="https://example.com" hidden></a><details></details></div>';
        setupGitHubUpdate();
        const link = document.querySelector<HTMLAnchorElement>("#communityUpdateDownload");
        expect(link.hidden).toBe(true);
        expect(link.hasAttribute("href")).toBe(false);
        expect(document.querySelector<HTMLButtonElement>("#communityUpdateCheck").hidden).toBe(true);
        expect(document.querySelector<HTMLElement>("#communityUpdateStatus").textContent).toBe("communityEdgeStoreUpdates");
        expect(document.querySelector<HTMLElement>(".community-update-cadence").hidden).toBe(true);
        expect(document.querySelector("details").hidden).toBe(true);
        expect(await getPopupUpdate()).toBeNull();
        expect(get).not.toHaveBeenCalled();
    } finally {
        if (previousChrome) Object.defineProperty(globalThis, "chrome", previousChrome);
        else Reflect.deleteProperty(globalThis, "chrome");
        document.body.replaceChildren();
    }
});

test("ZIP update checks respect cadence and dismissed release tag", async () => {
    const previousChrome = Object.getOwnPropertyDescriptor(globalThis, "chrome");
    const [major, minor, patch] = version.split(".").map(Number);
    const nextTag = `community-${major}.${minor}.${patch + 1}`;
    const get = jest.fn(async () => ({
        communityLatestRelease: { checkedAt: Date.now(), version, tag: nextTag },
    }));
    Object.defineProperty(globalThis, "chrome", {
        configurable: true,
        value: {
            runtime: { id: "unpacked-zip-id", getManifest: () => ({}) },
            storage: { local: { get } },
            i18n: { getMessage: (key: string) => key },
        },
    });
    try {
        expect(await getPopupUpdate()).toEqual({
            tag: nextTag,
            releaseUrl: `https://github.com/yingluom/BilibiliSponsorBlock/releases/tag/${nextTag}`,
        });
        dismissPopupUpdate(nextTag);
        expect(await getPopupUpdate()).toBeNull();

        mockConfig.config.dismissedUpdateTag = "";
        mockConfig.config.communityUpdateCadence = "off";
        expect(await getPopupUpdate()).toBeNull();
    } finally {
        if (previousChrome) Object.defineProperty(globalThis, "chrome", previousChrome);
        else Reflect.deleteProperty(globalThis, "chrome");
    }
});

test("Edge manual updates require the exact matching archive even after a data release", () => {
    const tag = "community-99.0.1.2";
    const name = "Edge-BilibiliSponsorBlock-Community-99.0.1.2.zip";
    const base = "https://github.com/yingluom/BilibiliSponsorBlock/releases/download/" + tag + "/";
    const asset = (file: string) => ({ name: file, state: "uploaded", browser_download_url: base + file });
    const valid = { draft: false, prerelease: false, tag_name: tag, assets: [asset(name)] };
    const update = { kind: "available", tag, url: base + name };
    expect(inspectRelease(valid, "edge")).toEqual(update);
    expect(inspectExtensionReleases([{ tag_name: "data-2026-12-12" }, valid], "edge")).toEqual(update);
    expect(inspectRelease(valid, "chrome")).toEqual({ kind: "error" });
    for (const invalid of [
        asset("Chrome-community-stats.zip"), asset(name.replace("1.2", "1.3")),
        { ...asset(name), state: "open" }, { ...asset(name), browser_download_url: "https://example.org/" + name },
    ]) {
        expect(inspectRelease({ ...valid, assets: [invalid] }, "edge")).toEqual({ kind: "error" });
    }
});

test("inspectRelease compares 3-segment and 4-segment community version tags", () => {
    const assetName = "Chrome-community-stats.zip";
    const mk = (tag: string) => ({
        draft: false,
        prerelease: false,
        tag_name: tag,
        assets: [{
            name: assetName,
            state: "uploaded",
            browser_download_url: `https://github.com/yingluom/BilibiliSponsorBlock/releases/download/${tag}/${assetName}`,
        }],
    });
    const parts = version.split(".").map(Number);
    const higherTag = `community-${[parts[0], parts[1], parts[2], (parts[3] ?? 0) + 1].join(".")}`;
    const currentTag = `community-${version}`;
    const lowerTag = `community-${parts.slice(0, 3).join(".")}`;
    expect(inspectRelease(mk(higherTag))).toEqual({
        kind: "available",
        tag: higherTag,
        url: `https://github.com/yingluom/BilibiliSponsorBlock/releases/download/${higherTag}/${assetName}`,
    });
    expect(inspectExtensionReleases([mk("data-2026-12-12"), mk(currentTag), mk(higherTag), mk(lowerTag)]))
        .toEqual(inspectRelease(mk(higherTag)));
    expect(inspectExtensionReleases([null, { ...mk(higherTag), prerelease: true }, mk(currentTag)]))
        .toEqual({ kind: "current" });
    expect(inspectExtensionReleases([{ ...mk(higherTag), assets: [] }, mk(currentTag)])).toEqual({ kind: "error" });
    expect(inspectExtensionReleases([mk("data-2026-12-12")])).toEqual({ kind: "error" });
    expect(inspectRelease(mk(currentTag))).toEqual({ kind: "current" });
    expect(inspectRelease(mk(lowerTag))).toEqual({ kind: "ahead" });
});
