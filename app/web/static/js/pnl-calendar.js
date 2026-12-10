(function () {
    const pairSelect = document.getElementById('calendar-pair');
    const grid = document.getElementById('calendar-grid');
    const monthLabel = document.getElementById('month-label');
    const formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    applySavedAppearance();
    const allTrades = window.JournalTradeData.readTrades();
    let month = new Date();
    if (allTrades.length && Number.isFinite(Number(allTrades[allTrades.length - 1].closedAt))) month = new Date(Number(allTrades[allTrades.length - 1].closedAt));
    month.setDate(1);

    [...new Set(allTrades.map(t => t.pair).filter(Boolean))].sort().forEach(pair => {
        const option = document.createElement('option'); option.value = pair; option.textContent = pair; pairSelect.append(option);
    });
    document.getElementById('month-prev').addEventListener('click', () => moveMonth(-1));
    document.getElementById('month-next').addEventListener('click', () => moveMonth(1));
    pairSelect.addEventListener('change', render);
    render();

    function applySavedAppearance() {
        const themeKey = 'eurusd-dark-mode-v1';
        let appearance = null;
        try { appearance = JSON.parse(localStorage.getItem('eurusd-appearance-v1')); } catch (_) {}
        if (!appearance || !appearance.colors) {
            let dark = false;
            try { dark = localStorage.getItem(themeKey) === 'true'; } catch (_) {}
            appearance = { mode: dark ? 'dark' : 'light', colors: dark
                ? {sidebarBg:'#272a2e',sidebarText:'#e5e7eb',buy:'#3b82f6',sell:'#ef4444',accountBg:'#272a2e',accountText:'#e5e7eb',chartBg:'#202326',grid:'#41464c',cursor:'#94a3b8',candleUp:'#089981',candleDown:'#eeeeee'}
                : {sidebarBg:'#ffffff',sidebarText:'#172033',buy:'#2563eb',sell:'#dc2626',accountBg:'#ffffff',accountText:'#172033',chartBg:'#ffffff',grid:'#dfe3e8',cursor:'#64748b',candleUp:'#4c76ff',candleDown:'#000000'} };
        }
        const palettes = {
            darkPlus:{sidebarBg:'#090909',sidebarText:'#f5f5f5',buy:'#ff3b30',sell:'#dc2626',accountBg:'#080808',accountText:'#f5f5f5',chartBg:'#050505',grid:'#242424',cursor:'#a3a3a3',candleUp:'#00c853',candleDown:'#ff3b30'},
            midnight:{sidebarBg:'#0b1220',sidebarText:'#dbeafe',buy:'#38bdf8',sell:'#fb7185',accountBg:'#0f172a',accountText:'#dbeafe',chartBg:'#020617',grid:'#1e293b',cursor:'#94a3b8',candleUp:'#22d3ee',candleDown:'#fb7185'},
            ocean:{sidebarBg:'#102a30',sidebarText:'#d7f3f5',buy:'#14b8a6',sell:'#fb7185',accountBg:'#14343b',accountText:'#d7f3f5',chartBg:'#07191d',grid:'#25464b',cursor:'#94d5d8',candleUp:'#2dd4bf',candleDown:'#fb7185'},
            forest:{sidebarBg:'#17251d',sidebarText:'#ecfdf5',buy:'#34d399',sell:'#fb923c',accountBg:'#1b2d22',accountText:'#ecfdf5',chartBg:'#0b1710',grid:'#2b4636',cursor:'#a7c8b3',candleUp:'#22c55e',candleDown:'#fb923c'},
            sunset:{sidebarBg:'#2a1b24',sidebarText:'#fff1f2',buy:'#fb7185',sell:'#a78bfa',accountBg:'#33202a',accountText:'#fff1f2',chartBg:'#1b1217',grid:'#4b303d',cursor:'#d7aebd',candleUp:'#f472b6',candleDown:'#fb923c'},
            paper:{sidebarBg:'#fbf7ed',sidebarText:'#3f3427',buy:'#1d4ed8',sell:'#b91c1c',accountBg:'#fffdf7',accountText:'#3f3427',chartBg:'#fffdf7',grid:'#ded6c5',cursor:'#78716c',candleUp:'#15803d',candleDown:'#991b1b'}
        };
        const colors = appearance.tuffMode ? palettes.darkPlus : appearance.colors;
        const dark = !!appearance.tuffMode || ['dark','darkPlus','midnight','ocean','forest','sunset'].includes(appearance.mode);
        const paper = appearance.mode === 'paper' && !appearance.tuffMode;
        document.body.classList.toggle('dark-mode', dark);
        document.body.classList.toggle('tuff-mode', !!appearance.tuffMode);
        ['theme-dark','theme-dark-plus','theme-midnight','theme-ocean','theme-forest','theme-sunset','theme-paper'].forEach(name => document.body.classList.remove(name));
        const themeClass = appearance.mode === 'darkPlus' ? 'dark-plus' : appearance.mode;
        if (themeClass !== 'light' && themeClass !== 'dark') document.body.classList.add('theme-' + themeClass);
        if (appearance.mode === 'dark') document.body.classList.add('theme-dark');
        Object.entries(colors).forEach(([key, value]) => document.body.style.setProperty('--appearance-' + key.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), value));
        const ui = dark || paper ? {
            topbarBg: colors.sidebarBg, pageBg: paper ? '#f3eddf' : colors.chartBg,
            controlBg: paper ? '#f3eddf' : colors.grid, controlText: colors.sidebarText,
            mutedText: colors.cursor, border: colors.grid, inputBg: paper ? colors.accountBg : colors.chartBg,
            positive: colors.candleUp, negative: colors.candleDown
        } : {
            topbarBg:'#ffffff', pageBg:'#f6f8fb', controlBg:'#f3f5f8', controlText:'#344054',
            mutedText:'#64748b', border:'#dce2e9', inputBg:'#ffffff', positive:colors.candleUp, negative:colors.candleDown
        };
        Object.entries(ui).forEach(([key, value]) => document.body.style.setProperty('--appearance-' + key.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), value));
    }

    function moveMonth(amount) {
        month.setMonth(month.getMonth() + amount);
        document.querySelector('.calendar-panel').classList.remove('calendar-enter');
        requestAnimationFrame(() => { document.querySelector('.calendar-panel').classList.add('calendar-enter'); render(); });
    }
    function render() {
        const trades = window.JournalTradeData.readTrades(pairSelect.value);
        const daily = new Map();
        trades.forEach(t => {
            const date = new Date(Number(t.closedAt));
            if (!Number.isFinite(date.getTime())) return;
            const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
            const item = daily.get(key) || { pnl: 0, count: 0, trades: [] };
            item.pnl += Number(t.pnl) || 0; item.count++; item.trades.push(t); daily.set(key, item);
        });
        const year = month.getFullYear(), mon = month.getMonth();
        monthLabel.textContent = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(month);
        const monthTrades = trades.filter(t => { const d = new Date(Number(t.closedAt)); return d.getFullYear() === year && d.getMonth() === mon; });
        const monthNet = monthTrades.reduce((sum, t) => sum + (Number(t.pnl) || 0), 0);
        const monthDays = new Set(monthTrades.map(t => new Date(Number(t.closedAt)).getDate()));
        const total = document.getElementById('month-total'); total.textContent = signed(monthNet); total.className = monthNet < 0 ? 'is-negative' : 'is-positive';
        document.getElementById('month-active').textContent = `${monthDays.size} active ${monthDays.size === 1 ? 'day' : 'days'}`;
        document.getElementById('month-trades').textContent = `${monthTrades.length} closed ${monthTrades.length === 1 ? 'trade' : 'trades'}`;
        const max = Math.max(1, ...[...daily.values()].map(d => Math.abs(d.pnl)));
        document.getElementById('summary-fill').style.width = `${Math.min(100, Math.abs(monthNet) / max * 100)}%`;
        document.getElementById('summary-fill').classList.toggle('is-negative', monthNet < 0);

        grid.replaceChildren();
        const firstWeekday = (new Date(year, mon, 1).getDay() + 6) % 7;
        const count = new Date(year, mon + 1, 0).getDate();
        for (let i = 0; i < firstWeekday; i++) { const blank = document.createElement('div'); blank.className = 'calendar-day is-blank'; grid.append(blank); }
        for (let day = 1; day <= count; day++) {
            const cell = document.createElement('button'); cell.type = 'button'; cell.className = 'calendar-day';
            cell.style.setProperty('--day-index', String(day - 1 + firstWeekday));
            const result = daily.get(`${year}-${mon}-${day}`);
            const number = document.createElement('span'); number.className = 'day-number'; number.textContent = day; cell.append(number);
            if (result) {
                cell.classList.add(result.pnl >= 0 ? 'day-positive' : 'day-negative');
                const amount = document.createElement('strong'); amount.textContent = compact(result.pnl); cell.append(amount);
                const countLabel = document.createElement('small'); countLabel.textContent = `${result.count} ${result.count === 1 ? 'trade' : 'trades'}`; cell.append(countLabel);
                cell.title = result.trades.map(t => `${t.pair || 'Trade'} · ${signed(Number(t.pnl) || 0)}`).join('\n');
                cell.setAttribute('aria-label', `${monthLabel.textContent} ${day}: ${signed(result.pnl)}, ${result.count} trades`);
            } else { cell.classList.add('day-empty'); cell.setAttribute('aria-label', `${monthLabel.textContent} ${day}: no closed trades`); }
            grid.append(cell);
        }
        const visibleDays = [...daily.entries()].map(([key, data]) => ({ date: key.split('-').map(Number), ...data })).sort((a, b) => new Date(a.date[0], a.date[1], a.date[2]) - new Date(b.date[0], b.date[1], b.date[2]));
        const streaks = calculateStreaks(visibleDays);
        document.querySelector('#current-streak strong').textContent = `${streaks.current} days`;
        document.querySelector('#best-streak strong').textContent = `${streaks.best} days`;
        document.querySelector('#all-time-active strong').textContent = `${visibleDays.length} active days`;
        document.getElementById('calendar-empty').hidden = trades.length > 0;
    }
    function calculateStreaks(days) {
        let best = 0, run = 0;
        days.forEach(d => { run = d.pnl > 0 ? run + 1 : 0; best = Math.max(best, run); });
        let current = 0;
        for (let i = days.length - 1; i >= 0 && days[i].pnl > 0; i--) current++;
        return { best, current };
    }
    function compact(value) {
        const absolute = Math.abs(value), scaled = absolute >= 1e6 ? `${(absolute / 1e6).toFixed(2)}M` : absolute >= 1e3 ? `${(absolute / 1e3).toFixed(1)}K` : absolute.toFixed(0);
        return `${value < 0 ? '−' : '+'}$${scaled}`;
    }
    function signed(value) { return `${value < 0 ? '−' : '+'}${formatter.format(Math.abs(value))}`; }
})();
