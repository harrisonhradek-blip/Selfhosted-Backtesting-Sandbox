export const FOREX_SYMBOLS = ['EURUSD','GBPUSD','USDJPY','USDCHF','USDCAD','AUDUSD','NZDUSD','EURGBP','EURJPY','EURCHF','EURCAD','EURAUD','EURNZD','GBPJPY','GBPCHF','GBPCAD','GBPAUD','GBPNZD','AUDJPY','AUDCAD','AUDCHF','AUDNZD','CADJPY','CADCHF','CHFJPY','NZDJPY','NZDCAD','NZDCHF'];

export function searchInstrumentGroups(query, futures = []) {
    const needle = String(query || '').trim().toLocaleLowerCase().replace('/', '');
    const forex = FOREX_SYMBOLS.filter(symbol => !needle || symbol.toLowerCase().includes(needle));
    const matchingFutures = futures.filter(item => {
        const values = [item.symbol, item.name, item.exchange, item.data_source, ...(item.aliases || [])];
        return !needle || values.some(value => String(value).toLocaleLowerCase().includes(needle));
    });
    return [
        { name: 'Forex', items: forex.map(symbol => ({ ...{ symbol, type: 'forex' } })) },
        { name: 'Futures', items: matchingFutures.map(item => ({ ...item, type: 'future' })) }
    ].filter(group => group.items.length);
}
