(function () {
    const ACCOUNT_KEY = 'eurusd-paper-account-v1';
    function readAccount() {
        try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY)) || {}; }
        catch (_) { return {}; }
    }
    function readTrades(pair = 'all') {
        const account = readAccount();
        return (Array.isArray(account.history) ? account.history : [])
            .filter(trade => !trade.kind && (pair === 'all' || trade.pair === pair))
            .slice().sort((a, b) => Number(a.closedAt) - Number(b.closedAt));
    }
    window.JournalTradeData = { readAccount, readTrades };
})();
