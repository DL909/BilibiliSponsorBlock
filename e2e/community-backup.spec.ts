import fs from "node:fs/promises";
import { chromium, type BrowserContext } from "@playwright/test";
import { expect, extensionPath, test } from "./fixtures/extension";

const defaultCommunityBase = "https://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/community";
const tokenKey = "bsbCommunityInstallToken";
const defaultNameKey = `communityLocalName:${defaultCommunityBase}`;
const nameKey = "communityLocalName:https://backup.example/community";
const token = "123e4567-e89b-42d3-a456-426614174000";
const specialName = "测试 & 用户 + #1";

const legacySettings = { userID: "legacy", skipCount: 22, minutesSaved: 18.7, sponsorTimesContributed: 14 };
const file = (data: unknown) => ({ name: "renamed.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });

test("@local-server checks 1.0.6 backups locally and restores only the selected totals", async ({
    extensionId, extensionPage: page, extensionContext, extensionServiceWorker: worker,
}) => {
    let requests = 0;
    await extensionContext.route(defaultCommunityBase + "/api/contributionStats", async route => {
        requests++;
        await route.abort();
    });
    await worker.evaluate(async key => {
        await chrome.storage.local.set({ communityUiLanguage: "zh-CN", [key]: "123e4567-e89b-42d3-a456-426614174999" });
        await chrome.storage.sync.set({ skipCount: 4, minutesSaved: 1.4, sponsorTimesContributed: 2 });
    }, tokenKey);
    await page.goto(`chrome-extension://${extensionId}/options/options.html#import`);
    const input = page.locator("#identityFile");
    const history = page.locator("#identityHistory");
    const check = page.locator("#identityPreview");
    const code = page.locator("#identityFingerprint");
    await expect(code).toHaveText(/^[0-9A-F]{4}(-[0-9A-F]{4}){2}$/);
    const original = await code.innerText();
    await input.setInputFiles(file(legacySettings));
    await expect(check).toContainText("其他数据");
    await expect(check).toContainText("22 次");
    await expect(page.locator("#identityApply")).toBeHidden();
    await expect(history).toHaveText(/4 次.*1.4 分钟/);
    page.once("dialog", d => d.dismiss());
    await page.locator("#historyApply").click();
    await expect(history).toHaveText(/4 次.*1.4 分钟/);
    page.once("dialog", d => d.accept());
    await page.locator("#historyApply").click();
    await expect(history).toHaveText(/22 次.*18.7 分钟/);
    await expect(code).toHaveText(original);
    await input.setInputFiles(file({ __communityIdentity: { [tokenKey]: "bad" } }));
    await expect(check).toContainText("无效");
    await expect(page.locator("#historyApply")).toBeHidden();
    await input.setInputFiles(file({ __communityIdentity: { [defaultNameKey]: specialName } }));
    await expect(check).toContainText("缺少社区身份");
    await input.setInputFiles(file({ ["bsbCommunityInstallToken:https://other.invalid/community"]: token }));
    await expect(check).toContainText("不匹配");
    await expect(page.locator("#identityApply")).toBeHidden();
    expect(requests).toBe(0);
    let warning = "";
    page.once("dialog", d => { warning = d.message(); void d.accept(); });
    const reload = page.waitForEvent("load");
    await page.locator("#importOptions").setInputFiles(file(legacySettings));
    await reload;
    expect(warning).toContain("1.0.6");
    await expect(code).toHaveText(original);
    expect(await worker.evaluate(() => chrome.storage.sync.get(["sponsorTimesContributed", "userID", "skipCount"])))
        .toEqual({ sponsorTimesContributed: 2, userID: "legacy", skipCount: 22 });
    expect(requests).toBe(0);
});

test("@local-server handles legacy backup warnings on narrow screens in every UI language", async ({
    extensionId, extensionPage: page, extensionServiceWorker: worker,
}) => {
    await page.setViewportSize({ width: 320, height: 700 });
    for (const [locale, heading] of [
        ["zh-CN", "跨设备迁移"], ["zh-TW", "跨裝置移轉"], ["en", "Move to another device"], ["ja", "別の端末に移行"],
    ]) {
        await worker.evaluate(language => chrome.storage.local.set({ communityUiLanguage: language }), locale);
        await page.goto(`chrome-extension://${extensionId}/options/options.html?test=${locale}#import`);
        await expect(page.locator("#identityHeading")).toHaveText(heading);
        await page.locator("#identityFile").setInputFiles(file(legacySettings));
        const preview = page.locator("#identityPreview");
        await expect(preview).toContainText("1.0.6");
        await expect(preview).toContainText("22");
        await expect(preview).not.toHaveText(/__MSG_|\$value|\$[1-3]/);
        await expect(page.locator("#identityApply")).toBeHidden();
        await expect(page.locator("#historyApply")).toBeVisible();
        expect(await page.locator("#identityTransfer").evaluate(element =>
            element.scrollWidth <= element.clientWidth && element.getBoundingClientRect().right <= innerWidth)).toBe(true);
    }
});

test("@local-server transfers an identity between separate installations, refreshes an open popup and retries a failed lookup", async ({
    extensionId, extensionPage: page, extensionContext, extensionServiceWorker: worker,
}, testInfo) => {
    test.setTimeout(60000);
    const url = `chrome-extension://${extensionId}/options/options.html#import`;
    let fail = false;
    const mock = (context: BrowserContext) => context.route(defaultCommunityBase + "/api/contributionStats", async route => {
        const source = route.request().postDataJSON().token === token;
        await route.fulfill({ status: fail ? 503 : 200, json: {
            userName: "Sample", lifetime: source ? { submissions: 14, skips: 5, savedMs: 312000 } : { submissions: 0, skips: 0, savedMs: 0 },
        } });
    });
    const second = await chromium.launchPersistentContext("", {
        channel: "chromium", headless: true,
        args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
    });
    try {
        await Promise.all([mock(second), mock(extensionContext)]);
        await worker.evaluate(async ({ tokenKey, token, defaultNameKey, specialName }) => {
            await chrome.storage.local.set({ [tokenKey]: token, [defaultNameKey]: specialName, communityUiLanguage: "zh-CN" });
        }, { tokenKey, token, defaultNameKey, specialName });
        await page.goto(url);
        await page.locator("#identityRefresh").click();
        await expect(page.locator("#identityStats")).toHaveText(/提交 14 条.*5 次.*5.2 分钟/);
        const source = await page.locator("#identityFingerprint").innerText();
        const download = page.waitForEvent("download");
        await page.locator("#identityExport").click();
        const backup = testInfo.outputPath("identity.json");
        await (await download).saveAs(backup);
        expect(JSON.parse(await fs.readFile(backup, "utf8"))).toEqual({
            __communityIdentity: { [tokenKey]: token, [defaultNameKey]: specialName },
        });

        const destination = second.serviceWorkers()[0] ?? await second.waitForEvent("serviceworker");
        await expect.poll(() => destination.evaluate(async () => Boolean((await chrome.storage.sync.get("skipRulesRollout")).skipRulesRollout))).toBe(true);
        await destination.evaluate(async ({ tokenKey, nameKey, legacySettings }) => {
            await chrome.storage.local.set({
                [tokenKey]: "123e4567-e89b-42d3-a456-426614174999", [nameKey]: "Keep", communityUiLanguage: "zh-CN",
            });
            await chrome.storage.sync.set({ ...legacySettings, userID: "destination" });
        }, { tokenKey, nameKey, legacySettings });
        const options = await second.newPage();
        await options.goto(url);
        const popup = await second.newPage();
        await popup.goto(`chrome-extension://${extensionId}/popup.html`);
        const count = popup.locator("#sponsorTimesContributionsDisplay");
        await expect(count).toHaveText("0");
        const fingerprint = options.locator("#identityFingerprint");
        await expect(fingerprint).not.toHaveText(source);
        // A 1.0.6 OtherData snapshot can supply just the identity, without touching local data.
        const original = { __communityIdentity: { [tokenKey]: token, [defaultNameKey]: specialName }, unsubmittedSegments: { foreign: [] } };
        await options.locator("#identityFile").setInputFiles(file(original));
        await expect(options.locator("#identityPreview")).toContainText(source);
        options.once("dialog", d => d.dismiss());
        await options.locator("#identityApply").click();
        await expect(count).toHaveText("0");
        await options.locator("#identityFile").setInputFiles(backup);
        await expect(options.locator("#identityPreview")).toContainText(source);
        options.once("dialog", d => d.accept());
        await options.locator("#identityApply").click();
        await expect(fingerprint).toHaveText(source);
        await expect(options.locator("#identityStats")).toHaveText(/提交 14 条.*5 次.*5.2 分钟/);
        await expect(options.locator("#identityHistory")).toHaveText(/22 次.*18.7 分钟/);
        await expect(count).toHaveText("14");
        await expect(popup.locator("#usernameValue")).toHaveText(specialName);
        expect(await destination.evaluate(() => chrome.storage.sync.get(["userID", "__communityIdentity", "bsbCommunityInstallToken"])))
            .toEqual({ userID: "destination" });
        expect(await destination.evaluate(async key => (await chrome.storage.local.get(key))[key], nameKey)).toBe("Keep");
        fail = true;
        await popup.reload();
        await expect(count).toHaveText("—重试");
        fail = false;
        await count.getByRole("button").click();
        await expect(count).toHaveText("14");
        await options.reload();
        await expect(fingerprint).toHaveText(source);
    } finally {
        await second.close();
    }
});

test("@local-server exports and restores community identity through both primary sync settings and local data backups", async ({
    extensionId, extensionPage, extensionContext, extensionServiceWorker,
}, testInfo) => {
    await extensionServiceWorker.evaluate(async ({ tokenKey, defaultNameKey, nameKey, token, specialName }) => {
        await chrome.storage.local.set({
            [tokenKey]: token,
            [defaultNameKey]: specialName,
            [nameKey]: "Backup regression name",
        });
    }, { tokenKey, defaultNameKey, nameKey, token, specialName });
    await extensionPage.goto(`chrome-extension://${extensionId}/options/options.html#import`);

    // 1. Primary sync settings ("Export options" / BilibiliSponsorBlockConfig_*.json)
    const syncSection = extensionPage.locator('[data-sync="*"]:not([data-sync-type="local"])');
    await expect(syncSection).toBeVisible();
    await syncSection.locator(".trigger-button").click();
    await expect(syncSection.locator(".option-hidden-section")).toBeVisible();
    const syncPreview = JSON.parse(await syncSection.locator(".option-text-box").inputValue());
    expect(syncPreview[tokenKey]).toBeUndefined();
    expect(syncPreview[nameKey]).toBeUndefined();
    expect(syncPreview.__communityIdentity).toMatchObject({
        [tokenKey]: token,
        [defaultNameKey]: specialName,
        [nameKey]: "Backup regression name",
    });

    const syncDownloadEvent = extensionPage.waitForEvent("download");
    await syncSection.locator(".download-button").click();
    const syncDownload = await syncDownloadEvent;
    const syncBackupPath = testInfo.outputPath("community-sync-backup.json");
    await syncDownload.saveAs(syncBackupPath);
    const savedSync = JSON.parse(await fs.readFile(syncBackupPath, "utf8"));
    expect(savedSync.__communityIdentity).toEqual(syncPreview.__communityIdentity);

    await extensionServiceWorker.evaluate(async ({ tokenKey, defaultNameKey, nameKey }) => {
        await chrome.storage.local.remove([tokenKey, defaultNameKey, nameKey]);
        await chrome.storage.local.set({
            [tokenKey]: "123e4567-e89b-42d3-a456-426614174888",
            "communityLocalName:https://stale.example/community": "Stale browser name",
        });
    }, { tokenKey, defaultNameKey, nameKey });

    extensionPage.once("dialog", (dialog) => dialog.accept());
    const syncReload = extensionPage.waitForEvent("load");
    await syncSection.locator("#importOptions").setInputFiles(syncBackupPath);
    await syncReload;
    await expect(syncSection).toBeVisible();
    expect(await extensionServiceWorker.evaluate(async (keys) => {
        return chrome.storage.local.get(keys);
    }, [tokenKey, defaultNameKey, nameKey, "communityLocalName:https://stale.example/community"])).toEqual({
        [tokenKey]: token,
        [defaultNameKey]: specialName,
        [nameKey]: "Backup regression name",
    });
    expect(await extensionServiceWorker.evaluate(async () => {
        const syncAll = await chrome.storage.sync.get(null);
        return "__communityIdentity" in syncAll;
    })).toBe(false);

    // Verify popup displays the restored special-character username and sends the restored token.
    let observedToken: string | undefined;
    await extensionContext.route(`${defaultCommunityBase}/api/contributionStats`, async (route) => {
        const body = route.request().postDataJSON() as { token?: string };
        observedToken = body?.token;
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                userName: "贡献者 123e4567",
                lifetime: { skips: 7, savedMs: 120000, submissions: 3 },
            }),
        });
    });
    const popup = await extensionContext.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popup.locator("#usernameValue")).toHaveText(specialName);
    expect(observedToken).toBe(token);
    await popup.close();

    // 2. Local data ("Export other data" / BilibiliSponsorBlockOtherData_*.json)
    const localSection = extensionPage.locator('[data-sync-type="local"][data-sync="*"]');
    await localSection.locator(".trigger-button").click();
    await expect(localSection.locator(".option-hidden-section")).toBeVisible();
    const localPreview = JSON.parse(await localSection.locator(".option-text-box").inputValue());
    expect(localPreview[tokenKey]).toBeUndefined();
    expect(localPreview[nameKey]).toBeUndefined();
    expect(localPreview.__communityIdentity).toMatchObject({
        [tokenKey]: token,
        [defaultNameKey]: specialName,
        [nameKey]: "Backup regression name",
    });

    const localDownloadEvent = extensionPage.waitForEvent("download");
    await localSection.locator(".download-button").click();
    const localDownload = await localDownloadEvent;
    const localBackupPath = testInfo.outputPath("community-local-backup.json");
    await localDownload.saveAs(localBackupPath);
    const savedLocal = JSON.parse(await fs.readFile(localBackupPath, "utf8"));
    expect(savedLocal.__communityIdentity).toEqual(localPreview.__communityIdentity);

    // Stale top-level raw keys must not override canonical __communityIdentity.
    await extensionServiceWorker.evaluate(async ({ tokenKey, defaultNameKey, nameKey }) => {
        await chrome.storage.local.remove([tokenKey, defaultNameKey, nameKey]);
    }, { tokenKey, defaultNameKey, nameKey });
    savedLocal[tokenKey] = "123e4567-e89b-42d3-a456-426614174001";
    savedLocal[nameKey] = "Stale duplicate name";
    await fs.writeFile(localBackupPath, JSON.stringify(savedLocal));

    extensionPage.once("dialog", (dialog) => dialog.accept());
    const localReload = extensionPage.waitForEvent("load");
    await localSection.locator("#importLocalOptions").setInputFiles(localBackupPath);
    await localReload;
    await expect(localSection).toBeVisible();
    expect(await extensionServiceWorker.evaluate(async (keys) => {
        return chrome.storage.local.get(keys);
    }, [tokenKey, defaultNameKey, nameKey])).toEqual({
        [tokenKey]: token,
        [defaultNameKey]: specialName,
        [nameKey]: "Backup regression name",
    });
});
