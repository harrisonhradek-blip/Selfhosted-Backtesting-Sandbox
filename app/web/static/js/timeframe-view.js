export function bucketStartSeconds(seconds, timeframe) {
    const date = new Date(seconds * 1000);
    const sizes = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400 };
    if (sizes[timeframe]) return Math.floor(seconds / sizes[timeframe]) * sizes[timeframe];
    date.setUTCHours(0, 0, 0, 0);
    if (timeframe === '1D') return Math.floor(date.getTime() / 1000);
    if (timeframe === '1W') { date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7)); return Math.floor(date.getTime() / 1000); }
    date.setUTCDate(1);
    return Math.floor(date.getTime() / 1000);
}

export function aggregateCandles(candles, timeframe, visibleCount = candles.length) {
    const result = [];
    candles.slice(0, visibleCount).forEach(source => {
        const bucket = bucketStartSeconds(source.time, timeframe), last = result[result.length - 1];
        if (!last || last.time !== bucket) result.push({ time: bucket, open: source.open, high: source.high, low: source.low, close: source.close });
        else { last.high = Math.max(last.high, source.high); last.low = Math.min(last.low, source.low); last.close = source.close; }
    });
    return result;
}