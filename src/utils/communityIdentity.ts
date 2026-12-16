import { promiseStorage, PromiseStorageArea } from "./storage";
import { getHash } from "./hash";
// Settings and local backups carry the install token and display name in a
// dedicated field. These keys always belong in local storage, never in sync.

export const COMMUNITY_IDENTITY_FIELD = "__communityIdentity";

const TOKEN_KEY = "bsbCommunityInstallToken";
const TOKEN_KEY_PREFIX = "bsbCommunityInstallToken:";
const NAME_KEY_PREFIX = "communityLocalName:";
const TOKEN_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const MAX_NAME_LENGTH = 128;
const DEFAULT_COMMUNITY = "https://bili-community-segments-pilot-20261205.young-heart-7bbd.workers.dev/community";

export function communityTokenKey(base: string): string {
    return base === DEFAULT_COMMUNITY ? TOKEN_KEY : TOKEN_KEY_PREFIX + base;
}

export function isCommunityTokenKey(key: string): boolean {
    return key === TOKEN_KEY || key.startsWith(TOKEN_KEY_PREFIX);
}

// A fingerprint is only for comparing two devices. Do not reuse the server's contributor hash.
export async function identityFingerprint(base: string, token: string): Promise<string> {
    const digest = await getHash(JSON.stringify(["bsb-device-check-v1", base, token]), 1);
    return digest.slice(0, 12).toUpperCase().match(/.{4}/g).join("-");
}

export function identityForServer(identity: Record<string, string>, base: string): Record<string, string> {
    const key = communityTokenKey(base);
    const name = NAME_KEY_PREFIX + base;
    if (!identity[key]) return {};
    return { [key]: identity[key], ...(identity[name] ? { [name]: identity[name] } : {}) };
}

export type SkipHistory = { skipCount: number; minutesSaved: number };

export function skipHistory(source: Record<string, unknown>): SkipHistory | null {
    const { skipCount, minutesSaved } = source;
    if (typeof skipCount !== "number" || !Number.isSafeInteger(skipCount) || skipCount < 0 ||
        typeof minutesSaved !== "number" || !Number.isFinite(minutesSaved) || minutesSaved < 0) return null;
    return { skipCount, minutesSaved };
}

export function isCommunityIdentityKey(key: string): boolean {
    return isCommunityTokenKey(key) || key.startsWith(NAME_KEY_PREFIX);
}

function isValidIdentityEntry(key: string, value: unknown): value is string {
    if (typeof value !== "string") return false;
    if (isCommunityTokenKey(key)) return TOKEN_PATTERN.test(value);
    if (key.startsWith(NAME_KEY_PREFIX)) return value.length > 0 && value.length <= MAX_NAME_LENGTH;
    return false;
}

// Picks the valid identity entries out of a storage snapshot.
export function pickCommunityIdentity(storage: Record<string, unknown>): Record<string, string> {
    const identity: Record<string, string> = {};
    for (const [key, value] of Object.entries(storage)) {
        if (isValidIdentityEntry(key, value)) identity[key] = value;
    }
    return identity;
}

// Validates an identity object from an imported file. Anything malformed is
// dropped rather than failing the whole import.
export function validateCommunityIdentity(input: unknown): Record<string, string> {
    if (typeof input !== "object" || input === null || Array.isArray(input)) return {};
    return pickCommunityIdentity(input as Record<string, unknown>);
}

// Reads the identity keys currently in local storage, for export.
export async function readCommunityIdentity(): Promise<Record<string, string>> {
    const all = await promiseStorage().local.get(null);
    return pickCommunityIdentity(all ?? {});
}

function stripCommunityIdentityKeys(record: Record<string, unknown>): Record<string, unknown> {
    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(record)) {
        if (key !== COMMUNITY_IDENTITY_FIELD && !isCommunityIdentityKey(key)) {
            cleaned[key] = value;
        }
    }
    return cleaned;
}

// Returns a copy of an export with the identity attached under one canonical field.
// Exports without any identity stay byte-identical to the old format.
export function attachCommunityIdentity(
    exportData: Record<string, unknown>,
    identity: Record<string, string>
): Record<string, unknown> {
    const cleaned = stripCommunityIdentityKeys(exportData);
    if (Object.keys(identity).length === 0) return Object.keys(cleaned).length === Object.keys(exportData).length ? exportData : cleaned;
    return { ...cleaned, [COMMUNITY_IDENTITY_FIELD]: identity };
}

// Splits an imported config into regular Config entries and the validated identity.
// Some old local snapshots stored credentials at the top level. The canonical
// field takes precedence, even when stale duplicates are present.
export function extractCommunityIdentity(parsed: Record<string, unknown>): {
    config: Record<string, unknown>;
    identity: Record<string, string>;
} {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid backup");
    const rawIdentity = parsed[COMMUNITY_IDENTITY_FIELD] === undefined
        ? Object.fromEntries(Object.entries(parsed).filter(([key]) => isCommunityIdentityKey(key)))
        : parsed[COMMUNITY_IDENTITY_FIELD];
    const identity = validateCommunityIdentity(rawIdentity);
    // A partially corrupt identity must not become a valid, incomplete replacement.
    if (!rawIdentity || typeof rawIdentity !== "object" || Array.isArray(rawIdentity)
        || Object.keys(rawIdentity).length !== Object.keys(identity).length) {
        throw new Error("Invalid community identity");
    }
    const config = stripCommunityIdentityKeys(parsed);
    if (("skipCount" in config || "minutesSaved" in config) && !skipHistory(config)) {
        throw new Error("Invalid skip history");
    }
    // This was only a cached server count. Reading it as proof of identity
    // would show the wrong person's submissions until the next successful fetch.
    delete config.sponsorTimesContributed;
    return { config, identity };
}

// Persist a backup in a single storage write before switching the user's identity.
// If the background rejects the identity, restore only the affected settings.
export async function restoreBackup(
    area: PromiseStorageArea,
    values: Record<string, unknown>,
    restoreIdentity: () => Promise<boolean>
): Promise<void> {
    const keys = Object.keys(values);
    const previous = await area.get(keys);
    await area.set(values);
    try {
        if (!await restoreIdentity()) throw new Error("Identity restore failed");
    } catch (error) {
        const added = keys.filter(key => !Object.prototype.hasOwnProperty.call(previous, key));
        await area.set(previous);
        if (added.length) await area.remove(added);
        throw error;
    }
}
