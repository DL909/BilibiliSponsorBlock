import { expect, test } from "./fixtures/extension";
import { defaultMockBvid, defaultMockChannelId, routeMockBilibiliVideoPage } from "./support/bilibiliPage";
import { readSyncStorage, writeSyncStorage } from "./support/extensionStorage";
import { openEmbeddedPopup } from "./support/popup";
import { waitForBilibiliContentScript } from "./support/submissionNotice";

test("configures per-uploader intro/outro skip rule from popup, applies live segments, and shows in options", async ({
    extensionPage: page,
    extensionId,
    extensionServiceWorker,
    sendContentMessage,
}) => {
    await writeSyncStorage(extensionServiceWorker, { autoHideInfoButton: false });
    await routeMockBilibiliVideoPage(page, {
        bvid: defaultMockBvid,
        channelId: defaultMockChannelId,
        channelName: "示例创作者",
        currentTime: 25,
    });

    await page.goto(`https://www.bilibili.com/video/${defaultMockBvid}/`);
    await waitForBilibiliContentScript(page, sendContentMessage);

    const popup = await openEmbeddedPopup(page);
    await popup.locator("#uploaderRuleToggle").click();
    await popup.locator("#popupUploaderIntro").fill("12");
    await popup.locator("#popupUploaderOutro").fill("18");
    await popup.locator("#popupUploaderSave").click();

    await expect.poll(async () => {
        const rules = (await readSyncStorage(extensionServiceWorker, "uploaderSkipRules")) as Array<{
            uploaderID: string;
            introSeconds: number;
            outroSeconds: number;
            enabled: boolean;
        }>;
        return rules?.find((rule) => rule.uploaderID === defaultMockChannelId);
    }).toMatchObject({
        uploaderID: defaultMockChannelId,
        introSeconds: 12,
        outroSeconds: 18,
        enabled: true,
    });

    await expect(popup.locator("#uploaderRuleToggle")).toContainText("12s");
    await expect(popup.locator("#uploaderRuleToggle")).toContainText("18s");

    const optionsPage = await page.context().newPage();
    await optionsPage.goto(`chrome-extension://${extensionId}/options/options.html#experiment`);
    await expect(optionsPage.locator("[data-type='react-UploaderSkipRulesComponent']")).toContainText(defaultMockChannelId);
    await expect(optionsPage.locator("[data-type='react-UploaderSkipRulesComponent']")).toContainText("12s");
    await expect(optionsPage.locator("[data-type='react-UploaderSkipRulesComponent']")).toContainText("18s");
});
