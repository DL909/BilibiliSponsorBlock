import { uiMessage } from "./uiLocale";
import { FIREFOX_DATA_PERMISSION_PREFIX } from "./firefoxDataPermissions";
export function getFormattedTimeToSeconds(formatted: string): number | null {
    const fragments = /^(?:(?:(\d+):)?(\d+):)?(\d*(?:[.,]\d+)?)$/.exec(formatted);

    if (fragments === null) {
        return null;
    }

    const hours = fragments[1] ? parseInt(fragments[1]) : 0;
    const minutes = fragments[2] ? parseInt(fragments[2] || "0") : 0;
    const seconds = fragments[3] ? parseFloat(fragments[3].replace(",", ".")) : 0;

    return hours * 3600 + minutes * 60 + seconds;
}

export function getFormattedTime(seconds: number, precise?: boolean): string | null {
    seconds = Math.max(seconds, 0);

    const hours = Math.floor(seconds / 60 / 60);
    const minutes = Math.floor(seconds / 60) % 60;
    let minutesDisplay = String(minutes);
    let secondsNum = seconds % 60;
    if (!precise) {
        secondsNum = Math.floor(secondsNum);
    }

    let secondsDisplay = String(precise ? secondsNum.toFixed(3) : secondsNum);

    if (secondsNum < 10) {
        //add a zero
        secondsDisplay = "0" + secondsDisplay;
    }
    if (hours && minutes < 10) {
        //add a zero
        minutesDisplay = "0" + minutesDisplay;
    }
    if (isNaN(hours) || isNaN(minutes)) {
        return null;
    }

    const formatted = (hours ? hours + ":" : "") + minutesDisplay + ":" + secondsDisplay;

    return formatted;
}

/**
 * Gets the error message in a nice string
 *
 * @param {int} statusCode
 * @returns {string} errorMessage
 */
export function getErrorMessage(statusCode: number, responseText: string): string {
    if (statusCode === 0) {
        if (responseText === "COMMUNITY_STORAGE_UNAVAILABLE") return uiMessage("communityStorageUnavailable");
        if (responseText === "COMMUNITY_TIMEOUT") return uiMessage("communityTimeout");
        if (responseText === "COMMUNITY_UNREACHABLE") return uiMessage("communityUnreachable");
    }
    if (statusCode === 429) return uiMessage("segmentRateLimited");
    if (statusCode === 403 && responseText === `${FIREFOX_DATA_PERMISSION_PREFIX}authenticationInfo`) {
        return uiMessage("firefoxContributionPermissionRequired");
    }
    if (statusCode === 403 && responseText === `${FIREFOX_DATA_PERMISSION_PREFIX}personallyIdentifyingInfo`) {
        return uiMessage("firefoxNicknamePermissionRequired");
    }
    const postFix =
        responseText && !(responseText.includes(`cf-wrapper`) || responseText.includes("<!DOCTYPE html>"))
            ? "\n\n" + responseText
            : "";
    // display response body for 4xx
    if ([400, 409, 0].includes(statusCode)) {
        return (
            uiMessage(statusCode + "") + " " + uiMessage("errorCode") + statusCode + postFix
        );
    } else if (statusCode >= 500 && statusCode <= 599) {
        return (
            uiMessage("communityServerError") +
            " " +
            uiMessage("errorCode") +
            statusCode +
            "\n\n" +
            uiMessage("statusReminder")
        );
    } else {
        return uiMessage("connectionError") + statusCode + postFix;
    }
}

/**
 * Converts time in minutes to 2d 5h 25.1
 * If less than 1 hour, just returns minutes
 *
 * @param {float} minutes
 * @returns {string}
 */
export function getFormattedHours(minutes: number): string {
    minutes = Math.round(minutes * 10) / 10;
    const years = Math.floor(minutes / 525600); // Assumes 365.0 days in a year
    const days = Math.floor(minutes / 1440) % 365;
    const hours = Math.floor(minutes / 60) % 24;
    return (
        (years > 0 ? years + uiMessage("yearAbbreviation") + " " : "") +
        (days > 0 ? days + uiMessage("dayAbbreviation") + " " : "") +
        (hours > 0 ? hours + uiMessage("hourAbbreviation") + " " : "") +
        (minutes % 60).toFixed(1) + uiMessage("minsLower")
    );
}
