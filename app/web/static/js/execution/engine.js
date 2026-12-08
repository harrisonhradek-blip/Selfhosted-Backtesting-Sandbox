export const DEFAULT_LEVERAGE = 100;

// Account settings provide the configured spread; this neutral fallback keeps
// engine consumers without a per-pair getter at zero estimated spread.
export function spreadFor(_pair) { return 0; }

export const DEFAULT_EXECUTION_SETTINGS = Object.freeze({
    spread: {},
    commission: { model: 'per_lot', amount: 0 },
    slippage: { model: 'fixed', amount: 0, seed: 1 },
    latency_ms: 0, jitter_ms: 0, end_of_data: 'fill_at_last_close'
});

export function latencyDelay(settings, seed, salt) {
    const base = Number(settings?.latency_ms) || 0, jitter = Number(settings?.jitter_ms) || 0;
    return base + Math.floor(seededRng(seed, salt)() * (jitter + 1));
}

// Shared cost pipeline for every execution path: latency selects raw_price,
// then spread applies bid/ask, slippage moves adversely, and commission is a cash charge.
export function executionFill({ rawPrice, side, pair, units = 0, settings = DEFAULT_EXECUTION_SETTINGS, getSpread = spreadFor, isLimit = false, candle = null, rng = Math.random, convertToUsd = (value, currency) => quoteToUsd(value, currency) }) {
    const spread = getSpread(pair);
    const spreadCost = side === 'buy' ? spread : 0;
    let slip = 0;
    if (!isLimit && settings.slippage?.amount > 0) {
        const pip = String(pair).replace('/', '').endsWith('JPY') ? 0.01 : 0.0001;
        const max = settings.slippage.model === 'volatility' && candle
            ? Math.max(0, candle.high - candle.low) * settings.slippage.amount
            : settings.slippage.amount * pip;
        const magnitude = settings.slippage.model === 'fixed' ? max : max * rng();
        const requested = magnitude * (side === 'buy' ? 1 : -1);
        const low = candle && Number.isFinite(candle.low) ? candle.low : -Infinity;
        const high = candle && Number.isFinite(candle.high) ? candle.high + spread : Infinity;
        slip = Math.max(low, Math.min(high, rawPrice + spreadCost + requested)) - (rawPrice + spreadCost);
    }
    const finalPrice = rawPrice + spreadCost + slip;
    // Commission is computed in account currency after price adjustments, but remains a separate cash charge.
    const quote = String(pair).replace('/', '');
    const commission = commissionFor(units, pair, settings, convertToUsd);
    return { raw_price: rawPrice, spread_cost: spreadCost, slippage_cost: slip,
        slippage_cost_account: convertToUsd(Math.abs(slip) * units, quote.slice(3)),
        commission, latency_ms: 0, final_price: finalPrice };
}

export function commissionFor(units, pair, settings, convertToUsd) {
    const cfg = settings?.commission || DEFAULT_EXECUTION_SETTINGS.commission;
    const model = cfg.model, amount = Number(cfg.amount) || 0;
    const symbol = String(pair).replace('/', '');
    const notional = convertToUsd(units, symbol.slice(0, 3));
    if (model === 'per_lot') return units / 100000 * amount;
    if (model === 'per_million') return notional / 1000000 * amount;
    if (model === 'percent') return notional * amount / 100;
    return 0;
}

export function seededRng(seed, salt = '') {
    let state = 2166136261;
    for (const char of String(seed) + ':' + String(salt)) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
    return function () { state += 0x6D2B79F5; let t = state; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Approximate USD conversion rates used until the matching USD cross is loaded.
export const QUOTE_TO_USD_RATES = Object.freeze({ USD: 1, JPY: 1 / 150, GBP: 1.27, EUR: 1.08, CHF: 1.12, CAD: 0.74, AUD: 0.66, NZD: 0.61 });
export function quoteToUsd(amount, currency, priceFor = () => null) {
    if (currency === 'USD') return amount;
    const direct = priceFor(currency + 'USD');
    if (Number.isFinite(direct) && direct > 0) return amount * direct;
    const inverse = priceFor('USD' + currency);
    if (Number.isFinite(inverse) && inverse > 0) return amount / inverse;
    return amount * (QUOTE_TO_USD_RATES[currency] ?? 1);
}

/** Paper-trading execution state machine. It has no browser or rendering dependencies. */
export class ExecutionEngine {
    constructor(account, { leverage = DEFAULT_LEVERAGE, pair = 'EUR/USD', now = () => Date.now(), convertToUsd = (value, currency) => quoteToUsd(value, currency), getSpread = spreadFor, executionSettings = DEFAULT_EXECUTION_SETTINGS, executionPreset = null, makeSnapshot = () => null } = {}) {
        if (!account || !Number.isFinite(account.balance)) throw new TypeError('account.balance must be finite');
        this.account = account;
        this.leverage = leverage;
        this.pair = pair;
        this.now = now;
        this.convertToUsd = convertToUsd;
        this.getSpread = getSpread;
        this.executionSettings = executionSettings;
        this.executionPreset = executionPreset;
        this.makeSnapshot = makeSnapshot;
        if (!Array.isArray(account.latencyQueue)) account.latencyQueue = [];
        this.candleIndex = 0;
    }

    pnl(position, price) { return this.convertToUsd((position.side === 'buy' ? price - position.entryPrice : position.entryPrice - price) * position.units, String(position.pair || this.pair).replace('/', '').slice(3)); }
    marginFor(units, price) { return units * price / this.leverage; }
    requiredMargin(units, price) { return this.marginFor(units, price) + commissionFor(units, this.pair, this.executionSettings, this.convertToUsd); }
    equity(price) { return this.account.balance + this.account.positions.reduce((sum, p) => sum + this.pnl(p, price), 0); }
    usedMargin() {
        const positions = this.account.positions.reduce((sum, p) => sum + this.marginFor(p.units, p.entryPrice), 0);
        const pending = this.account.orders.filter(o => o.status === 'pending' || o.status === 'pending (latency)').reduce((sum, o) => sum + (o.reserveMargin || this.marginFor(o.units, o.entryPrice)), 0);
        return positions + pending;
    }
    freeMargin(price) { return Math.max(0, this.equity(price) - this.usedMargin()); }

    createDraftOrder({ id = `order-${this.now()}`, side, units, price, takeProfit = null, stopLoss = null, timestamp = this.now() }) {
        const order = { id, side, units, entryPrice: price, takeProfit, stopLoss, status: 'draft', createdAt: timestamp };
        this.account.orders.push(order);
        return order;
    }

    placeOrder({ id = `order-${this.now()}`, side, units, type = 'market', price, takeProfit = null, stopLoss = null, candle = null, timestamp = this.now(), isLast = false }) {
        if (!['buy', 'sell'].includes(side) || !Number.isSafeInteger(units) || units < 1 ||
            !['market', 'limit'].includes(type) || !Number.isFinite(price) || price <= 0)
            return { ok: false, reason: 'invalid-order' };
        if ((takeProfit != null && (!Number.isFinite(takeProfit) || (side === 'buy' ? takeProfit <= price : takeProfit >= price))) ||
            (stopLoss != null && (!Number.isFinite(stopLoss) || (side === 'buy' ? stopLoss >= price : stopLoss <= price))))
            return { ok: false, reason: 'invalid-risk-level' };
        const mark = candle?.close ?? price;
        const estimatedCommission = commissionFor(units, this.pair, this.executionSettings, this.convertToUsd);
        if (this.marginFor(units, price) + estimatedCommission > this.freeMargin(mark)) return { ok: false, reason: 'insufficient-margin' };
        const submitTime = candle ? candle.time * 1000 : timestamp;
        this.account.executionSubmitCount = (Number(this.account.executionSubmitCount) || 0) + 1;
        const delay = latencyDelay(this.executionSettings, this.executionSettings.slippage?.seed, `${this.account.executionSubmitCount}:${this.pair}:${candle?.time || 0}`);
        const sameBucket = !candle || Math.floor(submitTime / 60000) === Math.floor((submitTime + delay) / 60000);
        const order = { id, side, units, type, entryPrice: price, takeProfit, stopLoss, status: type === 'market' ? 'market' : 'pending', createdAt: timestamp, submitTime, latency_ms: delay };
        const existing = this.account.orders.find(o => o.id === id && o.status === 'draft');
        if (existing) Object.assign(existing, order, type === 'limit' ? { confirmedAt: timestamp } : {});
        else this.account.orders.push(order);
        const events = [];
        if (delay > 0 && !sameBucket) {
            order.status = 'pending (latency)'; order.latency_pending = true; order.fillTime = submitTime + delay;
            order.reserveMargin = this.marginFor(units, price) + estimatedCommission;
            if (isLast) {
                if (this.executionSettings.end_of_data === 'cancel_order') {
                    order.status = 'canceled'; order.rejectionReason = 'end-of-data';
                    this.account.history.push({ id, pair: this.pair, kind: 'order-canceled', reason: 'end-of-data', submittedAt: submitTime, fillTime: order.fillTime });
                    events.push({ type: 'canceled', order, reason: 'end-of-data' });
                } else {
                    order.forcedAtEnd = true; order.status = 'market';
                    events.push(this.#fill(order, candle.close, candle, timestamp));
                }
            } else this.account.latencyQueue.push({ kind: 'entry', orderId: id, pair: this.pair, fillTime: order.fillTime, submitTime, latency_ms: delay, type });
        } else if (type === 'market') events.push(this.#fill(order, price, candle, timestamp));
        else if (candle && (side === 'buy' ? candle.low <= price : candle.high >= price)) events.push(this.#fill(order, price, candle, timestamp));
        return { ok: true, order, events };
    }

    closePosition(position, price, candle, timestamp = this.now(), reason = 'manual', isLast = false) {
        if (!this.account.positions.includes(position)) return null;
        if (candle) {
            const submitTime = candle.time * 1000;
            const submitCount = reason === 'manual' ? (this.account.executionSubmitCount = (Number(this.account.executionSubmitCount) || 0) + 1) : null;
            const delay = latencyDelay(this.executionSettings, this.executionSettings.slippage?.seed, reason === 'manual' ? `${submitCount}:${this.pair}:${candle.time}` : `${position.id}:${candle.time}:${reason}`);
            if (delay > 0 && Math.floor(submitTime / 60000) !== Math.floor((submitTime + delay) / 60000)) {
                if (isLast && this.executionSettings.end_of_data === 'cancel_order') {
                    this.account.history.push({ id: position.id, pair: position.pair || this.pair, kind: 'order-canceled', reason: 'end-of-data', submittedAt: submitTime, fillTime: submitTime + delay });
                    return { type: 'canceled', position, reason: 'end-of-data' };
                }
                if (isLast) return this.#close(position, candle.close, candle, timestamp, reason, delay, submitTime, true);
                position.exitPending = true;
                this.account.latencyQueue.push({ kind: 'exit', positionId: position.id, pair: position.pair || this.pair, fillTime: submitTime + delay, submitTime, latency_ms: delay, reason });
                return { type: 'queued', position, fillTime: submitTime + delay, latency_ms: delay };
            }
            return this.#close(position, price, candle, timestamp, reason, delay, submitTime);
        }
        return this.#close(position, price, candle, timestamp, reason);
    }

    cancelOrder(orderId) {
        const index = this.account.orders.findIndex(o => o.id === orderId);
        const order = this.account.orders[index];
        if (!order || !['draft', 'pending', 'pending (latency)', 'market'].includes(order.status)) return false;
        this.account.orders.splice(index, 1);
        this.account.latencyQueue = this.account.latencyQueue.filter(item => item.orderId !== orderId);
        return true;
    }

    updateOrder(orderId, changes) {
        const order = this.account.orders.find(o => o.id === orderId);
        if (!order || !['draft', 'pending', 'pending (latency)'].includes(order.status)) return false;
        Object.assign(order, changes);
        return true;
    }

    updatePositionRisk(positionId, changes) {
        const position = this.account.positions.find(p => p.id === positionId);
        if (!position || position.exitPending) return false;
        for (const field of ['takeProfit', 'stopLoss']) if (Object.hasOwn(changes, field)) position[field] = changes[field];
        return true;
    }

    cancelClose(positionId) {
        const position = this.account.positions.find(p => p.id === positionId);
        if (!position || !position.exitPending) return false;
        this.account.latencyQueue = this.account.latencyQueue.filter(item => item.positionId !== positionId);
        position.exitPending = false;
        return true;
    }

    cancelPairQueues(pair, reason = 'replay-restarted') {
        const key = String(pair).replace('/', '');
        const removed = this.account.latencyQueue.filter(item => String(item.pair || this.pair).replace('/', '') === key);
        for (const item of removed) {
            if (item.orderId) {
                const order = this.account.orders.find(o => o.id === item.orderId);
                if (order) {
                    order.status = 'canceled'; order.rejectionReason = reason;
                    this.account.history.push({ id: order.id, pair: item.pair || this.pair, kind: 'order-canceled', reason, submittedAt: item.submitTime, fillTime: item.fillTime });
                }
            }
            if (item.positionId) {
                const position = this.account.positions.find(p => p.id === item.positionId);
                if (position) position.exitPending = false;
            }
        }
        this.account.latencyQueue = this.account.latencyQueue.filter(item => !removed.includes(item));
    }

    onCandle(candle, { isLast = false } = {}) {
        if (!candle || ![candle.time, candle.open, candle.high, candle.low, candle.close].every(Number.isFinite))
            throw new TypeError('candle requires finite time, open, high, low, and close');
        this.candleIndex += 1;
        const events = [];
        this.#processLatencyQueue(candle, isLast, events);
        let limitFilled = false;
        for (const order of this.account.orders) {
            if (order.status !== 'pending') continue;
            const touched = order.side === 'buy' ? candle.low <= order.entryPrice : candle.high >= order.entryPrice;
            if (touched) {
                if (order.latency_pending) {
                    const required = this.marginFor(order.units, order.entryPrice) + commissionFor(order.units, order.pair || this.pair, this.executionSettings, this.convertToUsd);
                    if (required > this.freeMargin(candle.close) + (order.reserveMargin || 0)) {
                        order.status = 'rejected'; order.rejectionReason = 'insufficient-margin-at-fill';
                        this.account.history.push({ id: order.id, pair: order.pair || this.pair, kind: 'order-rejected', reason: order.rejectionReason, submittedAt: order.submitTime, fillTime: candle.time * 1000 });
                        events.push({ type: 'rejected', order, reason: order.rejectionReason });
                        continue;
                    }
                }
                events.push(this.#fill(order, order.entryPrice, candle)); limitFilled = true;
            }
        }
        for (const position of [...this.account.positions]) {
            if (position.filledCandleIndex === this.candleIndex || position.exitPending || position.lastExitCancelCandle === candle.time) continue;
            const spread = this.getSpread(position.pair || this.pair);
            const tp = position.takeProfit && (position.side === 'buy' ? candle.high >= position.takeProfit : candle.low + spread <= position.takeProfit);
            const sl = position.stopLoss && (position.side === 'buy' ? candle.low <= position.stopLoss : candle.high + spread >= position.stopLoss);
            if (tp || sl) {
                const level = sl ? position.stopLoss : position.takeProfit;
                const bid = position.side === 'sell' ? level - spread : level;
                const reason = sl ? 'stop-loss' : 'take-profit';
                const submitTime = candle.time * 1000;
                const delay = latencyDelay(this.executionSettings, this.executionSettings.slippage?.seed, `${position.id}:${candle.time}:${reason}`);
                if (delay > 0 && Math.floor(submitTime / 60000) !== Math.floor((submitTime + delay) / 60000)) {
                    if (isLast) {
                        if (this.executionSettings.end_of_data === 'cancel_order') {
                            position.exitPending = false;
                            position.lastExitCancelCandle = candle.time;
                            this.account.history.push({ id: position.id, pair: position.pair || this.pair, kind: 'order-canceled', reason: 'end-of-data', submittedAt: submitTime, fillTime: submitTime + delay });
                            events.push({ type: 'canceled', position, reason: 'end-of-data' });
                        } else events.push(this.#close(position, candle.close, candle, submitTime, reason, delay, submitTime, true));
                    } else {
                        this.account.latencyQueue.push({ kind: 'exit', positionId: position.id, pair: position.pair || this.pair, fillTime: submitTime + delay, submitTime, latency_ms: delay, reason });
                        position.exitPending = true;
                    }
                } else events.push(this.#close(position, bid, candle, submitTime, reason, delay, submitTime));
            }
        }
        if (!limitFilled && this.account.positions.length && this.equity(candle.close) <= 0) {
            for (const position of [...this.account.positions]) events.push(this.#close(position, candle.close, candle, candle.time * 1000, 'liquidation'));
        }
        return events;
    }

    #processLatencyQueue(candle, isLast, events) {
        const start = candle.time * 1000, end = start + 60000;
        const pairKey = value => String(value).replace('/', '');
        const due = this.account.latencyQueue.filter(item => pairKey(item.pair || this.pair) === pairKey(this.pair) && (item.fillTime < end || (isLast && item.fillTime >= end)));
        this.account.latencyQueue = this.account.latencyQueue.filter(item => !due.includes(item));
        due.sort((a, b) => a.submitTime - b.submitTime);
        for (const item of due) {
            const forced = item.fillTime >= end && isLast;
            if (forced && this.executionSettings.end_of_data === 'cancel_order') {
                const order = this.account.orders.find(o => o.id === item.orderId);
                if (order) { order.status = 'canceled'; order.rejectionReason = 'end-of-data'; this.account.history.push({ id: order.id, pair: item.pair || this.pair, kind: 'order-canceled', reason: 'end-of-data', submittedAt: item.submitTime, fillTime: item.fillTime }); }
                if (item.positionId) {
                    const position = this.account.positions.find(p => p.id === item.positionId);
                    if (position) position.exitPending = false;
                }
                events.push({ type: 'canceled', order, reason: 'end-of-data' });
                continue;
            }
            const order = this.account.orders.find(o => o.id === item.orderId);
            const position = this.account.positions.find(p => p.id === item.positionId);
            const raw = forced ? candle.close : candle.open;
            if (item.kind === 'entry' && order) {
                if (item.type === 'limit' && !forced) { order.status = 'pending'; order.activatedAt = candle.time * 1000; }
                else {
                    const requiredMargin = this.marginFor(order.units, raw) + commissionFor(order.units, item.pair || this.pair, this.executionSettings, this.convertToUsd);
                    order.status = 'market';
                    if (requiredMargin > this.freeMargin(candle.close)) {
                        order.status = 'rejected'; order.rejectionReason = 'insufficient-margin-at-fill';
                        this.account.history.push({ id: order.id, pair: item.pair || this.pair, kind: 'order-rejected', reason: order.rejectionReason, submittedAt: item.submitTime, fillTime: item.fillTime });
                        events.push({ type: 'rejected', order, reason: order.rejectionReason });
                    } else { order.forcedAtEnd = forced; order.latency_ms = item.latency_ms; order.submitTime = item.submitTime; const event = this.#fill(order, raw, candle, candle.time * 1000); event.forcedAtEnd = forced; events.push(event); }
                }
            } else if (item.kind === 'exit' && position) {
                const event = this.#close(position, raw, candle, candle.time * 1000, item.reason, item.latency_ms, item.submitTime, forced);
                event.forcedAtEnd = forced; events.push(event);
            }
        }
    }

    #fill(order, price, candle, timestamp = this.now()) {
        const pair = order.pair || this.pair;
        this.account.executionFillCount = (Number(this.account.executionFillCount) || 0) + 1;
        const fill = executionFill({ rawPrice: price, side: order.side, pair, units: order.units, settings: this.executionSettings, getSpread: this.getSpread, isLimit: order.type === 'limit', candle, convertToUsd: this.convertToUsd, rng: seededRng(this.executionSettings.slippage?.seed, `${this.account.executionFillCount}:${candle?.time || 0}:${order.side}`) });
        fill.latency_ms = order.latency_ms || 0; fill.submit_time = order.submitTime ?? timestamp; fill.fill_time = candle ? candle.time * 1000 : timestamp; fill.forced_at_end = Boolean(order.forcedAtEnd);
        this.account.balance -= fill.commission;
        const fillPrice = fill.final_price;
        const position = { id: `position-${order.id}`, side: order.side, units: order.units, entryPrice: fillPrice,
            pair: this.pair, balanceAtEntry: this.account.balance, openedAt: timestamp, replayOpenedAt: candle ? candle.time * 1000 : timestamp,
            filledCandleIndex: this.candleIndex, takeProfit: order.takeProfit || null, stopLoss: order.stopLoss || null, orderId: order.id, entryFill: fill, latency_ms: order.latency_ms || 0 };
        this.account.positions.push(position);
        order.status = 'filled'; order.filledAt = timestamp; order.filledCandleIndex = this.candleIndex;
        if (candle) this.account.markers.push({ time: candle.time, side: order.side, units: order.units, price: fillPrice });
        return { type: 'fill', order, position, price: fillPrice };
    }

    #close(position, price, candle, timestamp, reason, latencyMs = 0, submitTime = timestamp, forcedAtEnd = false) {
        const side = position.side === 'buy' ? 'sell' : 'buy';
        const pair = position.pair || this.pair;
        this.account.executionFillCount = (Number(this.account.executionFillCount) || 0) + 1;
        const fill = executionFill({ rawPrice: price, side, pair, units: position.units, settings: this.executionSettings, getSpread: this.getSpread, isLimit: reason === 'take-profit', candle, convertToUsd: this.convertToUsd, rng: seededRng(this.executionSettings.slippage?.seed, `${this.account.executionFillCount}:${candle?.time || 0}:${side}`) });
        fill.latency_ms = latencyMs; fill.submit_time = submitTime; fill.fill_time = candle ? candle.time * 1000 : timestamp; fill.forced_at_end = forcedAtEnd;
        const exitPrice = fill.final_price;
        const grossPnl = this.pnl(position, exitPrice);
        const cashPnl = grossPnl - fill.commission;
        const realizedPnl = cashPnl - (position.entryFill?.commission || 0);
        const tradeValue = position.entryPrice * position.units;
        const accountSize = Number(position.balanceAtEntry) || this.account.balance;
        this.account.history.push({ id: position.id, pair: position.pair || this.pair, side: position.side,
            openedAt: Number(position.replayOpenedAt) || Number(position.openedAt) || timestamp, closedAt: candle ? candle.time * 1000 : timestamp, units: position.units,
            entryPrice: position.entryPrice, exitPrice, stopLoss: position.stopLoss, takeProfit: position.takeProfit,
            riskAmount: position.stopLoss ? this.convertToUsd(Math.abs(position.entryPrice - position.stopLoss) * position.units, String(position.pair || this.pair).replace('/', '').slice(3)) : null,
            tradeValue, accountPercent: accountSize ? tradeValue / accountSize * 100 : 0, pnl: realizedPnl, grossPnl, netPnl: realizedPnl,
            commission: (position.entryFill?.commission || 0) + fill.commission,
            spreadCost: this.convertToUsd(((position.entryFill?.spread_cost || 0) + (fill.spread_cost || 0)) * position.units, String(position.pair || this.pair).replace('/', '').slice(3)),
            slippageCost: (position.entryFill?.slippage_cost_account || 0) + (fill.slippage_cost_account || 0),
            executionPreset: this.executionPreset, executionSettings: JSON.parse(JSON.stringify(this.executionSettings)),
            fill: { ...fill, entry: position.entryFill || null }, snapshot: this.makeSnapshot(position, exitPrice, candle ? candle.time * 1000 : timestamp) });
        this.account.balance += cashPnl;
        this.account.latencyQueue = this.account.latencyQueue.filter(item => item.positionId !== position.id);
        this.account.positions.splice(this.account.positions.indexOf(position), 1);
        if (candle) this.account.markers.push({ time: candle.time, side: position.side === 'buy' ? 'sell' : 'buy', units: position.units, price: exitPrice, kind: 'close' });
        const linked = this.account.orders.find(o => o.id === position.orderId);
        if (linked) { linked.status = 'closed'; linked.closedAt = timestamp; }
        return { type: reason, position, price: exitPrice, realizedPnl, forcedAtEnd };
    }
}
