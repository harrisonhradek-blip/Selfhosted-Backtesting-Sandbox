/* Lightweight Charts 4.2.3 is loaded locally by index.html. */
(function () {
    const container = document.getElementById('chart-container');
    const form = document.getElementById('chart-controls');
    const startInput = document.getElementById('start-date');
    const endInput = document.getElementById('end-date');
    const rangePresetButtons = Array.from(document.querySelectorAll('[data-range-years]'));
    const loadButton = document.getElementById('load-button');
    const cancelRangeButton = document.getElementById('cancel-range-button');
    const startCard = document.querySelector('.chart-start-card');
    const startCardTitle = document.getElementById('start-card-title');
    const playbackControls = document.getElementById('playback-controls');
    const playButton = document.getElementById('play-button');
    const stepButton = document.getElementById('step-button');
    const speedInput = document.getElementById('playback-speed');
    const status = document.getElementById('chart-status');
    const positionDisplay = document.getElementById('position-summary');
    const orderForm = document.getElementById('order-form');
    const unitsInput = document.getElementById('order-units');
    const limitPriceInput = document.getElementById('order-limit-price');
    const limitPriceField = document.getElementById('limit-price-field');
    const orderStatus = document.getElementById('order-status');
    const submitOrder = document.getElementById('submit-order');
    const sideButtons = Array.from(document.querySelectorAll('.side-button'));
    const typeButtons = Array.from(document.querySelectorAll('.type-button'));
    const metricValue = document.getElementById('metric-value');
    const metricPercent = document.getElementById('metric-percent');
    const metricLeftover = document.getElementById('metric-leftover');
    const liquidationWarning = document.getElementById('liquidation-warning');
    const submitLabel = document.getElementById('submit-label');
    const submitUnits = document.getElementById('submit-units');
    const positionsList = document.getElementById('positions-list');
    const equityDisplay = document.getElementById('account-equity');
    const realizedPnlDisplay = document.getElementById('account-realized-pnl');
    const unrealizedPnlDisplay = document.getElementById('account-unrealized-pnl');
    const availableFundsDisplay = document.getElementById('account-available-funds');
    const accountTabs = Array.from(document.querySelectorAll('.account-tab'));
    const limitAdd = document.getElementById('limit-add');
    const limitMenu = document.getElementById('limit-menu');
    const chartStage = document.querySelector('.chart-stage');
    const chartLayout = document.querySelector('.chart-layout');
    const sidebarToggle = document.getElementById('sidebar-toggle');
    sidebarToggle.addEventListener('click', function () {
        const collapsed = chartLayout.classList.toggle('sidebar-collapsed');
        sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
        sidebarToggle.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
        sidebarToggle.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    });
    const accountPanel = document.querySelector('.trading-panel');
    const accountPanelToggle = document.getElementById('account-panel-toggle');
    const accountPanelResize = document.getElementById('account-panel-resize');
    const accountPanelHeightKey = 'eurusd-account-panel-height-v1';
    const minAccountPanelHeight = function () { return window.innerWidth <= 560 ? 180 : 150; };
    const maxAccountPanelHeight = function () { return Math.max(minAccountPanelHeight(), document.querySelector('main.full').clientHeight - 8); };
    try {
        const savedHeight = Number(localStorage.getItem(accountPanelHeightKey));
        if (Number.isFinite(savedHeight) && savedHeight >= minAccountPanelHeight()) accountPanel.style.setProperty('--account-panel-height', Math.min(savedHeight, maxAccountPanelHeight()) + 'px');
    } catch (_) {}
    let resizeStart = null;
    accountPanelResize.addEventListener('pointerdown', function (event) {
        if (accountPanel.classList.contains('account-panel-collapsed')) return;
        resizeStart = { y: event.clientY, height: accountPanel.getBoundingClientRect().height };
        accountPanelResize.setPointerCapture(event.pointerId);
        event.preventDefault();
    });
    accountPanelResize.addEventListener('pointermove', function (event) {
        if (!resizeStart) return;
        const height = Math.max(minAccountPanelHeight(), Math.min(maxAccountPanelHeight(), resizeStart.height + resizeStart.y - event.clientY));
        accountPanel.style.setProperty('--account-panel-height', height + 'px');
        try { localStorage.setItem(accountPanelHeightKey, String(Math.round(height))); } catch (_) {}
    });
    function finishAccountResize() { resizeStart = null; }
    accountPanelResize.addEventListener('pointerup', finishAccountResize);
    accountPanelResize.addEventListener('pointercancel', finishAccountResize);
    accountPanelResize.addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        const currentHeight = accountPanel.getBoundingClientRect().height;
        const height = Math.max(minAccountPanelHeight(), Math.min(maxAccountPanelHeight(), currentHeight + (event.key === 'ArrowUp' ? 24 : -24)));
        accountPanel.style.setProperty('--account-panel-height', height + 'px');
        try { localStorage.setItem(accountPanelHeightKey, String(Math.round(height))); } catch (_) {}
    });
    accountPanelToggle.addEventListener('click', function () {
        const collapsed = accountPanel.classList.toggle('account-panel-collapsed');
        accountPanelToggle.setAttribute('aria-expanded', String(!collapsed));
        accountPanelToggle.setAttribute('aria-label', collapsed ? 'Expand account panel' : 'Collapse account panel');
        accountPanelToggle.title = collapsed ? 'Expand account panel' : 'Collapse account panel';
    });
    const timeframeButton = document.getElementById('change-timeframe');
    const timeframeButtons = Array.from(document.querySelectorAll('.timeframe-button'));
    let selectedTimeframe = '1m';
    const settingsButton = document.getElementById('settings-button');
    const settingsMenu = document.getElementById('settings-menu');
    const darkModeToggle = document.getElementById('dark-mode-toggle');
    const resetAccountButton = document.getElementById('reset-account-button');
    const resetAccountDialog = document.getElementById('reset-account-dialog');
    const cancelResetAccount = document.getElementById('cancel-reset-account');
    const confirmResetAccount = document.getElementById('confirm-reset-account');
    let savedRangeKey = 'eurusd-chart-range-v1';
    const defaultRangeEnd = '2025-01-02';
    const darkModeKey = 'eurusd-dark-mode-v1';
    let hasLoadedRange = false;
    rangePresetButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            const years = Number(button.dataset.rangeYears);
            const endText = endInput.value || defaultRangeEnd;
            const endDate = new Date(endText + 'T00:00:00Z');
            const year = endDate.getUTCFullYear() - years;
            const month = endDate.getUTCMonth();
            const day = endDate.getUTCDate();
            const startDate = new Date(Date.UTC(year, month, 1));
            const finalDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
            startDate.setUTCDate(Math.min(day, finalDay));
            startInput.value = startDate.toISOString().slice(0, 10);
            endInput.value = endText;
        });
    });
    try { darkModeToggle.checked = localStorage.getItem(darkModeKey) === 'true'; } catch (_) {}
    document.body.classList.toggle('dark-mode', darkModeToggle.checked);
    timeframeButton.addEventListener('click', function () {
        startCard.hidden = false;
        startCardTitle.textContent = 'Change date range';
        startCard.classList.remove('is-hidden', 'is-loading');
        startCard.classList.toggle('is-range-editor', hasLoadedRange);
        cancelRangeButton.hidden = !hasLoadedRange;
        if (hasLoadedRange) startCard.querySelector('.start-card-copy').textContent = 'Choose a different date range to load more ' + pair + ' candles.';
        document.body.classList.add('start-overlay-active');
    });
    cancelRangeButton.addEventListener('click', function () {
        if (cancelRangeButton.hidden || startCard.classList.contains('is-loading')) return;
        if (pendingPairCancelSymbol) {
            pairHistory = pairHistory.filter(function (symbol) { return symbol !== pairSymbol; });
            try { localStorage.setItem(pairHistoryKey, JSON.stringify(pairHistory)); } catch (_) {}
            renderPairHistory();
            pairSymbol = pendingPairCancelSymbol; pendingPairCancelSymbol = null; pair = pairLabel(pairSymbol);
            savedRangeKey = pairSymbol === 'EURUSD' ? 'eurusd-chart-range-v1' : 'chart-range-v1-' + pairSymbol;
            const state = pairState[pairSymbol];
            allCandles = state ? state.candles : []; timeframeCandles = state ? state.tfCandles : [];
            visibleCandleCount = state ? state.visible : 0; hasLoadedRange = !!(state && state.loaded);
            selectedTimeframe = pairProgress[pairSymbol] && pairProgress[pairSymbol].timeframe || '1m';
            timeframeButtons.forEach(function (button) { const active = button.dataset.timeframe === selectedTimeframe; button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active)); });
            document.querySelector('.app-title').textContent = pair + ' Candle Viewer';
            document.getElementById('chart-container').setAttribute('aria-label', pair + ' candlestick chart');
            document.getElementById('submit-pair').textContent = pair;
            candlesticks.setData([]); if (allCandles.length && visibleCandleCount) renderVisibleCandles(true);
            playbackControls.hidden = !allCandles.length; updateOrderAvailability();
            try { const range = JSON.parse(localStorage.getItem(savedRangeKey)); if (range) { startInput.value = range.start; endInput.value = range.end; } } catch (_) {}
        }
        startCard.classList.add('is-hidden');
        startCard.classList.remove('is-range-editor');
        document.body.classList.remove('start-overlay-active');
        window.setTimeout(function () { startCard.hidden = true; }, 340);
    });
    settingsButton.addEventListener('click', function () {
        settingsMenu.hidden = !settingsMenu.hidden;
        settingsButton.setAttribute('aria-expanded', String(!settingsMenu.hidden));
    });
    document.addEventListener('click', function (event) {
        if (!event.target.closest('.settings-wrap')) { settingsMenu.hidden = true; settingsButton.setAttribute('aria-expanded', 'false'); }
    });
    resetAccountButton.addEventListener('click', function () {
        resetAccountDialog.hidden = false;
        confirmResetAccount.focus();
    });
    cancelResetAccount.addEventListener('click', function () {
        resetAccountDialog.hidden = true;
        resetAccountButton.focus();
    });
    resetAccountDialog.addEventListener('click', function (event) {
        if (event.target === resetAccountDialog) { resetAccountDialog.hidden = true; resetAccountButton.focus(); }
    });
    confirmResetAccount.addEventListener('click', function () {
        account = { balance: 100000, positions: [], markers: [], orders: [] };
        draftOrderId = null;
        accountView = 'positions';
        accountTabs.forEach(function (tab) { tab.classList.toggle('is-active', tab.dataset.view === 'positions'); });
        renderAccount();
        renderMarkers();
        resetAccountDialog.hidden = true;
        settingsMenu.hidden = true;
        settingsButton.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !resetAccountDialog.hidden) { resetAccountDialog.hidden = true; resetAccountButton.focus(); }
    });
    let accountView = 'positions';
    let candlesticks = null;
    let limitLines = [];
    let overlayItems = [];
    let overlaySig = '';
    let positionLines = [];
    let positionOverlayItems = [];
    let positionOverlaySig = '';
    let crosshairLimitPrice = null;
    let draftOrderId = null;
    let limitHoverTimer = null;
    const toast = document.getElementById('order-toast');
    const toastTitle = document.getElementById('order-toast-title');
    const toastDetails = document.getElementById('order-toast-details');
    const toastQueue = [];
    let pair = 'EUR/USD';
    let pairSymbol = 'EURUSD';
    const pairCatalog = ['EURUSD','GBPUSD','USDJPY','USDCHF','USDCAD','AUDUSD','NZDUSD','EURGBP','EURJPY','EURCHF','EURCAD','EURAUD','EURNZD','GBPJPY','GBPCHF','GBPCAD','GBPAUD','GBPNZD','AUDJPY','AUDCAD','AUDCHF','AUDNZD','CADJPY','CADCHF','CHFJPY','NZDJPY','NZDCAD','NZDCHF'];
    const pairSearch = document.getElementById('pair-search-input');
    const pairPopover = document.getElementById('pair-search-popover');
    const pairResults = document.getElementById('pair-search-results');
    const pairHistoryList = document.getElementById('pair-history-list');
    const pairHistoryKey = 'chart-pair-history-v1';
    const pairProgressKey = 'chart-pair-progress-v1';
    let pairProgress = {};
    try { pairProgress = JSON.parse(localStorage.getItem(pairProgressKey)) || {}; } catch (_) {}
    let pairHistory = [];
    try { pairHistory = JSON.parse(localStorage.getItem(pairHistoryKey)) || []; } catch (_) {}
    pairHistory = ['EURUSD'].concat(pairHistory.filter(function (symbol) { return symbol !== 'EURUSD'; })).slice(0, 8);
    const pairState = {};
    let pendingPairCancelSymbol = null;
    function pairLabel(symbol) { return symbol.slice(0, 3) + '/' + symbol.slice(3); }
    function renderPairHistory() {
        pairHistoryList.replaceChildren();
        pairHistory.filter(function (symbol) { return pairCatalog.includes(symbol); }).forEach(function (symbol) {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'pair-history-item'; button.textContent = pairLabel(symbol);
            button.addEventListener('click', function () { selectPair(symbol); }); pairHistoryList.appendChild(button);
        });
        if (!pairHistoryList.children.length) { const empty = document.createElement('p'); empty.className = 'pair-history-empty'; empty.textContent = 'Pairs you open will appear here'; pairHistoryList.appendChild(empty); }
    }
    function renderPairResults(query) {
        pairResults.replaceChildren();
        const matches = pairCatalog.filter(function (symbol) { return !query || symbol.includes(query.replace('/', '')); }).slice(0, 12);
        matches.forEach(function (symbol) {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'pair-result'; button.setAttribute('role', 'option');
            button.innerHTML = '<span class="pair-result-name">' + pairLabel(symbol) + '</span><span class="pair-result-action"><span>load new pair</span><b aria-hidden="true">→</b></span>';
            button.addEventListener('click', function () { selectPair(symbol); }); pairResults.appendChild(button);
        });
        pairPopover.hidden = false; pairSearch.setAttribute('aria-expanded', 'true');
        requestAnimationFrame(function () { pairPopover.classList.add('is-open'); });
    }
    function closePairSearch() { pairPopover.classList.remove('is-open'); pairSearch.setAttribute('aria-expanded', 'false'); window.setTimeout(function () { if (!pairPopover.classList.contains('is-open')) pairPopover.hidden = true; }, 180); }
    function selectPair(symbol) {
        if (symbol === pairSymbol) { closePairSearch(); pairSearch.value = ''; return; }
        const previousPairWasLoaded = hasLoadedRange;
        const previousPairSymbol = pairSymbol;
        pairState[pairSymbol] = { candles: allCandles, tfCandles: timeframeCandles, visible: visibleCandleCount, loaded: hasLoadedRange };
        pairSymbol = symbol; pair = pairLabel(symbol); savedRangeKey = symbol === 'EURUSD' ? 'eurusd-chart-range-v1' : 'chart-range-v1-' + symbol;
        const progress = pairProgress[symbol];
        selectedTimeframe = progress && progress.timeframe || '1m';
        timeframeButtons.forEach(function (button) { const active = button.dataset.timeframe === selectedTimeframe; button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active)); });
        document.querySelector('.app-title').textContent = pair + ' Candle Viewer';
        document.getElementById('chart-container').setAttribute('aria-label', pair + ' candlestick chart');
        document.getElementById('submit-pair').textContent = pair;
        const state = pairState[symbol];
        pendingPairCancelSymbol = previousPairWasLoaded && !(state && state.loaded) ? previousPairSymbol : null;
        allCandles = state ? state.candles : []; timeframeCandles = state ? state.tfCandles : []; visibleCandleCount = state ? state.visible : 0; hasLoadedRange = !!(state && state.loaded);
        candlesticks.setData([]); if (allCandles.length && visibleCandleCount) renderVisibleCandles(true); playbackControls.hidden = !allCandles.length; updateOrderAvailability();
        let range = null; try { range = JSON.parse(localStorage.getItem(savedRangeKey)); } catch (_) {}
        if (range && range.start && range.end) { startInput.value = range.start; endInput.value = range.end; }
        startCard.hidden = false; startCardTitle.textContent = state && state.loaded ? 'Change date range' : 'Get started';
        startCard.querySelector('.start-card-copy').textContent = 'Choose a date range to load ' + pair + ' candles.';
        startCard.classList.remove('is-hidden', 'is-loading'); startCard.classList.toggle('is-range-editor', !!(state && state.loaded));
        cancelRangeButton.hidden = !(hasLoadedRange || previousPairWasLoaded);
        document.body.classList.add('start-overlay-active');
        pairHistory = [symbol].concat(pairHistory.filter(function (item) { return item !== symbol; })).slice(0, 8);
        try { localStorage.setItem(pairHistoryKey, JSON.stringify(pairHistory)); } catch (_) {}
        renderPairHistory(); pairSearch.value = ''; closePairSearch();
    }
    pairSearch.addEventListener('focus', function () { renderPairResults(pairSearch.value.trim().toUpperCase()); renderPairHistory(); });
    pairSearch.addEventListener('input', function () { renderPairResults(pairSearch.value.trim().toUpperCase()); });
    document.addEventListener('click', function (event) { if (!event.target.closest('#pair-search-wrap')) closePairSearch(); });
    renderPairHistory();
    const initialCandleCount = 100;
    let playbackSpeedMs = 500;
    let allCandles = [];
    let timeframeCandles = [];
    let sourceBucketTimes = [];
    let visibleChartCandles = [];
    let visibleCandleCount = 0;
    window.getCandles = function () { return allCandles; };
    window.getVisibleCandleCount = function () { return visibleCandleCount; };
    window.getTimeframe = function () { return selectedTimeframe; };
    let playbackTimer = null;
    const accountKey = 'eurusd-paper-account-v1';
    let account;
    try {
        account = JSON.parse(localStorage.getItem(accountKey)) || { balance: 100000, positions: [], markers: [], orders: [] };
        if (!Array.isArray(account.positions)) account.positions = account.position ? [{ ...account.position, side: 'buy', openedAt: Date.now() }] : [];
        if (!Array.isArray(account.markers)) account.markers = [];
        if (!Array.isArray(account.orders)) account.orders = [];
        if (!Number.isFinite(account.balance) || account.balance < 0) throw new Error('Invalid account');
    } catch (error) {
        account = { balance: 100000, positions: [], markers: [], orders: [] };
    }
    let selectedSide = null;
    let selectedOrderType = 'market';
    const MAX_LEVERAGE = 100;
    draftOrderId = (account.orders.find(function (o) { return o.status === 'draft'; }) || {}).id || null;

    function money(value) { return '$' + Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function latestPrice() { return visibleCandleCount ? allCandles[visibleCandleCount - 1].close : 0; }
    function pnl(position, price) { return (position.side === 'buy' ? price - position.entryPrice : position.entryPrice - price) * position.units; }
    function equityAt(account, positions, price) {
        return account.balance + positions.reduce(function (sum, p) { return sum + pnl(p, price); }, 0);
    }
    function marginFor(units, price) { return units * price / MAX_LEVERAGE; }
    function usedMargin(account) {
        const positionsMargin = account.positions.reduce(function (sum, p) { return sum + marginFor(p.units, p.entryPrice); }, 0);
        const pendingMargin = account.orders.filter(function (o) { return o.status === 'pending'; }).reduce(function (sum, o) { return sum + marginFor(o.units, o.entryPrice); }, 0);
        return positionsMargin + pendingMargin;
    }
    function freeMargin(account, price) {
        return Math.max(0, equityAt(account, account.positions, price) - usedMargin(account));
    }
    function orderHasMargin(units, price) {
        return marginFor(units, price) <= freeMargin(account, latestPrice());
    }
    function positionDuration(position) {
        const seconds = Math.max(0, Math.floor((Date.now() - position.openedAt) / 1000));
        return seconds < 60 ? seconds + 's' : seconds < 3600 ? Math.floor(seconds / 60) + 'm' : Math.floor(seconds / 3600) + 'h ' + Math.floor(seconds % 3600 / 60) + 'm';
    }
    function showToast(title, order, price, realizedPnl) {
        const fields = [
            'Time: ' + new Date().toLocaleTimeString(),
            'Units: ' + order.units.toLocaleString(),
            'Price: ' + price.toFixed(6)
        ];
        if (Number.isFinite(realizedPnl)) fields.push('P/L: ' + (realizedPnl >= 0 ? '+' : '-') + money(realizedPnl));
        toastQueue.push({ title: title, details: fields.join(' · ') });
        if (!showToast.timer) displayNextToast();
    }
    function displayNextToast() {
        if (!toastQueue.length) { toast.classList.remove('is-visible'); showToast.timer = null; return; }
        const item = toastQueue.shift();
        toastTitle.textContent = item.title;
        toastDetails.textContent = item.details;
        toast.classList.add('is-visible');
        showToast.timer = setTimeout(function () {
            toast.classList.remove('is-visible');
            showToast.timer = setTimeout(displayNextToast, 300);
        }, 5000);
    }

    function renderAccount() {
        const price = latestPrice();
        const totalPnl = account.positions.reduce(function (sum, p) { return sum + (price ? pnl(p, price) : 0); }, 0);
        const accountValue = account.balance + totalPnl;
        const availableFunds = freeMargin(account, price);
        equityDisplay.textContent = money(accountValue);
        realizedPnlDisplay.textContent = (account.balance - 100000 < 0 ? '-' : '+') + money(account.balance - 100000);
        unrealizedPnlDisplay.textContent = (totalPnl < 0 ? '-' : '+') + money(totalPnl);
        availableFundsDisplay.textContent = money(availableFunds);
        realizedPnlDisplay.classList.toggle('negative', account.balance < 100000);
        realizedPnlDisplay.classList.toggle('positive', account.balance >= 100000);
        unrealizedPnlDisplay.classList.toggle('negative', totalPnl < 0);
        unrealizedPnlDisplay.classList.toggle('positive', totalPnl >= 0);
        positionDisplay.textContent = account.positions.length ? account.positions.length + ' open' : 'None';
        positionsList.replaceChildren();
        const rows = accountView === 'orders' ? account.orders.filter(function (o) { return o.status !== 'closed'; }) : account.positions;
        if (!rows.length) {
            const empty = document.createElement('p'); empty.className = 'empty-positions'; empty.textContent = 'No open positions'; positionsList.appendChild(empty);
        }
        if (accountView === 'orders' && !rows.length) positionsList.firstChild.textContent = 'No outstanding orders';
        rows.forEach(function (p) {
            if (accountView === 'orders') {
                const side = p.side === 'buy' ? 'LONG' : 'SHORT';
                if (p.status === 'pending' || p.status === 'draft') {
                    const row = document.createElement('article'); row.className = 'position-row order-row';
                    row.innerHTML = '<strong class="position-side ' + p.side + '">' + side + ' LIMIT</strong><span>' + p.units.toLocaleString() + ' ' + pair + '</span><span>@ ' + p.entryPrice.toFixed(6) + '</span><button type="button" class="cancel-order">Cancel</button>';
                    row.querySelector('.cancel-order').addEventListener('click', function () { account.orders = account.orders.filter(function (o) { return o.id !== p.id; }); if (draftOrderId === p.id) draftOrderId = null; renderAccount(); });
                    positionsList.appendChild(row); return;
                } else if (p.status === 'market') {
                    const row = document.createElement('article'); row.className = 'position-row order-row';
                    row.innerHTML = '<strong class="position-side ' + p.side + '">' + side + ' MARKET</strong><span>' + p.units.toLocaleString() + ' ' + pair + '</span><span>@ ' + p.entryPrice.toFixed(6) + '</span>';
                    positionsList.appendChild(row); return;
                } else if (p.status === 'filled') {
                    const row = document.createElement('article'); row.className = 'position-row order-row';
                    row.innerHTML = '<strong class="position-side ' + p.side + '">' + side + ' LIMIT FILLED</strong><span>' + p.units.toLocaleString() + ' ' + pair + '</span><span>@ ' + p.entryPrice.toFixed(6) + '</span>';
                    positionsList.appendChild(row);
                    if (!p.takeProfit && !p.stopLoss) return;
                } else {
                    if (p.takeProfit) { const tpRow = document.createElement('article'); tpRow.className = 'position-row order-row'; tpRow.innerHTML = '<strong class="order-tp">TAKE PROFIT</strong><span>' + side + ' ' + p.units.toLocaleString() + ' ' + pair + '</span><span>@ ' + p.takeProfit.toFixed(6) + '</span><strong class="order-tp">+' + money(Math.abs(p.takeProfit - p.entryPrice) * p.units) + '</strong>'; positionsList.appendChild(tpRow); }
                    if (p.stopLoss) { const slRow = document.createElement('article'); slRow.className = 'position-row order-row'; slRow.innerHTML = '<strong class="order-sl">STOP LOSS</strong><span>' + side + ' ' + p.units.toLocaleString() + ' ' + pair + '</span><span>@ ' + p.stopLoss.toFixed(6) + '</span><strong class="order-sl">-' + money(Math.abs(p.stopLoss - p.entryPrice) * p.units) + '</strong>'; positionsList.appendChild(slRow); }
                    return;
                }
                return;
            }
            const row = document.createElement('article'); row.className = 'position-row';
            const value = pnl(p, price);
            row.innerHTML = '<strong class="position-side ' + p.side + '">' + (p.side === 'buy' ? 'LONG' : 'SHORT') + '</strong><span>' + p.units.toLocaleString() + ' ' + pair + '</span><span>Trade ' + money(p.entryPrice * p.units) + '</span><span>' + new Date(p.openedAt).toLocaleTimeString() + '</span><strong class="pnl ' + (value >= 0 ? 'positive' : 'negative') + '">' + (value >= 0 ? '+' : '-') + money(value) + '</strong><span>' + positionDuration(p) + '</span>';
            positionsList.appendChild(row);
        });
        renderLimitOverlays();
        renderPositionOverlays();
        localStorage.setItem(accountKey, JSON.stringify(account));
        updateMetrics();
    }

    function updateMetrics() {
        const price = latestPrice(), units = Number(unitsInput.value) || 0, value = price * units;
        const equity = account.balance + account.positions.reduce(function (sum, p) { return sum + (price ? pnl(p, price) : 0); }, 0);
        const availableFunds = freeMargin(account, price);
        const orderPrice = selectedOrderType === 'limit' ? (Number(limitPriceInput.value) || price) : price;
        const orderValue = orderPrice * units;
        metricValue.textContent = money(value);
        metricPercent.textContent = (equity ? value / equity * 100 : 0).toFixed(2) + '%';
        metricLeftover.textContent = money(Math.max(0, equity - value));
        const requiredMargin = marginFor(units, orderPrice);
        liquidationWarning.hidden = !(selectedSide && units > 0 && requiredMargin > availableFunds);
        liquidationWarning.textContent = liquidationWarning.hidden ? '' : 'Required margin (' + money(requiredMargin) + ') exceeds free margin (' + money(availableFunds) + ').';
        submitLabel.textContent = selectedSide === 'sell' ? 'Sell / short' : 'Buy / long';
        submitUnits.textContent = units.toLocaleString();
        submitOrder.classList.toggle('is-sell', selectedSide === 'sell');
    }

    function updateOrderAvailability() {
        submitOrder.disabled = !selectedSide || allCandles.length === 0 || visibleCandleCount === 0;
        if (visibleCandleCount && (!limitPriceInput.value || Number(limitPriceInput.value) <= 0)) limitPriceInput.value = latestPrice().toFixed(6);
        updateMetrics();
    }
    unitsInput.addEventListener('input', updateMetrics);
    limitPriceInput.addEventListener('input', updateMetrics);
    renderAccount();
    sideButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            selectedSide = button.dataset.side;
            sideButtons.forEach(function (item) { item.setAttribute('aria-pressed', String(item === button)); });
            updateOrderAvailability();
            orderStatus.textContent = selectedSide === 'buy' ? 'Buy to open a long position.' : 'Sell to open a short position.';
        });
    });
    typeButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            selectedOrderType = button.dataset.type;
            typeButtons.forEach(function (item) { item.setAttribute('aria-pressed', String(item === button)); });
            limitPriceField.hidden = selectedOrderType !== 'limit';
            if (selectedOrderType === 'limit' && latestPrice()) limitPriceInput.value = latestPrice().toFixed(6);
            updateOrderAvailability();
        });
    });
    timeframeButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            timeframeButtons.forEach(function (item) { item.classList.toggle('is-active', item === button); item.setAttribute('aria-pressed', String(item === button)); });
            if (button.dataset.timeframe === selectedTimeframe) return;
            if (!hasLoadedRange) { selectedTimeframe = button.dataset.timeframe; return; }
            const range = { start: startInput.value, end: endInput.value };
            const visibleRange = chart.timeScale().getVisibleRange();
            loadTimeframe(button.dataset.timeframe, range, visibleRange);
        });
    });
    accountTabs.forEach(function (button) { button.addEventListener('click', function () { accountView = button.dataset.view; accountTabs.forEach(function (tab) { tab.classList.toggle('is-active', tab === button); }); renderAccount(); }); });

    function renderLimitOverlays() {
        const pending = (candlesticks && visibleCandleCount)
            ? account.orders.filter(function (o) { return o.status === 'pending' || o.status === 'draft'; })
            : [];
        const sig = pending.map(function (o) { return [o.id, o.status, o.side, o.entryPrice, o.takeProfit, o.stopLoss, o.units].join(':'); }).join('|');
        if (sig === overlaySig) return;
        overlaySig = sig;
        limitLines.forEach(function (line) { try { candlesticks.removePriceLine(line); } catch (_) {} }); limitLines = [];
        overlayItems = [];
        chartStage.querySelectorAll('.limit-level, .limit-action-wrap, .risk-handle, .limit-risk-handle, .risk-clear-x, .risk-zone').forEach(function (el) { el.remove(); });
        pending.forEach(function (o) {
            const draft = o.status === 'draft';
            const color = o.side === 'buy' ? (draft ? '#2563eb' : 'rgba(37,99,235,.48)') : (draft ? '#dc2626' : 'rgba(220,38,38,.48)');
            const line = candlesticks.createPriceLine({ price: o.entryPrice, color: color, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dotted, axisLabelVisible: true, title: o.side === 'buy' ? 'BUY LIMIT' : 'SELL LIMIT' }); limitLines.push(line);
            const riskLines = {};
            [['TP', o.takeProfit, draft ? '#16a34a' : 'rgba(22,163,74,.48)'], ['SL', o.stopLoss, draft ? '#f97316' : 'rgba(249,115,22,.48)']].forEach(function (item) {
                if (!item[1]) return;
                riskLines[item[0]] = candlesticks.createPriceLine({ price: item[1], color: item[2], lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, axisLabelVisible: true, title: item[0] }); limitLines.push(riskLines[item[0]]);
            });
            Object.defineProperty(o, '_riskLines', { value: riskLines, configurable: true, writable: true });
            const bar = document.createElement('div'); bar.className = 'limit-level ' + o.side;
            bar.innerHTML = '<span class="limit-price">' + o.entryPrice.toFixed(6) + '</span>';
            const action = document.createElement('div'); action.className = 'limit-action-wrap';
            if (draft) {
                const units = document.createElement('input'); units.className = 'limit-units'; units.type = 'number'; units.min = '1'; units.step = '1'; units.value = String(o.units); units.setAttribute('aria-label', 'Limit order units');
                units.addEventListener('input', function () { const value = Number(units.value); if (Number.isSafeInteger(value) && value > 0) { o.units = value; updateLimitLabels(o); } });
                const unitsLabel = document.createElement('label'); unitsLabel.className = 'limit-units-label'; unitsLabel.append('Units ', units);
                const confirm = document.createElement('button'); confirm.type = 'button'; confirm.className = 'limit-action ' + o.side; confirm.textContent = o.side === 'buy' ? 'Confirm buy' : 'Confirm sell';
                confirm.addEventListener('click', function () { confirmLimit(o); });
                action.append(unitsLabel, confirm);
                bar.classList.add('is-draggable'); makeEntryDraggable(bar, o, line);
            } else {
                const confirmed = document.createElement('span'); confirmed.className = 'limit-confirmed'; confirmed.textContent = o.side === 'buy' ? 'BUY LIMIT' : 'SELL LIMIT'; action.appendChild(confirmed);
            }
            const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'limit-cancel-x'; cancel.setAttribute('aria-label', 'Cancel limit order'); cancel.title = 'Cancel order'; cancel.textContent = '×';
            cancel.addEventListener('click', function () { account.orders = account.orders.filter(function (item) { return item.id !== o.id; }); if (draftOrderId === o.id) draftOrderId = null; renderAccount(); });
            action.prepend(cancel);
            chartStage.appendChild(action);
            chartStage.appendChild(bar);
            overlayItems.push({ order: o, kind: 'entry', els: [bar, action] });
            const riskHandles = [];
            [['TP', 'takeProfit'], ['SL', 'stopLoss']].forEach(function (item) {
                const zone = document.createElement('div'); zone.className = 'risk-zone ' + item[0].toLowerCase();
                const handle = document.createElement('button'); handle.type = 'button'; handle.className = 'limit-risk-handle ' + item[0].toLowerCase(); handle.textContent = item[0]; handle.title = 'Drag to set ' + (item[0] === 'TP' ? 'take profit' : 'stop loss');
                const pnlLabel = document.createElement('span'); pnlLabel.className = 'risk-pnl ' + item[0].toLowerCase(); handle.appendChild(pnlLabel);
                const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'risk-clear-x limit-risk-clear'; clear.textContent = '×'; clear.title = 'Remove ' + (item[0] === 'TP' ? 'take profit' : 'stop loss'); clear.setAttribute('aria-label', clear.title);
                clear.addEventListener('click', function (event) {
                    event.preventDefault(); event.stopPropagation();
                    const existing = riskLines[item[0]];
                    if (existing) { try { candlesticks.removePriceLine(existing); } catch (_) {} limitLines = limitLines.filter(function (line) { return line !== existing; }); delete riskLines[item[0]]; }
                    o[item[1]] = null;
                    renderAccount();
                });
                if (draft) chartStage.appendChild(zone);
                chartStage.append(handle, clear);
                let clearHoverTimer = null;
                function showClear() { clearTimeout(clearHoverTimer); handle.classList.add('clear-hover'); }
                function hideClearSoon() { clearTimeout(clearHoverTimer); clearHoverTimer = setTimeout(function () { handle.classList.remove('clear-hover'); }, 180); }
                handle.addEventListener('pointerenter', showClear); handle.addEventListener('pointerleave', hideClearSoon);
                clear.addEventListener('pointerenter', showClear); clear.addEventListener('pointerleave', hideClearSoon);
                makeLimitRiskDraggable(handle, o, item[0], item[1], riskLines, zone, pnlLabel);
                riskHandles.push(handle);
                overlayItems.push({ order: o, kind: 'limitRisk', riskType: item[0], field: item[1], action: action, els: [handle], clear: clear, zone: draft ? zone : null, pnlLabel: pnlLabel });
            });
            function keepRiskHover(event) {
                const next = event.relatedTarget;
                if (next === bar || next === action || bar.contains(next) || action.contains(next) || riskHandles.some(function (el) { return el === next || el.contains(next); })) return;
                bar.classList.remove('show-risk');
            }
            action.addEventListener('pointerenter', function () { bar.classList.add('show-risk'); });
            action.addEventListener('pointerleave', keepRiskHover);
            bar.addEventListener('pointerenter', function () { bar.classList.add('show-risk'); });
            bar.addEventListener('pointerleave', keepRiskHover);
            riskHandles.forEach(function (handle) {
                handle.addEventListener('pointerenter', function () { bar.classList.add('show-risk'); });
                handle.addEventListener('pointerleave', keepRiskHover);
            });
        });
        syncOverlays();
    }
    function renderPositionOverlays() {
        const active = candlesticks && visibleCandleCount ? account.positions : [];
        const sig = active.map(function (p) { return [p.id, p.side, p.entryPrice, p.units, p.takeProfit || '', p.stopLoss || ''].join(':'); }).join('|');
        if (sig === positionOverlaySig) return;
        positionOverlaySig = sig;
        positionLines.forEach(function (line) { try { candlesticks.removePriceLine(line); } catch (_) {} });
        positionLines = []; positionOverlayItems = [];
        chartStage.querySelectorAll('.position-level, .position-risk-handle').forEach(function (el) { el.remove(); });
        active.forEach(function (position) {
            const line = candlesticks.createPriceLine({ price: position.entryPrice, color: '#2563eb', lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: true, title: position.side === 'buy' ? 'LONG' : 'SHORT' });
            positionLines.push(line);
            Object.defineProperty(position, '_riskLines', { value: {}, configurable: true, writable: true });
            [['takeProfit', '#16a34a', 'TP'], ['stopLoss', '#f97316', 'SL']].forEach(function (risk) {
                if (!position[risk[0]]) return;
                const riskLine = candlesticks.createPriceLine({ price: position[risk[0]], color: risk[1], lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, axisLabelVisible: true, title: risk[2] });
                position._riskLines[risk[0]] = riskLine; positionLines.push(riskLine);
            });
            const level = document.createElement('div'); level.className = 'position-level';
            const info = document.createElement('div'); info.className = 'position-info';
            let riskHoverTimer = null;
            const close = document.createElement('button'); close.type = 'button'; close.className = 'position-x'; close.setAttribute('aria-label', 'Close position'); close.title = 'Close position'; close.textContent = '×';
            close.addEventListener('click', function () { closePosition(position, latestPrice()); });
            const side = document.createElement('strong'); side.className = 'position-direction ' + position.side; side.textContent = position.side === 'buy' ? 'LONG' : 'SHORT';
            const units = document.createElement('span'); units.className = 'position-units';
            const profit = document.createElement('strong'); profit.className = 'position-live-pnl';
            info.append(close, side, units, profit); level.appendChild(info); chartStage.appendChild(level);
            const controls = [];
            [['TP', 'takeProfit'], ['SL', 'stopLoss']].forEach(function (entry) {
                const handle = document.createElement('button'); handle.type = 'button'; handle.className = 'position-risk-handle ' + entry[0].toLowerCase(); handle.textContent = entry[0]; handle.title = 'Drag to set ' + (entry[0] === 'TP' ? 'take profit' : 'stop loss');
                handle.addEventListener('pointerdown', function (event) { dragPositionRisk(event, position, entry[1], handle, line); });
                const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'risk-clear-x position-risk-clear'; clear.textContent = '×'; clear.title = 'Remove ' + (entry[0] === 'TP' ? 'take profit' : 'stop loss'); clear.setAttribute('aria-label', clear.title);
                clear.addEventListener('click', function (event) {
                    event.preventDefault(); event.stopPropagation();
                    const existing = position._riskLines && position._riskLines[entry[1]];
                    if (existing) { try { candlesticks.removePriceLine(existing); } catch (_) {} positionLines = positionLines.filter(function (item) { return item !== existing; }); delete position._riskLines[entry[1]]; }
                    position[entry[1]] = null;
                    const linkedOrder = account.orders.find(function (order) { return order.id === position.orderId; });
                    if (linkedOrder) linkedOrder[entry[1]] = null;
                    renderAccount();
                });
                let clearHoverTimer = null;
                function showClear() { clearTimeout(clearHoverTimer); handle.classList.add('clear-hover'); }
                function hideClearSoon() { clearTimeout(clearHoverTimer); clearHoverTimer = setTimeout(function () { handle.classList.remove('clear-hover'); }, 180); }
                handle.addEventListener('pointerenter', showClear); handle.addEventListener('pointerleave', hideClearSoon);
                clear.addEventListener('pointerenter', showClear); clear.addEventListener('pointerleave', hideClearSoon);
                level.append(handle, clear); controls.push(handle);
            });
            function revealRiskHandles() { clearTimeout(riskHoverTimer); level.classList.add('show-risk'); }
            function delayRiskHandleHide() {
                clearTimeout(riskHoverTimer);
                riskHoverTimer = setTimeout(function () { level.classList.remove('show-risk'); }, 500);
            }
            info.addEventListener('pointerenter', revealRiskHandles);
            info.addEventListener('pointerleave', delayRiskHandleHide);
            controls.forEach(function (handle) {
                handle.addEventListener('pointerenter', revealRiskHandles);
                handle.addEventListener('pointerleave', delayRiskHandleHide);
            });
            positionOverlayItems.push({ position: position, line: line, level: level, info: info, units: units, profit: profit, controls: controls });
        });
        syncOverlays();
    }
    function dragPositionRisk(event, position, field, handle, line) {
        event.preventDefault(); event.stopPropagation(); handle.classList.add('is-dragging'); handle.setPointerCapture(event.pointerId);
        const rect = container.getBoundingClientRect();
        function move(e) {
            const raw = candlesticks.coordinateToPrice(e.clientY - rect.top);
            if (raw === null) return;
            const distance = Math.abs(raw - position.entryPrice);
            if (distance < 0.000002) position[field] = null;
            else {
                const isTp = field === 'takeProfit';
                const aboveEntry = position.side === 'buy' ? isTp : !isTp;
                const constrained = aboveEntry ? Math.max(raw, position.entryPrice + 0.000002) : Math.min(raw, position.entryPrice - 0.000002);
                position[field] = Number(constrained.toFixed(6));
            }
            // Keep the chart scale stable during the gesture; changing a price line
            // on every pointer event can rescale the chart and make the handle lag.
            syncOverlays();
        }
        function finish(e) {
            if (e.pointerId !== event.pointerId) return;
            handle.classList.remove('is-dragging');
            handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', finish); handle.removeEventListener('pointercancel', finish);
            const existing = position._riskLines || (position._riskLines = {});
            const price = position[field];
            if (price) {
                if (existing[field]) existing[field].applyOptions({ price: price });
                else {
                    existing[field] = candlesticks.createPriceLine({ price: price, color: field === 'takeProfit' ? '#16a34a' : '#f97316', lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, axisLabelVisible: true, title: field === 'takeProfit' ? 'TP' : 'SL' });
                    positionLines.push(existing[field]);
                }
            } else if (existing[field]) {
                try { candlesticks.removePriceLine(existing[field]); } catch (_) {}
                positionLines = positionLines.filter(function (item) { return item !== existing[field]; });
                delete existing[field];
            }
            renderAccount();
        }
        handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', finish); handle.addEventListener('pointercancel', finish);
    }
    function syncOverlays() {
        if (!candlesticks) return;
        const h = container.clientHeight;
        overlayItems.forEach(function (it) {
            if (it.kind === 'limitRisk') {
                const entryY = candlesticks.priceToCoordinate(it.order.entryPrice);
                const show = entryY !== null && entryY >= 0 && entryY <= h;
                const handle = it.els[0];
                const riskY = it.order[it.field] ? candlesticks.priceToCoordinate(it.order[it.field]) : null;
                handle.classList.toggle('has-risk', Boolean(it.order[it.field]));
                const riskOffset = it.order.side === 'buy'
                    ? (it.riskType === 'TP' ? -27 : 27)
                    : (it.riskType === 'TP' ? 27 : -27);
                handle.style.top = (riskY !== null ? riskY : entryY + riskOffset) + 'px';
                handle.style.left = (it.action.offsetLeft + it.action.offsetWidth / 2 - handle.offsetWidth / 2) + 'px';
                handle.style.display = show || handle.classList.contains('is-dragging') ? '' : 'none';
                it.clear.style.top = handle.style.top;
                it.clear.style.left = (parseFloat(handle.style.left) + handle.offsetWidth + 4) + 'px';
                it.clear.style.display = it.order[it.field] ? '' : 'none';
                it.pnlLabel.textContent = it.order[it.field] ? signedMoney(projectedPnl(it.order, it.order[it.field])) : '';
                if (it.zone && it.order[it.field] && riskY !== null) {
                    it.zone.style.display = '';
                    it.zone.style.top = Math.min(entryY, riskY) + 'px';
                    it.zone.style.height = Math.max(1, Math.abs(entryY - riskY)) + 'px';
                } else if (it.zone) it.zone.style.display = 'none';
                return;
            }
            const price = it.kind === 'entry' ? it.order.entryPrice : it.kind === 'TP' ? it.order.takeProfit : it.order.stopLoss;
            const y = price ? candlesticks.priceToCoordinate(price) : null;
            const show = y !== null && y >= 0 && y <= h;
            it.els.forEach(function (el) {
                el.style.display = show ? '' : 'none';
                if (show) el.style.top = y + 'px';
            });
            if (it.kind === 'entry' && show) { const label = it.els[0].querySelector('.limit-price'); if (label) label.textContent = it.order.entryPrice.toFixed(6); }
            if ((it.kind === 'TP' || it.kind === 'SL') && show) {
                it.pnlLabel.textContent = signedMoney(projectedPnl(it.order, price));
                if (it.zone) { const entryY = candlesticks.priceToCoordinate(it.order.entryPrice); if (entryY !== null) { it.zone.style.top = Math.min(entryY, y) + 'px'; it.zone.style.height = Math.max(1, Math.abs(entryY - y)) + 'px'; } }
            }
        });
        const priceNow = latestPrice();
        positionOverlayItems.forEach(function (it) {
            const p = it.position, y = candlesticks.priceToCoordinate(p.entryPrice);
            const show = y !== null && y >= 0 && y <= h;
            it.level.style.display = show ? '' : 'none';
            if (!show) return;
            it.level.style.top = y + 'px';
            it.units.textContent = p.units.toLocaleString() + ' units';
            const value = priceNow ? pnl(p, priceNow) : 0;
            it.profit.textContent = signedMoney(value);
            it.profit.classList.toggle('positive', value >= 0); it.profit.classList.toggle('negative', value < 0);
            it.controls.forEach(function (handle) {
                const field = handle.classList.contains('tp') ? 'takeProfit' : 'stopLoss';
                const riskPrice = p[field];
                handle.classList.toggle('has-risk', Boolean(riskPrice));
                if (riskPrice) {
                    const riskY = candlesticks.priceToCoordinate(riskPrice);
                    if (riskY !== null) {
                        handle.style.top = (riskY - y) + 'px';
                        const clear = handle.nextElementSibling;
                        clear.style.top = (riskY - y) + 'px';
                        clear.style.right = (76 + handle.offsetWidth + 4) + 'px';
                        clear.style.display = '';
                    } else clear.style.display = 'none';
                } else { handle.style.removeProperty('top'); handle.nextElementSibling.style.display = 'none'; }
                handle.textContent = handle.classList.contains('tp') ? 'TP' : 'SL';
            });
        });
    }
    function signedMoney(value) { return (value >= 0 ? '+' : '-') + money(value); }
    function projectedPnl(order, exitPrice) { return (order.side === 'buy' ? exitPrice - order.entryPrice : order.entryPrice - exitPrice) * order.units; }
    function updateLimitLabels(order) { overlayItems.forEach(function (it) { if (it.order === order && it.pnlLabel) it.pnlLabel.textContent = signedMoney(projectedPnl(order, it.kind === 'TP' ? order.takeProfit : order.stopLoss)); }); }
    function positionLimitAdd(y, price) {
        if (typeof y !== 'number' || !Number.isFinite(y)) {
            if (!limitAdd.parentElement.matches(':hover')) scheduleLimitHide();
            return;
        }
        clearTimeout(limitHoverTimer);
        crosshairLimitPrice = price;
        const priceText = price.toFixed(6);
        limitMenu.querySelector('[data-limit-side="buy"]').textContent = 'Buy ' + pair + ' at ' + priceText + ' limit';
        limitMenu.querySelector('[data-limit-side="sell"]').textContent = 'Sell ' + pair + ' at ' + priceText + ' limit';
        limitAdd.parentElement.style.top = y + 'px';
        limitAdd.parentElement.classList.add('is-crosshair-active');
    }
    function scheduleLimitHide() {
        clearTimeout(limitHoverTimer);
        limitHoverTimer = setTimeout(function () {
            if (limitAdd.parentElement.matches(':hover')) return;
            limitAdd.parentElement.classList.remove('is-crosshair-active');
            limitMenu.hidden = true;
        }, 300);
    }
    limitAdd.parentElement.addEventListener('pointerenter', function () { clearTimeout(limitHoverTimer); });
    limitAdd.parentElement.addEventListener('pointerleave', scheduleLimitHide);
    function makeRiskDraggable(handle, order, type, line, zone, pnlLabel) {
        handle.addEventListener('pointerdown', function (event) {
            handle.classList.add('is-dragging');
            handle.setPointerCapture(event.pointerId);
            function move(e) {
                const rect = container.getBoundingClientRect();
                const rawPrice = candlesticks.coordinateToPrice(e.clientY - rect.top);
                if (rawPrice === null) return;
                const epsilon = 0.000001;
                const price = order.side === 'buy'
                    ? (type === 'TP' ? Math.max(rawPrice, order.entryPrice + epsilon) : Math.min(rawPrice, order.entryPrice - epsilon))
                    : (type === 'TP' ? Math.min(rawPrice, order.entryPrice - epsilon) : Math.max(rawPrice, order.entryPrice + epsilon));
                const normalized = Number(price.toFixed(6));
                if (type === 'TP') order.takeProfit = normalized; else order.stopLoss = normalized;
                const y = candlesticks.priceToCoordinate(normalized);
                if (y === null) return;
                handle.style.top = y + 'px';
                if (line) line.applyOptions({ price: normalized });
                if (zone) { const entryY = candlesticks.priceToCoordinate(order.entryPrice); if (entryY !== null) { zone.style.top = Math.min(entryY, y) + 'px'; zone.style.height = Math.max(1, Math.abs(entryY - y)) + 'px'; } }
                pnlLabel.textContent = signedMoney(projectedPnl(order, normalized));
            }
            function finish(e) {
                if (e.pointerId !== event.pointerId) return;
                handle.classList.remove('is-dragging');
                handle.removeEventListener('pointermove', move);
                handle.removeEventListener('pointerup', finish);
                handle.removeEventListener('pointercancel', finish);
                renderAccount();
            }
            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', finish);
            handle.addEventListener('pointercancel', finish);
            event.preventDefault();
        });
    }
    function makeLimitRiskDraggable(handle, order, type, field, riskLines, zone, pnlLabel) {
        handle.addEventListener('pointerdown', function (event) {
            event.preventDefault(); event.stopPropagation(); handle.classList.add('is-dragging'); handle.setPointerCapture(event.pointerId);
            const rect = container.getBoundingClientRect();
            function move(e) {
                const rawPrice = candlesticks.coordinateToPrice(e.clientY - rect.top);
                if (rawPrice === null) return;
                const distance = Math.abs(rawPrice - order.entryPrice);
                if (distance < 0.000002) order[field] = null;
                else {
                    const isTp = type === 'TP';
                    const aboveEntry = order.side === 'buy' ? isTp : !isTp;
                    const constrained = aboveEntry ? Math.max(rawPrice, order.entryPrice + 0.000002) : Math.min(rawPrice, order.entryPrice - 0.000002);
                    order[field] = Number(constrained.toFixed(6));
                }
                const previousLine = riskLines[type];
                if (previousLine) {
                    try { candlesticks.removePriceLine(previousLine); } catch (_) {}
                    limitLines = limitLines.filter(function (line) { return line !== previousLine; });
                    delete riskLines[type];
                }
                if (order[field]) {
                    riskLines[type] = candlesticks.createPriceLine({ price: order[field], color: type === 'TP' ? '#16a34a' : '#f97316', lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, axisLabelVisible: true, title: type });
                    limitLines.push(riskLines[type]);
                }
                pnlLabel.textContent = order[field] ? signedMoney(projectedPnl(order, order[field])) : '';
                if (zone) {
                    if (!order[field]) zone.style.display = 'none';
                    else {
                        const entryY = candlesticks.priceToCoordinate(order.entryPrice), riskY = candlesticks.priceToCoordinate(order[field]);
                        zone.style.display = '';
                        zone.style.top = Math.min(entryY, riskY) + 'px';
                        zone.style.height = Math.max(1, Math.abs(entryY - riskY)) + 'px';
                    }
                }
                syncOverlays();
            }
            function finish(e) {
                if (e.pointerId !== event.pointerId) return;
                handle.classList.remove('is-dragging');
                handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', finish); handle.removeEventListener('pointercancel', finish);
                renderAccount();
            }
            handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', finish); handle.addEventListener('pointercancel', finish);
        });
    }
    function makeEntryDraggable(handle, order, line) {
        handle.addEventListener('pointerdown', function (event) {
            if (event.target.closest('.limit-price')) event.preventDefault();
            handle.setPointerCapture(event.pointerId);
            function move(e) {
                const rect = container.getBoundingClientRect();
                const rawPrice = candlesticks.coordinateToPrice(e.clientY - rect.top);
                if (rawPrice === null) return;
                const normalized = Number(rawPrice.toFixed(6));
                const delta = normalized - order.entryPrice;
                order.entryPrice = normalized;
                line.applyOptions({ price: normalized });
                if (order.takeProfit) order.takeProfit = Number((order.takeProfit + delta).toFixed(6));
                if (order.stopLoss) order.stopLoss = Number((order.stopLoss + delta).toFixed(6));
                if (order._riskLines && order._riskLines.TP) order._riskLines.TP.applyOptions({ price: order.takeProfit });
                if (order._riskLines && order._riskLines.SL) order._riskLines.SL.applyOptions({ price: order.stopLoss });
                const y = candlesticks.priceToCoordinate(normalized);
                if (y !== null) handle.style.top = y + 'px';
                updateLimitLabels(order);
                syncOverlays();
            }
            function finish(e) {
                if (e.pointerId !== event.pointerId) return;
                handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', finish); handle.removeEventListener('pointercancel', finish);
                renderAccount();
            }
            handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', finish); handle.addEventListener('pointercancel', finish); event.preventDefault();
        });
    }
    function confirmLimit(order) {
        if (order.status !== 'draft') return;
        const input = chartStage.querySelector('.limit-units');
        const units = input ? Number(input.value) : Number(order.units);
        if (!Number.isSafeInteger(units) || units < 1) { orderStatus.textContent = 'Enter a whole number of units greater than zero.'; return; }
        if (!orderHasMargin(units, order.entryPrice)) { orderStatus.textContent = 'Order rejected: required margin exceeds free margin.'; return; }
        order.units = units;
        order.status = 'pending'; order.confirmedAt = Date.now(); draftOrderId = null;
        orderStatus.textContent = (order.side === 'buy' ? 'Buy' : 'Sell') + ' limit confirmed at ' + order.entryPrice.toFixed(6) + '.';
        // The currently revealed candle is already part of the backtest. Check
        // it at confirmation so an order whose level has already been crossed
        // does not wait forever for a later candle to trigger it.
        const candle = allCandles[visibleCandleCount - 1];
        if (limitTouched(order, candle)) fillLimit(order);
        showToast('Order placed', order, order.entryPrice);
        renderAccount();
    }
    function createDraftLimit(side, price, units, takeProfit, stopLoss) {
        if (!visibleCandleCount) { orderStatus.textContent = 'Load candles before creating a limit order.'; return; }
        if (draftOrderId) { orderStatus.textContent = 'Confirm or cancel the current limit order first.'; return; }
        const entry = Number(Number(price).toFixed(6));
        if (!Number.isFinite(entry) || entry <= 0) { orderStatus.textContent = 'Enter a valid limit price.'; return; }
        const order = { id: Date.now() + Math.random(), side: side, units: units, entryPrice: entry, takeProfit: takeProfit || null, stopLoss: stopLoss || null, status: 'draft', createdAt: Date.now() };
        draftOrderId = order.id;
        account.orders.push(order);
        accountView = 'orders';
        accountTabs.forEach(function (tab) { tab.classList.toggle('is-active', tab.dataset.view === 'orders'); });
        renderAccount();
        orderStatus.textContent = (side === 'buy' ? 'Buy' : 'Sell') + ' limit preview. Drag the entry and optionally add TP / SL, then confirm.';
    }
    function openPosition(order, fillPrice, candle) {
        const now = Date.now();
        const position = {
            id: 'position-' + order.id,
            side: order.side,
            units: order.units,
            entryPrice: fillPrice,
            openedAt: now,
            filledCandleIndex: visibleCandleCount,
            takeProfit: order.takeProfit || null,
            stopLoss: order.stopLoss || null,
            orderId: order.id
        };
        account.positions.push(position);
        order.status = 'filled'; order.filledAt = now; order.filledCandleIndex = visibleCandleCount;
        account.markers.push({ time: candle.time, side: order.side, units: order.units, price: fillPrice });
        showToast('Order filled', order, fillPrice);
        renderAccount(); renderMarkers();
        return position;
    }
    function closePosition(position, price, message) {
        const index = account.positions.indexOf(position);
        if (index < 0) return;
        const candle = allCandles[Math.max(0, visibleCandleCount - 1)];
        const realizedPnl = pnl(position, price);
        account.balance += realizedPnl;
        account.positions.splice(index, 1);
        account.markers.push({ time: candle.time, side: position.side === 'buy' ? 'sell' : 'buy', units: position.units, price: price, kind: 'close' });
        const linkedOrder = account.orders.find(function (o) { return o.id === position.orderId; });
        if (linkedOrder) { linkedOrder.status = 'closed'; linkedOrder.closedAt = Date.now(); }
        orderStatus.textContent = message || ((position.side === 'buy' ? 'Long' : 'Short') + ' closed at ' + price.toFixed(6) + '.');
        showToast('Position closed', position, price, realizedPnl);
        renderAccount(); renderMarkers();
    }
    function liquidatePositions(price, candle) {
        const positions = account.positions.slice();
        if (!positions.length) return;
        let totalRealized = 0;
        positions.forEach(function (position) {
            const realizedPnl = pnl(position, price);
            totalRealized += realizedPnl;
            account.balance += realizedPnl;
            account.markers.push({ time: candle.time, side: position.side === 'buy' ? 'sell' : 'buy', units: position.units, price: price, kind: 'close' });
            const linkedOrder = account.orders.find(function (o) { return o.id === position.orderId; });
            if (linkedOrder) { linkedOrder.status = 'closed'; linkedOrder.closedAt = Date.now(); }
        });
        account.positions = [];
        orderStatus.textContent = 'Liquidated all positions at ' + price.toFixed(6) + ' after unrealized losses reached available funds.';
        showToast('Positions liquidated', { units: positions.reduce(function (sum, p) { return sum + p.units; }, 0) }, price, totalRealized);
    }
    function checkLiquidation(account, positions, price, candle) {
        if (!positions.length || equityAt(account, positions, price) > 0) return false;
        liquidatePositions(price, candle);
        return true;
    }
    function fillLimit(order) {
        if (order.status !== 'pending') return;
        const candle = allCandles[Math.max(0, visibleCandleCount - 1)];
        openPosition(order, order.entryPrice, candle);
    }
    function limitTouched(order, candle) {
        return order.side === 'buy' ? candle.low <= order.entryPrice : candle.high >= order.entryPrice;
    }
    limitAdd.addEventListener('click', function () { limitMenu.hidden = !limitMenu.hidden; });
    limitMenu.querySelectorAll('[data-limit-side]').forEach(function (button) {
        button.addEventListener('click', function () {
            const side = button.dataset.limitSide; limitMenu.hidden = true;
            createDraftLimit(side, crosshairLimitPrice || latestPrice(), Math.max(1, Number(unitsInput.value) || 1), null, null);
        });
    });

    orderForm.addEventListener('submit', function (event) {
        event.preventDefault();
        const units = Number(unitsInput.value);
        if (!selectedSide || !Number.isSafeInteger(units) || units < 1 || visibleCandleCount === 0) return;
        const price = allCandles[visibleCandleCount - 1].close;
        const candle = allCandles[visibleCandleCount - 1];
        const tp = Number(document.getElementById('take-profit').value) || null;
        const sl = Number(document.getElementById('stop-loss').value) || null;
        if (selectedOrderType === 'market' && ((tp && (selectedSide === 'buy' ? tp <= price : tp >= price)) || (sl && (selectedSide === 'buy' ? sl >= price : sl <= price)))) { orderStatus.textContent = 'Take profit and stop loss must be on the correct side of the entry price.'; return; }
        if (selectedOrderType === 'limit') {
            const entry = Number(limitPriceInput.value);
            if (!Number.isFinite(entry) || entry <= 0) { orderStatus.textContent = 'Enter a valid limit price.'; return; }
            if ((tp && (selectedSide === 'buy' ? tp <= entry : tp >= entry)) || (sl && (selectedSide === 'buy' ? sl >= entry : sl <= entry))) { orderStatus.textContent = 'Take profit and stop loss must be on the correct side of the limit price.'; return; }
            if (!orderHasMargin(units, entry)) { orderStatus.textContent = 'Order rejected: required margin exceeds free margin.'; return; }
            createDraftLimit(selectedSide, entry, units, tp, sl);
            return;
        }
        if (!orderHasMargin(units, price)) { orderStatus.textContent = 'Order rejected: required margin exceeds free margin.'; return; }
        const order = { id: Date.now() + Math.random(), side: selectedSide, units: units, entryPrice: price, takeProfit: tp, stopLoss: sl, status: 'market', createdAt: Date.now() };
        account.orders.push(order);
        showToast('Order placed', order, price);
        openPosition(order, price, candle);
        orderStatus.textContent = (selectedSide === 'buy' ? 'Long' : 'Short') + ' opened: ' + units + ' ' + pair + ' at ' + price.toFixed(6) + '.';
    });

    const chart = LightweightCharts.createChart(container, {
        width: container.clientWidth,
        height: container.clientHeight,
        layout: { background: { color: '#ffffff' }, textColor: '#172033' },
        crosshair: {
            mode: LightweightCharts.CrosshairMode.Normal,
            vertLine: {
                color: '#64748b',
                width: 1,
                style: LightweightCharts.LineStyle.Dotted,
            },
            horzLine: {
                color: '#64748b',
                width: 1,
                style: LightweightCharts.LineStyle.Dotted,
            },
        },
        timeScale: { timeVisible: true, secondsVisible: false },
    });
    function applyChartTheme() {
        const dark = document.body.classList.contains('dark-mode');
        chart.applyOptions({ layout: { background: { color: dark ? '#202326' : '#ffffff' }, textColor: dark ? '#e5e7eb' : '#172033' }, grid: { vertLines: { color: dark ? '#41464c' : '#dfe3e8' }, horzLines: { color: dark ? '#41464c' : '#dfe3e8' } }, rightPriceScale: { borderColor: dark ? '#4b5158' : '#d1d5db' }, timeScale: { borderColor: dark ? '#4b5158' : '#d1d5db' } });
    }
    applyChartTheme();
    darkModeToggle.addEventListener('change', function () {
        document.body.classList.toggle('dark-mode', darkModeToggle.checked);
        try { localStorage.setItem(darkModeKey, String(darkModeToggle.checked)); } catch (_) {}
        applyChartTheme();
        applyCandleTheme();
    });
    candlesticks = chart.addCandlestickSeries({ priceFormat: { type: 'price', precision: 6, minMove: 0.000001 } });
    window.drawingChartIntegration = { chart: chart, series: candlesticks, container: container,
        getCandles: function () { return visibleChartCandles; }, getVisibleCandleCount: function () { return visibleChartCandles.length; },
        getDatasetKey: function () { return window.drawingDatasetKey || ''; } };
    function applyCandleTheme() {
        const colors = document.body.classList.contains('dark-mode')
            ? { up: '#089981', down: '#eeeeee' }
            : { up: '#4c76ff', down: '#000000' };
        candlesticks.applyOptions({ upColor: colors.up, borderUpColor: colors.up, wickUpColor: colors.up, downColor: colors.down, borderDownColor: colors.down, wickDownColor: colors.down });
    }
    applyCandleTheme();
    (function overlayLoop() { syncOverlays(); requestAnimationFrame(overlayLoop); }());
    chart.subscribeCrosshairMove(function (param) {
        const point = param && param.point;
        if (!point || point.y < 0 || point.y > container.clientHeight || !visibleCandleCount) { positionLimitAdd(null); return; }
        positionLimitAdd(point.y, candlesticks.coordinateToPrice(point.y));
    });

    function bucketStartSeconds(seconds, timeframe) {
        const date = new Date(seconds * 1000);
        const sizes = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400 };
        if (sizes[timeframe]) return Math.floor(seconds / sizes[timeframe]) * sizes[timeframe];
        let low = 0, high = timeframeCandles.length;
        while (low < high) { const mid = (low + high) >>> 1; if (timeframeCandles[mid].time <= seconds) low = mid + 1; else high = mid; }
        if (low > 0) return timeframeCandles[low - 1].time;
        date.setUTCHours(0, 0, 0, 0);
        if (timeframe === '1D') return Math.floor(date.getTime() / 1000);
        if (timeframe === '1W') { date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7)); return Math.floor(date.getTime() / 1000); }
        date.setUTCDate(1);
        return Math.floor(date.getTime() / 1000);
    }

    function rebuildSourceBucketTimes() {
        sourceBucketTimes = new Array(allCandles.length);
        let barIndex = 0;
        for (let i = 0; i < allCandles.length; i++) {
            const time = allCandles[i].time;
            while (barIndex + 1 < timeframeCandles.length && timeframeCandles[barIndex + 1].time <= time) barIndex++;
            sourceBucketTimes[i] = timeframeCandles.length && timeframeCandles[barIndex].time <= time
                ? timeframeCandles[barIndex].time
                : bucketStartSeconds(time, selectedTimeframe);
        }
    }

    function currentPartialCandle() {
        if (!visibleCandleCount) return null;
        const cursor = allCandles[visibleCandleCount - 1];
        const activeBucket = sourceBucketTimes[visibleCandleCount - 1] || bucketStartSeconds(cursor.time, selectedTimeframe);
        const members = [];
        for (let i = visibleCandleCount - 1; i >= 0; i--) {
            const candle = allCandles[i];
            if ((sourceBucketTimes[i] || bucketStartSeconds(candle.time, selectedTimeframe)) !== activeBucket) break;
            members.unshift(candle);
        }
        if (!members.length) return null;
        return { time: activeBucket, open: members[0].open,
            high: Math.max.apply(null, members.map(function (c) { return c.high; })),
            low: Math.min.apply(null, members.map(function (c) { return c.low; })),
            close: members[members.length - 1].close };
    }

    function renderChartCursor(rebuild) {
        const partial = currentPartialCandle();
        if (!partial) { visibleChartCandles = []; candlesticks.setData([]); return; }
        const previousRange = rebuild ? chart.timeScale().getVisibleLogicalRange() : null;
        if (rebuild) {
            let low = 0, high = timeframeCandles.length;
            while (low < high) { const mid = (low + high) >>> 1; if (timeframeCandles[mid].time < partial.time) low = mid + 1; else high = mid; }
            visibleChartCandles = timeframeCandles.slice(0, low).concat([partial]);
            candlesticks.setData(visibleChartCandles);
        } else {
            const last = visibleChartCandles[visibleChartCandles.length - 1];
            if (last && last.time === partial.time) visibleChartCandles[visibleChartCandles.length - 1] = partial;
            else visibleChartCandles.push(partial);
            candlesticks.update(partial);
        }
        if (previousRange) chart.timeScale().setVisibleLogicalRange(previousRange);
    }

    function renderMarkers() {
        if (!visibleChartCandles.length) { candlesticks.setMarkers([]); return; }
        const firstVisible = visibleChartCandles[0].time;
        const lastVisible = visibleChartCandles[visibleChartCandles.length - 1].time;
        const byTime = new Map();
        account.markers.forEach(function (marker) {
            const time = bucketStartSeconds(marker.time, selectedTimeframe);
            if (marker.time < allCandles[0].time || marker.time > allCandles[visibleCandleCount - 1].time || time < firstVisible || time > lastVisible || byTime.has(time)) return;
            byTime.set(time, { time: time, side: marker.side, units: marker.units });
        });
        candlesticks.setMarkers(Array.from(byTime.values()).sort(function (a, b) { return a.time - b.time; }).map(function (marker) {
            return { time: marker.time, position: marker.side === 'buy' ? 'belowBar' : 'aboveBar', color: marker.side === 'buy' ? '#2563eb' : '#dc2626', shape: marker.side === 'buy' ? 'arrowUp' : 'arrowDown', text: (marker.side === 'buy' ? 'Buy ' : 'Sell ') + marker.units };
        }));
    }

    function renderVisibleCandles(rebuildChart) {
        renderChartCursor(Boolean(rebuildChart));
        // Historical playback honors optional exits once a candle crosses the level.
        const candle = allCandles[visibleCandleCount - 1];
        const limitFilledThisCandle = account.orders.some(function (o) { return o.status === 'pending' && limitTouched(o, candle); });
        account.orders.forEach(function (o) { if (o.status !== 'pending') return; if (limitTouched(o, candle)) fillLimit(o); });
        account.positions = account.positions.filter(function (p) {
            if (p.filledCandleIndex === visibleCandleCount) return true;
            const hitTarget = p.takeProfit && (p.side === 'buy' ? candle.high >= p.takeProfit : candle.low <= p.takeProfit);
            const hitStop = p.stopLoss && (p.side === 'buy' ? candle.low <= p.stopLoss : candle.high >= p.stopLoss);
            if (!hitTarget && !hitStop) return true;
            const exitPrice = hitTarget ? p.takeProfit : p.stopLoss;
            const realizedPnl = pnl(p, exitPrice);
            account.balance += realizedPnl;
            account.markers.push({ time: candle.time, side: p.side === 'buy' ? 'sell' : 'buy', units: p.units, price: exitPrice, kind: 'close' });
            if (p.orderId) { const linkedOrder = account.orders.find(function (o) { return o.id === p.orderId; }); if (linkedOrder) linkedOrder.status = 'closed'; }
            orderStatus.textContent = (p.side === 'buy' ? 'Long' : 'Short') + ' closed at ' + exitPrice.toFixed(6) + ' by ' + (hitTarget ? 'take profit.' : 'stop loss.');
            showToast(hitTarget ? 'TP hit' : 'SL hit', p, exitPrice, realizedPnl);
            return false;
        });
        const markPrice = candle.close;
        if (!limitFilledThisCandle) checkLiquidation(account, account.positions, markPrice, candle);
        renderAccount();
        renderMarkers();
    }

    function showNextCandle() {
        if (visibleCandleCount >= allCandles.length) {
            stopPlayback();
            return false;
        }
        const currentBucket = sourceBucketTimes[visibleCandleCount - 1] || bucketStartSeconds(allCandles[visibleCandleCount - 1].time, selectedTimeframe);
        do { visibleCandleCount += 1; renderVisibleCandles(); }
        while (visibleCandleCount < allCandles.length && (sourceBucketTimes[visibleCandleCount - 1] || bucketStartSeconds(allCandles[visibleCandleCount - 1].time, selectedTimeframe)) === currentBucket);
        status.textContent = visibleCandleCount + ' of ' + allCandles.length + ' candles shown.';
        pairProgress[pairSymbol] = { start: startInput.value, end: endInput.value, visible: visibleCandleCount, timeframe: selectedTimeframe };
        try { localStorage.setItem(pairProgressKey, JSON.stringify(pairProgress)); } catch (_) {}
        if (visibleCandleCount >= allCandles.length) stopPlayback();
        return true;
    }

    function stopPlayback() {
        if (playbackTimer !== null) {
            clearInterval(playbackTimer);
            playbackTimer = null;
        }
        playbackControls.classList.remove('is-playing');
        playButton.setAttribute('aria-label', 'Play candles');
        playButton.title = 'Play candles';
    }

    function playCandles() {
        if (playbackTimer !== null) {
            stopPlayback();
            return;
        }
        if (visibleCandleCount >= allCandles.length) return;
        playbackSpeedMs = Math.max(50, Number(speedInput.value) || 500);
        playbackControls.classList.add('is-playing');
        playButton.setAttribute('aria-label', 'Pause candles');
        playButton.title = 'Pause candles';
        playbackTimer = setInterval(showNextCandle, playbackSpeedMs);
    }

    // Keep these callable from the browser console or other page controls.
    window.playCandles = playCandles;
    window.showNextCandle = showNextCandle;
    window.stopCandlePlayback = stopPlayback;
    speedInput.addEventListener('change', function () {
        playbackSpeedMs = Math.max(50, Number(speedInput.value) || 500);
        if (playbackTimer !== null) {
            stopPlayback();
            playCandles();
        }
    });
    playButton.addEventListener('click', playCandles);
    stepButton.addEventListener('click', showNextCandle);

    const dragHandle = playbackControls.querySelector('.playback-drag-handle');
    let dragState = null;
    dragHandle.addEventListener('pointerdown', function (event) {
        const bounds = playbackControls.getBoundingClientRect();
        const parentBounds = container.getBoundingClientRect();
        dragState = { pointerId: event.pointerId, offsetX: event.clientX - bounds.left, offsetY: event.clientY - bounds.top, parent: parentBounds };
        dragHandle.setPointerCapture(event.pointerId);
        dragHandle.style.cursor = 'grabbing';
        event.preventDefault();
    });
    dragHandle.addEventListener('pointermove', function (event) {
        if (!dragState || dragState.pointerId !== event.pointerId) return;
        const left = Math.max(0, Math.min(dragState.parent.width - playbackControls.offsetWidth, event.clientX - dragState.parent.left - dragState.offsetX));
        const top = Math.max(0, Math.min(dragState.parent.height - playbackControls.offsetHeight, event.clientY - dragState.parent.top - dragState.offsetY));
        playbackControls.style.left = left + 'px';
        playbackControls.style.top = top + 'px';
        playbackControls.style.transform = 'none';
    });
    function finishDrag(event) {
        if (!dragState || dragState.pointerId !== event.pointerId) return;
        dragState = null;
        dragHandle.style.cursor = '';
    }
    dragHandle.addEventListener('pointerup', finishDrag);
    dragHandle.addEventListener('pointercancel', finishDrag);

    function resizeChart() {
        chart.resize(container.clientWidth, container.clientHeight);
    }

    new ResizeObserver(resizeChart).observe(container);
    window.addEventListener('resize', resizeChart);
    window.setInterval(function () { if (account.positions.length) renderAccount(); }, 1000);

    let timeframeRequestId = 0;
    async function fetchCandlePayload(start, end, timeframe) {
        const query = new URLSearchParams({ symbol: pairSymbol, start: start, end: end, tf: timeframe });
        const response = await fetch('/api/candles?' + query.toString());
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error && payload.error.message ? payload.error.message : 'The candle request failed.');
        return payload;
    }

    async function loadTimeframe(timeframe, range, visibleRange) {
        if (!range.start || !range.end) return;
        const requestId = ++timeframeRequestId;
        timeframeButtons.forEach(function (button) { button.disabled = true; });
        status.textContent = 'Loading ' + timeframe + ' candles...';
        try {
            const payload = await fetchCandlePayload(range.start, range.end, timeframe);
            if (requestId !== timeframeRequestId) return;
            selectedTimeframe = timeframe;
            pairProgress[pairSymbol] = Object.assign({}, pairProgress[pairSymbol] || {}, { timeframe: timeframe });
            try { localStorage.setItem(pairProgressKey, JSON.stringify(pairProgress)); } catch (_) {}
            timeframeCandles = payload.candles || [];
            rebuildSourceBucketTimes();
            renderChartCursor(true);
            renderMarkers();
            if (visibleRange) { try { chart.timeScale().setVisibleRange(visibleRange); } catch (_) {} }
            status.textContent = visibleCandleCount + ' of ' + allCandles.length + ' one-minute candles shown.';
            window.dispatchEvent(new CustomEvent('drawing-candles-changed'));
        } catch (error) {
            if (requestId === timeframeRequestId) {
                const active = timeframeButtons.find(function (button) { return button.dataset.timeframe === selectedTimeframe; });
                timeframeButtons.forEach(function (button) { button.classList.toggle('is-active', button === active); button.setAttribute('aria-pressed', String(button === active)); });
                status.textContent = error instanceof TypeError ? 'Network error while loading candles. Check your connection and try again.' : error.message;
            }
        } finally {
            if (requestId === timeframeRequestId) timeframeButtons.forEach(function (button) { button.disabled = false; });
        }
    }

    form.addEventListener('submit', async function (event) {
        event.preventDefault();

        const start = startInput.value;
        const end = endInput.value;
        if (!start || !end) {
            status.textContent = 'Choose both a start date and an end date.';
            return;
        }
        if (start >= end) {
            status.textContent = 'Start date must be before end date.';
            return;
        }

        loadButton.disabled = true;
        stopPlayback();
        playButton.disabled = true;
        stepButton.disabled = true;
        playbackControls.hidden = true;
        startCard.hidden = false;
        startCard.classList.remove('is-hidden');
        startCard.classList.add('is-loading');
        startCardTitle.textContent = 'Loading...';
        status.textContent = 'This can take a while for large ranges. On the first load, missing monthly files must download before replay data is prepared.';

        try {
            const chartPayload = await fetchCandlePayload(start, end, selectedTimeframe);
            let payload = chartPayload;
            if (selectedTimeframe !== '1m') {
                status.textContent = 'Timeframe candles loaded. Preparing the one-minute replay history now; this can take a while for long ranges.';
                payload = await fetchCandlePayload(start, end, '1m');
            }

            if (!payload.candles || payload.candles.length === 0) {
                allCandles = [];
                timeframeCandles = [];
                sourceBucketTimes = [];
                visibleChartCandles = [];
                visibleCandleCount = 0;
                window.drawingDatasetKey = pairSymbol.toLowerCase() + ':' + start + ':' + end;
                window.dispatchEvent(new CustomEvent('drawing-dataset-loaded', { detail: { datasetKey: window.drawingDatasetKey } }));
                window.dispatchEvent(new CustomEvent('drawing-candles-changed'));
                candlesticks.setData([]);
                playbackControls.hidden = true;
                status.textContent = 'No candles in this range';
                startCardTitle.textContent = 'Get started';
                startCard.classList.remove('is-loading', 'is-hidden');
                updateOrderAvailability();
                return;
            }

            allCandles = payload.candles;
            timeframeCandles = chartPayload.candles || [];
            rebuildSourceBucketTimes();
            window.drawingDatasetKey = pairSymbol.toLowerCase() + ':' + start + ':' + end;
            window.dispatchEvent(new CustomEvent('drawing-dataset-loaded', { detail: { datasetKey: window.drawingDatasetKey } }));
            hasLoadedRange = true;
            try { localStorage.setItem(savedRangeKey, JSON.stringify({ start: start, end: end })); } catch (_) {}
            const progress = pairProgress[pairSymbol];
            visibleCandleCount = Math.min(progress && progress.start === start && progress.end === end ? progress.visible : initialCandleCount, allCandles.length);
            renderVisibleCandles(true);
            chart.timeScale().fitContent();
            status.textContent = visibleCandleCount + ' of ' + allCandles.length + ' candles shown.';
            playbackControls.hidden = false;
            startCard.classList.remove('is-loading');
            startCard.classList.add('is-hidden');
            startCard.classList.remove('is-range-editor');
            startCard.querySelector('.start-card-copy').textContent = 'Choose a date range to load ' + pair + ' candles.';
            startCardTitle.textContent = 'Get started';
            window.setTimeout(function () {
                startCard.hidden = true;
                document.body.classList.remove('start-overlay-active');
            }, 340);
            playButton.disabled = visibleCandleCount >= allCandles.length;
            stepButton.disabled = visibleCandleCount >= allCandles.length;
            updateOrderAvailability();
            pairState[pairSymbol] = { candles: allCandles, tfCandles: timeframeCandles, visible: visibleCandleCount, loaded: hasLoadedRange };
            pairProgress[pairSymbol] = { start: start, end: end, visible: visibleCandleCount, timeframe: selectedTimeframe };
            try { localStorage.setItem(pairProgressKey, JSON.stringify(pairProgress)); } catch (_) {}
            pendingPairCancelSymbol = null;
            window.dispatchEvent(new CustomEvent('drawing-candles-changed'));
        } catch (error) {
            window.dispatchEvent(new CustomEvent('drawing-candles-changed'));
            playbackControls.hidden = allCandles.length === 0;
            startCard.classList.remove('is-loading');
            startCardTitle.textContent = 'Get started';
            status.textContent = error instanceof TypeError
                ? 'Network error while loading candles. Check your connection and try again.'
                : error.message;
        } finally {
            loadButton.disabled = false;
            playButton.disabled = allCandles.length === 0 || visibleCandleCount >= allCandles.length;
            stepButton.disabled = allCandles.length === 0 || visibleCandleCount >= allCandles.length;
            updateOrderAvailability();
        }
    });
    try {
        const savedRange = JSON.parse(localStorage.getItem(savedRangeKey));
        if (savedRange && savedRange.start && savedRange.end) {
            startInput.value = savedRange.start;
            endInput.value = savedRange.end;
            form.requestSubmit();
        }
    } catch (_) {}
}());
