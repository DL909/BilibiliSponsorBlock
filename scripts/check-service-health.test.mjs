import assert from "node:assert/strict";
import test from "node:test";
import { checkHistory, inspectHistory } from "./check-service-health.mjs";

const minute = 60_000;
const start = Date.UTC(2026, 11, 14, 12, 35, 44);
function history() {
    return { checks: Array.from({length: 48}, (_, i) => {
        const scheduledAt = start - i * 30 * minute;
        return { scheduledAt, checkedAt: scheduledAt + 200, ready: true, segments: true, overview: true };
    }) };
}

test("health history covers 48 distinct Worker slots, including the grace period", () => {
    for (const delta of [8, 30, 33]) {
        assert.deepEqual(inspectHistory(history(), start + delta * minute),
            {ok: true, passed: 48, missing: 0, failed: 0});
    }
});

test("a late write cannot hide missing ticks, including a stopped scheduler", () => {
    const sample = history();
    sample.checks[0].checkedAt = start + 35 * minute;
    assert.deepEqual(inspectHistory(sample, start + 35 * minute), {ok: false, passed: 47, missing: 1, failed: 0});
    assert.equal(inspectHistory(sample, start + 24 * 60 * minute).missing, 47);
    assert.equal(inspectHistory(sample, start + (24 * 60 + 5) * minute).missing, 48);
});

test("old anomalies are distinguished from current failures", () => {
    const sample = history();
    sample.checks[8].overview = false;
    sample.checks.splice(13, 1);
    assert.deepEqual(inspectHistory(sample, start + minute), {ok: true, passed: 46, missing: 1, failed: 1});
    sample.checks[0].ready = false;
    assert.deepEqual(inspectHistory(sample, start + minute), {ok: false, passed: 45, missing: 1, failed: 2});
});

test("invalid, future, duplicate and empty checks cannot produce a green result", async () => {
    const {checks: [row]} = history();
    for (const checks of [null, [], [null], [row, row], [{...row, segments: "true"}],
        [{...row, checkedAt: start + 20 * minute}], [{...row, scheduledAt: start - minute}], [{...row, scheduledAt: 0}]]) {
        assert.throws(() => inspectHistory({checks}, start + minute));
    }
    await assert.rejects(checkHistory(async () => new Response("unavailable", {status: 503})), /HTTP 503/);
});
