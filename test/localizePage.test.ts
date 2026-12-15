/** @jest-environment jsdom */
import { localizeHtmlPage } from "../src/utils/setup";

jest.mock("../src/utils/uiLocale", () => ({
    getUiLanguage: () => "zh_TW",
    uiMessage: (key: string) => key === "text" ? "A & B\n<em>標記</em>" : '測試 "雙引號"',
}));

test("translates labels as text without rebuilding controls or interpreting markup", () => {
    document.title = "__MSG_title__";
    document.body.className = "sponsorBlockPageBody";
    document.body.innerHTML = '<input placeholder="__MSG_title__"><button aria-label="__MSG_text__" title="__MSG_title__">\n__MSG_text__ · __MSG_title__\n</button><a href="/__MSG_title__">Link</a>';
    const input = document.querySelector("input");
    input.value = "edited";
    const button = document.querySelector("button");
    const handler = jest.fn();
    button.addEventListener("click", handler);
    localizeHtmlPage();
    expect(document.documentElement.lang).toBe("zh-TW");
    expect(document.title).toBe('測試 "雙引號"');
    expect(document.querySelector("input")).toBe(input);
    expect(input.value).toBe("edited");
    expect(input.placeholder).toBe(document.title);
    expect(button.querySelectorAll("br")).toHaveLength(1);
    expect(button.querySelector("em")).toBeNull();
    expect(button.textContent).toBe('\nA & B<em>標記</em> · 測試 "雙引號"\n');
    expect(button.getAttribute("aria-label")).toBe("A & B\n<em>標記</em>");
    expect(document.querySelector("a").getAttribute("href")).toBe("/__MSG_title__");
    document.querySelector("button").click();
    expect(handler).toHaveBeenCalledTimes(1);
});
