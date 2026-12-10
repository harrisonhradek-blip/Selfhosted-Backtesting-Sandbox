/* Lightweight Charts 4.2.3 is loaded locally by index.html. */
import { ExecutionEngine, quoteToUsd, DEFAULT_EXECUTION_SETTINGS } from './execution/engine.js';
import { calculateIndicator } from './indicators.js';
import { aggregateCandles, bucketStartSeconds } from './timeframe-view.js';
import { FOREX_SYMBOLS, searchInstrumentGroups } from './instrument-search.js';
const EXECUTION_PRESETS = (await fetch('/static/execution-presets.json').then(r => r.json())).presets;
const FUTURES_CATALOG = await fetch('/api/instruments').then(r => r.ok ? r.json() : { futures: [] }).then(data => data.futures || []).catch(() => []);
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
    const primaryPane = document.getElementById('chart-pane-main');
    const secondaryPanes = Array.from(document.querySelectorAll('.chart-pane-secondary'));
    const removePanelButton = document.getElementById('remove-chart-panel');
    const addPanelButton = document.getElementById('add-chart-panel');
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
    const indicatorsToggle = document.getElementById('indicators-toggle');
    const indicatorsMenu = document.getElementById('indicators-menu');
    const indicatorTypeInput = document.getElementById('indicator-type');
    const indicatorAddButton = document.getElementById('indicator-add');
    const indicatorList = document.getElementById('indicator-list');
    const indicatorPaneHost = document.getElementById('indicator-pane-host');
    document.querySelector('.indicators-wrap').hidden = false;
    document.getElementById('scale-mode-toggle').hidden = false;
    document.querySelector('.chart-panel-controls').hidden = false;
    const scaleModeButton = document.getElementById('scale-mode-toggle');
    let selectedTimeframe = '1m';
    let chartPanels = [];
    let focusedPane = 0;
    function focusedTimeframe() { return focusedPane === 0 ? selectedTimeframe : chartPanels[focusedPane - 1]?.timeframe || selectedTimeframe; }
    function syncTimeframeButtons() {
        const activeTimeframe = focusedTimeframe();
        timeframeButtons.forEach(function (button) {
            const active = button.dataset.timeframe === activeTimeframe;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-pressed', String(active));
        });
    }
    function focusChartPane(pane) {
        focusedPane = pane;
        primaryPane.classList.toggle('is-focused', pane === 0);
        secondaryPanes.forEach(function (element, index) { element.classList.toggle('is-focused', pane === index + 1); });
        syncTimeframeButtons();
    }
    focusChartPane(0);
    const settingsButton = document.getElementById('settings-button');
    const settingsMenu = document.getElementById('settings-menu');
    const spreadInput = document.getElementById('pair-spread');
    const presetInput = document.getElementById('execution-preset');
    const presetName = document.getElementById('execution-preset-name');
    const spreadPairName = document.getElementById('spread-pair-name');
    const commissionModelInput = document.getElementById('commission-model');
    const commissionAmountInput = document.getElementById('commission-amount');
    const slippageModelInput = document.getElementById('slippage-model');
    const slippageAmountInput = document.getElementById('slippage-amount');
    const slippageSeedInput = document.getElementById('slippage-seed');
    const latencyInput = document.getElementById('latency-ms'), jitterInput = document.getElementById('jitter-ms'), latencyEndInput = document.getElementById('latency-end-mode');
    const appearanceMenu = document.getElementById('appearance-menu');
    const appearanceInputs = Array.from(appearanceMenu.querySelectorAll('[data-color]'));
    const appearanceOpen = document.getElementById('appearance-open');
    const appearanceBack = document.getElementById('appearance-back');
    const appearanceCancel = document.getElementById('appearance-cancel');
    const appearanceSave = document.getElementById('appearance-save');
    const resetAccountButton = document.getElementById('reset-account-button');
    const resetAccountDialog = document.getElementById('reset-account-dialog');
    const cancelResetAccount = document.getElementById('cancel-reset-account');
    const confirmResetAccount = document.getElementById('confirm-reset-account');
    let savedRangeKey = 'eurusd-chart-range-v1';
    const defaultRangeEnd = '2025-01-02';
    const appearanceKey = 'eurusd-appearance-v1';
    const palettes = {
        light: { sidebarBg:'#ffffff', sidebarText:'#172033', buy:'#2563eb', sell:'#dc2626', accountBg:'#ffffff', accountText:'#172033', chartBg:'#ffffff', grid:'#dfe3e8', cursor:'#64748b', candleUp:'#4c76ff', candleDown:'#000000' },
        dark: { sidebarBg:'#272a2e', sidebarText:'#e5e7eb', buy:'#3b82f6', sell:'#ef4444', accountBg:'#272a2e', accountText:'#e5e7eb', chartBg:'#202326', grid:'#41464c', cursor:'#94a3b8', candleUp:'#089981', candleDown:'#eeeeee' },
        darkPlus: { sidebarBg:'#090909', sidebarText:'#f5f5f5', buy:'#ff3b30', sell:'#dc2626', accountBg:'#080808', accountText:'#f5f5f5', chartBg:'#050505', grid:'#242424', cursor:'#a3a3a3', candleUp:'#00c853', candleDown:'#ff3b30' },
        midnight: { sidebarBg:'#0b1220', sidebarText:'#dbeafe', buy:'#38bdf8', sell:'#fb7185', accountBg:'#0f172a', accountText:'#dbeafe', chartBg:'#020617', grid:'#1e293b', cursor:'#94a3b8', candleUp:'#22d3ee', candleDown:'#fb7185' },
        ocean: { sidebarBg:'#102a30', sidebarText:'#d7f3f5', buy:'#14b8a6', sell:'#fb7185', accountBg:'#14343b', accountText:'#d7f3f5', chartBg:'#07191d', grid:'#25464b', cursor:'#94d5d8', candleUp:'#2dd4bf', candleDown:'#fb7185' },
        forest: { sidebarBg:'#17251d', sidebarText:'#ecfdf5', buy:'#34d399', sell:'#fb923c', accountBg:'#1b2d22', accountText:'#ecfdf5', chartBg:'#0b1710', grid:'#2b4636', cursor:'#a7c8b3', candleUp:'#22c55e', candleDown:'#fb923c' },
        sunset: { sidebarBg:'#2a1b24', sidebarText:'#fff1f2', buy:'#fb7185', sell:'#a78bfa', accountBg:'#33202a', accountText:'#fff1f2', chartBg:'#1b1217', grid:'#4b303d', cursor:'#d7aebd', candleUp:'#f472b6', candleDown:'#fb923c' },
        paper: { sidebarBg:'#fbf7ed', sidebarText:'#3f3427', buy:'#1d4ed8', sell:'#b91c1c', accountBg:'#fffdf7', accountText:'#3f3427', chartBg:'#fffdf7', grid:'#ded6c5', cursor:'#78716c', candleUp:'#15803d', candleDown:'#991b1b' }
    };
    const darkPaletteNames = new Set(['dark','darkPlus','midnight','ocean','forest','sunset']);
    function readAppearance() { try { const saved=JSON.parse(localStorage.getItem(appearanceKey)); if(saved && saved.colors){ if(!saved.mode) saved.mode=darkPaletteNames.has(saved.mode)?saved.mode:'light'; return saved; } } catch (_) {} const legacyDark=localStorage.getItem('eurusd-dark-mode-v1')==='true'; return {mode:legacyDark?'dark':'light',colors:{...palettes[legacyDark?'dark':'light']}}; }
    let savedAppearance = readAppearance(), draftAppearance = JSON.parse(JSON.stringify(savedAppearance));
    let appearanceChartReady = false, activeAppearance = savedAppearance;
    function applyAppearance(appearance) {
        activeAppearance=appearance;
        const colors=appearance.colors;
        const hex=String(colors.chartBg||'#ffffff').replace('#','');
        const rgb=hex.length===6?[parseInt(hex.slice(0,2),16),parseInt(hex.slice(2,4),16),parseInt(hex.slice(4,6),16)]:[255,255,255];
        const dark=darkPaletteNames.has(appearance.mode)||(appearance.mode==='custom'&&((rgb[0]*299+rgb[1]*587+rgb[2]*114)/1000<128));
        document.body.classList.toggle('dark-mode', dark);
        document.body.classList.remove('theme-dark','theme-dark-plus','theme-midnight','theme-ocean','theme-forest','theme-sunset','theme-paper');
        if (appearance.mode !== 'light' && appearance.mode !== 'dark') document.body.classList.add('theme-'+appearance.mode);
        if (appearance.mode === 'dark') document.body.classList.add('theme-dark');
        Object.entries(colors).forEach(([key,value])=>document.body.style.setProperty('--appearance-'+key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),value));
        const ui = dark ? {
            topbarBg: colors.sidebarBg,
            pageBg: colors.chartBg,
            controlBg: colors.grid,
            controlHover: colors.grid,
            controlText: colors.sidebarText,
            mutedText: colors.cursor,
            border: colors.grid,
            inputBg: colors.chartBg,
            activeBg: colors.buy,
            positive: colors.candleUp,
            negative: colors.candleDown
        } : {
            topbarBg: '#ffffff',
            pageBg: '#f6f8fb',
            controlBg: '#f3f5f8',
            controlHover: '#e7ebf1',
            controlText: '#344054',
            mutedText: '#64748b',
            border: '#dce2e9',
            inputBg: '#ffffff',
            activeBg: colors.buy,
            positive: colors.candleUp,
            negative: colors.candleDown
        };
        Object.entries(ui).forEach(([key,value])=>document.body.style.setProperty('--appearance-'+key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),value));
        if (appearanceChartReady) {
            applyChartTheme(); applyCandleTheme(); overlaySig=''; positionOverlaySig=''; renderMarkers(); syncOverlays();
            indicatorVisuals.forEach(visual => {
                if (visual.paneChart) visual.paneChart.applyOptions({
                    layout:{background:{color:colors.chartBg},textColor:colors.sidebarText},
                    grid:{vertLines:{color:colors.grid},horzLines:{color:colors.grid}},
                    rightPriceScale:{borderColor:colors.grid},
                });
            });
        }
    }
    function syncAppearanceInputs() {
        appearanceInputs.forEach(input=>{ input.value=draftAppearance.colors[input.dataset.color] || '#000000'; });
        appearanceMenu.querySelectorAll('[data-palette]').forEach(button=>{
            const selected=button.dataset.palette===draftAppearance.mode;
            button.classList.toggle('is-selected',selected);
            button.setAttribute('aria-pressed',String(selected));
        });
    }
    function openAppearance() { draftAppearance=JSON.parse(JSON.stringify(savedAppearance)); syncAppearanceInputs(); appearanceMenu.hidden=false; document.body.classList.add('appearance-overlay-active'); requestAnimationFrame(()=>appearanceMenu.classList.add('is-open')); }
    appearanceOpen.addEventListener('click',openAppearance);
    function closeAppearance() { appearanceMenu.classList.remove('is-open'); document.body.classList.remove('appearance-overlay-active'); setTimeout(()=>appearanceMenu.hidden=true,200); }
    appearanceBack.addEventListener('click',closeAppearance);
    appearanceInputs.forEach(input=>input.addEventListener('input',()=>{ draftAppearance.colors[input.dataset.color]=input.value; applyAppearance(draftAppearance); }));
    appearanceMenu.querySelectorAll('[data-palette]').forEach(button=>button.addEventListener('click',()=>{ const mode=button.dataset.palette; draftAppearance={mode,colors:{...palettes[mode]}}; syncAppearanceInputs(); applyAppearance(draftAppearance); }));
    appearanceCancel.addEventListener('click',()=>{ applyAppearance(savedAppearance); closeAppearance(); });
    appearanceSave.addEventListener('click',()=>{ savedAppearance=JSON.parse(JSON.stringify(draftAppearance)); try{localStorage.setItem(appearanceKey,JSON.stringify(savedAppearance));localStorage.setItem('eurusd-dark-mode-v1',String(darkPaletteNames.has(savedAppearance.mode)));}catch(_){} applyAppearance(savedAppearance); closeAppearance(); });
    document.addEventListener('keydown',event=>{ if(event.key==='Escape'&&!appearanceMenu.hidden){ applyAppearance(savedAppearance); closeAppearance(); } });
    syncAppearanceInputs(); applyAppearance(savedAppearance);
    const snapshotsKey = 'eurusd-trade-snapshots-v1';
    const snapshotsToggle = document.getElementById('trade-snapshots-toggle');
    try { snapshotsToggle.checked = localStorage.getItem(snapshotsKey) === 'true'; } catch (_) {}
    snapshotsToggle.addEventListener('change', function () {
        try {
            localStorage.setItem(snapshotsKey, String(snapshotsToggle.checked));
            if (!snapshotsToggle.checked) {
                account.history.forEach(function (trade) { delete trade.snapshot; });
                localStorage.setItem(accountKey, JSON.stringify(account));
            }
        } catch (_) {}
    });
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
            pairSymbol = pendingPairCancelSymbol; pendingPairCancelSymbol = null; pair = pairLabel(pairSymbol); syncSpreadSetting(); updatePairTitle(); loadSecondaryTimeframe();
            savedRangeKey = pairSymbol === 'EURUSD' ? 'eurusd-chart-range-v1' : 'chart-range-v1-' + pairSymbol;
            const state = pairState[pairSymbol];
            allCandles = state ? state.candles : []; timeframeCandles = state ? state.tfCandles : [];
            visibleCandleCount = state ? state.visible : 0; hasLoadedRange = !!(state && state.loaded);
            selectedTimeframe = pairProgress[pairSymbol] && pairProgress[pairSymbol].timeframe || '1m';
            loadIndicatorConfigurations();
            syncTimeframeButtons();
            document.querySelector('.app-title').textContent = pair + ' Candle Viewer';
            document.getElementById('chart-container').setAttribute('aria-label', pair + ' candlestick chart');
            document.getElementById('submit-pair').textContent = pair;
            candlesticks.setData([]); if (allCandles.length && visibleCandleCount) renderVisibleCandles(true); else renderSecondaryPane();
            playbackControls.hidden = !allCandles.length; updateOrderAvailability();
            try { const range = JSON.parse(localStorage.getItem(savedRangeKey)); if (range) { startInput.value = range.start; endInput.value = range.end; } } catch (_) {}
        }
        startCard.classList.add('is-hidden');
        startCard.classList.remove('is-range-editor');
        document.body.classList.remove('start-overlay-active');
        window.setTimeout(function () { startCard.hidden = true; }, 340);
    });
    let settingsCloseTimer;
    function setSettingsOpen(open) {
        window.clearTimeout(settingsCloseTimer);
        if (open) {
            settingsMenu.hidden = false;
            window.requestAnimationFrame(function () { settingsMenu.classList.add('is-open'); });
        } else {
            settingsMenu.classList.remove('is-open');
            settingsCloseTimer = window.setTimeout(function () { settingsMenu.hidden = true; }, 200);
        }
        settingsButton.setAttribute('aria-expanded', String(open));
    }
    settingsButton.addEventListener('click', function () { setSettingsOpen(settingsMenu.hidden); });
    document.addEventListener('click', function (event) {
        if (!event.target.closest('.settings-wrap')) setSettingsOpen(false);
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
        account = { balance: 100000, positions: [], markers: [], orders: [], history: [], latencyQueue: [], executionSettings: executionSettings };
        draftOrderId = null;
        accountView = 'positions';
        accountTabs.forEach(function (tab) { tab.classList.toggle('is-active', tab.dataset.view === 'positions'); });
        renderAccount();
        renderMarkers();
        resetAccountDialog.hidden = true;
        setSettingsOpen(false);
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !resetAccountDialog.hidden) { resetAccountDialog.hidden = true; resetAccountButton.focus(); }
    });
    let accountView = 'positions';
    let candlesticks = null;
    let syncingCrosshair = false;
    let indicatorConfigurations = [];
    const indicatorVisuals = new Map();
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
    const pairCatalog = FOREX_SYMBOLS;
    const futuresBySymbol = Object.fromEntries(FUTURES_CATALOG.map(function (item) { return [item.symbol, item]; }));
    const pairSearch = document.getElementById('pair-search-input');
    const pairPopover = document.getElementById('pair-search-popover');
    const pairResults = document.getElementById('pair-search-results');
    const pairHistoryList = document.getElementById('pair-history-list');
    const chartPairName = document.getElementById('chart-pair-name');
    const chartPairFlags = document.getElementById('chart-pair-flags');
    const pairHistoryKey = 'chart-pair-history-v1';
    const pairProgressKey = 'chart-pair-progress-v1';
    let pairProgress = {};
    try { pairProgress = JSON.parse(localStorage.getItem(pairProgressKey)) || {}; } catch (_) {}
    let pairHistory = [];
    try { pairHistory = JSON.parse(localStorage.getItem(pairHistoryKey)) || []; } catch (_) {}
    pairHistory = ['EURUSD'].concat(pairHistory.filter(function (symbol) { return symbol !== 'EURUSD'; })).slice(0, 8);
    const pairState = {};
    let pendingPairCancelSymbol = null;
    function pairLabel(symbol) { return symbol.length === 6 ? symbol.slice(0, 3) + '/' + symbol.slice(3) : symbol; }
    const currencyNames = { EUR: 'Euro', GBP: 'British Pound', USD: 'U.S. Dollar', JPY: 'Japanese Yen', CHF: 'Swiss Franc', CAD: 'Canadian Dollar', AUD: 'Australian Dollar', NZD: 'New Zealand Dollar' };
    const currencyFlags = { EUR: 'eu', GBP: 'gb', USD: 'us', JPY: 'jp', CHF: 'ch', CAD: 'ca', AUD: 'au', NZD: 'nz' };
    function pairLongLabel(symbol) { const future = futuresBySymbol[symbol]; return future ? future.display_note : currencyNames[symbol.slice(0, 3)] + ' / ' + currencyNames[symbol.slice(3)]; }
    function updatePairTitle() {
        chartPairName.textContent = pairLongLabel(pairSymbol);
        chartPairFlags.replaceChildren();
        if (pairSymbol.length !== 6) return;
        [pairSymbol.slice(0, 3), pairSymbol.slice(3)].forEach(function (currency) {
            const flag = document.createElement('img'); flag.className = 'pair-flag'; flag.src = '/static/flags/' + currencyFlags[currency] + '.svg'; flag.alt = ''; flag.title = currencyNames[currency]; chartPairFlags.appendChild(flag);
        });
    }
    function renderPairHistory() {
        pairHistoryList.replaceChildren();
        pairHistory.filter(function (symbol) { return pairCatalog.includes(symbol) || !!futuresBySymbol[symbol]; }).forEach(function (symbol) {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'pair-history-item'; button.textContent = pairLabel(symbol);
            button.addEventListener('click', function () { selectPair(symbol); }); pairHistoryList.appendChild(button);
        });
        if (!pairHistoryList.children.length) { const empty = document.createElement('p'); empty.className = 'pair-history-empty'; empty.textContent = 'Instruments you open will appear here'; pairHistoryList.appendChild(empty); }
    }
    function renderPairResults(query) {
        pairResults.replaceChildren();
        searchInstrumentGroups(query, FUTURES_CATALOG).forEach(function (group) {
            const heading = document.createElement('h2'); heading.className = 'pair-search-section';
            if (group.name === 'Futures') { const sectionIcon = document.createElement('img'); sectionIcon.className = 'pair-search-section-icon'; sectionIcon.src = '/static/icons/futures/fallback.svg'; sectionIcon.alt = ''; heading.appendChild(sectionIcon); }
            const sectionTitle = document.createElement('span'); sectionTitle.textContent = group.name; heading.appendChild(sectionTitle); pairResults.appendChild(heading);
            group.items.slice(0, 12).forEach(function (item) {
                const symbol = item.symbol;
                const button = document.createElement('button'); button.type = 'button'; button.className = 'pair-result'; button.setAttribute('role', 'option'); button.dataset.symbol = symbol;
                const icon = item.type === 'future' ? (item.icon || '/static/icons/futures/fallback.svg') : null;
                const iconMarkup = icon ? '<img class="instrument-icon" src="' + icon + '" alt="">' : '<span class="pair-flags" aria-hidden="true"><img class="pair-flag" src="/static/flags/' + currencyFlags[symbol.slice(0, 3)] + '.svg" alt=""><img class="pair-flag" src="/static/flags/' + currencyFlags[symbol.slice(3)] + '.svg" alt=""></span>';
                const displaySymbol = item.type === 'future' ? symbol : pairLabel(symbol);
                const name = item.type === 'future' ? item.name : pairLongLabel(symbol);
                const note = item.type === 'future' ? '<small class="pair-result-note">' + item.display_note + '</small>' : '';
                const tag = item.type === 'future' ? (item.exchange || 'Futures') : 'Forex';
                button.innerHTML = '<span class="pair-result-main"><span class="pair-result-name">' + iconMarkup + '<b>' + displaySymbol + '</b><span>' + name + '</span></span>' + note + '</span><span class="pair-result-tag">' + tag + '</span>';
                button.addEventListener('click', function () { selectPair(symbol); }); pairResults.appendChild(button);
            });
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
        pairSymbol = symbol; pair = pairLabel(symbol); syncSpreadSetting(); savedRangeKey = symbol === 'EURUSD' ? 'eurusd-chart-range-v1' : 'chart-range-v1-' + symbol; loadSecondaryTimeframe();
        loadIndicatorConfigurations();
        updatePairTitle();
        const progress = pairProgress[symbol];
        selectedTimeframe = progress && progress.timeframe || '1m';
        syncTimeframeButtons();
        document.querySelector('.app-title').textContent = pair + ' Candle Viewer';
        document.getElementById('chart-container').setAttribute('aria-label', pair + ' candlestick chart');
        document.getElementById('submit-pair').textContent = pair;
        const state = pairState[symbol];
        pendingPairCancelSymbol = previousPairWasLoaded && !(state && state.loaded) ? previousPairSymbol : null;
        allCandles = state ? state.candles : []; timeframeCandles = state ? state.tfCandles : []; visibleCandleCount = state ? state.visible : 0; hasLoadedRange = !!(state && state.loaded);
        candlesticks.setData([]); if (allCandles.length && visibleCandleCount) renderVisibleCandles(true); else renderSecondaryPane(); playbackControls.hidden = !allCandles.length; updateOrderAvailability();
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
    pairSearch.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { closePairSearch(); return; }
        const options = Array.from(pairResults.querySelectorAll('.pair-result'));
        if (!options.length) return;
        const active = options.indexOf(document.activeElement);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const next = active < 0 ? (event.key === 'ArrowDown' ? 0 : options.length - 1) : (active + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length;
            options[next].focus();
        } else if (event.key === 'Enter' && active >= 0) {
            event.preventDefault(); options[active].click();
        }
    });
    pairResults.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { event.preventDefault(); closePairSearch(); pairSearch.focus(); return; }
        const options = Array.from(pairResults.querySelectorAll('.pair-result'));
        const active = options.indexOf(document.activeElement);
        if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && options.length) {
            event.preventDefault();
            const next = active < 0 ? (event.key === 'ArrowDown' ? 0 : options.length - 1) : (active + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length;
            options[next].focus();
        }
    });
    document.addEventListener('click', function (event) { if (!event.target.closest('#pair-search-wrap')) closePairSearch(); });
    renderPairHistory();
    updatePairTitle();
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
        account = JSON.parse(localStorage.getItem(accountKey)) || { balance: 100000, positions: [], markers: [], orders: [], history: [] };
        if (!Array.isArray(account.positions)) account.positions = account.position ? [{ ...account.position, side: 'buy', openedAt: Date.now() }] : [];
        if (!Array.isArray(account.markers)) account.markers = [];
        if (!Array.isArray(account.orders)) account.orders = [];
        if (!Array.isArray(account.history)) account.history = [];
        if (!Number.isFinite(account.balance)) throw new Error('Invalid account');
    } catch (error) {
        account = { balance: 100000, positions: [], markers: [], orders: [], history: [] };
    }
    let selectedSide = null;
    let selectedOrderType = 'market';
    const isNewAccount = !account.executionSettings;
    const priorSpreadSettings = account.executionSettings?.spread || (() => {
        try { return JSON.parse(localStorage.getItem('pair-spreads-v1')) || {}; } catch (_) { return {}; }
    })();
    const spreadPips = Object.fromEntries(Object.entries(priorSpreadSettings).map(([symbol, value]) => {
        const key = String(symbol).replace('/', '');
        const pip = key.endsWith('JPY') ? 0.01 : 0.0001;
        return [key, account.executionSettings?.spread_unit === 'pips' ? Number(value) : Number(value) / pip];
    }));
    const executionSettings = account.executionSettings = { ...DEFAULT_EXECUTION_SETTINGS, ...(account.executionSettings || {}),
        commission: { ...DEFAULT_EXECUTION_SETTINGS.commission, ...(account.executionSettings?.commission || {}) },
        slippage: { ...DEFAULT_EXECUTION_SETTINGS.slippage, ...(account.executionSettings?.slippage || {}) },
        spread: spreadPips, spread_unit: 'pips' };
    let selectedExecutionPreset = account.executionPreset || (isNewAccount ? 'Retail standard' : 'Custom');
    if (!Array.isArray(account.latencyQueue)) account.latencyQueue = [];
    function getSpread(symbol) {
        const key = String(symbol).replace('/', '');
        const pipSize = key.endsWith('JPY') ? 0.01 : 0.0001;
        const pips = Number.isFinite(executionSettings.spread[key]) ? executionSettings.spread[key] : (EXECUTION_PRESETS[selectedExecutionPreset]?.spread_pips || 0);
        return pips * pipSize;
    }
    function syncSpreadSetting() {
        spreadPairName.textContent = pair;
        spreadInput.value = String(executionSettings.spread[pairSymbol] ?? (EXECUTION_PRESETS[selectedExecutionPreset]?.spread_pips || 0));
    }
    syncSpreadSetting();
    spreadInput.addEventListener('change', function () {
        const value = Number(spreadInput.value);
        if (!Number.isFinite(value) || value < 0) { syncSpreadSetting(); return; }
        const previous = executionSettings.spread[pairSymbol];
        executionSettings.spread[pairSymbol] = value;
        selectedExecutionPreset = 'Custom'; presetInput.value = selectedExecutionPreset; presetName.textContent = 'Custom'; account.executionPreset = selectedExecutionPreset;
        persistExecutionSettings().then(function (valid) { if (!valid) { executionSettings.spread[pairSymbol] = previous; syncSpreadSetting(); } renderAccount(); });
    });
    async function persistExecutionSettings() {
        try {
            const response = await fetch('/api/execution-settings/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ executionSettings: executionSettings }) });
            if (!response.ok) return false;
            localStorage.setItem(accountKey, JSON.stringify(account));
            return true;
        } catch (_) { return false; }
    }
    function validateExecutionSettings() {
        const model = commissionModelInput.value, amount = Number(commissionAmountInput.value);
        const slipModel = slippageModelInput.value, slipAmount = Number(slippageAmountInput.value), seed = Number(slippageSeedInput.value);
        const latency = Number(latencyInput.value), jitter = Number(jitterInput.value);
        if (!['per_lot', 'per_million', 'percent'].includes(model) || !Number.isFinite(amount) || amount < 0 || amount > 1000000 ||
            !['fixed', 'random', 'volatility'].includes(slipModel) || !Number.isFinite(slipAmount) || slipAmount < 0 || slipAmount > (slipModel === 'volatility' ? 1 : 100) || !Number.isSafeInteger(seed) ||
            !Number.isSafeInteger(latency) || latency < 0 || latency > 86400000 || !Number.isSafeInteger(jitter) || jitter < 0 || jitter > 86400000 || !['fill_at_last_close', 'cancel_order'].includes(latencyEndInput.value)) return false;
        executionSettings.commission = { model: model, amount: amount };
        executionSettings.slippage = { model: slipModel, amount: slipAmount, seed: seed };
        executionSettings.latency_ms = latency; executionSettings.jitter_ms = jitter; executionSettings.end_of_data = latencyEndInput.value;
        selectedExecutionPreset = 'Custom'; presetInput.value = selectedExecutionPreset; presetName.textContent = 'Custom'; account.executionPreset = selectedExecutionPreset;
        return true;
    }
    commissionModelInput.value = executionSettings.commission.model;
    commissionAmountInput.value = String(executionSettings.commission.amount);
    slippageModelInput.value = executionSettings.slippage.model; slippageAmountInput.value = String(executionSettings.slippage.amount); slippageSeedInput.value = String(executionSettings.slippage.seed);
    latencyInput.value = String(executionSettings.latency_ms || 0); jitterInput.value = String(executionSettings.jitter_ms || 0); latencyEndInput.value = executionSettings.end_of_data || 'fill_at_last_close';
    presetInput.value = selectedExecutionPreset;
    presetName.textContent = selectedExecutionPreset;
    function applyExecutionPreset(name) {
        const preset = EXECUTION_PRESETS[name]; if (!preset) return;
        executionSettings.spread = {};
        executionSettings.commission = { ...preset.commission };
        executionSettings.slippage = { ...preset.slippage };
        executionSettings.latency_ms = preset.latency_ms; executionSettings.jitter_ms = preset.jitter_ms; executionSettings.end_of_data = preset.end_of_data;
        executionSettings.spread[pairSymbol] = preset.spread_pips;
        selectedExecutionPreset = name; account.executionPreset = name; presetName.textContent = name;
        commissionModelInput.value = preset.commission.model; commissionAmountInput.value = String(preset.commission.amount);
        slippageModelInput.value = preset.slippage.model; slippageAmountInput.value = String(preset.slippage.amount); slippageSeedInput.value = String(preset.slippage.seed);
        latencyInput.value = String(preset.latency_ms); jitterInput.value = '0'; latencyEndInput.value = preset.end_of_data;
        syncSpreadSetting(); persistExecutionSettings(); renderAccount();
    }
    presetInput.addEventListener('change', () => applyExecutionPreset(presetInput.value));
    [commissionModelInput, commissionAmountInput, slippageModelInput, slippageAmountInput, slippageSeedInput, latencyInput, jitterInput, latencyEndInput].forEach(function (input) { input.addEventListener('change', async function () {
        const previous = JSON.parse(JSON.stringify(executionSettings));
        if (!validateExecutionSettings() || !await persistExecutionSettings()) {
            account.executionSettings = Object.assign(executionSettings, previous);
            commissionModelInput.value = executionSettings.commission.model; commissionAmountInput.value = String(executionSettings.commission.amount); slippageModelInput.value = executionSettings.slippage.model; slippageAmountInput.value = String(executionSettings.slippage.amount); slippageSeedInput.value = String(executionSettings.slippage.seed); latencyInput.value = String(executionSettings.latency_ms || 0); jitterInput.value = String(executionSettings.jitter_ms || 0); latencyEndInput.value = executionSettings.end_of_data || 'fill_at_last_close';
            orderStatus.textContent = 'Execution settings were invalid or could not be validated by the server.';
        }
    }); });
    const executionEngine = function () {
        const engine = new ExecutionEngine(account, { pair: pair, convertToUsd: convertQuoteToUsd, getSpread: getSpread, executionSettings: executionSettings, executionPreset: selectedExecutionPreset, makeSnapshot: function (position, price, closedAt) { return localStorage.getItem(snapshotsKey) === 'true' ? makeTradeSnapshot(position, price, closedAt) : null; } });
        engine.candleIndex = visibleCandleCount;
        return engine;
    };
    if (isNewAccount) applyExecutionPreset('Retail standard');
    draftOrderId = (account.orders.find(function (o) { return o.status === 'draft'; }) || {}).id || null;

    function money(value) { return '$' + Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function latestPrice() { return visibleCandleCount ? allCandles[visibleCandleCount - 1].close : 0; }
    function convertQuoteToUsd(amount, currency) {
        const priceFor = function (symbol) {
            const state = pairState[symbol];
            const candles = symbol === pairSymbol ? allCandles : state && state.candles;
            return candles && candles.length ? candles[candles.length - 1].close : null;
        };
        return quoteToUsd(amount, currency, priceFor);
    }
    function pnl(position, price) { return convertQuoteToUsd((position.side === 'buy' ? price - position.entryPrice : position.entryPrice - price) * position.units, (position.pair || pair).replace('/', '').slice(3)); }
    function marginFor(units, price) { return executionEngine().marginFor(units, price); }
    function freeMargin(account, price) {
        return executionEngine().freeMargin(price);
    }
    function orderHasMargin(units, price) {
        return executionEngine().requiredMargin(units, price) <= freeMargin(account, latestPrice());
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
        toastQueue.push({ title: title, details: fields.join(' Ã‚Â· ') });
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
        const pendingExitRows = account.latencyQueue.filter(function (item) { return item.kind === 'exit'; }).map(function (item) {
            const position = account.positions.find(function (candidate) { return candidate.id === item.positionId; });
            return position ? { id: 'latency-exit-' + position.id, positionId: position.id, side: position.side, units: position.units, entryPrice: position.entryPrice, fillTime: item.fillTime, reason: item.reason, status: 'pending (latency)', exitQueue: true } : null;
        }).filter(Boolean);
        const rows = accountView === 'orders' ? account.orders.filter(function (o) { return o.status !== 'closed'; }).concat(pendingExitRows) : accountView === 'history' ? account.history.slice().reverse() : account.positions;
        if (!rows.length) {
            const empty = document.createElement('p'); empty.className = 'empty-positions'; empty.textContent = accountView === 'history' ? 'No completed trades' : 'No open positions'; positionsList.appendChild(empty);
        }
        if (accountView === 'orders' && !rows.length) positionsList.firstChild.textContent = 'No outstanding orders';
        rows.forEach(function (p) {
            if (accountView === 'history') {
                const row = document.createElement('article'); row.className = 'position-row history-row';
                if (p.kind === 'order-rejected' || p.kind === 'order-canceled') {
                    row.textContent = (p.kind === 'order-rejected' ? 'Order rejected' : 'Order canceled') + ' Ã‚Â· ' + (p.pair || '') + ' Ã‚Â· ' + (p.reason || '');
                    positionsList.appendChild(row); return;
                }
                const result = p.pnl >= 0 ? 'Gain' : 'Loss';
                const fill = p.fill || {}, entryFill = fill.entry || {};
                row.title = 'Gross P&L: ' + (Number(p.grossPnl ?? p.pnl) >= 0 ? '+' : '-') + money(p.grossPnl ?? p.pnl) + '\nNet P&L: ' + (Number(p.netPnl ?? p.pnl) >= 0 ? '+' : '-') + money(p.netPnl ?? p.pnl) + '\nCommission: ' + money(p.commission || 0) + '\nEntry raw: ' + Number(entryFill.raw_price ?? p.entryPrice).toFixed(6) + ', spread: ' + Number(entryFill.spread_cost || 0).toFixed(6) + ', slippage: ' + Number(entryFill.slippage_cost || 0).toFixed(6) + ' (' + money(entryFill.slippage_cost_account || 0) + '), latency: ' + Number(entryFill.latency_ms || 0) + 'ms, final: ' + Number(entryFill.final_price ?? p.entryPrice).toFixed(6) + '\nExit raw: ' + Number(fill.raw_price ?? p.exitPrice).toFixed(6) + ', spread: ' + Number(fill.spread_cost || 0).toFixed(6) + ', slippage: ' + Number(fill.slippage_cost || 0).toFixed(6) + ' (' + money(fill.slippage_cost_account || 0) + '), latency: ' + Number(fill.latency_ms || 0) + 'ms, final: ' + Number(fill.final_price ?? p.exitPrice).toFixed(6);
                row.innerHTML = '<strong>' + p.pair + '</strong><span>' + new Date(p.openedAt).toLocaleString() + '</span><span>' + p.units.toLocaleString() + ' units</span><span>Trade ' + money(p.tradeValue) + '</span><span>' + p.accountPercent.toFixed(2) + '% account</span><span>Entry ' + Number(p.entryPrice).toFixed(6) + ' Ã‚Â· Exit ' + Number(p.exitPrice).toFixed(6) + '</span><span>Gross ' + (Number(p.grossPnl ?? p.pnl) >= 0 ? '+' : '-') + money(p.grossPnl ?? p.pnl) + '</span><strong class="pnl ' + (p.pnl >= 0 ? 'positive' : 'negative') + '">' + (p.pnl >= 0 ? '+' : '-') + money(p.pnl) + ' net ' + result + '</strong>';
                positionsList.appendChild(row); return;
            }
            if (accountView === 'orders') {
                const side = p.side === 'buy' ? 'LONG' : 'SHORT';
            if (p.status === 'pending' || p.status === 'pending (latency)' || p.status === 'draft') {
                    const row = document.createElement('article'); row.className = 'position-row order-row';
                    const replayNow = visibleCandleCount ? allCandles[visibleCandleCount - 1].time * 1000 : Date.now();
                    const remaining = Math.max(0, Math.ceil((p.fillTime - replayNow) / 1000));
                    const label = p.exitQueue ? 'CLOSE ' + side + ' PENDING Ã‚Â· LATENCY' : side + (p.status === 'pending (latency)' ? ' PENDING Ã‚Â· LATENCY' : ' LIMIT');
                    row.innerHTML = '<strong class="position-side ' + p.side + '">' + label + '</strong><span>' + p.units.toLocaleString() + ' ' + pair + '</span>' + (p.exitQueue ? '<span>' + (p.reason || 'manual') + '</span>' : '<span>@ ' + p.entryPrice.toFixed(6) + '</span>') + (p.status === 'pending (latency)' ? '<span>' + remaining + 's remaining</span>' : '') + '<button type="button" class="cancel-order">Cancel</button>';
                    row.querySelector('.cancel-order').addEventListener('click', function () {
                        if (p.exitQueue) executionEngine().cancelClose(p.positionId);
                        else { executionEngine().cancelOrder(p.id); if (draftOrderId === p.id) draftOrderId = null; }
                        renderAccount();
                    });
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
            if (focusedPane > 0) {
                const panel = chartPanels[focusedPane - 1];
                if (!panel || button.dataset.timeframe === panel.timeframe) return;
                panel.timeframe = button.dataset.timeframe;
                panel.input.value = panel.timeframe;
                savePanelTimeframe(panel);
                syncTimeframeButtons();
                renderSecondaryPane(true);
                return;
            }
            if (button.dataset.timeframe === selectedTimeframe) return;
            selectedTimeframe = button.dataset.timeframe;
            syncTimeframeButtons();
            if (!hasLoadedRange) return;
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
            const sideColor=activeAppearance.colors[o.side]; const color=draft?sideColor:sideColor+'99';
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
            const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'limit-cancel-x'; cancel.setAttribute('aria-label', 'Cancel limit order'); cancel.title = 'Cancel order'; cancel.textContent = 'Ãƒâ€”';
            cancel.addEventListener('click', function () { executionEngine().cancelOrder(o.id); if (draftOrderId === o.id) draftOrderId = null; renderAccount(); });
            action.prepend(cancel);
            chartStage.appendChild(action);
            chartStage.appendChild(bar);
            overlayItems.push({ order: o, kind: 'entry', els: [bar, action] });
            const riskHandles = [];
            [['TP', 'takeProfit'], ['SL', 'stopLoss']].forEach(function (item) {
                const zone = document.createElement('div'); zone.className = 'risk-zone ' + item[0].toLowerCase();
                const handle = document.createElement('button'); handle.type = 'button'; handle.className = 'limit-risk-handle ' + item[0].toLowerCase(); handle.textContent = item[0]; handle.title = 'Drag to set ' + (item[0] === 'TP' ? 'take profit' : 'stop loss');
                const pnlLabel = document.createElement('span'); pnlLabel.className = 'risk-pnl ' + item[0].toLowerCase(); handle.appendChild(pnlLabel);
                const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'risk-clear-x limit-risk-clear'; clear.textContent = 'Ãƒâ€”'; clear.title = 'Remove ' + (item[0] === 'TP' ? 'take profit' : 'stop loss'); clear.setAttribute('aria-label', clear.title);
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
            const line = candlesticks.createPriceLine({ price: position.entryPrice, color: activeAppearance.colors[position.side], lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: true, title: position.side === 'buy' ? 'LONG' : 'SHORT' });
            positionLines.push(line);
            Object.defineProperty(position, '_riskLines', { value: {}, configurable: true, writable: true });
            [['takeProfit', '#16a34a', 'TP'], ['stopLoss', '#f97316', 'SL']].forEach(function (risk) {
                if (!position[risk[0]]) return;
                const riskLine = candlesticks.createPriceLine({ price: position[risk[0]], color: risk[1], lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, axisLabelVisible: true, title: risk[2] });
                position._riskLines[risk[0]] = riskLine; positionLines.push(riskLine);
            });
            const level = document.createElement('div'); level.className = 'position-level ' + (position.side === 'buy' ? 'long' : 'short');
            const info = document.createElement('div'); info.className = 'position-info';
            let riskHoverTimer = null;
            const close = document.createElement('button'); close.type = 'button'; close.className = 'position-x'; close.setAttribute('aria-label', 'Close position'); close.title = 'Close position'; close.textContent = 'Ãƒâ€”';
            close.addEventListener('click', function () { closePosition(position, latestPrice()); });
            const side = document.createElement('strong'); side.className = 'position-direction ' + position.side; side.textContent = position.side === 'buy' ? 'LONG' : 'SHORT';
            const units = document.createElement('span'); units.className = 'position-units';
            const profit = document.createElement('strong'); profit.className = 'position-live-pnl';
            info.append(close, side, units, profit); level.appendChild(info); chartStage.appendChild(level);
            const controls = [];
            [['TP', 'takeProfit'], ['SL', 'stopLoss']].forEach(function (entry) {
                const handle = document.createElement('button'); handle.type = 'button'; handle.className = 'position-risk-handle ' + entry[0].toLowerCase(); handle.textContent = entry[0]; handle.title = 'Drag to set ' + (entry[0] === 'TP' ? 'take profit' : 'stop loss');
                handle.addEventListener('pointerdown', function (event) { dragPositionRisk(event, position, entry[1], handle, line); });
                const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'risk-clear-x position-risk-clear'; clear.textContent = 'Ãƒâ€”'; clear.title = 'Remove ' + (entry[0] === 'TP' ? 'take profit' : 'stop loss'); clear.setAttribute('aria-label', clear.title);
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
        event.preventDefault(); event.stopPropagation(); handle.classList.add('is-dragging');
        const rect = container.getBoundingClientRect();
        function move(e) {
            if (e.pointerId !== event.pointerId) return;
            // Keep the drag active anywhere in the window, while mapping only its
            // vertical coordinate to price and clamping at the chart's edges.
            const y = Math.max(0, Math.min(container.clientHeight, e.clientY - rect.top));
            const raw = candlesticks.coordinateToPrice(y);
            if (raw === null) return;
            const distance = Math.abs(raw - position.entryPrice);
            let value;
            if (distance < 0.000002) value = null;
            else {
                const isTp = field === 'takeProfit';
                const aboveEntry = position.side === 'buy' ? isTp : !isTp;
                const constrained = aboveEntry ? Math.max(raw, position.entryPrice + 0.000002) : Math.min(raw, position.entryPrice - 0.000002);
                value = Number(constrained.toFixed(6));
            }
            executionEngine().updatePositionRisk(position.id, { [field]: value });
            // Keep the chart scale stable during the gesture; changing a price line
            // on every pointer event can rescale the chart and make the handle lag.
            syncOverlays();
        }
        function finish(e) {
            if (e.pointerId !== event.pointerId) return;
            handle.classList.remove('is-dragging');
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', finish); window.removeEventListener('pointercancel', finish);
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
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', finish); window.addEventListener('pointercancel', finish);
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
                        handle.style.transform = 'translateY(-50%)';
                        const clear = handle.nextElementSibling;
                        clear.style.top = (riskY - y) + 'px';
                        clear.style.right = (76 + handle.offsetWidth + 4) + 'px';
                        clear.style.display = '';
                    } else clear.style.display = 'none';
                } else { handle.style.removeProperty('top'); handle.style.removeProperty('transform'); handle.nextElementSibling.style.display = 'none'; }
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
                executionEngine().updateOrder(order.id, type === 'TP' ? { takeProfit: normalized } : { stopLoss: normalized });
                const y = candlesticks.priceToCoordinate(normalized);
                if (y === null) return;
                handle.style.top = y + 'px';
                if (line) line.applyOptions({ price: normalized });
                if (zone) { const entryY = candlesticks.priceToCoordinate(order.entryPrice); if (entryY !== null) { zone.style.top = Math.min(entryY, y) + 'px'; zone.style.height = Math.max(1, Math.abs(entryY - y)) + 'px'; } }
                pnlLabel.textContent = order[field] ? signedMoney(projectedPnl(order, normalized)) : '';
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
                let value;
                if (distance < 0.000002) value = null;
                else {
                    const isTp = type === 'TP';
                    const aboveEntry = order.side === 'buy' ? isTp : !isTp;
                    const constrained = aboveEntry ? Math.max(rawPrice, order.entryPrice + 0.000002) : Math.min(rawPrice, order.entryPrice - 0.000002);
                    value = Number(constrained.toFixed(6));
                }
                executionEngine().updateOrder(order.id, { [field]: value });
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
                const changes = { entryPrice: normalized };
                line.applyOptions({ price: normalized });
                if (order.takeProfit) changes.takeProfit = Number((order.takeProfit + delta).toFixed(6));
                if (order.stopLoss) changes.stopLoss = Number((order.stopLoss + delta).toFixed(6));
                executionEngine().updateOrder(order.id, changes);
                if (order._riskLines && order._riskLines.TP) order._riskLines.TP.applyOptions({ price: order.takeProfit });
                if (order._riskLines && order._riskLines.SL) order._riskLines.SL.applyOptions({ price: order.stopLoss });
                const y = candlesticks.priceToCoordinate(normalized);
                if (y !== null) handle.style.top = y + 'px';
                updateLimitLabels(order);
                syncOverlays();
            }
            function finish(e) {
                if (e.pointerId !== event.pointerId) return;
                handle.removeEventListener('pointermove', move);
                handle.removeEventListener('pointerup', finish);
                handle.removeEventListener('pointercancel', finish);
                renderAccount();
            }
            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', finish);
            handle.addEventListener('pointercancel', finish); event.preventDefault();
        });
    }
    function confirmLimit(order) {
        if (order.status !== 'draft') return;
        const input = chartStage.querySelector('.limit-units');
        const units = input ? Number(input.value) : Number(order.units);
        if (!Number.isSafeInteger(units) || units < 1) { orderStatus.textContent = 'Enter a whole number of units greater than zero.'; return; }
        const candle = allCandles[visibleCandleCount - 1];
        const result = executionEngine().placeOrder({ id: order.id, side: order.side, units, type: 'limit', price: order.entryPrice, takeProfit: order.takeProfit, stopLoss: order.stopLoss, candle, timestamp: Date.now(), isLast: visibleCandleCount >= allCandles.length });
        if (!result.ok) { orderStatus.textContent = result.reason === 'insufficient-margin' ? 'Order rejected: required margin exceeds free margin.' : 'Limit order could not be placed.'; return; }
        draftOrderId = null;
        orderStatus.textContent = (order.side === 'buy' ? 'Buy' : 'Sell') + ' limit confirmed at ' + order.entryPrice.toFixed(6) + '.';
        if (result.events.some(event => event.type === 'canceled')) orderStatus.textContent = 'Limit order canceled because its latency expires beyond the replay data.';
        else if (result.events.some(event => event.type === 'fill')) showToast('Order filled', order, result.events[0].price);
        else showToast(order.status === 'pending (latency)' ? 'Order queued' : 'Order placed', order, order.entryPrice);
        renderAccount(); renderMarkers();
    }
    function createDraftLimit(side, price, units, takeProfit, stopLoss) {
        if (!visibleCandleCount) { orderStatus.textContent = 'Load candles before creating a limit order.'; return; }
        if (draftOrderId) { orderStatus.textContent = 'Confirm or cancel the current limit order first.'; return; }
        const entry = Number(Number(price).toFixed(6));
        if (!Number.isFinite(entry) || entry <= 0) { orderStatus.textContent = 'Enter a valid limit price.'; return; }
        const order = executionEngine().createDraftOrder({ id: Date.now() + Math.random(), side: side, units: units, price: entry, takeProfit: takeProfit || null, stopLoss: stopLoss || null });
        draftOrderId = order.id;
        accountView = 'orders';
        accountTabs.forEach(function (tab) { tab.classList.toggle('is-active', tab.dataset.view === 'orders'); });
        renderAccount();
        orderStatus.textContent = (side === 'buy' ? 'Buy' : 'Sell') + ' limit preview. Drag the entry and optionally add TP / SL, then confirm.';
    }
    function closePosition(position, price, message) {
        const candle = allCandles[Math.max(0, visibleCandleCount - 1)];
        const result = executionEngine().closePosition(position, price, candle, Date.now(), 'manual', visibleCandleCount >= allCandles.length);
        if (!result) return;
        if (result.type === 'queued') orderStatus.textContent = 'Close queued until ' + new Date(result.fillTime).toLocaleTimeString() + ' after latency.';
        else if (result.type === 'canceled') orderStatus.textContent = 'Close canceled because its latency expires beyond the replay data.';
        else {
            orderStatus.textContent = message || ((position.side === 'buy' ? 'Long' : 'Short') + ' closed at ' + result.price.toFixed(6) + '.');
            if (result.forcedAtEnd) orderStatus.textContent += ' Warning: forced at last close because the replay data ended.';
            showToast('Position closed', position, result.price, result.realizedPnl);
        }
        renderAccount(); renderMarkers();
    }
    function makeTradeSnapshot(position, exitPrice, closedAt) {
        try {
            const candles = timeframeCandles;
            if (!candles.length) return null;
            const openTime = (Number(position.replayOpenedAt) || Number(position.openedAt)) / 1000;
            const closeTime = (Number(closedAt) || Date.now()) / 1000;
            const nearest = time => {
                let low = 0, high = candles.length;
                while (low < high) { const mid = (low + high) >>> 1; if (candles[mid].time < time) low = mid + 1; else high = mid; }
                if (low === candles.length) return candles.length - 1;
                if (low && Math.abs(candles[low - 1].time - time) < Math.abs(candles[low].time - time)) return low - 1;
                return low;
            };
            const entry = nearest(openTime), exit = nearest(closeTime);
            const from = Math.max(0, Math.min(entry, exit) - 6), to = Math.min(candles.length, Math.max(entry, exit) + 7);
            const bars = candles.slice(from, to);
            const width = 1200, height = 560, pad = { left: 72, right: 28, top: 28, bottom: 48 };
            const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
            const ctx = canvas.getContext('2d');
            const lows = bars.map(c => c.low), highs = bars.map(c => c.high);
            let min = Math.min(...lows, position.entryPrice, exitPrice), max = Math.max(...highs, position.entryPrice, exitPrice);
            const extra = (max - min || Math.abs(max) * 0.001 || 1) * 0.08; min -= extra; max += extra;
            const plotW = width - pad.left - pad.right, plotH = height - pad.top - pad.bottom;
            const y = price => pad.top + (max - price) / (max - min) * plotH;
            ctx.fillStyle = '#101722'; ctx.fillRect(0, 0, width, height);
            ctx.font = '16px system-ui'; ctx.textBaseline = 'middle';
            for (let i = 0; i <= 4; i++) {
                const yy = pad.top + plotH * i / 4, value = max - (max - min) * i / 4;
                ctx.strokeStyle = '#293544'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pad.left, yy); ctx.lineTo(width - pad.right, yy); ctx.stroke();
                ctx.fillStyle = '#a9b6c7'; ctx.textAlign = 'right'; ctx.fillText(value.toFixed(5), pad.left - 12, yy);
            }
            const step = plotW / bars.length, bodyW = Math.max(3, Math.min(20, step * 0.66));
            bars.forEach((c, i) => {
                const x = pad.left + step * (i + 0.5), rising = c.close >= c.open, color = rising ? '#38c992' : '#f06b78';
                ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = Math.max(2, bodyW * 0.18);
                ctx.beginPath(); ctx.moveTo(x, y(c.high)); ctx.lineTo(x, y(c.low)); ctx.stroke();
                const top = y(Math.max(c.open, c.close)), bottom = y(Math.min(c.open, c.close));
                ctx.fillRect(x - bodyW / 2, top, bodyW, Math.max(3, bottom - top));
            });
            const mark = (index, price, label, color) => {
                const x = pad.left + step * (index - from + 0.5), yy = y(price);
                ctx.strokeStyle = color; ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pad.left, yy); ctx.lineTo(width - pad.right, yy); ctx.stroke(); ctx.setLineDash([]);
                ctx.fillStyle = color; ctx.fillRect(Math.min(width - 150, x + 10), Math.max(pad.top + 12, yy - 22), 132, 30);
                ctx.fillStyle = '#101722'; ctx.textAlign = 'left'; ctx.fillText(label + ' ' + price.toFixed(5), Math.min(width - 140, x + 16), Math.max(pad.top + 27, yy - 7));
                ctx.beginPath(); ctx.arc(x, yy, 7, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
            };
            mark(entry, position.entryPrice, 'ENTRY', '#73a7ff'); mark(exit, exitPrice, 'EXIT', '#ffd166');
            return canvas.toDataURL('image/jpeg', 0.76);
        } catch (_) { return null; }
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
        const result = executionEngine().placeOrder({ id: Date.now() + Math.random(), side: selectedSide, units, type: 'market', price, takeProfit: tp, stopLoss: sl, candle, timestamp: Date.now(), isLast: visibleCandleCount >= allCandles.length });
        if (!result.ok) { orderStatus.textContent = result.reason === 'insufficient-margin' ? 'Order rejected: required margin exceeds free margin.' : 'Order rejected.'; return; }
        const order = result.order;
        if (result.events.some(event => event.type === 'canceled')) { orderStatus.textContent = 'Market order canceled because its latency expires beyond the replay data.'; renderAccount(); return; }
        if (order.status === 'pending (latency)') {
            showToast('Order queued', order, price);
            orderStatus.textContent = 'Market order queued until ' + new Date(order.fillTime).toLocaleTimeString() + '.';
        } else {
            const fill = result.events[0];
            showToast('Order filled', order, fill.price);
            orderStatus.textContent = (selectedSide === 'buy' ? 'Long' : 'Short') + ' opened: ' + units + ' ' + pair + ' at ' + fill.price.toFixed(6) + '.';
        }
        renderAccount(); renderMarkers();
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
    const scaleModeKey = 'chart-price-scale-mode-v1';
    let logarithmicScale = false;
    function setPriceScaleMode(logarithmic) {
        logarithmicScale = logarithmic;
        const mode = logarithmic ? LightweightCharts.PriceScaleMode.Logarithmic : LightweightCharts.PriceScaleMode.Normal;
        chart.applyOptions({ rightPriceScale: { mode: mode } });
        scaleModeButton.textContent = logarithmic ? 'Log' : 'Linear';
        scaleModeButton.setAttribute('aria-pressed', String(logarithmic));
        scaleModeButton.title = 'Switch price scale to ' + (logarithmic ? 'linear' : 'logarithmic');
        try { localStorage.setItem(scaleModeKey, logarithmic ? 'log' : 'linear'); } catch (_) {}
        if (window.drawingChartIntegration) window.drawingChartIntegration.isLogScale = function () { return logarithmicScale; };
    }
    scaleModeButton.addEventListener('click', function () { setPriceScaleMode(!logarithmicScale); });
    try { setPriceScaleMode(localStorage.getItem(scaleModeKey) === 'log'); }
    catch (_) { setPriceScaleMode(false); }
    function applyChartTheme() {
        const c=activeAppearance.colors;
        chart.applyOptions({ layout:{background:{color:c.chartBg},textColor:c.sidebarText}, grid:{vertLines:{color:c.grid},horzLines:{color:c.grid}}, crosshair:{vertLine:{color:c.cursor},horzLine:{color:c.cursor}}, rightPriceScale:{borderColor:c.grid}, timeScale:{borderColor:c.grid} });
        chartPanels.forEach(function (panel) { panel.chart.applyOptions({ layout:{background:{color:c.chartBg},textColor:c.sidebarText}, grid:{vertLines:{color:c.grid},horzLines:{color:c.grid}}, crosshair:{vertLine:{color:c.cursor},horzLine:{color:c.cursor}}, rightPriceScale:{borderColor:c.grid}, timeScale:{borderColor:c.grid} }); });
    }
    applyChartTheme();
    candlesticks = chart.addCandlestickSeries({ priceFormat: { type: 'price', precision: 6, minMove: 0.000001 } });
    function panelTimeframeKey(panel) {
        return panel.index === 1
            ? 'chart-secondary-timeframe-v1:' + pairSymbol
            : 'chart-panel-timeframe-v1:' + panel.index + ':' + pairSymbol;
    }
    function loadSecondaryTimeframe() {
        chartPanels.forEach(function (panel) {
            try {
                const saved = localStorage.getItem(panelTimeframeKey(panel));
                if (timeframeButtons.some(button => button.dataset.timeframe === saved)) panel.timeframe = saved;
            } catch (_) {}
            panel.input.value = panel.timeframe;
        });
    }
    function savePanelTimeframe(panel) {
        try { localStorage.setItem(panelTimeframeKey(panel), panel.timeframe); } catch (_) {}
    }
    secondaryPanes.forEach(function (pane, index) {
        const panel = {
            index: index + 1,
            pane: pane,
            input: pane.querySelector('.panel-timeframe'),
            container: pane.querySelector('.panel-chart-container'),
            timeframe: '5m',
            visibleCandles: [],
            datasetKey: '',
        };
        panel.chart = LightweightCharts.createChart(panel.container, {
            width: Math.max(1, panel.container.clientWidth), height: Math.max(1, panel.container.clientHeight),
            layout: { background: { color: activeAppearance.colors.chartBg }, textColor: activeAppearance.colors.sidebarText },
            grid: { vertLines: { color: activeAppearance.colors.grid }, horzLines: { color: activeAppearance.colors.grid } },
            crosshair: { mode: LightweightCharts.CrosshairMode.Normal,
                vertLine: { color: activeAppearance.colors.cursor, width: 1, style: LightweightCharts.LineStyle.Dotted },
                horzLine: { color: activeAppearance.colors.cursor, width: 1, style: LightweightCharts.LineStyle.Dotted } },
            timeScale: { timeVisible: true, secondsVisible: false, borderColor: activeAppearance.colors.grid },
            rightPriceScale: { borderColor: activeAppearance.colors.grid },
        });
        panel.series = panel.chart.addCandlestickSeries({ priceFormat: { type: 'price', precision: 6, minMove: 0.000001 } });
        chartPanels.push(panel);
        panel.input.addEventListener('change', function () {
            focusChartPane(panel.index);
            panel.timeframe = panel.input.value;
            savePanelTimeframe(panel);
            syncTimeframeButtons();
            renderSecondaryPane(true);
        });
        pane.addEventListener('pointerdown', function () { focusChartPane(panel.index); });
        pane.addEventListener('focusin', function () { focusChartPane(panel.index); });
    });
    loadSecondaryTimeframe();
    function setPanelCount(count) {
        panelCount = Math.max(1, Math.min(4, count));
        chartStage.classList.remove('panel-count-1', 'panel-count-2', 'panel-count-3', 'panel-count-4');
        chartStage.classList.add('panel-count-' + panelCount);
        chartPanels.forEach(function (panel) { panel.pane.hidden = panel.index >= panelCount; });
        removePanelButton.disabled = panelCount === 1;
        addPanelButton.disabled = panelCount === 4;
        try { localStorage.setItem('chart-panel-count-v1', String(panelCount)); } catch (_) {}
        if (focusedPane >= panelCount) focusChartPane(0);
        renderSecondaryPane(true);
        requestAnimationFrame(function () {
            chart.resize(container.clientWidth, container.clientHeight);
            resizePanelCharts();
            resizeIndicatorCharts();
        });
    }
    removePanelButton.addEventListener('click', function () { setPanelCount(panelCount - 1); });
    addPanelButton.addEventListener('click', function () {
        setPanelCount(panelCount + 1);
        focusChartPane(panelCount - 1);
    });
    primaryPane.addEventListener('pointerdown', function () { focusChartPane(0); });
    primaryPane.addEventListener('focusin', function () { focusChartPane(0); });
    let panelCount = 1;
    try {
        const stored = Number(localStorage.getItem('chart-panel-count-v1'));
        panelCount = Number.isInteger(stored) && stored >= 1 && stored <= 4
            ? stored
            : localStorage.getItem('chart-layout-v1') === 'split' ? 2 : 1;
    } catch (_) {}
    setPanelCount(panelCount);
    window.drawingChartIntegration = { chart: chart, series: candlesticks, container: container, get symbol() { return pairSymbol; },
        isLogScale: function () { return logarithmicScale; },
        accountBalance: function () { return account.balance; }, currentPrice: latestPrice,
        quoteUsd: function () { return convertQuoteToUsd(1, pair.replace('/', '').slice(3)); },
        pipSize: function () { return pair.replace('/', '').endsWith('JPY') ? 0.01 : 0.0001; },
        money: money, interval: function () { return selectedTimeframe === '1m' ? 60 : selectedTimeframe === '5m' ? 300 : selectedTimeframe === '15m' ? 900 : selectedTimeframe === '1h' ? 3600 : selectedTimeframe === '4h' ? 14400 : 86400; },
        originalOptions: { handleScroll: chart.options().handleScroll, handleScale: chart.options().handleScale },
        placeTrade: function (spec) {
            const id='position-drawing-'+Date.now()+'-'+Math.floor(Math.random()*1e6), candle=visibleCandleCount?allCandles[visibleCandleCount-1]:null;
            const result=executionEngine().placeOrder({id:id,side:spec.side==='long'?'buy':'sell',units:spec.units,type:spec.type==='limit'?'limit':'market',price:spec.type==='limit'?spec.price:latestPrice(),stopLoss:spec.stopLoss,takeProfit:spec.takeProfit,candle:candle,timestamp:Date.now(),isLast:visibleCandleCount>=allCandles.length});
            if(!result.ok){orderStatus.textContent='Position drawing order rejected: '+result.reason+'.';return null;}
            renderAccount();renderMarkers();return {id:id};
        },
        updateTrade: function (id,sl,tp) {
            const position=account.positions.find(p=>p.id===id||p.orderId===id);
            if(position){position.stopLoss=sl;position.takeProfit=tp;const order=account.orders.find(o=>o.id===position.orderId);if(order){order.stopLoss=sl;order.takeProfit=tp;}renderAccount();return true;}
            const order=account.orders.find(o=>o.id===id&&(o.status==='pending'||o.status==='pending (latency)'));
            if(order){order.stopLoss=sl;order.takeProfit=tp;renderAccount();return true;}return false;
        },
        getTradeResult: function (id) { const result=account.history.find(h=>h.id==='position-'+id);return result?(Number(result.pnl)>=0?'Win':'Loss'):null; },
        getCandles: function () { return visibleChartCandles; }, getVisibleCandleCount: function () { return visibleChartCandles.length; },
        getDatasetKey: function () { return window.drawingDatasetKey || ''; } };
    window.dispatchEvent(new Event('drawing-chart-ready'));
    function applyCandleTheme() {
        const colors = activeAppearance.colors;
        candlesticks.applyOptions({ upColor: colors.candleUp, borderUpColor: colors.candleUp, wickUpColor: colors.candleUp, downColor: colors.candleDown, borderDownColor: colors.candleDown, wickDownColor: colors.candleDown });
        chartPanels.forEach(function (panel) { panel.series.applyOptions({ upColor: colors.candleUp, borderUpColor: colors.candleUp, wickUpColor: colors.candleUp, downColor: colors.candleDown, borderDownColor: colors.candleDown, wickDownColor: colors.candleDown }); });
    }
    applyCandleTheme();
    const indicatorDefaults = {
        sma: { params: { period: 20 }, colors: { value: '#f59e0b' } },
        ema: { params: { period: 20 }, colors: { value: '#2563eb' } },
        bollinger: { params: { period: 20, deviations: 2 }, colors: { upper: '#64748b', middle: '#2563eb', lower: '#64748b' } },
        rsi: { params: { period: 14 }, colors: { value: '#9333ea' } },
        macd: { params: { fast: 12, slow: 26, signal: 9 }, colors: { macd: '#2563eb', signal: '#f59e0b', histogram: '#16a34a' } },
    };
    const indicatorNames = { sma: 'SMA', ema: 'EMA', bollinger: 'Bollinger Bands', rsi: 'RSI', macd: 'MACD' };
    function indicatorStorageKey() { return 'technical-indicators-v1:' + pairSymbol; }
    function saveIndicatorConfigurations() {
        try { localStorage.setItem(indicatorStorageKey(), JSON.stringify(indicatorConfigurations)); } catch (_) {}
    }
    function loadIndicatorConfigurations() {
        try {
            const saved = JSON.parse(localStorage.getItem(indicatorStorageKey()) || '[]');
            indicatorConfigurations = Array.isArray(saved) ? saved.filter(item => item && indicatorDefaults[item.type] &&
                typeof item.id === 'string' && item.params && item.colors).map(item => ({
                    id: item.id, type: item.type, visible: item.visible !== false,
                    params: { ...indicatorDefaults[item.type].params, ...item.params },
                    colors: { ...indicatorDefaults[item.type].colors, ...item.colors },
                })) : [];
        } catch (_) { indicatorConfigurations = []; }
        renderIndicatorMenu();
        rebuildIndicatorVisuals();
    }
    function indicatorFields(type) {
        if (type === 'bollinger') return [['period', 'Period'], ['deviations', 'Std dev']];
        if (type === 'macd') return [['fast', 'Fast'], ['slow', 'Slow'], ['signal', 'Signal']];
        return [['period', 'Period']];
    }
    function indicatorColorNames(type) {
        if (type === 'bollinger') return ['upper', 'middle', 'lower'];
        if (type === 'macd') return ['macd', 'signal', 'histogram'];
        return ['value'];
    }
    function renderIndicatorMenu() {
        indicatorList.replaceChildren();
        indicatorConfigurations.forEach(config => {
            const row = document.createElement('div'); row.className = 'indicator-config';
            const title = document.createElement('strong'); title.textContent = indicatorNames[config.type]; row.appendChild(title);
            indicatorFields(config.type).forEach(([key, labelText]) => {
                const label = document.createElement('label'); label.textContent = labelText;
                const input = document.createElement('input'); input.type = 'number'; input.min = key === 'deviations' ? '0.1' : '1'; input.step = key === 'deviations' ? '0.1' : '1'; input.value = config.params[key];
                input.setAttribute('aria-label', indicatorNames[config.type] + ' ' + labelText);
                input.addEventListener('change', () => {
                    config.params[key] = Number(input.value);
                    saveIndicatorConfigurations(); rebuildIndicatorVisuals();
                });
                label.appendChild(input); row.appendChild(label);
            });
            indicatorColorNames(config.type).forEach(key => {
                const label = document.createElement('label'); label.title = (key === 'value' ? '' : key + ' ') + 'color';
                const input = document.createElement('input'); input.type = 'color'; input.value = config.colors[key];
                input.setAttribute('aria-label', indicatorNames[config.type] + ' ' + key + ' color');
                input.addEventListener('input', () => {
                    config.colors[key] = input.value;
                    const visual = indicatorVisuals.get(config.id);
                    if (visual) visual.series.forEach((series, index) => series.applyOptions({ color: Object.values(config.colors)[index] }));
                    saveIndicatorConfigurations();
                });
                label.appendChild(input); row.appendChild(label);
            });
            const enabledLabel = document.createElement('label'); enabledLabel.className = 'indicator-enabled'; enabledLabel.title = 'Show indicator';
            const enabled = document.createElement('input'); enabled.type = 'checkbox'; enabled.checked = config.visible; enabled.setAttribute('aria-label', 'Show ' + indicatorNames[config.type]);
            enabled.addEventListener('change', () => { config.visible = enabled.checked; saveIndicatorConfigurations(); rebuildIndicatorVisuals(); });
            enabledLabel.appendChild(enabled); row.appendChild(enabledLabel);
            const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'indicator-remove'; remove.textContent = '×'; remove.title = 'Remove ' + indicatorNames[config.type]; remove.setAttribute('aria-label', remove.title);
            remove.addEventListener('click', () => { indicatorConfigurations = indicatorConfigurations.filter(item => item.id !== config.id); saveIndicatorConfigurations(); renderIndicatorMenu(); rebuildIndicatorVisuals(); });
            row.appendChild(remove); indicatorList.appendChild(row);
        });
    }
    function addIndicator(type) {
        const defaults = indicatorDefaults[type];
        if (!defaults) return;
        indicatorConfigurations.push({ id: 'indicator-' + Date.now() + '-' + Math.floor(Math.random() * 1e6), type, visible: true,
            params: { ...defaults.params }, colors: { ...defaults.colors } });
        saveIndicatorConfigurations(); renderIndicatorMenu(); rebuildIndicatorVisuals();
    }
    indicatorsToggle.addEventListener('click', () => {
        indicatorsMenu.hidden = !indicatorsMenu.hidden;
        indicatorsToggle.setAttribute('aria-expanded', String(!indicatorsMenu.hidden));
    });
    indicatorAddButton.addEventListener('click', () => addIndicator(indicatorTypeInput.value));
    document.addEventListener('click', event => {
        if (!event.target.closest('.indicators-wrap') && !indicatorsMenu.hidden) {
            indicatorsMenu.hidden = true; indicatorsToggle.setAttribute('aria-expanded', 'false');
        }
    });
    function removeIndicatorVisuals() {
        indicatorVisuals.forEach(visual => {
            visual.series.forEach(series => { try { chart.removeSeries(series); } catch (_) {} });
            if (visual.paneChart) visual.paneChart.remove();
        });
        indicatorVisuals.clear(); indicatorPaneHost.replaceChildren();
    }
    function rebuildIndicatorVisuals() {
        if (!chart || !candlesticks) return;
        removeIndicatorVisuals();
        const visibleOscillators = indicatorConfigurations.filter(item => item.visible && ['rsi', 'macd'].includes(item.type));
        indicatorPaneHost.hidden = visibleOscillators.length === 0;
        const paneHeight = visibleOscillators.length * 116;
        indicatorPaneHost.style.height = paneHeight + 'px';
        chartStage.style.setProperty('--indicator-height', paneHeight + 'px');
        indicatorConfigurations.forEach(config => {
            if (config.type === 'rsi' || config.type === 'macd') {
                if (!config.visible) return;
                const pane = document.createElement('section'); pane.className = 'indicator-pane';
                const title = document.createElement('span'); title.className = 'indicator-pane-title'; title.textContent = indicatorNames[config.type]; pane.appendChild(title);
                const host = document.createElement('div'); host.className = 'indicator-pane-chart'; pane.appendChild(host); indicatorPaneHost.appendChild(pane);
                const paneChart = LightweightCharts.createChart(host, {
                    width: host.clientWidth, height: 116,
                    layout: { background: { color: activeAppearance.colors.chartBg }, textColor: activeAppearance.colors.sidebarText },
                    grid: { vertLines: { color: activeAppearance.colors.grid }, horzLines: { color: activeAppearance.colors.grid } },
                    rightPriceScale: { borderColor: activeAppearance.colors.grid }, timeScale: { visible: false },
                    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
                });
                const series = config.type === 'rsi'
                    ? [paneChart.addLineSeries({ color: config.colors.value, lineWidth: 2, priceLineVisible: false })]
                    : [paneChart.addLineSeries({ color: config.colors.macd, lineWidth: 2, priceLineVisible: false }),
                        paneChart.addLineSeries({ color: config.colors.signal, lineWidth: 1, priceLineVisible: false }),
                        paneChart.addHistogramSeries({ base: 0, priceLineVisible: false, lastValueVisible: false })];
                if (config.type === 'rsi') {
                    series[0].createPriceLine({ price: 70, color: activeAppearance.colors.grid, lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, axisLabelVisible: false, title: '' });
                    series[0].createPriceLine({ price: 30, color: activeAppearance.colors.grid, lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, axisLabelVisible: false, title: '' });
                }
                indicatorVisuals.set(config.id, { series, paneChart, host, type: config.type });
            } else {
                const count = config.type === 'bollinger' ? 3 : 1;
                const series = Array.from({ length: count }, (_, index) => chart.addLineSeries({
                    color: Object.values(config.colors)[index], lineWidth: 1.5, priceLineVisible: false,
                }));
                series.forEach(item => item.applyOptions({ visible: config.visible }));
                indicatorVisuals.set(config.id, { series, type: config.type });
            }
        });
        refreshIndicatorSeries();
        const range = chart.timeScale().getVisibleRange();
        if (range) indicatorVisuals.forEach(visual => { if (visual.paneChart) { try { visual.paneChart.timeScale().setVisibleRange(range); } catch (_) {} } });
        resizeIndicatorCharts();
    }
    function mapIndicatorPoints(points, candles) {
        return points.map(point => ({ time: candles[point.time].time, value: point.value }));
    }
    function refreshIndicatorSeries() {
        const revealedCandles = visibleChartCandles.slice();
        indicatorConfigurations.forEach(config => {
            const visual = indicatorVisuals.get(config.id);
            if (!visual) return;
            try {
                const calculated = calculateIndicator(config.type, revealedCandles, config.params);
                if (config.type === 'bollinger') {
                    [calculated.upper, calculated.middle, calculated.lower].forEach((points, index) => visual.series[index].setData(mapIndicatorPoints(points, revealedCandles)));
                } else if (config.type === 'macd') {
                    visual.series[0].setData(mapIndicatorPoints(calculated.macd, revealedCandles));
                    visual.series[1].setData(mapIndicatorPoints(calculated.signal, revealedCandles));
                    visual.series[2].setData(mapIndicatorPoints(calculated.histogram, revealedCandles).map(point => ({
                        ...point, color: point.value >= 0 ? config.colors.histogram : activeAppearance.colors.sell,
                    })));
                } else visual.series[0].setData(mapIndicatorPoints(calculated.value, revealedCandles));
                visual.series.forEach(series => series.applyOptions({ visible: config.visible }));
                if (visual.paneChart && chart.timeScale().getVisibleRange()) {
                    try { visual.paneChart.timeScale().setVisibleRange(chart.timeScale().getVisibleRange()); } catch (_) {}
                }
            } catch (error) {
                visual.series.forEach(series => series.setData([]));
                console.warn('Indicator settings are invalid:', error.message);
            }
        });
    }
    chart.timeScale().subscribeVisibleTimeRangeChange(range => {
        if (!range) return;
        indicatorVisuals.forEach(visual => { if (visual.paneChart) { try { visual.paneChart.timeScale().setVisibleRange(range); } catch (_) {} } });
    });
    function resizeIndicatorCharts() {
        indicatorVisuals.forEach(visual => {
            if (visual.paneChart) {
                visual.paneChart.resize(visual.host.clientWidth, visual.host.clientHeight);
            }
        });
    }
    loadIndicatorConfigurations();
    appearanceChartReady = true;
    applyChartTheme();
    (function overlayLoop() { syncOverlays(); requestAnimationFrame(overlayLoop); }());
    chart.subscribeCrosshairMove(function (param) {
        syncCrosshairToPanels(param, 0);
        const point = param && param.point;
        if (!point || point.y < 0 || point.y > container.clientHeight || !visibleCandleCount) { positionLimitAdd(null); return; }
        positionLimitAdd(point.y, candlesticks.coordinateToPrice(point.y));
    });
    chartPanels.forEach(function (panel) {
        panel.chart.subscribeCrosshairMove(function (param) { syncCrosshairToPanels(param, panel.index); });
    });

    function buildTimeframeCandles(timeframe) {
        return aggregateCandles(allCandles, timeframe);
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

    function renderSecondaryPane() {
        const datasetKey = pairSymbol + ':' + (window.drawingDatasetKey || '');
        chartPanels.forEach(function (panel) {
            if (panel.index >= panelCount) return;
            const datasetChanged = panel.datasetKey !== datasetKey;
            const previousRange = datasetChanged ? null : panel.chart.timeScale().getVisibleRange();
            panel.visibleCandles = aggregateCandles(allCandles, panel.timeframe, visibleCandleCount);
            panel.series.setData(panel.visibleCandles);
            if (previousRange) { try { panel.chart.timeScale().setVisibleRange(previousRange); } catch (_) {} }
            else if (panel.visibleCandles.length) panel.chart.timeScale().fitContent();
            panel.datasetKey = datasetKey;
        });
    }

    function resizePanelCharts() {
        chartPanels.forEach(function (panel) {
            if (panel.index < panelCount && panel.container.clientWidth > 0 && panel.container.clientHeight > 0) {
                panel.chart.resize(panel.container.clientWidth, panel.container.clientHeight);
            }
        });
    }

    function timestampSeconds(time) {
        if (typeof time === 'number') return time;
        if (time && Number.isInteger(time.year)) return Date.UTC(time.year, time.month - 1, time.day) / 1000;
        return null;
    }

    function findCandleAtTime(candles, time) {
        let low = 0, high = candles.length;
        while (low < high) { const mid = (low + high) >>> 1; if (candles[mid].time < time) low = mid + 1; else high = mid; }
        return candles[low] && candles[low].time === time ? candles[low] : null;
    }

    function syncCrosshairToPanels(param, sourceIndex) {
        if (syncingCrosshair) return;
        const timestamp = timestampSeconds(param && param.time);
        if (!Number.isFinite(timestamp)) return;
        syncingCrosshair = true;
        try {
            if (sourceIndex !== 0) {
                const primaryTime = bucketStartSeconds(timestamp, selectedTimeframe);
                const primaryCandle = findCandleAtTime(visibleChartCandles, primaryTime);
                if (primaryCandle) chart.setCrosshairPosition(primaryCandle.close, primaryCandle.time, candlesticks);
                else chart.clearCrosshairPosition();
            }
            chartPanels.forEach(function (panel) {
                if (panel.index >= panelCount || panel.index === sourceIndex) return;
                const targetTime = bucketStartSeconds(timestamp, panel.timeframe);
                const candle = findCandleAtTime(panel.visibleCandles, targetTime);
                if (candle) panel.chart.setCrosshairPosition(candle.close, candle.time, panel.series);
                else panel.chart.clearCrosshairPosition();
            });
        } catch (_) {}
        syncingCrosshair = false;
    }

    function renderChartCursor(rebuild) {
        const partial = currentPartialCandle();
        if (!partial) { visibleChartCandles = []; candlesticks.setData([]); refreshIndicatorSeries(); renderSecondaryPane(); return; }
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
        refreshIndicatorSeries();
        renderSecondaryPane();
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
            return { time: marker.time, position: marker.side === 'buy' ? 'belowBar' : 'aboveBar', color: activeAppearance.colors[marker.side], shape: marker.side === 'buy' ? 'arrowUp' : 'arrowDown', text: (marker.side === 'buy' ? 'Buy ' : 'Sell ') + marker.units };
        }));
    }

    function renderVisibleCandles(rebuildChart) {
        renderChartCursor(Boolean(rebuildChart));
        // Historical playback honors optional exits once a candle crosses the level.
        const candle = allCandles[visibleCandleCount - 1];
        const engine = executionEngine();
        engine.candleIndex = visibleCandleCount - 1;
        engine.onCandle(candle, { isLast: visibleCandleCount >= allCandles.length }).forEach(function (event) {
            if (event.type === 'fill') {
                showToast('Order filled', event.order, event.price);
                if (event.forcedAtEnd) orderStatus.textContent = 'Warning: delayed order forced at the last close because the replay data ended.';
            } else if (event.type === 'rejected' || event.type === 'canceled') {
                orderStatus.textContent = event.type === 'rejected' ? 'Order rejected at fill: insufficient margin after price movement.' : 'Pending order canceled at end of replay data.';
            } else {
                const label = event.type === 'take-profit' ? 'take profit' : event.type === 'stop-loss' ? 'stop loss' : event.type === 'manual' ? 'manual close' : 'liquidation';
                orderStatus.textContent = (event.position.side === 'buy' ? 'Long' : 'Short') + ' closed at ' + event.price.toFixed(6) + ' by ' + label + '.';
                if (event.forcedAtEnd) orderStatus.textContent += ' Warning: forced at last close because the replay data ended.';
                showToast(event.type === 'take-profit' ? 'TP hit' : event.type === 'stop-loss' ? 'SL hit' : 'Positions liquidated', event.position, event.price, event.realizedPnl);
            }
        });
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
        resizePanelCharts();
        resizeIndicatorCharts();
    }

    new ResizeObserver(resizeChart).observe(container);
    chartPanels.forEach(function (panel) { new ResizeObserver(resizePanelCharts).observe(panel.container); });
    window.addEventListener('resize', resizeChart);
    window.setInterval(function () { if (account.positions.length) renderAccount(); }, 1000);

    async function fetchCandlePayload(start, end, timeframe) {
        const query = new URLSearchParams({ symbol: pairSymbol, start: start, end: end, tf: timeframe });
        const response = await fetch('/api/candles?' + query.toString());
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error && payload.error.message ? payload.error.message : 'The candle request failed.');
        return payload;
    }

    function loadTimeframe(timeframe, range, visibleRange) {
        if (!range.start || !range.end) return;
        timeframeCandles = buildTimeframeCandles(timeframe);
        pairProgress[pairSymbol] = Object.assign({}, pairProgress[pairSymbol] || {}, { timeframe: timeframe });
        try { localStorage.setItem(pairProgressKey, JSON.stringify(pairProgress)); } catch (_) {}
        rebuildSourceBucketTimes();
        renderChartCursor(true);
        renderMarkers();
        if (visibleRange) { try { chart.timeScale().setVisibleRange(visibleRange); } catch (_) {} }
        status.textContent = visibleCandleCount + ' of ' + allCandles.length + ' one-minute candles shown.';
        window.dispatchEvent(new CustomEvent('drawing-candles-changed'));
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
                renderSecondaryPane();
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
            const resumeProgress = progress && progress.start === start && progress.end === end;
            if (!resumeProgress) {
                executionEngine().cancelPairQueues(pairSymbol, 'replay-restarted');
            }
            visibleCandleCount = Math.min(resumeProgress ? progress.visible : initialCandleCount, allCandles.length);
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

