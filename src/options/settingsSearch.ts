type Entry = {
    label: string;
    section: string;
    target: HTMLElement;
    navigation?: HTMLButtonElement;
};

const normalize = (s: string) => s.normalize("NFKC").toLowerCase().trim();
const labelOf = (node: HTMLElement) => node.textContent.replace(/\s+/g, " ").trim().replace(/[:：]$/, "");

// Build from translated labels each time. Never index field values, account data or lists of users.
function collectSettings(): Entry[] {
    const entries: Entry[] = [];
    for (const navigation of document.querySelectorAll<HTMLButtonElement>("#navigation [data-for]")) {
        const group = document.getElementById(navigation.dataset.for);
        const section = labelOf(navigation);
        entries.push({ label: section, section: "", navigation, target: navigation });
        const labels = group.querySelectorAll<HTMLElement>(
            "h2, h3, .optionLabel, label.switch-label, .categoryTableLabel, .rules-tabs [role=tab], " +
            ".rules-setting-grid label > span, .server-comparison summary, .server-import-panel summary"
        );
        for (const target of labels) {
            // Inactive pages and rule tabs can be opened. Hidden dependent settings cannot.
            if (target.closest(".hidden:not(.option-group), .sbhidden, [hidden]:not([role=tabpanel]), .rules-description")) continue;
            const label = labelOf(target);
            const panel = target.closest<HTMLElement>('[role="tabpanel"]');
            const tab = panel && document.getElementById(panel.getAttribute("aria-labelledby"));
            if (label) entries.push({ label, section: tab ? section + " · " + labelOf(tab) : section, target, navigation });
        }
    }
    const tools = document.getElementById("navigation-tools");
    const section = labelOf(tools.querySelector("summary"));
    for (const target of tools.querySelectorAll<HTMLElement>("label[for], #communityUpdateCheck")) {
        if (!target.closest("[hidden]")) entries.push({ label: labelOf(target), section, target });
    }
    return entries;
}

function reveal({ target, navigation }: Entry): void {
    if (navigation) navigation.click();
    else document.querySelector<HTMLDetailsElement>("#navigation-tools").open = true;
    const panel = target.closest<HTMLElement>('[role="tabpanel"]');
    const tab = panel ? document.getElementById(panel.getAttribute("aria-labelledby")) : target.closest<HTMLElement>('[role="tab"]');
    if (tab && tab.getAttribute("aria-selected") !== "true") tab.click();
    const details = target.closest("details");
    if (details) details.open = true;
    // Wait for the rule panel to render before moving focus. Never click a setting or action.
    requestAnimationFrame(() => {
        if (!target.isConnected || !target.getClientRects().length) return;
        if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.tabIndex = -1;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "center", inline: "nearest" });
        target.classList.add("settings-match");
        target.addEventListener("blur", () => target.classList.remove("settings-match"), { once: true });
    });
}

export function setupSettingsSearch(): void {
    const trigger = document.getElementById("openSettingsSearch");
    const dialog = document.querySelector<HTMLDialogElement>("#settingsSearchDialog");
    const input = dialog.querySelector<HTMLInputElement>("#settingsSearch");
    const list = document.getElementById("settingsResults");
    const empty = dialog.querySelector<HTMLElement>('[role="status"]');
    let entries: Entry[] = [];
    let matches: Entry[] = [];
    let current = -1;

    function select(index: number) {
        list.children[current]?.setAttribute("aria-selected", "false");
        current = index;
        const row = list.children[index];
        if (!row) {
            input.removeAttribute("aria-activedescendant");
            return;
        }
        row.setAttribute("aria-selected", "true");
        input.setAttribute("aria-activedescendant", row.id);
        row.scrollIntoView({ block: "nearest" });
    }

    function choose(index: number) {
        const match = matches[index];
        if (!match) return;
        dialog.close();
        reveal(match);
    }

    function filter() {
        const query = normalize(input.value);
        const words = query.split(/\s+/);
        matches = query ? entries.filter(({ label, section }) => {
            const text = normalize(section + " " + label);
            return words.every(word => text.includes(word));
        }).sort((a, b) => Number(normalize(b.label).startsWith(query)) - Number(normalize(a.label).startsWith(query)))
            : entries.filter(entry => !entry.section);
        list.replaceChildren(...matches.map(({ label, section }, index) => {
            const row = document.createElement("div");
            row.id = "settings-result-" + index;
            row.setAttribute("role", "option");
            row.textContent = label;
            if (section) {
                const group = document.createElement("small");
                group.textContent = section;
                row.append(group);
            }
            row.addEventListener("click", () => choose(index));
            return row;
        }));
        empty.hidden = matches.length > 0;
        input.setAttribute("aria-expanded", String(matches.length > 0));
        select(matches.length ? 0 : -1);
    }

    trigger.addEventListener("click", () => {
        entries = collectSettings();
        input.value = "";
        dialog.showModal();
        input.focus();
        filter();
    });
    dialog.querySelector("button").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
        if (dialog.open) return;
        input.value = "";
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
        list.replaceChildren();
        entries = [];
        matches = [];
    });
    input.addEventListener("input", filter);
    input.addEventListener("keydown", event => {
        if (event.isComposing || !matches.length) return;
        if (event.key === "Enter") {
            event.preventDefault();
            choose(current);
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            select((current + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
        }
    });
}
