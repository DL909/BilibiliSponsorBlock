import { expect, test } from "./fixtures/extension";
import { version } from "../manifest/manifest.json";
import { defaultMockBvid, routeMockBilibiliVideoPage } from "./support/bilibiliPage";
import { writeSyncStorage } from "./support/extensionStorage";
import { openEmbeddedPopup } from "./support/popup";
import { waitForBilibiliContentScript } from "./support/submissionNotice";

const api = "https://api.github.com/repos/yingluom/BilibiliSponsorBlock/releases/latest";
const edge = process.env.BSB_E2E_BROWSER === "edge";
const asset = (tag: string) => edge
    ? "Edge-BilibiliSponsorBlock-Community-" + tag.slice("community-".length) + ".zip"
    : "Chrome-community-stats.zip";
const [major, minor, patch] = version.split(".").map(Number);
const currentTag = `community-${version}`;
const nextTag = `community-${major}.${minor}.${patch + 1}`;
const downloadUrl = (tag: string) => `https://github.com/yingluom/BilibiliSponsorBlock/releases/download/${tag}/${asset(tag)}`;
const release = (tag: string) => ({
    draft: false, prerelease: false, tag_name: tag,
    assets: [{ name: asset(tag), state: "uploaded", browser_download_url: downloadUrl(tag) }],
});

test("offers the trusted ZIP in four languages and does not downgrade", async ({extensionContext, extensionId, extensionPage: page}) => {
    let status = 200;
    let body: ReturnType<typeof release> = release(nextTag);
    await extensionContext.route(api, route => route.fulfill({
        status, json: body, headers: { "Access-Control-Allow-Origin": "*" },
    }));
    await page.goto(`chrome-extension://${extensionId}/options/options.html`);
    const check = page.locator("#communityUpdateCheck");
    const select = page.locator("#communityUiLanguage");
    const result = page.locator("#communityUpdateStatus");
    const download = page.locator("#communityUpdateDownload");
    for (const [lang, label, message] of [
        ["zh-CN", "检查更新", "发现新版：" + nextTag],
        ["zh-TW", "檢查更新", "發現新版：" + nextTag],
        ["ja", "更新を確認", "新しい版：" + nextTag],
        ["en", "Check for updates", "Available: " + nextTag],
    ]) {
        await select.selectOption(lang);
        await expect(check).toHaveText(label);
        await check.click();
        await expect(result).toHaveText(message);
        await expect(download).toHaveAttribute("href", downloadUrl(nextTag));
        await expect(download).toContainText(edge ? "Edge" : "Chrome");
        await expect(page.locator("#communityGitHubUpdate details small")).toContainText(edge ? "edge://extensions" : "chrome://extensions");
    }
    for (const [tag, expected] of [
        [currentTag, "You have the latest release."],
        ["community-0.18.0-r2", "This build is newer than the published release."],
    ]) {
        body = release(tag);
        await check.click();
        await expect(result).toHaveText(expected);
        await expect(download).toBeHidden();
        await expect(download).not.toHaveAttribute("href");
    }
    body = { ...release("data-2026-12-12"), assets: [] };
    await extensionContext.route(api.replace("/latest", "?per_page=30"), route => route.fulfill({
        json: [body, release(currentTag), { ...release("community-999.1.0"), draft: true },
            { ...release("community-999.2.0"), prerelease: true }, release(nextTag)],
        headers: { "Access-Control-Allow-Origin": "*" },
    }));
    await check.click();
    await expect(result).toHaveText("Available: " + nextTag);
    await expect(download).toHaveAttribute("href", downloadUrl(nextTag));
    for (const invalid of [
        { ...release(nextTag), prerelease: true },
        { ...release(nextTag), assets: [] },
        { ...release(nextTag), assets: [
            { name: asset(nextTag), state: "uploaded", browser_download_url: "https://example.org/bad.zip" },
        ] },
    ]) {
        body = invalid;
        await check.click();
        await expect(result).toHaveText("Could not verify the latest release. Try again later.");
        await expect(download).toBeHidden();
    }
    status = 429;
    body = release(nextTag);
    await check.click();
    await expect(result).toHaveText("Could not verify the latest release. Try again later.");
    await expect(download).toBeHidden();
});

test("a manual check refreshes the popup cache without changing the check interval", async ({
    extensionContext, extensionId, extensionPage: page, extensionServiceWorker: worker,
}) => {
    let tag = nextTag;
    let status = 200;
    await extensionContext.route(api, route => route.fulfill({
        status, json: release(tag), headers: { "Access-Control-Allow-Origin": "*" },
    }));
    await page.goto(`chrome-extension://${extensionId}/options/options.html`);
    const check = page.locator("#communityUpdateCheck");
    const interval = page.locator("#communityUpdateCadence");
    await interval.selectOption("off");
    const read = () => worker.evaluate(async () => (await chrome.storage.local.get("communityLatestRelease")).communityLatestRelease);
    await check.click();
    await expect(page.locator("#communityUpdateDownload")).toBeVisible();
    const cached = await read();
    expect(cached).toMatchObject({ target: edge ? "edge" : "chrome", version, tag, retry: false });
    status = 429;
    await check.click();
    await expect(check).toBeEnabled();
    expect(await read()).toEqual(cached);
    status = 200;
    tag = currentTag;
    await check.click();
    await expect(check).toBeEnabled();
    expect((await read()).tag).toBeUndefined();
    await expect(interval).toHaveValue("off");
});

test("offers a verified update in the video popup and reuses its local check", async ({
    extensionContext, extensionPage: page, extensionServiceWorker: worker, sendContentMessage,
}) => {
    let checks = 0;
    await extensionContext.route(api, route => {
        checks++;
        return route.fulfill({
            json: release(nextTag), headers: { "Access-Control-Allow-Origin": "*" },
        });
    });
    await writeSyncStorage(worker, { autoHideInfoButton: false });
    await routeMockBilibiliVideoPage(page);
    const openVideoPopup = async () => {
        await page.goto("https://www.bilibili.com/video/" + defaultMockBvid + "/");
        await waitForBilibiliContentScript(page, sendContentMessage);
        return (await openEmbeddedPopup(page)).locator(".sbPopupUpdate a");
    };
    const releaseUrl = "https://github.com/yingluom/BilibiliSponsorBlock/releases/tag/" + nextTag;
    await expect(await openVideoPopup()).toHaveAttribute("href", releaseUrl);
    await expect.poll(() => worker.evaluate(async () => {
        const value = await chrome.storage.local.get("communityLatestRelease");
        return value.communityLatestRelease?.tag;
    })).toBe(nextTag);
    await expect(await openVideoPopup()).toHaveAttribute("href", releaseUrl);
    expect(checks).toBe(1);
});
