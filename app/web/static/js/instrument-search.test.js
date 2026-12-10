import test from 'node:test';
import assert from 'node:assert/strict';
import { FOREX_SYMBOLS, searchInstrumentGroups } from './instrument-search.js';

const futures = [{
    symbol: 'GC', name: 'Gold Futures', exchange: 'COMEX',
    data_source: 'XAUUSD', aliases: ['gold', 'gold futures', 'comex gold', 'XAUUSD']
}];

test('gold search returns GC in the Futures section', () => {
    const groups = searchInstrumentGroups('gold', futures);
    const futuresGroup = groups.find(group => group.name === 'Futures');
    assert.deepEqual(futuresGroup.items.map(item => item.symbol), ['GC']);
    assert.equal(futuresGroup.items[0].type, 'future');
});

test('GC symbol and exchange aliases match without case sensitivity', () => {
    for (const query of ['gc', 'XAUUSD', 'GOLD FUTURES', 'Comex Gold']) {
        const groups = searchInstrumentGroups(query, futures);
        assert.ok(groups.find(group => group.name === 'Futures')?.items.some(item => item.symbol === 'GC'));
    }
});

test('existing Forex results remain available and unchanged', () => {
    const groups = searchInstrumentGroups('eur', futures);
    assert.deepEqual(groups.find(group => group.name === 'Forex').items.map(item => item.symbol), FOREX_SYMBOLS.filter(symbol => symbol.includes('EUR')));
    assert.ok(groups.find(group => group.name === 'Forex').items.some(item => item.symbol === 'EURUSD'));
});
