import Config from "../config";
import { isFirefox } from "../utils/";
import { uiMessage } from "../utils/uiLocale";
import { version } from "../../manifest/manifest.json";

export const communityReleaseTag = `community-${version}`;
const repository = "yingluom/BilibiliSponsorBlock";
const storeItemId = "jknlpoolafhfiiokeflifkdkdpngmbbe";
const firefoxStoreUrl = "https://addons.mozilla.org/firefox/addon/bilibilisponsorblock-community/";
function isChromeStoreInstall(): boolean {
    return typeof chrome !== "undefined" && chrome.runtime?.id === storeItemId &&
        chrome.runtime.getManifest().update_url === "https://clients2.google.com/service/update2/crx";
}
function isEdgeStoreInstall(): boolean {
    return typeof chrome !== "undefined" &&
        Boolean(chrome.runtime?.getManifest().update_url?.includes("edge.microsoft.com/extensionwebstorebase/v1/crx"));
}

// Follow the installed package even if a Chromium browser reports a different user agent.
declare const __BSB_EDGE__: boolean;
type ZipTarget = "chrome" | "edge";
const zipTarget: ZipTarget = typeof __BSB_EDGE__ !== "undefined" && __BSB_EDGE__ ? "edge" : "chrome";
export const latestReleaseApi = `https://api.github.com/repos/${repository}/releases/latest`;

function versionParts(tag: unknown): number[] | null {
    if (typeof tag !== "string") return null;
    const match = /^community-(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:\.(\d{1,6}))?(?:-r(\d{1,6}))?$/.exec(tag);
    return match?.[0] === tag
        ? [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4] ?? 0), Number(match[5] ?? 0)]
        : null;
}

type Release = { tag_name?: unknown; draft?: unknown; prerelease?: unknown; assets?: unknown };
type Update = { kind: "error" | "current" | "ahead" } | { kind: "available"; tag: string; url: string };

export function inspectRelease(value: unknown, target: ZipTarget = zipTarget): Update {
    if (!value || typeof value !== "object") return { kind: "error" };
    const release = value as Release;
    const tag = release.tag_name;
    const remote = versionParts(tag);
    if (!remote || typeof tag !== "string" || release.draft !== false ||
        release.prerelease !== false || !Array.isArray(release.assets)) return { kind: "error" };
    const assetName = target === "edge"
        ? `Edge-BilibiliSponsorBlock-Community-${tag.slice("community-".length)}.zip`
        : "Chrome-community-stats.zip";
    const url = `https://github.com/${repository}/releases/download/${tag}/${assetName}`;
    if (!release.assets.some(asset => asset?.name === assetName &&
        asset?.state === "uploaded" && asset?.browser_download_url === url)) return { kind: "error" };
    const local = versionParts(communityReleaseTag);
    if (!local) return { kind: "error" };
    const difference = remote.map((part, i) => part - local[i]).find(part => part !== 0) ?? 0;
    if (difference > 0) return { kind: "available", tag, url };
    return { kind: difference < 0 ? "ahead" : "current" };
}

const updateCacheKey = "communityLatestRelease";
const hour = 60 * 60 * 1000;

// A data snapshot may temporarily own GitHub's "latest" pointer.
// Keep the same repository, channel and asset validation on the fallback route.
export function inspectExtensionReleases(list: unknown, target: ZipTarget = zipTarget): Update {
    if (!Array.isArray(list)) return { kind: "error" };
    let bestVersion: number[] | undefined;
    let best: Update = { kind: "error" };
    for (const release of list) {
        const parts = versionParts(release?.tag_name);
        if (!parts || release.draft !== false || release.prerelease !== false) continue;
        const difference = bestVersion ? parts.map((v, i) => v - bestVersion[i]).find(v => v !== 0) : 1;
        if (difference > 0) {
            bestVersion = parts;
            best = inspectRelease(release, target);
        }
    }
    return best;
}

async function fetchGitHubUpdate(): Promise<Update> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
        const options: RequestInit = {
            credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", cache: "no-store",
            signal: controller.signal,
        };
        const response = await fetch(latestReleaseApi, options);
        if (!response.ok) return { kind: "error" };
        const latest = await response.json();
        if (typeof latest?.tag_name === "string" && latest.tag_name.startsWith("data-")) {
            const releases = await fetch(`https://api.github.com/repos/${repository}/releases?per_page=30`, options);
            return releases.ok ? inspectExtensionReleases(await releases.json()) : { kind: "error" };
        }
        return inspectRelease(latest);
    } catch {
        return { kind: "error" };
    } finally {
        clearTimeout(timeout);
    }
}

type PopupUpdate = { tag: string; releaseUrl: string };
type StoredUpdate = { checkedAt: number; version: string; target?: ZipTarget; tag?: string; retry?: boolean };
export type UpdateCadence = "daily" | "weekly" | "off";

function getUpdateCadence(): UpdateCadence {
    const cadence = Config.config?.communityUpdateCadence;
    return cadence === "weekly" || cadence === "off" ? cadence : "daily";
}

export function dismissPopupUpdate(tag: string): void {
    if (Config.config) {
        Config.config.dismissedUpdateTag = tag;
    }
}

async function checkZipUpdate(manual: boolean): Promise<Update> {
    const checkedAt = Date.now();
    const result = await fetchGitHubUpdate();
    // A failed manual retry must not erase an earlier verified update.
    if (manual && result.kind === "error") return result;
    const check: StoredUpdate = {
        checkedAt, version, target: zipTarget, retry: result.kind === "error",
        ...(result.kind === "available" ? { tag: result.tag } : {}),
    };
    try {
        await chrome.storage.local.set({ [updateCacheKey]: check });
    } catch {
        // The settings page can still display the verified result without a cache.
    }
    return result;
}

export async function getPopupUpdate(): Promise<PopupUpdate | null> {
    if (isChromeStoreInstall() || isFirefox() || isEdgeStoreInstall()) return null;
    const cadence = getUpdateCadence();
    if (cadence === "off") return null;
    let cached: StoredUpdate | undefined;
    try {
        const storage = await chrome.storage.local.get(updateCacheKey);
        cached = storage[updateCacheKey] as StoredUpdate | undefined;
    } catch {
        // A closed or unavailable extension session may not have local storage.
        return null;
    }

    const now = Date.now();
    const intervalHours = cadence === "weekly" ? 24 * 7 : 24;
    let tag = cached?.tag;
    if (cached?.version !== version || (cached.target ?? "chrome") !== zipTarget ||
        !(cached.checkedAt <= now && now - cached.checkedAt < hour * (cached.retry ? 1 : intervalHours))) {
        const update = await checkZipUpdate(false);
        tag = update.kind === "available" ? update.tag : undefined;
    }
    if (!tag || tag === Config.config?.dismissedUpdateTag) return null;
    const remote = versionParts(tag);
    const local = versionParts(communityReleaseTag);
    if (!remote || !local || (remote.map((value, i) => value - local[i]).find(delta => delta !== 0) ?? 0) <= 0) return null;
    return { tag, releaseUrl: `https://github.com/${repository}/releases/tag/${tag}` };
}

export function setupGitHubUpdate(): void {
    const button = document.querySelector<HTMLButtonElement>("#communityUpdateCheck");
    if (!button) return;
    const status = document.querySelector<HTMLElement>("#communityUpdateStatus");
    const download = document.querySelector<HTMLAnchorElement>("#communityUpdateDownload");
    const cadenceSelect = document.querySelector<HTMLSelectElement>("#communityUpdateCadence");
    const cadenceLabel = cadenceSelect?.closest<HTMLElement>(".community-update-cadence");

    const hideCadence = () => {
        if (cadenceLabel) cadenceLabel.hidden = true;
    };

    if (isChromeStoreInstall()) {
        button.hidden = true;
        hideCadence();
        download.href = "https://chromewebstore.google.com/detail/" + storeItemId;
        download.textContent = uiMessage("communityStoreLink");
        download.hidden = false;
        status.textContent = uiMessage("communityStoreUpdates");
        const help = button.parentElement?.querySelector("details");
        if (help) help.hidden = true;
        return;
    }

    if (isFirefox()) {
        button.hidden = true;
        hideCadence();
        download.href = firefoxStoreUrl;
        download.textContent = uiMessage("communityFirefoxStoreLink");
        download.hidden = false;
        status.textContent = uiMessage("communityFirefoxStoreUpdates");
        const help = button.parentElement?.querySelector("details");
        if (help) help.hidden = true;
        return;
    }

    if (isEdgeStoreInstall()) {
        button.hidden = true;
        hideCadence();
        download.hidden = true;
        download.removeAttribute("href");
        status.textContent = uiMessage("communityEdgeStoreUpdates");
        const help = button.parentElement?.querySelector("details");
        if (help) help.hidden = true;
        return;
    }

    download.textContent = uiMessage("communityUpdateDownload", zipTarget === "edge" ? "Edge" : "Chrome");
    const help = document.querySelector<HTMLElement>("#communityGitHubUpdate details small");
    if (help) help.textContent = uiMessage("communityUpdateHelp", zipTarget + "://extensions");
    if (cadenceSelect && Config.config) {
        cadenceSelect.value = getUpdateCadence();
        cadenceSelect.addEventListener("change", () => {
            const value = cadenceSelect.value;
            Config.config.communityUpdateCadence = value === "weekly" || value === "off" ? value : "daily";
        });
    }

    button.addEventListener("click", async () => {
        button.disabled = true;
        download.hidden = true;
        download.removeAttribute("href");
        status.textContent = uiMessage("communityUpdateChecking");
        try {
            const result = await checkZipUpdate(true);
            if (result.kind === "available" && "url" in result) {
                status.textContent = uiMessage("communityUpdateAvailable", result.tag);
                download.href = result.url;
                download.hidden = false;
            } else {
                status.textContent = uiMessage(result.kind === "current" ? "communityUpdateCurrent" :
                    result.kind === "ahead" ? "communityUpdateAhead" : "communityUpdateError");
            }
        } finally {
            button.disabled = false;
        }
    });
}
