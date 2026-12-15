import { getUiLanguage, initUiLocale } from "./utils/uiLocale";
import Config from "./config";
import { waitFor } from "./utils/";
import { localizeHtmlPage } from "./utils/setup";

async function init() {
    await initUiLocale();
    localizeHtmlPage();
    const language = getUiLanguage().toLowerCase().replace("_", "-");
    const locale = /^(en|ja)\b/.exec(language)?.[1] ??
        (/^zh-(tw|hk|mo|hant)\b/.test(language) ? "zh-TW" : "zh-CN");
    for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-site]")) {
        const route = link.dataset.site;
        const prefix = locale !== "zh-CN" || route === "privacy/" ? locale + "/" : "";
        link.href = "https://yingluom.github.io/" + prefix + route;
    }
    await waitFor(() => Config.config !== null);
    document.documentElement.dataset.theme = Config.config.darkMode ? "dark" : "light";
}

void init();
