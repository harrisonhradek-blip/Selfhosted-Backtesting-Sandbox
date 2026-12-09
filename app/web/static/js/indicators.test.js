import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateIndicator } from './indicators.js';

const candles = [1, 2, 3, 4, 5, 6, 7, 8].map((close, index) => ({ time: index * 60, close }));

test('SMA and EMA begin only when their periods are fully revealed', () => {
    const sma = calculateIndicator('sma', candles.slice(0, 3), { period: 3 }).value;
    assert.deepEqual(sma, [{ time: 2, value: 2 }]);
    const ema = calculateIndicator('ema', candles.slice(0, 3), { period: 3 }).value;
    assert.deepEqual(ema, [{ time: 2, value: 2 }]);
    assert.deepEqual(calculateIndicator('sma', candles.slice(0, 2), { period: 3 }).value, []);
});

test('Bollinger bands use population deviation and stay aligned with the middle', () => {
    const result = calculateIndicator('bollinger', candles.slice(0, 3), { period: 3, deviations: 1 });
    assert.equal(result.middle[0].value, 2);
    assert.ok(Math.abs(result.upper[0].value - (2 + Math.sqrt(2 / 3))) < 1e-12);
    assert.ok(Math.abs(result.lower[0].value - (2 - Math.sqrt(2 / 3))) < 1e-12);
});

test('RSI and MACD return only values derivable from the supplied candle slice', () => {
    const rsi = calculateIndicator('rsi', candles.slice(0, 4), { period: 3 }).value;
    assert.deepEqual(rsi, [{ time: 3, value: 100 }]);
    const macd = calculateIndicator('macd', candles.slice(0, 8), { fast: 2, slow: 3, signal: 2 });
    assert.ok(macd.macd.every(point => point.time < 8));
    assert.ok(macd.signal.every(point => point.time < 8));
    assert.ok(macd.histogram.every(point => point.time < 8));
    assert.equal(macd.histogram.length, 5);
});

test('invalid periods and inverted MACD periods are rejected', () => {
    assert.throws(() => calculateIndicator('sma', candles, { period: 0 }), RangeError);
    assert.throws(() => calculateIndicator('macd', candles, { fast: 4, slow: 3 }), RangeError);
});