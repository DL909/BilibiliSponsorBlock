export async function recordHealth(db, scheduledAt, request) {
    const checkedAt = Date.now();
    async function check(path, validate) {
        try {
            const response = await request(path);
            return response.ok && validate(await response.json()) ? 1 : 0;
        } catch {
            return 0;
        }
    }
    const ready = await check("ready", data => data.ready === true && data.readOnly === false);
    const segments = await check("segments?bv=BV111421b7mp&cid=1616064807", data =>
        Array.isArray(data) && data.some(row => row.videoID === "BV111421b7mp"
            && Number.isFinite(row.startTime) && row.endTime > row.startTime));
    const overview = await check("overview", data =>
        data.trend.length === 14 && data.trend.at(-1).day === data.today
        && data.totals.segments > 0
        && Object.values(data.categories).reduce((sum, n) => sum + n, 0) === data.totals.segments);
    await db.batch([
        db.prepare("INSERT OR IGNORE INTO service_checks (scheduled, checked, ready, segments, overview) VALUES (?,?,?,?,?)")
            .bind(scheduledAt, checkedAt, ready, segments, overview),
        db.prepare("DELETE FROM service_checks WHERE scheduled < ?").bind(scheduledAt - 7 * 86400000),
    ]);
}

export async function healthHistory(db) {
    const { results } = await db.prepare(
        "SELECT scheduled, checked, ready, segments, overview FROM service_checks ORDER BY scheduled DESC LIMIT 48"
    ).all();
    return { checks: results.map(row => ({
        scheduledAt: row.scheduled, checkedAt: row.checked,
        ready: Boolean(row.ready), segments: Boolean(row.segments), overview: Boolean(row.overview),
    })) };
}
