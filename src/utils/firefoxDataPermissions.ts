import { isFirefox } from "./index";
import { chromeP } from "./browserApi";

export type FirefoxDataPermission = "authenticationInfo" | "personallyIdentifyingInfo" | "technicalAndInteraction";

export const FIREFOX_DATA_PERMISSION_PREFIX = "FIREFOX_PERMISSION_REQUIRED:";

// Use Firefox's promise-based API. The shared browser typings predate data_collection.
interface FirefoxDataPermissions {
    getAll(): Promise<{ data_collection?: FirefoxDataPermission[] }>;
    request(permissions: { data_collection: FirefoxDataPermission[] }): Promise<boolean>;
}

export async function hasFirefoxDataPermission(permission: FirefoxDataPermission): Promise<boolean> {
    if (!isFirefox()) return true;
    try {
        const api = chromeP.permissions as unknown as FirefoxDataPermissions;
        const granted = await api.getAll();
        // Gecko forks or older runtimes that do not implement data_collection omit the array;
        // do not lock users out with a synthetic 403 in those browsers.
        if (!granted || !Array.isArray(granted.data_collection)) return true;
        return granted.data_collection.includes(permission);
    } catch {
        return false;
    }
}

export async function requestFirefoxDataPermission(permission: FirefoxDataPermission): Promise<boolean> {
    if (!isFirefox()) return true;
    try {
        const api = chromeP.permissions as unknown as FirefoxDataPermissions;
        // Firefox only shows the prompt when permissions.request() is called in the
        // same turn as the user input. Awaiting getAll() (or any preflight) first
        // loses the gesture token and the request is rejected silently.
        return Boolean(await api.request({ data_collection: [permission] }));
    } catch {
        return false;
    }
}
