import { expect, test } from "./fixtures/extension";

// Use the community build which grants this host without a native permission prompt.
test("@local-server imports both mirrors from the settings panel", async ({
    extensionPage: optionsPage, extensionId,
}) => {
    await optionsPage.goto(`chrome-extension://${extensionId}/options/options.html#advanced`);
    await optionsPage.locator("details.server-import-panel summary").click();
    await optionsPage.locator("#serverBatchInput").fill(
        "https://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/mirror-a/\nhttps://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/mirror-b"
    );
    await optionsPage.locator("#serverBatchImport").click();
    await expect(optionsPage.locator("#serverBatchStatus")).toContainText("2");
    await optionsPage.locator("#serverMirrorToggle").click();
    await expect(optionsPage.locator("#serverNodeList")).toContainText("https://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/mirror-a");
    await expect(optionsPage.locator("#serverNodeList")).toContainText("https://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/mirror-b");
});
