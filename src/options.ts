import { promiseStorage } from "./utils/storage";
import { uiMessage, getUiLanguage, initUiLocale, localeKey, parseUiLocale } from "./utils/uiLocale";
import * as React from "react";
import { createRoot } from "react-dom/client";

import * as CompileConfig from "../config.json";
import Config from "./config";
import {
    normalizeServerAddress,
    SERVER_ROUTER_STORAGE_KEY,
} from "./config/serverConfig";

import {
    getEffectiveServers, getOfficialServers, setPrimaryServer, addServer as addConfiguredServer,
    removeServer, resetServerList,
} from "./config/serverPreferences";
import { parseServerImportInput } from "./config/serverImport";

import { getServerKind, SERVER_KIND_MESSAGE } from "./config/officialServers";

// Make the config public for debugging purposes
window.SB = Config;

import KeybindComponent from "./components/options/KeybindComponent";
import { StorageChangesObject } from "./config/config";
import { showDonationLink } from "./config/configUtils";
import { CategoryChooser, DynamicSponsorChooser } from "./render/CategoryChooser";
import DynamicSponsorRegexManager from "./render/DynamicSponsorRegexManager";
import { setMessageNotice, showMessage } from "./render/MessageNotice";
import UnsubmittedVideos from "./render/UnsubmittedVideos";
import UploaderSkipRules from "./render/UploaderSkipRules";
import WhitelistManager from "./render/WhitelistManager";
import { asyncRequestToServer } from "./requests/requests";
import { setupNodeComparison } from "./options/nodeComparison";
import type { ServerAddressCheckResult, ServerRouterStatus } from "./requests/serverRouter";
import { CacheStats } from "./types";
import { isFirefox, waitFor } from "./utils/";
import { getHash } from "./utils/hash";
import { localizeHtmlPage } from "./utils/setup";
import { applyFadeOut, clamp01 } from "./utils/soundFade";
import {
    attachCommunityIdentity, extractCommunityIdentity, readCommunityIdentity, restoreBackup,
} from "./utils/communityIdentity";

import { refreshNoticeAppearance, setupNoticeAppearance } from "./options/noticeAppearance";
import { mountRulesPage } from "./options/rules/RulesPage";
import { setupGitHubUpdate } from "./options/githubUpdate";
import { setupSettingsSearch } from "./options/settingsSearch";
import { hasFirefoxDataPermission, requestFirefoxDataPermission } from "./utils/firefoxDataPermissions";
import {
    clearOfflineSnapshot,
    exportOfflineSnapshotCsv,
    getOfflineSnapshotMeta,
    importOfflineSnapshotBytes,
    InvalidSnapshotRowsError,
    MAX_SNAPSHOT_BYTES,
} from "./requests/offlineSnapshot";

let embed = false;

const categoryChoosers: CategoryChooser[] = [];
const unsubmittedVideos: UnsubmittedVideos[] = [];
const uploaderSkipRulesManagers: UploaderSkipRules[] = [];
const whitelistManagers: WhitelistManager[] = [];
const dependentOptionTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>();
const dynamicSponsorRegexManagers: DynamicSponsorRegexManager[] = [];

if (document.readyState === "complete") {
    init();
} else {
    document.addEventListener("DOMContentLoaded", init);
}

async function init() {
    await waitFor(() => Config.config !== null, 5000, 10);

    const language = await initUiLocale();
    localizeHtmlPage();
    setupGitHubUpdate();
    if (isFirefox()) {
        const consent = document.getElementById("firefoxCommunityConsent");
        const button = document.querySelector<HTMLButtonElement>("#firefoxEnableCommunity");
        const refreshConsent = async () => { consent.hidden = await hasFirefoxDataPermission("authenticationInfo"); };
        button.addEventListener("click", async () => {
            button.disabled = true;
            try {
                await requestFirefoxDataPermission("authenticationInfo");
                await refreshConsent();
            } finally {
                button.disabled = false;
            }
        });
        chrome.permissions.onAdded.addListener(refreshConsent);
        chrome.permissions.onRemoved.addListener(refreshConsent);
        await refreshConsent();
    }
    const select = document.querySelector<HTMLSelectElement>("#communityUiLanguage");
    select.value = language;
    select.addEventListener("change", async () => {
        select.disabled = true;
        try {
            await promiseStorage().local.set({ [localeKey]: parseUiLocale(select.value) });
            location.reload();
        } catch {
            select.value = language;
            select.disabled = false;
        }
    });

    // setup message component
    setMessageNotice(Config.config.darkMode);

    // Retired links only select the behavior section, never enable the experiment.
    if (location.hash === "#skip-rules") {
        const url = new URL(location.href);
        url.hash = "behavior";
        window.history.replaceState(null, "", url.toString());
    }
    // The public rollout switch has exactly two states. Shadow remains an internal diagnostic mode.
    if (Config.config.skipEngineMode === "shadow") Config.config.skipEngineMode = "legacy";
    updateBehaviorMode();
    const navigationTools = document.querySelector<HTMLDetailsElement>("#navigation-tools");
    const narrowScreen = window.matchMedia("(max-width: 1040px)");
    navigationTools.open = !narrowScreen.matches;
    narrowScreen.addEventListener("change", (event) => { navigationTools.open = !event.matches; });

    document.getElementById("version").innerText = "v. " + chrome.runtime.getManifest().version;

    // Remove header if needed
    if (window.location.hash === "#embed") {
        embed = true;
        for (const element of document.getElementsByClassName("titleBar")) {
            element.classList.add("hidden");
        }

        document.getElementById("options").classList.add("embed");
    }

    if (!Config.configSyncListeners.includes(optionsConfigUpdateListener)) {
        Config.configSyncListeners.push(optionsConfigUpdateListener);
    }

    if (!Config.configLocalListeners.includes(optionsLocalConfigUpdateListener)) {
        Config.configLocalListeners.push(optionsLocalConfigUpdateListener);
    }

    await waitFor(() => Config.config !== null);

    if (!Config.config.darkMode) {
        document.documentElement.setAttribute("data-theme", "light");
    }

    const donate = document.getElementById("sbDonate");
    donate.addEventListener("click", () => (Config.config.donateClicked = Config.config.donateClicked + 1));
    if (!showDonationLink()) {
        donate.classList.add("hidden");
    }

    // Set all of the toggle options to the correct option
    const optionsContainer = document.getElementById("options");
    const optionsElements = optionsContainer.querySelectorAll("*");

    for (let i = 0; i < optionsElements.length; i++) {
        const dependentOnName = optionsElements[i].getAttribute("data-dependent-on");
        const dependentOn = optionsContainer.querySelector(`[data-sync='${dependentOnName}']`);
        let isDependentOnReversed = false;
        if (dependentOn)
            isDependentOnReversed =
                dependentOn.getAttribute("data-toggle-type") === "reverse" ||
                optionsElements[i].getAttribute("data-dependent-on-inverted") === "true";

        if (
            (await shouldHideOption(optionsElements[i])) ||
            (dependentOn && (isDependentOnReversed ? Config.config[dependentOnName] : !Config.config[dependentOnName]))
        ) {
            optionsElements[i].classList.add("hidden", "hiding");
            if (!dependentOn) continue;
        }

        const option = optionsElements[i].getAttribute("data-sync");

        switch (optionsElements[i].getAttribute("data-type")) {
            case "toggle": {
                const optionResult = Config.config[option];

                const checkbox = optionsElements[i].querySelector("input");
                const reverse = optionsElements[i].getAttribute("data-toggle-type") === "reverse";

                const confirmMessage = optionsElements[i].getAttribute("data-confirm-message");
                const confirmOnTrue = optionsElements[i].getAttribute("data-confirm-on") !== "false";

                if (optionResult != undefined) checkbox.checked = reverse ? !optionResult : optionResult;

                // Add click listener
                checkbox.addEventListener("click", async () => {
                    // Confirm if required
                    if (
                        confirmMessage &&
                        ((confirmOnTrue && checkbox.checked) || (!confirmOnTrue && !checkbox.checked)) &&
                        !confirm(uiMessage(confirmMessage))
                    ) {
                        checkbox.checked = !checkbox.checked;
                        return;
                    }

                    Config.config[option] = reverse ? !checkbox.checked : checkbox.checked;

                    // See if anything extra must be run
                    switch (option) {
                        case "disableAutoSkip":
                            if (!checkbox.checked) {
                                // Enable the notice
                                Config.config["dontShowNotice"] = false;

                                const showNoticeSwitch = <HTMLInputElement>(
                                    document.querySelector("[data-sync='dontShowNotice'] > div > label > input")
                                );
                                showNoticeSwitch.checked = true;
                            }
                            break;
                        case "showDonationLink":
                            if (checkbox.checked) document.getElementById("sbDonate").classList.add("hidden");
                            else document.getElementById("sbDonate").classList.remove("hidden");
                            break;
                        case "darkMode":
                            if (checkbox.checked) {
                                document.documentElement.setAttribute("data-theme", "dark");
                            } else {
                                document.documentElement.setAttribute("data-theme", "light");
                            }
                            break;
                        case "trackDownvotes":
                            if (!checkbox.checked) {
                                Config.local.downvotedSegments = {};
                            }
                            break;
                        case "enableCache":
                            if (checkbox.checked) {
                                refreshCacheStats();
                            } else {
                                chrome.runtime.sendMessage({ message: "clearAllCache" });
                            }
                            break;
                    }

                    // If other options depend on this, hide/show them
                    void updateDependentOptions(optionsContainer, option);
                });
                break;
            }
            case "text-change": {
                const textChangeInput = <HTMLInputElement>optionsElements[i].querySelector(".option-text-box");

                const textChangeSetButton = <HTMLButtonElement>optionsElements[i].querySelector(".text-change-set");

                textChangeInput.value = option === "serverAddress" ? getEffectiveServers().primary : Config.config[option];

                textChangeSetButton.addEventListener("click", async () => {
                    // See if anything extra must be done
                    switch (option) {
                        case "serverAddress": {
                            const result = validateServerAddress(textChangeInput.value);

                            if (result !== null) {
                                textChangeInput.value = result;
                            } else {
                                return;
                            }

                            if (!(await requestServerPermissions([textChangeInput.value]))) return;

                            break;
                        }
                    }

                    if (option === "serverAddress") setPrimaryServer(textChangeInput.value);
                    else Config.config[option] = textChangeInput.value;
                    if (option === "serverAddress") {
                        updatePrimaryServerSaveButton(textChangeInput, textChangeSetButton);
                    }
                });

                // Reset to the default if needed
                const textChangeResetButton = <HTMLElement>optionsElements[i].querySelector(".text-change-reset");
                textChangeResetButton.addEventListener("click", () => {
                    if (!confirm(uiMessage("areYouSureReset"))) return;

                    if (option === "serverAddress") setPrimaryServer(null);
                    else Config.config[option] = Config.syncDefaults[option];

                    textChangeInput.value = option === "serverAddress" ? getEffectiveServers().primary : Config.config[option];
                    if (option === "serverAddress") {
                        updatePrimaryServerSaveButton(textChangeInput, textChangeSetButton);
                    }
                });

                if (option === "serverAddress") {
                    updatePrimaryServerSaveButton(textChangeInput, textChangeSetButton);
                    textChangeInput.addEventListener("input", () => {
                        updatePrimaryServerSaveButton(textChangeInput, textChangeSetButton);
                        if (isPrimaryServerAddressChanged(textChangeInput)) {
                            setPrimaryServerDisplayState(null, false);
                        } else {
                            refreshServerStatus();
                        }
                    });
                }

                break;
            }
            case "server-list": {
                setupServerList(optionsElements[i] as HTMLElement);
                break;
            }
            case "private-text-change": {
                const button = optionsElements[i].querySelector(".trigger-button");
                button.addEventListener("click", () => activatePrivateTextChange(<HTMLElement>optionsElements[i]));

                if (option == "*") {
                    const downloadButton = optionsElements[i].querySelector(".download-button");
                    downloadButton.addEventListener("click", () => downloadConfig(optionsElements[i]));

                    const uploadButton = optionsElements[i].querySelector(".upload-button");
                    uploadButton.addEventListener("change", (e) => uploadConfig(e, optionsElements[i] as HTMLElement));
                }

                break;
            }
            case "button-press": {
                const actionButton = optionsElements[i].querySelector(".trigger-button");
                const confirmMessage = optionsElements[i].getAttribute("data-confirm-message");

                actionButton.addEventListener("click", () => {
                    if (confirmMessage !== null && !confirm(uiMessage(confirmMessage))) {
                        return;
                    }
                    switch (optionsElements[i].getAttribute("data-sync")) {
                        case "copyDebugInformation":
                            copyDebugOutputToClipboard();
                            break;
                        case "resetToDefault":
                            Config.resetToDefault();
                            setTimeout(() => window.location.reload(), 200);
                            break;
                    }
                });

                break;
            }
            case "keybind-change": {
                const root = createRoot(optionsElements[i].querySelector("div"));
                root.render(React.createElement(KeybindComponent, { option: option }));
                break;
            }
            case "custom-skip-sound": {
                setupCustomSkipSound(optionsElements[i] as HTMLElement);
                break;
            }
            case "skip-sound-volume": {
                setupSkipSoundVolume(optionsElements[i] as HTMLElement);
                break;
            }
            case "skip-sound-fade": {
                setupSkipSoundFade(optionsElements[i] as HTMLElement);
                break;
            }
            case "display": {
                updateDisplayElement(<HTMLElement>optionsElements[i]);
                break;
            }
            case "number-change": {
                const configValue = Config.config[option];
                const numberInput = optionsElements[i].querySelector("input");

                if (isNaN(configValue) || configValue < 0) {
                    numberInput.value = Config.syncDefaults[option];
                } else {
                    numberInput.value = configValue;
                }

                numberInput.addEventListener("input", () => {
                    Config.config[option] = numberInput.value;
                });

                break;
            }
            case "selector": {
                const configValue = Config.config[option];
                const selectorElement = optionsElements[i].querySelector(".selector-element") as HTMLSelectElement;
                selectorElement.value = configValue;

                selectorElement.addEventListener("change", () => {
                    let value: string | number = selectorElement.value;
                    if (!isNaN(Number(value))) value = Number(value);

                    const selectedOption = selectorElement.selectedOptions[0];
                    const confirmMessage = selectedOption.getAttribute("data-confirm-message");

                    if (confirmMessage && !confirm(uiMessage(confirmMessage))) {
                        selectorElement.value = Config.config[option];
                        return;
                    }

                    Config.config[option] = value;
                });
                break;
            }
            case "notice-appearance":
                setupNoticeAppearance(optionsElements[i]);
                break;
            case "react-CategoryChooserComponent":
                categoryChoosers.push(new CategoryChooser(optionsElements[i]));
                break;
            case "react-UnsubmittedVideosComponent":
                unsubmittedVideos.push(new UnsubmittedVideos(optionsElements[i]));
                break;
            case "react-DynamicSponsorChooserComponent":
                categoryChoosers.push(new DynamicSponsorChooser(optionsElements[i]));
                break;
            case "react-WhitelistManagerComponent":
                whitelistManagers.push(new WhitelistManager(optionsElements[i]));
                break;
            case "react-UploaderSkipRulesComponent":
                uploaderSkipRulesManagers.push(new UploaderSkipRules(optionsElements[i]));
                break;
            case "react-DynamicSponsorRegexManagerComponent":
                dynamicSponsorRegexManagers.push(new DynamicSponsorRegexManager(optionsElements[i]));
                break;
            case "cache-stats": {
                setupCacheManagement(optionsElements[i] as HTMLElement);
                break;
            }
        }
    }

    mountRulesPage(document.getElementById("skip-rules-root"), document.getElementById("category-type"));
    const sections = document.querySelectorAll<HTMLButtonElement>("#navigation [data-for]");
    function selectSection(section: string) {
        const current = Array.from(sections).find((button) => button.dataset.for === section) ?? sections[0];
        document.getElementById("options").scrollTop = 0;
        for (const button of sections) {
            const active = button === current;
            button.classList.toggle("selected", active);
            if (active) button.setAttribute("aria-current", "page");
            else button.removeAttribute("aria-current");
            document.getElementById(button.dataset.for).classList.toggle("hidden", !active);
        }
    }
    for (const button of sections) {
        button.addEventListener("click", () => {
            selectSection(button.dataset.for);
            if (!embed && location.hash.slice(1) !== button.dataset.for) {
                history.pushState(null, "", "#" + button.dataset.for);
            }
        });
    }
    window.addEventListener("hashchange", () => selectSection(location.hash.slice(1)));
    selectSection(location.hash.slice(1));
    setupSettingsSearch();

    optionsContainer.classList.add("animated");
    const legacyEngineToggle = document.querySelector<HTMLInputElement>("#legacy-engine-enabled");
    legacyEngineToggle.addEventListener("change", () => {
        Config.config.skipRulesRollout = "existing";
        Config.config.skipEngineMode = legacyEngineToggle.checked ? "legacy" : "rules";
        updateBehaviorMode();
    });
}

/** The saved engine choice is also the only source of truth for the behavior page. */
function updateBehaviorMode(): void {
    const enabled = Config.config.skipEngineMode === "rules";
    document.querySelector<HTMLInputElement>("#legacy-engine-enabled").checked = !enabled;
    document.getElementById("classic-behavior").classList.toggle("hidden", enabled);
    document.getElementById("legacy-notice-settings").classList.toggle("hidden", enabled);
    document.getElementById("skip-rules").classList.toggle("hidden", !enabled);
    document.getElementById("behavior").classList.toggle("rules-enabled", enabled);
}

/**
 * Handle special cases where an option shouldn't show
 *
 * @param {String} element
 */
async function shouldHideOption(element: Element): Promise<boolean> {
    return (
        (element.getAttribute("data-private-only") === "true" && !(await isIncognitoAllowed())) ||
        (element.getAttribute("data-no-safari") === "true" && navigator.vendor === "Apple Computer, Inc.")
    );
}

/** Local clicks and storage updates share one cancellable visibility transition. */
async function updateDependentOptions(container: Element, key: string): Promise<void> {
    for (const dependent of container.querySelectorAll(`[data-dependent-on='${key}']`)) {
        const forceHide = await shouldHideOption(dependent);
        const source = container.querySelector(`[data-sync='${key}']`);
        const reverse = source?.getAttribute("data-toggle-type") === "reverse" || dependent.getAttribute("data-dependent-on-inverted") === "true";
        // Read the current setting after the async check, including any intervening clicks.
        const hidden = forceHide || (reverse ? !!Config.config[key] : !Config.config[key]);
        clearTimeout(dependentOptionTimers.get(dependent));
        if (hidden) dependent.classList.add("hiding");
        else dependent.classList.remove("hidden");
        dependentOptionTimers.set(dependent, setTimeout(() => {
            if (hidden) dependent.classList.add("hidden");
            else dependent.classList.remove("hiding");
            dependentOptionTimers.delete(dependent);
        }, hidden ? 400 : 1));
    }
}

/**
 * Called when the config is updated
 */
function optionsConfigUpdateListener(changes: StorageChangesObject) {
    const optionsContainer = document.getElementById("options");
    const optionsElements = optionsContainer.querySelectorAll("*");

    for (let i = 0; i < optionsElements.length; i++) {
        const key = optionsElements[i].getAttribute("data-sync");
        if (key && key in changes) {
            const element = optionsElements[i];
            const type = element.getAttribute("data-type");
            if (type === "toggle") {
                const input = element.querySelector("input") as HTMLInputElement;
                if (input) input.checked = element.getAttribute("data-toggle-type") === "reverse" ? !Config.config[key] : !!Config.config[key];
            } else if (type === "selector") {
                const select = element.querySelector("select") as HTMLSelectElement;
                if (select) select.value = String(Config.config[key]);
            } else if (type === "notice-appearance") {
                refreshNoticeAppearance(element);
            } else if (type === "number-change") {
                const input = element.querySelector("input") as HTMLInputElement;
                if (input && document.activeElement !== input) input.value = String(Config.config[key]);
            }
        }
        switch (optionsElements[i].getAttribute("data-type")) {
            case "display":
                updateDisplayElement(<HTMLElement>optionsElements[i]);
                break;
        }
    }

    // Settings edited on the rules page must also update dependent native controls.
    for (const key of Object.keys(changes)) void updateDependentOptions(optionsContainer, key);

    if (changes.skipEngineMode) {
        updateBehaviorMode();
    }

    if (changes.categorySelections) {
        for (const chooser of categoryChoosers) {
            chooser.update();
        }
    }

    if (changes.whitelistedChannels) {
        for (const manager of whitelistManagers) {
            manager.update();
        }
    }

    if (changes.dynamicAndCommentSponsorRegexUserRules || changes.dynamicAndCommentSponsorRegexFlags) {
        for (const manager of dynamicSponsorRegexManagers) {
            manager.update();
        }
    }

    if (changes.serverPreferences || changes.serverAddress || changes.mirrorServerAddresses) {
        refreshServerStatus();
    }
}

function optionsLocalConfigUpdateListener(changes: StorageChangesObject) {
    if (changes[SERVER_ROUTER_STORAGE_KEY] || changes.officialServers) {
        refreshServerStatus();
    }

    if (changes.unsubmittedSegments) {
        for (const chooser of unsubmittedVideos) {
            chooser.update();
        }
    }

    // OTA 默认规则使用 local 存储，需独立于用户规则的 sync 事件刷新设置页。
    if (changes.sponsorRegexRemoteConfig) {
        for (const manager of dynamicSponsorRegexManagers) {
            manager.update();
        }
    }
}

/**
 * Will set display elements to the proper text
 *
 * @param element
 */
function updateDisplayElement(element: HTMLElement) {
    const displayOption = element.getAttribute("data-sync");
    const displayText = Config.config[displayOption];
    element.innerText = displayText;
}

async function buildExportConfig(optionType: string | null): Promise<Record<string, unknown>> {
    const source = optionType === "local" ? Config.cachedLocalStorage : Config.cachedSyncConfig;
    const jsonData = JSON.parse(JSON.stringify(source)) as Record<string, unknown>;
    // Carry the community identity in both sync and local exports so importing
    // the primary settings file also keeps the user's install token and local name.
    return attachCommunityIdentity(jsonData, await readCommunityIdentity());
}

/**
 * Will trigger the textbox to appear to be able to change an option's text.
 *
 * @param element
 */
async function activatePrivateTextChange(element: HTMLElement) {
    const button = element.querySelector(".trigger-button");
    if (button.classList.contains("disabled")) return;

    button.classList.add("disabled");

    const textBox = <HTMLInputElement>element.querySelector(".option-text-box");
    const option = element.getAttribute("data-sync");
    const optionType = element.getAttribute("data-sync-type");

    // See if anything extra must be done
    switch (option) {
        case "invidiousInstances":
            element.querySelector(".option-hidden-section").classList.remove("hidden");
            return;
    }

    let result = Config.config[option];
    // See if anything extra must be done
    switch (option) {
        case "*": {
            result = JSON.stringify(await buildExportConfig(optionType));
            break;
        }
    }

    textBox.value = result;

    const setButton = element.querySelector(".text-change-set");
    setButton.addEventListener("click", async () => {
        await setTextOption(option, element, textBox.value);
    });

    // See if anything extra must be done
    switch (option) {
        case "userID":
            if (Config.config[option]) {
                asyncRequestToServer("GET", "/api/userInfo", {
                    publicUserID: getHash(Config.config[option]),
                    values: ["warnings", "banned"],
                }).then((result) => {
                    const userInfo = JSON.parse(result.responseText);
                    if (userInfo.warnings > 0 || userInfo.banned) {
                        setButton.classList.add("hidden");
                    }
                });
            }

            break;
    }

    element.querySelector(".option-hidden-section").classList.remove("hidden");
}

async function importCommunityIdentityToBackground(identity: Record<string, string>): Promise<boolean> {
    if (Object.keys(identity).length === 0) return true;
    return new Promise<boolean>((resolve) => {
        chrome.runtime.sendMessage(
            {
                message: "importCommunityIdentity",
                identity,
            },
            (applied) => {
                resolve(!chrome.runtime.lastError && applied === true);
            }
        );
    });
}

/**
 * Function to run when a textbox change is submitted
 *
 * @param option data-sync value
 * @param element main container div
 * @param value new text
 */
async function setTextOption(option: string, element: HTMLElement, value: string) {
    const confirmMessage = element.getAttribute("data-confirm-message");
    const optionType = element.getAttribute("data-sync-type");

    if (confirmMessage === null || confirm(uiMessage(confirmMessage))) {
        // See if anything extra must be done
        switch (option) {
            case "*": {
                const area = optionType === "local" ? promiseStorage().local : promiseStorage().sync;
                let settings: Record<string, unknown>;
                let identity: Record<string, string>;
                try {
                    const extracted = extractCommunityIdentity(JSON.parse(value));
                    settings = optionType === "local" ? extracted.config : Config.syncStorageValues(extracted.config);
                    identity = extracted.identity;
                } catch {
                    showMessage(uiMessage("incorrectlyFormattedOptions"), "error");
                    return;
                }
                try {
                    await restoreBackup(area, settings, () => importCommunityIdentityToBackground(identity));
                    window.location.reload();
                } catch {
                    showMessage(uiMessage("backupRestoreFailed"), "error");
                }
                break;
            }
            default:
                Config.config[option] = value;
        }
    }
}

async function downloadConfig(element: Element) {
    const optionType = element.getAttribute("data-sync-type");

    const file = document.createElement("a");
    const jsonData = await buildExportConfig(optionType);
    const dateTimeString = new Date().toJSON().replace("T", "_").replace(/:/g, ".").replace(/.\d+Z/g, "");
    file.setAttribute("href", `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(jsonData))}`);
    file.setAttribute(
        "download",
        `BilibiliSponsorBlock${optionType === "local" ? "OtherData" : "Config"}_${dateTimeString}.json`
    );
    document.body.append(file);
    file.click();
    file.remove();
}

function uploadConfig(e: Event, element: HTMLElement) {
    const target = e.target as HTMLInputElement;
    if (target.files.length == 1) {
        const file = target.files[0];
        target.value = "";
        const reader = new FileReader();
        reader.onload = function (ev) {
            void setTextOption("*", element, ev.target.result as string);
        };
        reader.onerror = () => showMessage(uiMessage("backupRestoreFailed"), "error");
        reader.readAsText(file);
    }
}

/**
 * Validates the value used for the database server address.
 * Returns null and alerts the user if there is an issue.
 *
 * @param input Input server address
 */
function validateServerAddress(input: string): string {
    input = normalizeServerAddress(input);

    // If it isn't HTTP protocol
    if (!input.startsWith("https://") && !input.startsWith("http://")) {
        showMessage(uiMessage("customAddressError", "error"));

        return null;
    }

    return input;
}

function getServerPermissionPattern(address: string): string | null {
    try {
        const url = new URL(address);
        return `${url.protocol}//${url.hostname}/*`;
    } catch {
        return null;
    }
}

async function requestServerPermissions(addresses: string[]): Promise<boolean> {
    const origins = [
        ...new Set(addresses.map(getServerPermissionPattern).filter((origin): origin is string => origin !== null)),
    ];
    if (origins.length === 0) return true;

    // Firefox requires permissions.request() inside a synchronous user-input handler;
    // awaiting permissions.contains() first drops the gesture token and fails the prompt.
    if (isFirefox()) {
        return new Promise<boolean>((resolve) => {
            try {
                chrome.permissions.request({ origins, permissions: [] }, (granted) => {
                    resolve(!chrome.runtime.lastError && Boolean(granted));
                });
            } catch {
                resolve(false);
            }
        });
    }

    const hasPermissions = await new Promise<boolean>((resolve) => {
        chrome.permissions.contains({ origins, permissions: [] }, resolve);
    });
    if (hasPermissions) return true;

    return new Promise<boolean>((resolve) => {
        chrome.permissions.request({ origins, permissions: [] }, resolve);
    });
}

function setupServerList(element: HTMLElement): void {
    const input = element.querySelector(".server-new-address") as HTMLInputElement;
    const addButton = element.querySelector(".server-add-button") as HTMLButtonElement;
    const resetButton = element.querySelector(".server-list-reset") as HTMLButtonElement;
    const container = element.querySelector("#serverNodeList") as HTMLElement;
    const toggleButton = element.querySelector("#serverMirrorToggle") as HTMLButtonElement;
    const toggleCaret = toggleButton.querySelector(".server-mirror-caret") as HTMLElement;
    const mirrorContent = element.querySelector("#serverMirrorContent") as HTMLElement;

    setupNodeComparison(
        element.querySelector("#compareServerNodes"),
        element.querySelector("#nodeTimingResults"),
        async (address) => {
            if (!(await requestServerPermissions([address]))) return false;
            setPrimaryServer(address);
            const primaryInput = document.querySelector<HTMLInputElement>("#primaryServerRow .server-address-input");
            const saveButton = document.querySelector<HTMLButtonElement>("#primaryServerRow .text-change-set");
            if (primaryInput) primaryInput.value = getEffectiveServers().primary;
            if (primaryInput && saveButton) updatePrimaryServerSaveButton(primaryInput, saveButton);
            refreshServerStatus();
            return true;
        }
    );

    const addServer = async (): Promise<void> => {
        const address = validateServerAddress(input.value);
        if (!address || !(await requestServerPermissions([address]))) return;

        addConfiguredServer(address);

        input.value = "";
        addButton.disabled = true;
        setTimeout(() => probeServerNode(address, addButton), 100);
    };

    addButton.addEventListener("click", addServer);
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") void addServer();
    });

    const batchInput = document.querySelector<HTMLTextAreaElement>("#serverBatchInput");
    const batchButton = document.querySelector<HTMLButtonElement>("#serverBatchImport");
    const batchStatus = document.querySelector<HTMLElement>("#serverBatchStatus");
    if (batchInput && batchButton && batchStatus) {
        batchButton.addEventListener("click", async () => {
            const parsed = parseServerImportInput(batchInput.value);
            batchButton.disabled = true;
            try {
                let candidateUrls = parsed.urls;
                let rejectedCount = parsed.rejected.length;
                if (parsed.fetchUrl) {
                    if (!(await requestServerPermissions([parsed.fetchUrl]))) {
                        batchStatus.textContent = uiMessage("serverBatchPermissionDenied");
                        return;
                    }
                    const response = await fetch(parsed.fetchUrl, {
                        credentials: "omit",
                        referrerPolicy: "no-referrer",
                        signal: AbortSignal.timeout(8000),
                    });
                    if (!response.ok) {
                        batchStatus.textContent = uiMessage("serverBatchFetchFailed");
                        return;
                    }
                    const remoteParsed = parseServerImportInput(await response.text());
                    candidateUrls = remoteParsed.urls;
                    rejectedCount += remoteParsed.rejected.length;
                }
                if (candidateUrls.length === 0) {
                    batchStatus.textContent = uiMessage("serverBatchNoneValid");
                    return;
                }
                if (!(await requestServerPermissions(candidateUrls))) {
                    batchStatus.textContent = uiMessage("serverBatchPermissionDenied");
                    return;
                }
                const existing = new Set([
                    normalizeServerAddress(getEffectiveServers().primary),
                    ...getEffectiveServers().mirrors.map(normalizeServerAddress),
                ]);
                let addedCount = 0;
                for (const url of candidateUrls) {
                    if (!existing.has(normalizeServerAddress(url))) {
                        addConfiguredServer(url);
                        existing.add(normalizeServerAddress(url));
                        addedCount++;
                    }
                }
                refreshServerStatus();
                batchStatus.textContent = uiMessage("serverBatchResult", [
                    String(addedCount),
                    String(candidateUrls.length - addedCount),
                    String(rejectedCount),
                ]);
            } catch {
                batchStatus.textContent = uiMessage("serverBatchFetchFailed");
            } finally {
                batchButton.disabled = false;
            }
        });
    }

    resetButton.addEventListener("click", () => {
        if (!confirm(uiMessage("areYouSureReset"))) return;
        resetServerList();
    });

    toggleButton.addEventListener("click", () => {
        const expanded = toggleButton.getAttribute("aria-expanded") === "true";
        toggleButton.setAttribute("aria-expanded", String(!expanded));
        toggleButton.setAttribute(
            "aria-label",
            uiMessage(expanded ? "expandMirrorServers" : "collapseMirrorServers")
        );
        toggleCaret.textContent = expanded ? "▶" : "▼";
        mirrorContent.hidden = expanded;
    });

    container.addEventListener("click", (event) => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-server-action]");
        const row = button?.closest<HTMLElement>(".server-node-row");
        const address = row?.dataset.serverAddress;
        if (!button || !address) return;

        if (button.dataset.serverAction === "check") {
            void probeServerNode(address, button);
        } else if (button.dataset.serverAction === "remove") {
            removeServer(address);
        }
    });

    document.getElementById("refreshPrimaryServerStatus")?.addEventListener("click", async (event) => {
        const button = event.currentTarget as HTMLButtonElement;
        const primaryInput = document.querySelector<HTMLInputElement>("#primaryServerRow .server-address-input");
        if (!primaryInput) return;

        const address = validateServerAddress(primaryInput.value);
        if (!address || !(await requestServerPermissions([address]))) return;

        primaryInput.value = address;
        const saveButton = document.querySelector<HTMLButtonElement>("#primaryServerRow .text-change-set");
        if (saveButton) updatePrimaryServerSaveButton(primaryInput, saveButton);

        if (address === normalizeServerAddress(getEffectiveServers().primary)) {
            probeServerNode(address, button);
        } else {
            checkPrimaryServerAddress(address, primaryInput, button);
        }
    });

    refreshServerStatus();
}

function checkPrimaryServerAddress(
    address: string,
    input: HTMLInputElement,
    button: HTMLButtonElement
): void {
    button.disabled = true;
    setPrimaryServerDisplayState("checking", false);

    chrome.runtime.sendMessage({ message: "checkServerAddress", address }, (result: ServerAddressCheckResult) => {
        button.disabled = false;
        if (normalizeServerAddress(input.value) !== address) return;

        if (chrome.runtime.lastError || !result || result.address !== address) {
            setPrimaryServerDisplayState(null, false);
            return;
        }

        setPrimaryServerDisplayState(result.healthState, false);
    });
}

function probeServerNode(address: string, button?: HTMLButtonElement): void {
    if (button) button.disabled = true;
    setServerNodeChecking(address);

    chrome.runtime.sendMessage({ message: "probeServerNode", address }, (status: ServerRouterStatus) => {
        if (button) button.disabled = false;
        if (chrome.runtime.lastError || !status) {
            refreshServerStatus();
            return;
        }

        renderServerStatus(status);
    });
}

function setServerNodeChecking(address: string): void {
    if (address === getEffectiveServers().primary) {
        const primaryRow = document.getElementById("primaryServerRow");
        setPrimaryServerDisplayState("checking", Boolean(primaryRow?.classList.contains("active")));
    }

    const row = [...document.querySelectorAll<HTMLElement>(".server-node-row")].find(
        (element) => element.dataset.serverAddress === address
    );
    if (!row) return;

    setServerRowState(row, "checking");
    const state = row.querySelector(".server-node-state");
    if (state) setServerNodeState(state as HTMLElement, "checking");
}

function refreshServerStatus(): void {
    if (!document.getElementById("serverNodeList")) return;

    chrome.runtime.sendMessage({ message: "getServerStatus" }, (status: ServerRouterStatus) => {
        if (chrome.runtime.lastError || !status) return;
        renderServerStatus(status);
    });
}

function renderServerStatus(status: ServerRouterStatus): void {
    const container = document.getElementById("serverNodeList");
    const primaryRow = document.getElementById("primaryServerRow");
    const primaryHealth = document.getElementById("primaryServerHealth");
    const mirrorState = document.getElementById("serverMirrorState");
    const mirrorHeading = mirrorState?.closest<HTMLElement>(".server-mirror-heading");
    const count = document.getElementById("serverNodeCount");
    if (!container || !primaryRow || !primaryHealth || !mirrorState || !mirrorHeading || !count) {
        return;
    }

    const primaryInput = primaryRow.querySelector<HTMLInputElement>(".server-address-input");
    const primaryAddress = normalizeServerAddress(getEffectiveServers().primary);
    const primaryRole = primaryRow.querySelector<HTMLElement>(".server-node-role");
    const primaryKind = getServerKind(primaryAddress, getOfficialServers());
    primaryRow.dataset.serverKind = primaryKind;
    if (primaryRole) primaryRole.textContent = uiMessage(SERVER_KIND_MESSAGE[primaryKind]);
    const primarySource = document.getElementById("primaryServerSource");
    if (primarySource) primarySource.textContent = uiMessage(
        Config.config.serverPreferences.primary === null ? "serverSourceOfficial" : "serverSourceManual"
    );
    if (primaryInput && primaryInput.dataset.resolvedAddress !== primaryAddress &&
        document.activeElement !== primaryInput &&
        (!primaryInput.dataset.resolvedAddress || primaryInput.value === primaryInput.dataset.resolvedAddress)) {
        primaryInput.value = primaryAddress;
        const save = primaryRow.querySelector<HTMLButtonElement>(".text-change-set");
        if (save) updatePrimaryServerSaveButton(primaryInput, save);
    }
    const primary = status.nodes.find((node) => node.address === primaryAddress);
    if (primaryInput) primaryInput.dataset.resolvedAddress = primaryAddress;
    if (primaryInput && isPrimaryServerAddressChanged(primaryInput)) {
        setPrimaryServerDisplayState(null, false);
    } else if (primary) {
        setServerNodeState(primaryHealth, primary.healthState);
        setServerRowState(primaryRow, primary.healthState);
        primaryRow.classList.toggle("active", primary.active);
    } else {
        primaryHealth.className = "server-node-state";
        primaryHealth.textContent = uiMessage("serverNodeUnknown");
        setServerRowState(primaryRow, null);
        primaryRow.classList.remove("active");
    }

    const mirrorAddresses = new Set(getEffectiveServers().mirrors.map(normalizeServerAddress));
    const mirrors = status.nodes.filter((node) => node.address !== primaryAddress && mirrorAddresses.has(node.address));
    count.textContent = uiMessage("serverNodeCount", [String(mirrors.length)]);
    const mirrorHealth = getMirrorSummaryState(mirrors);
    mirrorState.hidden = mirrorHealth === null;
    setServerRowState(mirrorHeading, mirrorHealth);
    if (mirrorHealth) setServerNodeState(mirrorState, mirrorHealth);
    container.replaceChildren();

    if (mirrors.length === 0) {
        const empty = document.createElement("div");
        empty.className = "server-empty-state";
        empty.textContent = uiMessage("serverNodeEmpty");
        container.append(empty);
        return;
    }

    for (const node of mirrors) {
        const row = document.createElement("div");
        row.className = `server-node-row ${node.healthState}${node.active ? " active" : ""}`;
        row.dataset.serverAddress = node.address;

        const copy = document.createElement("div");
        copy.className = "server-node-copy";

        const address = document.createElement("span");
        address.className = "server-node-address";
        address.textContent = node.address;

        const meta = document.createElement("div");
        meta.className = "server-node-meta";

        const kind = getServerKind(node.address, getOfficialServers());
        row.dataset.serverKind = kind;
        const badge = document.createElement("span");
        badge.className = `server-node-badge ${kind === "custom" ? "community" : "official"}`;
        badge.textContent = uiMessage(SERVER_KIND_MESSAGE[kind]);
        meta.append(badge);
        const source = document.createElement("span");
        source.className = "server-node-badge";
        source.textContent = uiMessage(Config.config.serverPreferences.added.includes(node.address)
            ? "serverSourceManual" : "serverSourceOfficial");
        meta.append(source);

        copy.append(address, meta);

        const statusBlock = document.createElement("div");
        statusBlock.className = "server-node-status";

        const state = document.createElement("span");
        setServerNodeState(state, node.healthState);
        statusBlock.append(state);

        const nextProbeAt = node.openUntil > Date.now() ? node.openUntil : node.nextRecoveryProbeAt;
        if (nextProbeAt > Date.now()) {
            const retryTime = document.createElement("span");
            retryTime.className = "server-node-retry-time";
            retryTime.textContent = uiMessage("serverNodeRetryAt", [
                new Date(nextProbeAt).toLocaleString(),
            ]);
            statusBlock.append(retryTime);
        }

        const actions = document.createElement("div");
        actions.className = "server-node-actions";
        actions.append(
            createServerNodeAction("checkServerStatus", "check"),
            createServerNodeAction("removeServer", "remove")
        );

        row.append(copy, statusBlock, actions);
        container.append(row);
    }
}

type ServerNodeDisplayState = ServerRouterStatus["nodes"][number]["healthState"] | "checking";

function setServerNodeState(element: HTMLElement, state: ServerNodeDisplayState): void {
    element.className = `server-node-state ${state}`;
    element.textContent = uiMessage(
        {
            available: "serverNodeAvailable",
            open: "serverNodeOpen",
            recovering: "serverNodeRecovering",
            checking: "serverNodeChecking",
        }[state]
    );
}

function setServerRowState(element: HTMLElement, state: ServerNodeDisplayState | null): void {
    element.classList.remove("available", "open", "recovering", "checking");
    if (state) element.classList.add(state);
}

function isPrimaryServerAddressChanged(input: HTMLInputElement): boolean {
    return normalizeServerAddress(input.value) !== normalizeServerAddress(getEffectiveServers().primary);
}

function updatePrimaryServerSaveButton(input: HTMLInputElement, button: HTMLButtonElement): void {
    button.disabled = !isPrimaryServerAddressChanged(input);
}

function setPrimaryServerDisplayState(state: ServerNodeDisplayState | null, active: boolean): void {
    const primaryHealth = document.getElementById("primaryServerHealth");
    const primaryRow = document.getElementById("primaryServerRow");
    if (!primaryHealth || !primaryRow) return;

    if (state) {
        setServerNodeState(primaryHealth, state);
    } else {
        primaryHealth.className = "server-node-state";
        primaryHealth.textContent = uiMessage("serverNodeUnknown");
    }
    setServerRowState(primaryRow, state);
    primaryRow.classList.toggle("active", active);
}

function getMirrorSummaryState(
    mirrors: ServerRouterStatus["nodes"]
): ServerRouterStatus["nodes"][number]["healthState"] | null {
    if (mirrors.length === 0) return null;
    if (mirrors.some((node) => node.healthState === "available")) return "available";
    if (mirrors.some((node) => node.healthState === "recovering")) return "recovering";
    return "open";
}

function createServerNodeAction(message: string, action: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.className = "server-node-action";
    button.type = "button";
    button.dataset.serverAction = action;
    button.textContent = uiMessage(message);
    return button;
}

function copyDebugOutputToClipboard() {
    // Build output debug information object
    const output = {
        debug: {
            userAgent: navigator.userAgent,
            platform: navigator.platform,
            language: navigator.language,
            extensionVersion: chrome.runtime.getManifest().version,
        },
        config: JSON.parse(JSON.stringify(Config.cachedSyncConfig)), // Deep clone config object
    };

    // Sanitise sensitive user config values
    delete output.config.userID;
    output.config.serverAddress =
        output.config.serverAddress === CompileConfig.serverAddress
            ? "Default server address"
            : "Custom server address";
    output.config.mirrorServerAddresses = output.config.mirrorServerAddresses.length;
    output.config.serverPreferences = {
        ...output.config.serverPreferences,
        primary: output.config.serverPreferences.primary === null ? "Official feed" : "Manual address",
        added: output.config.serverPreferences.added.length,
    };
    output.config.invidiousInstances = output.config.invidiousInstances.length;
    output.config.whitelistedChannels = output.config.whitelistedChannels.length;

    // Copy object to clipboard
    navigator.clipboard
        .writeText(JSON.stringify(output, null, 4))
        .then(() => {
            showMessage(uiMessage("copyDebugInformationComplete"), "success");
        })
        .catch(() => {
            showMessage(uiMessage("copyDebugInformationFailed"), "error");
        });
}

function isIncognitoAllowed(): Promise<boolean> {
    return new Promise((resolve) => chrome.extension.isAllowedIncognitoAccess(resolve));
}

/**
 * Setup custom skip sound functionality
 */
const MAX_CUSTOM_SKIP_SOUND_SIZE = 2 * 1024 * 1024; // 2MB，base64 后约 2.7MB，低于 chrome.storage.local 默认 10MB 配额
const MAX_CUSTOM_SKIP_SOUND_DURATION = 10; // 秒，过长的音效会在每次自动跳过时持续打扰

class SoundTooLongError extends Error {}

function getSkipSoundVolume(): number {
    return clamp01(Config.config.skipSoundVolume, 0.1);
}

function getSkipSoundFadeStart(): number {
    return clamp01(Config.config.skipSoundFadeStart, 1);
}

function setupSkipSoundVolume(element: HTMLElement) {
    const slider = element.querySelector<HTMLInputElement>(".volume-slider");
    const valueDisplay = element.querySelector<HTMLElement>(".volume-value");

    const updateDisplay = () => {
        valueDisplay.innerText = `${Math.round(getSkipSoundVolume() * 100)}%`;
    };

    slider.value = String(Math.round(getSkipSoundVolume() * 100));
    updateDisplay();

    slider.addEventListener("input", () => {
        Config.config.skipSoundVolume = Number(slider.value) / 100;
        updateDisplay();
    });
    Config.configSyncListeners.push(changes => {
        if (!changes.skipSoundVolume) return;
        slider.value = String(Math.round(getSkipSoundVolume() * 100));
        updateDisplay();
    });
}

function setupSkipSoundFade(element: HTMLElement) {
    const slider = element.querySelector<HTMLInputElement>(".fade-slider");
    const valueDisplay = element.querySelector<HTMLElement>(".fade-value");

    const updateDisplay = () => {
        valueDisplay.innerText = `${Math.round(getSkipSoundFadeStart() * 100)}%`;
    };

    slider.value = String(Math.round(getSkipSoundFadeStart() * 100));
    updateDisplay();

    slider.addEventListener("input", () => {
        Config.config.skipSoundFadeStart = Number(slider.value) / 100;
        updateDisplay();
    });
    Config.configSyncListeners.push(changes => {
        if (!changes.skipSoundFadeStart) return;
        slider.value = String(Math.round(getSkipSoundFadeStart() * 100));
        updateDisplay();
    });
}

function setupCustomSkipSound(element: HTMLElement) {
    const fileInput = element.querySelector<HTMLInputElement>(".custom-sound-file-input");
    const chooseButton = element.querySelector<HTMLElement>(".custom-sound-choose");
    const playButton = element.querySelector<HTMLElement>(".custom-sound-play");
    const resetButton = element.querySelector<HTMLElement>(".custom-sound-reset");
    const status = element.querySelector<HTMLElement>(".custom-sound-status");

    const updateStatus = () => {
        const customSound = Config.local?.customSkipSound;
        status.innerText = customSound?.dataUrl
            ? uiMessage("customSkipSoundEnabled", [customSound.name])
            : uiMessage("customSkipSoundDefault");
        status.title = customSound?.dataUrl ? customSound.name : "";
    };

    let previewAudio: HTMLAudioElement | null = null;
    let stopPreviewFade: (() => void) | null = null;
    const stopPreview = () => {
        if (!previewAudio) return;
        stopPreviewFade?.();
        stopPreviewFade = null;
        previewAudio.pause();
        previewAudio.removeAttribute("src");
        previewAudio = null;
        playButton.innerText = uiMessage("customSkipSoundPlay");
    };

    const preview = () => {
        if (previewAudio) {
            stopPreview();
            return;
        }

        const audio = new Audio(Config.local?.customSkipSound?.dataUrl || chrome.runtime.getURL("icons/beep.ogg"));
        // 试听与实际跳过播放使用同一音量和淡出配置
        const baseVolume = getSkipSoundVolume();
        audio.volume = baseVolume;
        stopPreviewFade = applyFadeOut(audio, baseVolume, getSkipSoundFadeStart());
        audio.addEventListener("ended", () => {
            if (previewAudio === audio) stopPreview();
        });
        previewAudio = audio;
        audio.play();
        playButton.innerText = uiMessage("customSkipSoundStop");
    };

    // 解码校验并返回时长，超过时长上限或无法解码时拒绝
    const validateAudioDataUrl = (dataUrl: string) =>
        new Promise<number>((resolve, reject) => {
            const test = new Audio();
            test.preload = "auto";
            const cleanup = () => {
                clearTimeout(timeout);
                test.removeEventListener("loadedmetadata", onMetadata);
                test.removeEventListener("canplaythrough", onOk);
                test.removeEventListener("error", onFail);
                test.removeAttribute("src");
                test.load();
            };
            const onMetadata = () => {
                if (!isFinite(test.duration) || test.duration > MAX_CUSTOM_SKIP_SOUND_DURATION) {
                    cleanup();
                    reject(new SoundTooLongError(`audio duration ${test.duration}s`));
                }
            };
            const onOk = () => {
                cleanup();
                resolve(test.duration);
            };
            const onFail = () => {
                cleanup();
                reject(new Error("audio decode failed"));
            };
            const timeout = setTimeout(() => {
                cleanup();
                reject(new Error("audio validation timed out"));
            }, 5000);
            test.addEventListener("loadedmetadata", onMetadata);
            test.addEventListener("canplaythrough", onOk);
            test.addEventListener("error", onFail);
            test.src = dataUrl;
        });

    const onFileChosen = async () => {
        const file = fileInput.files?.[0];
        if (!file) return;

        stopPreview();

        if (file.size > MAX_CUSTOM_SKIP_SOUND_SIZE) {
            alert(uiMessage("customSkipSoundTooLarge"));
        } else {
            const dataUrl = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(file);
            });

            try {
                await validateAudioDataUrl(dataUrl);
                Config.local.customSkipSound = { dataUrl, name: file.name };
                updateStatus();
            } catch (error) {
                alert(
                    error instanceof SoundTooLongError
                        ? uiMessage("customSkipSoundTooLong", [String(MAX_CUSTOM_SKIP_SOUND_DURATION)])
                        : uiMessage("customSkipSoundInvalid")
                );
            }
        }

        // 允许再次选择同一个文件
        fileInput.value = "";
    };

    chooseButton.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => void onFileChosen());
    playButton.addEventListener("click", preview);
    resetButton.addEventListener("click", () => {
        stopPreview();
        Config.local.customSkipSound = null;
        updateStatus();
    });
    Config.configLocalListeners.push(changes => {
        if (!changes.customSkipSound) return;
        stopPreview();
        updateStatus();
    });
    Config.configSyncListeners.push(changes => {
        if (changes.audioNotificationOnSkip && !Config.config.audioNotificationOnSkip) stopPreview();
    });

    updateStatus();
}

/**
 * Setup cache management functionality
 */
function setupCacheManagement(element: HTMLElement) {
    const refreshButton = element.querySelector("#refreshCacheStats") as HTMLElement;
    const clearButton = element.querySelector("#clearAllCache") as HTMLElement;

    // Initial cache stats load
    refreshCacheStats();

    // Setup refresh button
    refreshButton?.addEventListener("click", refreshCacheStats);

    // Setup clear button with confirmation
    clearButton?.addEventListener("click", () => {
        const confirmMessage = clearButton.getAttribute("data-confirm-message");
        if (confirmMessage && !confirm(uiMessage(confirmMessage))) {
            return;
        }
        clearAllCache();
    });

    setupOfflineSnapshotSection();
}

function setupOfflineSnapshotSection(): void {
    const statusEl = document.getElementById("offlineSnapshotStatus");
    const problem = document.getElementById("offlineSnapshotProblem");
    const fileInput = document.getElementById("offlineSnapshotFileInput") as HTMLInputElement | null;
    const importBtn = document.getElementById("importOfflineSnapshotBtn") as HTMLButtonElement | null;
    const exportBtn = document.getElementById("exportOfflineSnapshotBtn") as HTMLButtonElement | null;
    const clearBtn = document.getElementById("clearOfflineSnapshotBtn") as HTMLButtonElement | null;
    if (!statusEl || !fileInput || !importBtn || !exportBtn || !clearBtn) return;

    const setBusy = () => {
        problem.hidden = true;
        problem.textContent = "";
        importBtn.disabled = exportBtn.disabled = clearBtn.disabled = true;
        fileInput.disabled = true;
        statusEl.setAttribute("aria-busy", "true");
    };

    const refreshMeta = async () => {
        try {
            const meta = await getOfflineSnapshotMeta();
            const locale = getUiLanguage().replace("_", "-");
            const details = meta?.segmentCount ? [uiMessage("offlineSnapshotLoaded", [
                meta.sourceName, meta.segmentCount.toLocaleString(locale), meta.videoCount.toLocaleString(locale),
            ])] : [uiMessage("offlineSnapshotEmpty")];
            if (meta?.duplicateRows) details.push(uiMessage("offlineSnapshotDuplicates", meta.duplicateRows.toLocaleString(locale)));
            if (meta?.importedAt) details.push(uiMessage("offlineSnapshotDate", new Date(meta.importedAt).toLocaleString(locale)));
            statusEl.textContent = details.join(" · ");
            exportBtn.disabled = clearBtn.disabled = !meta?.segmentCount;
        } catch {
            statusEl.textContent = uiMessage("offlineSnapshotReadFailed");
            exportBtn.disabled = clearBtn.disabled = true;
        } finally {
            importBtn.disabled = fileInput.disabled = false;
            statusEl.setAttribute("aria-busy", "false");
        }
    };

    setBusy();
    void refreshMeta();
    importBtn.addEventListener("click", () => {
        fileInput.value = "";
        fileInput.click();
    });

    fileInput.addEventListener("change", async () => {
        const file = fileInput.files?.[0];
        if (!file || importBtn.disabled) return;
        setBusy();
        statusEl.textContent = uiMessage("offlineSnapshotImporting");
        try {
            if (!file.size || file.size > MAX_SNAPSHOT_BYTES) throw new Error("Invalid snapshot size");
            const bytes = new Uint8Array(await file.arrayBuffer());
            const meta = await importOfflineSnapshotBytes(bytes, file.name, (done, total) => {
                const pct = Math.min(99, Math.floor((done / total) * 100));
                statusEl.textContent = uiMessage("offlineSnapshotImporting") + " " + pct + "%";
            });
            showMessage(uiMessage("offlineSnapshotImported", [
                meta.segmentCount.toLocaleString(), meta.videoCount.toLocaleString(),
            ]), "success");
        } catch (error) {
            problem.textContent = error instanceof InvalidSnapshotRowsError
                ? uiMessage("offlineSnapshotInvalidRows", [String(error.count), String(error.line)])
                : uiMessage(error instanceof DOMException ? "offlineSnapshotOperationFailed" : "offlineSnapshotInvalid");
            problem.hidden = false;
        } finally {
            fileInput.value = "";
            await refreshMeta();
        }
    });

    exportBtn.addEventListener("click", async () => {
        if (exportBtn.disabled) return;
        setBusy();
        try {
            const result = await exportOfflineSnapshotCsv();
            if (!result) {
                showMessage(uiMessage("offlineSnapshotExportEmpty"), "warning");
                return;
            }
            const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `bsb-offline-snapshot-${new Date().toISOString().slice(0, 10)}.csv`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch {
            showMessage(uiMessage("offlineSnapshotOperationFailed"), "error");
        } finally {
            await refreshMeta();
        }
    });

    clearBtn.addEventListener("click", async () => {
        if (clearBtn.disabled || !confirm(uiMessage("offlineSnapshotConfirmClear"))) return;
        setBusy();
        try {
            await clearOfflineSnapshot();
            showMessage(uiMessage("offlineSnapshotCleared"), "success");
        } catch {
            showMessage(uiMessage("offlineSnapshotOperationFailed"), "error");
        } finally {
            await refreshMeta();
        }
    });
}

/**
 * Refresh cache statistics display
 */
function refreshCacheStats() {
    // Only refresh if cache is enabled
    if (!Config.config?.enableCache) {
        updateCacheStatsDisplay({
            segments: { entryCount: 0, sizeBytes: 0, dailyStats: { date: "", hits: 0, sizeBytes: 0 } },
            videoLabels: { entryCount: 0, sizeBytes: 0, dailyStats: { date: "", hits: 0, sizeBytes: 0 } },
        });
        return;
    }

    chrome.runtime.sendMessage({ message: "getCacheStats" }, (response) => {
        if (response?.stats) {
            updateCacheStatsDisplay(response.stats);
        } else {
            // Show error or default values
            updateCacheStatsDisplay({
                segments: {
                    entryCount: 0,
                    sizeBytes: 0,
                    dailyStats: { date: "", hits: 0, sizeBytes: 0 },
                },
                videoLabels: {
                    entryCount: 0,
                    sizeBytes: 0,
                    dailyStats: { date: "", hits: 0, sizeBytes: 0 },
                },
            });
        }
    });
}

/**
 * Clear all cache and refresh display
 */
function clearAllCache() {
    chrome.runtime.sendMessage({ message: "clearAllCache" }, (response) => {
        const error = chrome.runtime.lastError;
        if (response?.ok) {
            showMessage(uiMessage("clearAllCacheSuccess"), "success");
            refreshCacheStats(); // Refresh display after clearing
        } else {
            const detail = error?.message || response?.error;
            showMessage(
                `${uiMessage("clearAllCacheFailed")}${detail ? `: ${detail}` : ""}`,
                "error"
            );
        }
    });
}

/**
 * Update cache statistics in the UI
 */
function updateCacheStatsDisplay(stats: { segments: CacheStats; videoLabels: CacheStats }) {
    const segmentSizeElement = document.getElementById("segmentCacheSize");
    const segmentEntriesElement = document.getElementById("segmentCacheEntries");
    const segmentHitsElement = document.getElementById("segmentCacheHits");
    const segmentDataRetrievedElement = document.getElementById("segmentCacheDataRetrieved");

    const videoLabelSizeElement = document.getElementById("videoLabelCacheSize");
    const videoLabelEntriesElement = document.getElementById("videoLabelCacheEntries");
    const videoLabelHitsElement = document.getElementById("videoLabelCacheHits");
    const videoLabelDataRetrievedElement = document.getElementById("videoLabelCacheDataRetrieved");

    const totalSizeElement = document.getElementById("totalCacheSize");
    const totalEntriesElement = document.getElementById("totalCacheEntries");
    const totalHitsElement = document.getElementById("totalCacheHits");
    const totalDataRetrievedElement = document.getElementById("totalCacheDataRetrieved");

    if (segmentSizeElement) {
        const sizeKB = Math.round(stats.segments.sizeBytes / 1024);
        segmentSizeElement.textContent = sizeKB.toString();
    }

    if (segmentEntriesElement) {
        segmentEntriesElement.textContent = stats.segments.entryCount.toString();
    }

    if (segmentHitsElement) {
        segmentHitsElement.textContent = stats.segments.dailyStats?.hits.toString();
    }

    if (segmentDataRetrievedElement) {
        segmentDataRetrievedElement.textContent = Math.round(stats.segments.dailyStats?.sizeBytes / 1024).toString();
    }

    if (videoLabelEntriesElement) {
        videoLabelEntriesElement.textContent = stats.videoLabels.entryCount.toString();
    }

    if (videoLabelSizeElement) {
        const sizeKB = Math.round(stats.videoLabels.sizeBytes / 1024);
        videoLabelSizeElement.textContent = sizeKB.toString();
    }

    if (videoLabelHitsElement) {
        videoLabelHitsElement.textContent = stats.videoLabels.dailyStats?.hits.toString();
    }

    if (videoLabelDataRetrievedElement) {
        videoLabelDataRetrievedElement.textContent = Math.round(
            stats.videoLabels.dailyStats?.sizeBytes / 1024
        ).toString();
    }

    if (videoLabelEntriesElement) {
        videoLabelEntriesElement.textContent = stats.videoLabels.entryCount.toString();
    }

    if (totalSizeElement) {
        const totalKB = Math.round((stats.segments.sizeBytes + stats.videoLabels.sizeBytes) / 1024);
        totalSizeElement.textContent = totalKB.toString();
    }

    if (totalEntriesElement) {
        totalEntriesElement.textContent = (stats.segments.entryCount + stats.videoLabels.entryCount).toString();
    }

    if (totalHitsElement) {
        totalHitsElement.textContent = (
            stats.segments.dailyStats?.hits + stats.videoLabels.dailyStats?.hits
        ).toString();
    }

    if (totalDataRetrievedElement) {
        totalDataRetrievedElement.textContent = Math.round(
            (stats.segments.dailyStats?.sizeBytes + stats.videoLabels.dailyStats?.sizeBytes) / 1024
        ).toString();
    }
}
