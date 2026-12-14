import { test, expect } from "./fixtures/extension";

test("changes extension language and keeps it across extension pages", async ({extensionContext,extensionId,extensionPage:page,extensionServiceWorker})=>{
    const options = "chrome-extension://"+extensionId+"/options/options.html#advanced";
    await page.goto(options);
    const select=page.locator("#communityUiLanguage");
    await expect(select).toHaveValue("auto");
    for(const [lang,label] of [["zh-CN","插件语言"],["zh-TW","擴充功能語言"],["en","Extension language"],["ja","拡張機能の言語"]]){
        await select.selectOption(lang);
        await expect(page.locator("html")).toHaveAttribute("lang",lang);
        await expect(page.locator('label[for="communityUiLanguage"]')).toHaveText(label);
        await expect(select).toHaveValue(lang);
        expect(await extensionServiceWorker.evaluate(async()=> (await chrome.storage.local.get("communityUiLanguage")).communityUiLanguage)).toBe(lang);
    }
    const dashboard=await extensionContext.newPage();
    for(const [lang,label] of [["zh-CN","我的贡献"],["zh-TW","我的貢獻"],["en","My contributions"],["ja","自分の貢献"]]){
        await select.selectOption(lang);
        await expect(page.locator("html")).toHaveAttribute("lang",lang);
        await dashboard.goto("chrome-extension://"+extensionId+"/contributions/index.html");
        await expect(dashboard.getByRole("heading",{name:label,exact:true})).toBeVisible();
    }
    await dashboard.close();
    const popup=await extensionContext.newPage();
    await popup.goto("chrome-extension://"+extensionId+"/popup.html");
    await expect(popup).toHaveTitle("拡張機能");
    await expect(popup.locator('#sbFooter a[href="https://yingluom.github.io/"]')).toHaveText("プロジェクトサイト");
    await expect(popup.locator('#sbFooter a[href="https://bsbc.pages.dev/f"]')).toHaveText("不具合を報告");
    await select.selectOption("auto");
    await expect.poll(async()=>extensionServiceWorker.evaluate(async()=> (await chrome.storage.local.get("communityUiLanguage")).communityUiLanguage)).toBe("auto");
});
