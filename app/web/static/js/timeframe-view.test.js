import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateCandles, bucketStartSeconds } from './timeframe-view.js';

test('higher-timeframe aggregate contains only revealed OHLC values', () => {
    const start = Date.UTC(2026, 11, 9, 10, 0) / 1000;
    const candles = [
        { time: start, open: 1.1, high: 1.2, low: 1.0, close: 1.15 },
        { time: start + 60, open: 1.15, high: 1.3, low: 1.1, close: 1.25 },
        { time: start + 120, open: 1.25, high: 99, low: 0.1, close: 50 },
    ];
    assert.deepEqual(aggregateCandles(candles, '1h', 2), [{
        time: start, open: 1.1, high: 1.3, low: 1.0, close: 1.25,
    }]);
});

test('calendar timeframes bucket by UTC day, Monday-based week, and month', () => {
    const timestamp = Date.UTC(2026, 11, 9, 10, 15) / 1000;
    assert.equal(bucketStartSeconds(timestamp, '1D'), Date.UTC(2026, 11, 9) / 1000);
    assert.equal(bucketStartSeconds(timestamp, '1W'), Date.UTC(2026, 11, 7) / 1000);
    assert.equal(bucketStartSeconds(timestamp, '1M'), Date.UTC(2026, 11, 1) / 1000);
});