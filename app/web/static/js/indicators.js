export function calculateIndicator(type, candles, params = {}) {
    const closes = candles.map(candle => Number(candle.close));
    if (closes.some(value => !Number.isFinite(value))) throw new TypeError('Candle closes must be finite numbers.');
    if (type === 'sma') return { value: simpleMovingAverage(closes, integer(params.period, 20)) };
    if (type === 'ema') return { value: exponentialMovingAverage(closes, integer(params.period, 20)) };
    if (type === 'bollinger') {
        const period = integer(params.period, 20), multiplier = positive(params.deviations, 2);
        const middle = simpleMovingAverage(closes, period), upper = [], lower = [];
        for (let index = period - 1; index < closes.length; index++) {
            const mean = middle[index - period + 1].value;
            const variance = closes.slice(index - period + 1, index + 1)
                .reduce((sum, close) => sum + (close - mean) ** 2, 0) / period;
            const deviation = Math.sqrt(variance);
            upper.push({ time: index, value: mean + multiplier * deviation });
            lower.push({ time: index, value: mean - multiplier * deviation });
        }
        return { middle, upper, lower };
    }
    if (type === 'rsi') return { value: relativeStrengthIndex(closes, integer(params.period, 14)) };
    if (type === 'macd') {
        const fastPeriod = integer(params.fast, 12), slowPeriod = integer(params.slow, 26), signalPeriod = integer(params.signal, 9);
        if (fastPeriod >= slowPeriod) throw new RangeError('MACD fast period must be shorter than its slow period.');
        const fast = exponentialMovingAverage(closes, fastPeriod), slow = exponentialMovingAverage(closes, slowPeriod);
        const fastByTime = new Map(fast.map(point => [point.time, point.value]));
        const slowByTime = new Map(slow.map(point => [point.time, point.value]));
        const macd = [];
        for (let index = slowPeriod - 1; index < closes.length; index++) {
            macd.push({ time: index, value: fastByTime.get(index) - slowByTime.get(index) });
        }
        const signalValues = exponentialMovingAverage(macd.map(point => point.value), signalPeriod);
        const signal = signalValues.map(point => ({ time: macd[point.time].time, value: point.value }));
        const histogram = macd.slice(signalPeriod - 1).map((point, index) => ({
            time: point.time, value: point.value - signal[index].value,
        }));
        return { macd, signal, histogram };
    }
    throw new RangeError('Unknown indicator type: ' + type);
}

function simpleMovingAverage(values, period) {
    const result = [];
    let sum = 0;
    for (let index = 0; index < values.length; index++) {
        sum += values[index];
        if (index >= period) sum -= values[index - period];
        if (index >= period - 1) result.push({ time: index, value: sum / period });
    }
    return result;
}

function exponentialMovingAverage(values, period) {
    if (values.length < period) return [];
    const result = [], alpha = 2 / (period + 1);
    let average = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
    result.push({ time: period - 1, value: average });
    for (let index = period; index < values.length; index++) {
        average += alpha * (values[index] - average);
        result.push({ time: index, value: average });
    }
    return result;
}

function relativeStrengthIndex(values, period) {
    if (values.length <= period) return [];
    let gain = 0, loss = 0;
    for (let index = 1; index <= period; index++) {
        const change = values[index] - values[index - 1];
        gain += Math.max(change, 0); loss += Math.max(-change, 0);
    }
    gain /= period; loss /= period;
    const result = [{ time: period, value: rsiValue(gain, loss) }];
    for (let index = period + 1; index < values.length; index++) {
        const change = values[index] - values[index - 1];
        gain = (gain * (period - 1) + Math.max(change, 0)) / period;
        loss = (loss * (period - 1) + Math.max(-change, 0)) / period;
        result.push({ time: index, value: rsiValue(gain, loss) });
    }
    return result;
}

function rsiValue(gain, loss) {
    if (loss === 0) return gain === 0 ? 50 : 100;
    return 100 - 100 / (1 + gain / loss);
}

function integer(value, fallback) {
    const number = Number(value ?? fallback);
    if (!Number.isInteger(number) || number < 1) throw new RangeError('Indicator periods must be positive integers.');
    return number;
}

function positive(value, fallback) {
    const number = Number(value ?? fallback);
    if (!Number.isFinite(number) || number <= 0) throw new RangeError('Indicator multipliers must be positive.');
    return number;
}