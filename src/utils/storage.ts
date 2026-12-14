/** Log the operation and browser error without including stored user data. */
export function logLocalStorageError(
    operation: "get" | "set" | "remove",
    key: string,
    error: { message?: string }
): void {
    console.error(`[BilibiliSponsorBlock] storage.local.${operation} failed`, {
        key,
        message: error.message,
    });
}

/** Firefox's chrome.storage is callback-only, even when storage access is granted. */
export interface PromiseStorageArea {
    get(keys: string | string[] | null): Promise<Record<string, unknown>>;
    set(items: Record<string, unknown>): Promise<void>;
    remove(keys: string | string[]): Promise<void>;
}

export function promiseStorage(): { local: PromiseStorageArea; sync: PromiseStorageArea } {
    return typeof browser !== "undefined" && browser.storage ? browser.storage : chrome.storage;
}
