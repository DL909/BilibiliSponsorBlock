import { promiseStorage } from "./storage";
import * as en from "../../public/_locales/en/messages.json";
import * as zhCN from "../../public/_locales/zh_CN/messages.json";
import * as zhTW from "../../public/_locales/zh_TW/messages.json";
import { uiOverrides } from "./localeOverrides";

export const localeKey = "communityUiLanguage";
export const locales = ["auto", "zh-CN", "zh-TW", "en", "ja"] as const;
export type UiLocale = typeof locales[number];
type Entry = { message: string; placeholders?: Record<string, { content: string }> };
const catalogs: Record<string, Record<string, Entry>> = { en, "zh-CN": zhCN, "zh-TW": zhTW };
let selected: UiLocale = "auto";

export function parseUiLocale(value: unknown): UiLocale {
    return locales.includes(value as UiLocale) ? value as UiLocale : "auto";
}

export async function initUiLocale(): Promise<UiLocale> {
    try {
        const items = await promiseStorage().local.get(localeKey);
        selected = parseUiLocale(items[localeKey]);
    } catch {
        selected = "auto";
    }
    return selected;
}

export function getUiLanguage(): string {
    return selected === "auto" ? (typeof chrome === "undefined" ? "zh-CN" : chrome.i18n?.getUILanguage?.() ?? "zh-CN") : selected;
}

export function formatUiMessage(entry: Entry, substitutions?: string | string[]): string {
    const values = typeof substitutions === "string" ? [substitutions] : substitutions ?? [];
    const positional = (text: string) => text.replace(/\$([1-9])/g, (_, n: string) => values[Number(n)-1] ?? "");
    const placeholders = Object.fromEntries(Object.entries(entry.placeholders ?? {}).map(([k,v]) => [k.toLowerCase(),v.content]));
    return entry.message.replace(/\$\$|\$([A-Za-z_][A-Za-z0-9_]*)\$|\$([1-9])/g, (token, name?: string, n?: string) => {
        if (token === "$$") return "$";
        if (n) return values[Number(n)-1] ?? "";
        const content = placeholders[name?.toLowerCase()];
        return content === undefined ? token : positional(content);
    });
}

export function uiMessage(key: string, substitutions?: string | string[]): string {
    if (selected === "auto") {
        if (getUiLanguage().toLowerCase().startsWith("ja")) {
            const jaOverride = uiOverrides.ja?.[key];
            if (jaOverride) return formatUiMessage({message: jaOverride}, substitutions);
        }
        return chrome.i18n.getMessage(key, substitutions);
    }
    const override = uiOverrides[selected]?.[key];
    if (override) return formatUiMessage({message: override}, substitutions);
    const entry = catalogs[selected]?.[key] ?? catalogs.en[key];
    return entry ? formatUiMessage(entry, substitutions) : chrome.i18n.getMessage(key, substitutions);
}
