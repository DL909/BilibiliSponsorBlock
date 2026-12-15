import { uiMessage, getUiLanguage } from "./uiLocale";
export function generateUserID(length = 36): string {
    const charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let result = "";
    const cryptoFuncs = typeof window === "undefined" ? crypto : window.crypto;
    if (cryptoFuncs && cryptoFuncs.getRandomValues) {
        const values = new Uint32Array(length);
        cryptoFuncs.getRandomValues(values);
        for (let i = 0; i < length; i++) {
            result += charset[values[i] % charset.length];
        }
        return result;
    } else {
        for (let i = 0; i < length; i++) {
            result += charset[Math.floor(Math.random() * charset.length)];
        }
        return result;
    }
}

export function localizeHtmlPage(): void {
    document.documentElement.lang = getUiLanguage().replace("_", "-");
    const marker = /__MSG_(\w+)__/g;
    const translate = (text: string) => text.replace(marker, (_, key) => uiMessage(key));
    document.title = translate(document.title);
    const body = document.querySelector(".sponsorBlockPageBody");
    if (!body) return;
    for (const field of ["aria-label", "title", "placeholder"]) {
        for (const node of body.querySelectorAll("[" + field + "]")) {
            const value = node.getAttribute(field);
            if (value.includes("__MSG_")) node.setAttribute(field, translate(value));
        }
    }
    // Preserve the page's controls, event handlers and URLs. Only translations can add line breaks.
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const labels: Text[] = [];
    while (walker.nextNode()) {
        const text = walker.currentNode as Text;
        if (text.data.includes("__MSG_") && !text.parentElement.closest("script, style, textarea")) labels.push(text);
    }
    for (const node of labels) {
        const fragment = document.createDocumentFragment();
        node.data.split(marker).forEach((part, index) => {
            if (index % 2 === 0) {
                fragment.append(part);
                return;
            }
            uiMessage(part).split(/\r?\n/).forEach((line, i) => {
                if (i) fragment.append(document.createElement("br"));
                fragment.append(line);
            });
        });
        node.replaceWith(fragment);
    }
}
