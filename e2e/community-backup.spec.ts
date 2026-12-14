import fs from "node:fs/promises";
import { expect, test } from "./fixtures/extension";

const defaultCommunityBase = "https://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/community";
const tokenKey = "bsbCommunityInstallToken";
const defaultNameKey = `communityLocalName:${defaultCommunityBase}`;
const nameKey = "communityLocalName:https://backup.example/community";
const token = "123e4567-e89b-42d3-a456-426614174000";
const specialName = "测试 & 用户 + #1";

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
