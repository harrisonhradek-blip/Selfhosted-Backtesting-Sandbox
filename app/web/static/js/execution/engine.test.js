import test from 'node:test';
import assert from 'node:assert/strict';
import { ExecutionEngine, quoteToUsd, executionFill, seededRng } from './engine.js';

const candle = (time, open, high, low, close) => ({ time, open, high, low, close });
function setup(balance = 1000) {
    const account = { balance, positions: [], orders: [], markers: [], history: [] };
    let now = 100;
    return { account, engine: new ExecutionEngine(account, { now: () => ++now }), };
}

function setupWithSpread(balance = 1000) {
    const account = { balance, positions: [], orders: [], markers: [], history: [] };
    let now = 100;
    return { account, engine: new ExecutionEngine(account, { now: () => ++now, getSpread: () => 0.00008 }) };
}

test('market order fills immediately and tracks unrealized P/L and margin', () => {
    const { account, engine } = setupWithSpread();
    const result = engine.placeOrder({ side: 'buy', units: 100, price: 1, candle: candle(1, 1, 1, 1, 1) });
    assert.equal(result.ok, true);
    assert.equal(result.events[0].type, 'fill');
    assert.equal(account.positions[0].entryPrice, 1.00008);
    assert.equal(engine.usedMargin(), 1.00008);
    assert.ok(Math.abs(engine.equity(2) - 1099.992) < 1e-9);
});

test('rejects invalid orders, wrong-side risk levels, and insufficient margin', () => {
    const { engine } = setup(10);
    assert.equal(engine.placeOrder({ side: 'buy', units: 1, price: 1, takeProfit: .9 }).reason, 'invalid-risk-level');
    assert.equal(engine.placeOrder({ side: 'buy', units: 2000, price: 1 }).reason, 'insufficient-margin');
    assert.equal(engine.placeOrder({ side: 'hold', units: 1, price: 1 }).reason, 'invalid-order');
});

test('limit order fills when candle touches its price, and new fill is protected from same-candle exits', () => {
    const { account, engine } = setup();
    engine.placeOrder({ side: 'buy', units: 10, type: 'limit', price: 1, takeProfit: 1.1 });
    const events = engine.onCandle(candle(1, 1.05, 1.2, .9, 1.1));
    assert.deepEqual(events.map(e => e.type), ['fill']);
    assert.equal(account.positions.length, 1);
    assert.equal(account.orders[0].status, 'filled');
});

test('onCandle closes at SL/TP and records realized history', () => {
    const { account, engine } = setupWithSpread();
    engine.placeOrder({ side: 'buy', units: 100, price: 1, takeProfit: 1.1 });
    const events = engine.onCandle(candle(1, 1.05, 1.2, 1, 1.15));
    assert.equal(events[0].type, 'take-profit');
    assert.ok(Math.abs(events[0].realizedPnl - 9.992) < 1e-9);
    assert.ok(Math.abs(account.balance - 1009.992) < 1e-9);
    assert.equal(account.history.length, 1);
    assert.equal(account.positions.length, 0);
});

test('converts non-USD quote P/L using the latest direct or inverse quote', () => {
    assert.equal(quoteToUsd(10, 'JPY', symbol => symbol === 'JPYUSD' ? 0.0065 : null), 0.065);
    assert.equal(quoteToUsd(10, 'GBP', symbol => symbol === 'USDGBP' ? 0.8 : null), 12.5);
    assert.equal(quoteToUsd(10, 'JPY'), 10 / 150);
});

test('realized USD/JPY P/L uses a quote-to-USD conversion callback', () => {
    const account = { balance: 1000, positions: [], orders: [], markers: [], history: [] };
    const engine = new ExecutionEngine(account, { pair: 'USD/JPY', getSpread: () => 0, convertToUsd: (amount, currency) => currency === 'JPY' ? amount / 150 : amount });
    engine.placeOrder({ side: 'sell', units: 100, price: 150 });
    const event = engine.closePosition(account.positions[0], 149, null);
    assert.equal(event.realizedPnl, 100 / 150);
    assert.equal(account.history[0].pnl, 100 / 150);
});

test('manual close uses the engine fill path and keeps the journal cost breakdown', () => {
    const { account, engine } = setupWithSpread();
    engine.placeOrder({ id: 'manual-close', side: 'buy', units: 100, price: 1 });
    const event = engine.closePosition(account.positions[0], 1.01, null, 200, 'manual');
    assert.equal(event.type, 'manual');
    assert.equal(account.positions.length, 0);
    assert.deepEqual(Object.keys(account.history[0].fill).sort(), ['commission', 'entry', 'final_price', 'forced_at_end', 'latency_ms', 'raw_price', 'slippage_cost', 'slippage_cost_account', 'spread_cost', 'submit_time', 'fill_time'].sort());
});

test('stop loss wins when one candle touches both stop and target', () => {
    const { account, engine } = setupWithSpread();
    engine.placeOrder({ side: 'buy', units: 100, price: 1, stopLoss: .9, takeProfit: 1.1 });
    const events = engine.onCandle(candle(1, 1, 1.2, .8, 1));
    assert.equal(events[0].type, 'stop-loss');
    assert.ok(Math.abs(events[0].realizedPnl + 10.008) < 1e-9);
    assert.ok(Math.abs(account.balance - 989.992) < 1e-9);
});

test('uses configurable spread on buy entry and short exit', () => {
    const account = { balance: 1000, positions: [], orders: [], markers: [], history: [] };
    const engine = new ExecutionEngine(account, { pair: 'EUR/USD', getSpread: () => .01 });
    engine.placeOrder({ side: 'buy', units: 10, price: 1 });
    assert.equal(account.positions[0].entryPrice, 1.01);
    engine.closePosition(account.positions[0], 1.02, null);
    assert.ok(Math.abs(account.balance - 1000.1) < 1e-9);
    engine.placeOrder({ side: 'sell', units: 10, price: 1.02 });
    engine.closePosition(account.positions[0], 1, null);
    assert.ok(Math.abs(account.balance - 1000.2) < 1e-9);
});

test('executionFill applies a configured non-zero spread', () => {
    const fill = executionFill({ rawPrice: 1, side: 'buy', pair: 'EUR/USD', getSpread: () => .00008 });
    assert.equal(fill.final_price, 1.00008);
    assert.equal(fill.spread_cost, .00008);
});

test('executionFill leaves fill price unchanged at zero spread', () => {
    const fill = executionFill({ rawPrice: 1, side: 'buy', pair: 'EUR/USD', getSpread: () => 0 });
    assert.equal(fill.final_price, 1);
    assert.equal(fill.spread_cost, 0);
});

test('liquidates all open positions when marked equity reaches zero', () => {
    const { account, engine } = setupWithSpread(100);
    engine.placeOrder({ side: 'buy', units: 100, price: 1 });
    const events = engine.onCandle(candle(1, 1, 1, 0, 0));
    assert.equal(events[0].type, 'liquidation');
    assert.equal(account.positions.length, 0);
    assert.ok(Math.abs(account.balance + 0.008) < 1e-9);
});

test('commission is charged on entry and exit and history separates gross from net P/L', () => {
    const account = { balance: 1000, positions: [], orders: [], markers: [], history: [] };
    const settings = { commission: { model: 'per_lot', amount: 10 }, slippage: { model: 'fixed', amount: 0, seed: 1 } };
    const engine = new ExecutionEngine(account, { pair: 'EUR/USD', getSpread: () => 0, executionSettings: settings });
    engine.placeOrder({ side: 'buy', units: 25000, price: 1 });
    assert.equal(account.balance, 997.5);
    engine.closePosition(account.positions[0], 1.01, null);
    assert.ok(Math.abs(account.history[0].grossPnl - 250) < 1e-9);
    assert.equal(account.history[0].commission, 5);
    assert.ok(Math.abs(account.history[0].netPnl - 245) < 1e-9);
    assert.ok(Math.abs(account.balance - 1245) < 1e-9);
});

test('commission models handle fractional lots and small unit sizes', () => {
    const account = { balance: 1000, positions: [], orders: [], markers: [], history: [] };
    const convertToUsd = value => value;
    for (const [model, amount, expected] of [['per_lot', 20, .02], ['per_million', 4, .0004], ['percent', .1, .1]]) {
        const engine = new ExecutionEngine(account, { pair: 'EUR/USD', getSpread: () => 0, convertToUsd,
            executionSettings: { commission: { model, amount }, slippage: { amount: 0 } } });
        const result = engine.placeOrder({ side: 'buy', units: 100, price: 1 });
        assert.equal(result.events[0].position.entryFill.commission, expected);
        engine.closePosition(result.order && account.positions.at(-1), 1, null);
    }
});

test('slippage supports fixed pips, seeded random pips, volatility range, and candle clamping', () => {
    const base = { rawPrice: 1, side: 'buy', pair: 'EUR/USD', units: 1000, getSpread: () => .00008,
        candle: candle(5, 1, 1.0002, .9999, 1.0001), settings: { commission: { amount: 0 }, slippage: { model: 'fixed', amount: 5, seed: 7 } } };
    const fixed = executionFill(base);
    assert.equal(fixed.final_price, 1.00028);
    assert.ok(Math.abs(fixed.slippage_cost - .0002) < 1e-12);
    const randomInput = { ...base, settings: { commission: { amount: 0 }, slippage: { model: 'random', amount: 5, seed: 7 } }, rng: seededRng(7, 'stable') };
    const first = executionFill(randomInput), again = executionFill({ ...randomInput, rng: seededRng(7, 'stable') });
    assert.equal(first.slippage_cost, again.slippage_cost);
    assert.ok(first.slippage_cost >= 0 && first.slippage_cost <= .0002);
    const volatile = executionFill({ ...base, settings: { commission: { amount: 0 }, slippage: { model: 'volatility', amount: .5, seed: 7 } }, rng: () => .5 });
    assert.ok(volatile.final_price <= 1.00028);
});

test('limit orders receive no slippage and JPY pairs use 0.01 pips', () => {
    const settings = { commission: { amount: 0 }, slippage: { model: 'fixed', amount: 2, seed: 9 } };
    const limit = executionFill({ rawPrice: 150, side: 'buy', pair: 'USD/JPY', units: 1, settings, getSpread: () => 0, isLimit: true });
    assert.equal(limit.final_price, 150);
    const market = executionFill({ rawPrice: 150, side: 'buy', pair: 'USD/JPY', units: 1, settings, getSpread: () => 0 });
    assert.equal(market.final_price, 150.02);
});

function latencyEngine(overrides = {}) {
    const account = { balance: 1000, positions: [], orders: [], markers: [], history: [], latencyQueue: [] };
    const settings = { commission: { model: 'per_lot', amount: 0 }, slippage: { model: 'fixed', amount: 0, seed: 42 }, latency_ms: 60000, jitter_ms: 0, end_of_data: 'fill_at_last_close', ...overrides };
    return { account, engine: new ExecutionEngine(account, { pair: 'EUR/USD', getSpread: () => 0, executionSettings: settings }) };
}

test('latency within a candle is immediate and zero latency preserves current behavior', () => {
    const { account, engine } = latencyEngine({ latency_ms: 0 });
    engine.placeOrder({ id: 'zero', side: 'buy', units: 100, price: 1, candle: candle(60, 1, 1, 1, 1) });
    assert.equal(account.positions.length, 1);
    const fast = latencyEngine({ latency_ms: 500 });
    fast.engine.placeOrder({ id: 'fast', side: 'buy', units: 100, price: 1, candle: candle(60, 1, 1, 1, 1) });
    assert.equal(fast.account.positions.length, 1);
    assert.equal(fast.account.positions[0].entryFill.latency_ms, 500);
});

test('latency queues without reading future candles and fills exactly on the due candle open', () => {
    const { account, engine } = latencyEngine();
    engine.placeOrder({ id: 'delay', side: 'buy', units: 100, price: 1, candle: candle(60, 1, 1, 1, 1) });
    assert.equal(account.orders[0].status, 'pending (latency)');
    assert.equal(account.positions.length, 0);
    assert.deepEqual(engine.onCandle(candle(60, 1, 1, 1, 1)), []);
    assert.equal(account.positions.length, 0);
    engine.onCandle(candle(120, 1.2, 1.25, 1.1, 1.22));
    assert.equal(account.positions[0].entryPrice, 1.2);
    assert.equal(account.positions[0].entryFill.submit_time, 60000);
    assert.equal(account.positions[0].entryFill.fill_time, 120000);
});

test('manual market order with latency waits for the next candle open', () => {
    const { account, engine } = latencyEngine();
    const result = engine.placeOrder({ id: 'manual-latency', side: 'sell', units: 100, price: 1, candle: candle(60, 1, 1.1, .9, 1) });
    assert.equal(result.order.status, 'pending (latency)');
    assert.equal(account.positions.length, 0);
    const events = engine.onCandle(candle(120, .98, 1.02, .95, 1));
    assert.equal(events[0].type, 'fill');
    assert.equal(account.positions[0].entryFill.raw_price, .98);
    assert.equal(account.positions[0].entryFill.submit_time, 60000);
    assert.equal(account.positions[0].entryFill.fill_time, 120000);
});

test('latency uses the first available candle after a gap and force-fills at end of data', () => {
    const gap = latencyEngine();
    gap.engine.placeOrder({ id: 'gap', side: 'buy', units: 10, price: 1, candle: candle(60, 1, 1, 1, 1) });
    gap.engine.onCandle(candle(3 * 86400, 1.3, 1.4, 1.2, 1.35));
    assert.equal(gap.account.positions[0].entryPrice, 1.3);
    const end = latencyEngine({ latency_ms: 180000 });
    end.engine.placeOrder({ id: 'end', side: 'buy', units: 10, price: 1, candle: candle(60, 1, 1, 1, 1) });
    end.engine.onCandle(candle(120, 1.1, 1.2, 1, 1.15), { isLast: true });
    assert.equal(end.account.positions[0].entryPrice, 1.15);
    assert.equal(end.account.positions[0].entryFill.forced_at_end, true);
    const cancel = latencyEngine({ latency_ms: 180000, end_of_data: 'cancel_order' });
    cancel.engine.placeOrder({ id: 'cancel', side: 'buy', units: 10, price: 1, candle: candle(60, 1, 1, 1, 1) });
    cancel.engine.onCandle(candle(120, 1, 1, 1, 1), { isLast: true });
    assert.equal(cancel.account.orders[0].status, 'canceled');
    assert.equal(cancel.account.positions.length, 0);
});

test('delayed stop exits fill at the later candle open and pending cancellation releases margin', () => {
    const stopped = latencyEngine({ latency_ms: 0 });
    stopped.engine.placeOrder({ id: 'stop', side: 'buy', units: 100, price: 1, stopLoss: .9 });
    stopped.engine.executionSettings.latency_ms = 60000;
    stopped.engine.onCandle(candle(60, .95, 1, .8, .85));
    assert.equal(stopped.account.positions.length, 1);
    stopped.engine.onCandle(candle(120, .85, .9, .8, .88));
    assert.equal(stopped.account.history[0].exitPrice, .85);
    assert.ok(stopped.account.history[0].exitPrice < .9);
    const pending = latencyEngine();
    pending.engine.placeOrder({ id: 'cancel-margin', side: 'buy', units: 1000, price: 1, candle: candle(60, 1, 1, 1, 1) });
    const reserved = pending.engine.usedMargin();
    assert.ok(reserved > 0);
    pending.engine.cancelOrder('cancel-margin');
    assert.equal(pending.engine.usedMargin(), 0);
});

test('seeded latency jitter is reproducible', () => {
    const run = () => {
        const setup = latencyEngine({ latency_ms: 1000, jitter_ms: 5000 });
        setup.engine.placeOrder({ id: 'same', side: 'buy', units: 10, price: 1, candle: candle(60, 1, 1, 1, 1) });
        return setup.account.orders[0].latency_ms;
    };
    assert.equal(run(), run());
});

test('delayed limits become active only after latency and insufficient fill-time margin is recorded', () => {
    const limit = latencyEngine();
    limit.engine.placeOrder({ id: 'delayed-limit', side: 'buy', type: 'limit', units: 100, price: 1, candle: candle(60, 1.1, 1.1, 1.05, 1.08) });
    assert.equal(limit.account.orders[0].status, 'pending (latency)');
    limit.engine.onCandle(candle(120, 1.1, 1.12, 1.05, 1.1));
    assert.equal(limit.account.orders[0].status, 'pending');
    assert.equal(limit.account.positions.length, 0);
    limit.engine.onCandle(candle(180, 1.1, 1.12, .99, 1.05));
    assert.equal(limit.account.positions[0].entryPrice, 1);

    const lowFunds = latencyEngine();
    lowFunds.engine.placeOrder({ id: 'margin-at-fill', side: 'buy', units: 1000, price: 1, candle: candle(60, 1, 1, 1, 1) });
    lowFunds.account.balance = 1;
    lowFunds.engine.onCandle(candle(120, 1, 1.1, .9, 1), { isLast: true });
    assert.equal(lowFunds.account.orders[0].status, 'rejected');
    assert.equal(lowFunds.account.history[0].kind, 'order-rejected');
});

test('a stop triggered on the final candle obeys the end-of-data policy immediately', () => {
    const force = latencyEngine({ latency_ms: 60000 });
    force.engine.placeOrder({ id: 'last-stop', side: 'buy', units: 100, price: 1, stopLoss: .9 });
    const events = force.engine.onCandle(candle(60, .95, 1, .8, .84), { isLast: true });
    assert.equal(events[0].type, 'stop-loss');
    assert.equal(force.account.history[0].fill.forced_at_end, true);
    assert.equal(force.account.history[0].exitPrice, .84);

    const cancel = latencyEngine({ latency_ms: 60000, end_of_data: 'cancel_order' });
    cancel.engine.placeOrder({ id: 'last-stop-cancel', side: 'buy', units: 100, price: 1, stopLoss: .9 });
    const canceled = cancel.engine.onCandle(candle(60, .95, 1, .8, .84), { isLast: true });
    assert.equal(canceled[0].type, 'canceled');
    assert.equal(cancel.account.positions.length, 1);
});

test('take-profit exits ignore adverse slippage and fill at the level after spread handling', () => {
    const account = { balance: 1000, positions: [{ id: 'tp-slippage', pair: 'EUR/USD', side: 'buy', units: 100, entryPrice: 1, entryFill: { commission: 0 }, openedAt: 0, takeProfit: 1.1, stopLoss: null, filledCandleIndex: 0 }], orders: [], markers: [], history: [] };
    const settings = { commission: { model: 'per_lot', amount: 0 }, slippage: { model: 'fixed', amount: 20, seed: 10 }, latency_ms: 0 };
    const engine = new ExecutionEngine(account, { pair: 'EUR/USD', getSpread: () => .00008, executionSettings: settings });
    const events = engine.onCandle(candle(10, 1.05, 1.11, 1.04, 1.08));
    assert.equal(events[0].type, 'take-profit');
    assert.equal(events[0].price, 1.1);
    assert.equal(account.history[0].fill.slippage_cost, 0);
});

test('stop-loss exits retain adverse slippage and seeded results are reproducible', () => {
    const run = () => {
        const account = { balance: 1000, positions: [{ id: 'sl-slippage', pair: 'EUR/USD', side: 'buy', units: 100, entryPrice: 1, entryFill: { commission: 0 }, openedAt: 0, takeProfit: null, stopLoss: .9, filledCandleIndex: 0 }], orders: [], markers: [], history: [] };
        const settings = { commission: { model: 'per_lot', amount: 0 }, slippage: { model: 'random', amount: 10, seed: 1234 }, latency_ms: 0 };
        const engine = new ExecutionEngine(account, { pair: 'EUR/USD', getSpread: () => .00008, executionSettings: settings });
        const event = engine.onCandle(candle(10, .95, .96, .89, .92))[0];
        return { price: event.price, slip: account.history[0].fill.slippage_cost };
    };
    const first = run(), again = run();
    assert.ok(first.price <= .9);
    assert.deepEqual(first, again);
});
