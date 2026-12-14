import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { apiBase, checkServices } from "../site/health-check.mjs";

const minute = 60_000;
const interval = 30 * minute;
const offset = 5 * minute; // Worker cron runs at :05 and :35, not necessarily at second zero.
const slotOf = time => Math.floor((time - offset) / interval);
const fields = ["ready", "segments", "overview"];

export function inspectHistory(payload, now = Date.now()) {
    const rows = payload?.checks;
    if (!Array.isArray(rows) || !rows.length || rows.length > 48) throw Error("Missing or invalid history");
    const slots = new Map();
    for (const row of rows) {
        const scheduled = row?.scheduledAt;
        const checked = row?.checkedAt;
        if (!Number.isSafeInteger(scheduled) || scheduled <= 0 || scheduled > now + minute ||
            Math.floor(scheduled / minute) % 30 !== offset / minute ||
            !Number.isSafeInteger(checked) || checked < scheduled - minute || checked > now + minute ||
            !fields.every(field => typeof row[field] === "boolean")) throw Error("Invalid health record");
        const slot = slotOf(scheduled);
        if (slots.has(slot)) throw Error("Duplicate health interval");
        slots.set(slot, fields.every(field => row[field]));
    }
    // Allow a new check five minutes to complete. A delayed write cannot replace a missed run.
    const latest = Math.max(...slots.keys());
    const end = Math.max(latest, slotOf(now - 5 * minute));
    const window = Array.from({length: 48}, (_, i) => slots.get(end - i));
    const failed = window.filter(v => v === false).length;
    const missing = window.filter(v => v === undefined).length;
    return { ok: window[0] === true, failed, missing, passed: 48 - failed - missing };
}

export async function checkHistory(request = fetch) {
    const response = await request(apiBase + "healthHistory", {
        credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
        redirect: "error", signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw Error("History HTTP " + response.status);
    return inspectHistory(await response.json());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [live, history] = await Promise.all([
        checkServices(),
        checkHistory().catch(() => null),
    ]);
    console.table(live);
    const summary = [
        "### 公网与服务端自检",
        "公网通过 " + live.filter(result => result.ok).length + " / " + live.length + " 项。",
        history ? "最近 48 个时段通过 " + history.passed + " 次，异常 " + history.failed +
            " 次，缺少 " + history.missing + " 次。" : "无法读取有效自检记录。",
    ].join("\n\n");
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + "\n");
    if (!history?.ok || live.some(result => !result.ok)) {
        if (!history?.ok) console.error("::error::Latest scheduled Worker check is missing, invalid or failed");
        process.exitCode = 1;
    } else if (history.failed || history.missing) {
        console.warn("::warning::Latest checks passed, but the 24-hour history has failures or gaps");
    }
}
