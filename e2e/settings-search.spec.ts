import { expect, test } from "./fixtures/extension";
import { toggleRuleEngine } from "./support/ruleEngine";

test("searches translated labels in four locales and reaches offline data on narrow screens", async ({
    extensionId, extensionPage: page,
}) => {
    await page.goto(`chrome-extension://${extensionId}/options/options.html`);
    const open = page.locator("#openSettingsSearch");
    const input = page.locator("#settingsSearch");
    const language = page.locator("#communityUiLanguage");
    const dialog = page.locator("#settingsSearchDialog");
    for (const [locale, label, term] of [
        ["zh-CN", "搜索设置", "离线"],
        ["zh-TW", "搜尋設定", "離線"],
        ["en", "Search settings", "OFFLINE SNAP"],
        ["ja", "設定を検索", "オフライン"],
    ]) {
        await page.setViewportSize({ width: 1240, height: 760 });
        await language.selectOption(locale);
        await expect(open).toHaveAccessibleName(label);
        await page.setViewportSize({ width: 320, height: 620 });
        await open.click();
        await expect(input).toBeFocused();
        await input.fill(term);
        const result = dialog.getByRole("option", { selected: true });
        await expect(result).toContainText(await page.locator("#offlineSnapshotSection h3").textContent());
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await input.press("Enter");
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(/#experiment$/);
        await expect(page.locator("#offlineSnapshotSection h3")).toBeInViewport();
        await expect(page.locator("#offlineSnapshotFileInput")).toBeHidden();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
});

test("search navigates sections and nested tabs without changing settings or running an action", async ({
    extensionId, extensionPage: page,
}) => {
    await page.goto(`chrome-extension://${extensionId}/options/options.html`);
    await page.locator("#communityUiLanguage").selectOption("zh-CN");
    const open = page.getByRole("button", { name: "搜索设置" });
    const input = page.locator("#settingsSearch");
    const dialog = page.locator("#settingsSearchDialog");
    await open.click();
    await input.press("ArrowUp");
    await expect(input).toHaveAttribute("aria-activedescendant", "settings-result-5");
    await input.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-activedescendant", "settings-result-0");
    await input.fill("<script>private-value</script>");
    await expect(dialog.getByRole("status")).toHaveText("没有找到相关设置");
    await expect(dialog.getByRole("option")).toHaveCount(0);
    await input.press("Escape");
    await expect(open).toBeFocused();

    await open.click();
    await input.fill("本机线路测速");
    await dialog.getByRole("option").first().click();
    await expect(page.locator(".server-comparison")).toHaveJSProperty("open", true);
    await expect(page.locator("#compareServerNodes")).toBeEnabled();
    await expect(page).toHaveURL(/#advanced$/);

    await toggleRuleEngine(page);
    const target = page.locator("#rules-tab-cards");
    await expect(target).toBeVisible();
    await open.click();
    await input.fill(await target.innerText());
    await input.press("Enter");
    await expect(target).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#legacy-engine-enabled")).not.toBeChecked();
    const enabled = page.locator('#rules-panel-segments [data-rule-setting="disableSkipping"]');
    const wasEnabled = await enabled.isChecked();
    await open.click();
    await input.fill("启用片段跳过");
    await input.press("Enter");
    await expect(page.locator("#rules-tab-segments")).toHaveAttribute("aria-selected", "true");
    expect(await enabled.isChecked()).toBe(wasEnabled);
    await open.click();
    const sponsor = page.locator("#categoryChooserTable #sponsorOptionName");
    await input.fill(await sponsor.innerText());
    await input.press("Enter");
    await expect(sponsor).toBeFocused();
    await page.setViewportSize({ width: 800, height: 700 });
    await open.click();
    await input.fill("检查更新");
    await input.press("Enter");
    await expect(page.locator("#communityUpdateCheck")).toBeFocused();
    await expect(page.locator("#communityUpdateStatus")).toBeEmpty();
});
