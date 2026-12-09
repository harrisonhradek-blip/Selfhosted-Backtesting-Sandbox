(function () {
    const ACCOUNT_KEY = 'eurusd-paper-account-v1';
    const NOTES_KEY = 'trade-journal-notes-v1';
    const trades = readTrades();
    const account = readAccount();
    const notes = readNotes();
    const filter = document.getElementById('pair-filter');
    const statsEl = document.getElementById('journal-stats');
    const listEl = document.getElementById('trade-list');
    const chartEl = document.getElementById('equity-chart');
    const countEl = document.getElementById('trade-count');
    const drawdownEl = document.getElementById('drawdown-label');
    const themeKey = 'eurusd-dark-mode-v1';
    const appearanceKey = 'eurusd-appearance-v1';
    const snapshotsKey = 'eurusd-trade-snapshots-v1';
    const themeToggle = document.getElementById('journal-dark-mode-toggle');
    const snapshotsToggle = document.getElementById('journal-trade-snapshots-toggle');
    const settingsButton = document.getElementById('journal-settings-button');
    const settingsMenu = document.getElementById('journal-settings-menu');

    function applySavedAppearance() {
        let appearance = null;
        try { appearance = JSON.parse(localStorage.getItem(appearanceKey)); } catch (_) {}
        if (!appearance || !appearance.colors) {
            const dark = localStorage.getItem(themeKey) === 'true';
            appearance = {mode: dark ? 'dark' : 'light', colors: dark
                ? {sidebarBg:'#272a2e',sidebarText:'#e5e7eb',buy:'#3b82f6',sell:'#ef4444',accountBg:'#272a2e',accountText:'#e5e7eb',chartBg:'#202326',grid:'#41464c',cursor:'#94a3b8',candleUp:'#089981',candleDown:'#eeeeee'}
                : {sidebarBg:'#ffffff',sidebarText:'#172033',buy:'#2563eb',sell:'#dc2626',accountBg:'#ffffff',accountText:'#172033',chartBg:'#ffffff',grid:'#dfe3e8',cursor:'#64748b',candleUp:'#4c76ff',candleDown:'#000000'}};
        }
        const colors = appearance.colors;
        const darkModes = new Set(['dark','darkPlus','midnight','ocean','forest','sunset']);
        const dark = darkModes.has(appearance.mode);
        document.body.classList.toggle('dark-mode', dark);
        ['theme-dark','theme-dark-plus','theme-midnight','theme-ocean','theme-forest','theme-sunset','theme-paper'].forEach(name => document.body.classList.remove(name));
        if (appearance.mode !== 'light' && appearance.mode !== 'dark') document.body.classList.add('theme-'+appearance.mode);
        if (appearance.mode === 'dark') document.body.classList.add('theme-dark');
        Object.entries(colors).forEach(([key,value]) => document.body.style.setProperty('--appearance-'+key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),value));
        const ui = dark ? {
            topbarBg:colors.sidebarBg,pageBg:colors.chartBg,controlBg:colors.grid,controlHover:colors.grid,
            controlText:colors.sidebarText,mutedText:colors.cursor,border:colors.grid,inputBg:colors.chartBg,
            activeBg:colors.buy,positive:colors.candleUp,negative:colors.candleDown
        } : {
            topbarBg:'#ffffff',pageBg:'#f6f8fb',controlBg:'#f3f5f8',controlHover:'#e7ebf1',
            controlText:'#344054',mutedText:'#64748b',border:'#dce2e9',inputBg:'#ffffff',
            activeBg:colors.buy,positive:colors.candleUp,negative:colors.candleDown
        };
        Object.entries(ui).forEach(([key,value]) => document.body.style.setProperty('--appearance-'+key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),value));
        if (themeToggle) themeToggle.checked = dark;
    }

    try { themeToggle.checked = localStorage.getItem(themeKey) === 'true'; } catch (_) {}
    document.body.classList.toggle('dark-mode', themeToggle.checked);
    if (snapshotsToggle) {
        const menu = document.getElementById('journal-settings-menu');
        menu.appendChild(snapshotsToggle.closest('.theme-option'));
        try { snapshotsToggle.checked = localStorage.getItem(snapshotsKey) === 'true'; } catch (_) {}
        snapshotsToggle.addEventListener('change', () => {
            try {
                localStorage.setItem(snapshotsKey, String(snapshotsToggle.checked));
                if (!snapshotsToggle.checked) {
                    const account = readAccount();
                    (account.history || []).forEach(t => delete t.snapshot);
                    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
                    render();
                }
            } catch (_) {}
        });
    }
    themeToggle.addEventListener('change', () => {
        const lightPalette = {sidebarBg:'#ffffff',sidebarText:'#172033',buy:'#2563eb',sell:'#dc2626',accountBg:'#ffffff',accountText:'#172033',chartBg:'#ffffff',grid:'#dfe3e8',cursor:'#64748b',candleUp:'#4c76ff',candleDown:'#000000'};
        const darkPalette = {sidebarBg:'#272a2e',sidebarText:'#e5e7eb',buy:'#3b82f6',sell:'#ef4444',accountBg:'#272a2e',accountText:'#e5e7eb',chartBg:'#202326',grid:'#41464c',cursor:'#94a3b8',candleUp:'#089981',candleDown:'#eeeeee'};
        try {
            localStorage.setItem(themeKey, String(themeToggle.checked));
            localStorage.setItem(appearanceKey, JSON.stringify({mode:themeToggle.checked?'dark':'light',colors:themeToggle.checked?darkPalette:lightPalette}));
        } catch (_) {}
        applySavedAppearance();
    });
    let settingsCloseTimer;
    function setSettingsOpen(open) {
        window.clearTimeout(settingsCloseTimer);
        if (open) {
            settingsMenu.hidden = false;
            window.requestAnimationFrame(() => settingsMenu.classList.add('is-open'));
        } else {
            settingsMenu.classList.remove('is-open');
            settingsCloseTimer = window.setTimeout(() => { settingsMenu.hidden = true; }, 200);
        }
        settingsButton.setAttribute('aria-expanded', String(open));
    }
    settingsButton.addEventListener('click', () => setSettingsOpen(settingsMenu.hidden));
    document.addEventListener('click', event => {
        if (!event.target.closest('.journal-settings')) {
            setSettingsOpen(false);
        }
    });

    function readAccount() { try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY)) || {}; } catch (_) { return {}; } }
    function readTrades() { const a = readAccount(); return Array.isArray(a.history) ? a.history.filter(t => !t.kind).slice().sort((x, y) => Number(x.closedAt) - Number(y.closedAt)) : []; }
    function readNotes() { try { return JSON.parse(localStorage.getItem(NOTES_KEY)) || {}; } catch (_) { return {}; } }
    function persistNotes() { localStorage.setItem(NOTES_KEY, JSON.stringify(notes)); }
    function tradeId(t, index) { return String(t.id || ['legacy', t.pair, t.openedAt, t.closedAt, index].join('-')); }
    function money(n) { return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2}); }
    function date(n) { return Number.isFinite(Number(n)) ? new Date(Number(n)).toLocaleString() : '—'; }
    function selectedTrades() { const pair = filter.value; return trades.filter(t => pair === 'all' || t.pair === pair); }
    function stat(label, target, format, tone) {
        const box=document.createElement('div');box.className='journal-stat';const name=document.createElement('span');name.textContent=label;const val=document.createElement('strong');
        if (typeof target === 'string') val.textContent=target; else if (!Number.isFinite(target)) val.textContent='—'; else {
            val.textContent=format(0); if(tone)val.classList.add(tone(target));
            const started=performance.now(),duration=950;
            const tick=now=>{const p=Math.min(1,(now-started)/duration),ease=1-Math.pow(1-p,3);val.textContent=format(target*ease);if(p<1)requestAnimationFrame(tick);};requestAnimationFrame(tick);
        }
        box.append(name,val);return box;
    }

    [...new Set(trades.map(t => t.pair).filter(Boolean))].sort().forEach(pair => { const option=document.createElement('option');option.value=pair;option.textContent=pair;filter.appendChild(option); });
    filter.addEventListener('change', render);
    document.getElementById('export-csv').addEventListener('click', exportCsv);
    render();

    function render() {
        const rows = selectedTrades();
        const wins=rows.filter(t=>Number(t.pnl)>0), losses=rows.filter(t=>Number(t.pnl)<0);
        const net=rows.reduce((s,t)=>s+(Number(t.pnl)||0),0), grossWin=wins.reduce((s,t)=>s+Number(t.pnl),0), grossLoss=Math.abs(losses.reduce((s,t)=>s+Number(t.pnl),0));
        const spreadCost=rows.reduce((s,t)=>s+(Number(t.spreadCost)||0),0), slippageCost=rows.reduce((s,t)=>s+(Number(t.slippageCost)||0),0), commissionCost=rows.reduce((s,t)=>s+(Number(t.commission)||0),0);
        const gross=rows.reduce((s,t)=>s+(Number(t.grossPnl)||0),0), totalCosts=spreadCost+slippageCost+commissionCost;
        const rs=rows.filter(t=>Number(t.stopLoss)>0 && Number.isFinite(Number(t.entryPrice)) && Number(t.units)>0)
            .map(t=>Number(t.pnl)/(Number(t.riskAmount)>0?Number(t.riskAmount):(String(t.pair||'').replace('/','').slice(3)==='USD'?Math.abs(Number(t.entryPrice)-Number(t.stopLoss))*Number(t.units):NaN))).filter(Number.isFinite);
        statsEl.replaceChildren(
            stat('Win rate', rows.length ? wins.length/rows.length*100 : NaN, n=>n.toFixed(1)+'%'),
            stat('Profit factor', grossLoss ? grossWin/grossLoss : (grossWin ? '∞' : NaN), n=>n.toFixed(2)),
            stat('Expectancy', rows.length ? net/rows.length : NaN, n=>money(n)+' / trade', n=>n>=0?'positive':'negative'),
            stat('Average R', rs.length ? rs.reduce((s,r)=>s+r,0)/rs.length : NaN, n=>n.toFixed(2)+' R', n=>n>=0?'positive':'negative'),
            stat('Net P&L', net, n=>money(n), n=>n>=0?'positive':'negative')
        );
        const costSummary=document.createElement('div');costSummary.className='journal-cost-summary';
        costSummary.innerHTML='<strong>Execution costs</strong><span>Spread '+money(spreadCost)+'</span><span>Slippage '+money(slippageCost)+'</span><span>Commission '+money(commissionCost)+'</span><span>Total '+money(totalCosts)+' ('+(gross>0?(totalCosts/gross*100).toFixed(1):'—')+'% of gross profit)</span>';
        statsEl.appendChild(costSummary);
        const allPnl=trades.reduce((s,t)=>s+(Number(t.pnl)||0),0);
        const balance=Number(account.balance);const start=(Number.isFinite(balance)?balance:100000)-allPnl;
        const curve=[start]; rows.forEach(t=>curve.push(curve[curve.length-1]+(Number(t.pnl)||0)));
        const peakCurve=[];let peak=-Infinity,maxDd=0,maxDdPct=0;
        curve.forEach(v=>{peak=Math.max(peak,v);peakCurve.push(peak);const dd=peak-v;maxDd=Math.max(maxDd,dd);if(peak>0)maxDdPct=Math.max(maxDdPct,dd/peak*100);});
        drawdownEl.textContent=rows.length?'Max drawdown '+money(maxDd)+' ('+maxDdPct.toFixed(2)+'%)':'';
        drawEquity(curve);
        countEl.textContent=rows.length+' closed '+(rows.length===1?'trade':'trades')+(filter.value==='all'?'':' · '+filter.value);
        listEl.replaceChildren();
        if (!rows.length) { const empty=document.createElement('p');empty.className='journal-empty';empty.textContent='No closed trades for this pair yet.';listEl.appendChild(empty);return; }
        rows.slice().reverse().forEach((t, reverseIndex)=>{
            const index=trades.indexOf(t), key=tradeId(t,index), data=notes[key]||{};
            const row=document.createElement('article');row.className='trade-review';
            const fill=t.fill||{},entryFill=fill.entry||{};
            row.title='Gross P&L: '+(Number(t.grossPnl??t.pnl)>=0?'+':'-')+money(Number(t.grossPnl??t.pnl)||0)+' · Net P&L: '+(Number(t.netPnl??t.pnl)>=0?'+':'-')+money(Number(t.netPnl??t.pnl)||0)+' · Commission: '+money(Number(t.commission)||0)+' · Entry raw '+Number(entryFill.raw_price??t.entryPrice).toFixed(6)+' spread '+Number(entryFill.spread_cost||0).toFixed(6)+' slippage '+Number(entryFill.slippage_cost||0).toFixed(6)+' ('+money(entryFill.slippage_cost_account||0)+') final '+Number(entryFill.final_price??t.entryPrice).toFixed(6)+' · Exit raw '+Number(fill.raw_price??t.exitPrice).toFixed(6)+' spread '+Number(fill.spread_cost||0).toFixed(6)+' slippage '+Number(fill.slippage_cost||0).toFixed(6)+' ('+money(fill.slippage_cost_account||0)+') final '+Number(fill.final_price??t.exitPrice).toFixed(6)+' · Latency '+Number(fill.latency_ms||0)+'ms';
            const facts=document.createElement('div');facts.className='trade-facts';
            const outcome=document.createElement('strong');outcome.className=Number(t.pnl)>=0?'positive':'negative';outcome.textContent=money(Number(t.pnl)||0);facts.append(outcome);
            if(t.executionPreset){const preset=document.createElement('span');preset.textContent='Costs: '+t.executionPreset;facts.appendChild(preset);}
            [String(t.pair||'—')+' · '+String(t.side||'').toUpperCase(),String(t.units||0)+' units',date(t.openedAt),date(t.closedAt),
             'Entry '+(t.entryPrice==null?'—':Number(t.entryPrice).toFixed(6))+' · Exit '+(t.exitPrice==null?'—':Number(t.exitPrice).toFixed(6)),
             'SL '+(t.stopLoss==null?'—':Number(t.stopLoss).toFixed(6))+' · TP '+(t.takeProfit==null?'—':Number(t.takeProfit).toFixed(6))].forEach(text=>{const span=document.createElement('span');span.textContent=text;facts.appendChild(span);});
            if (t.snapshot) { const image=document.createElement('img');image.className='trade-snapshot';image.src=t.snapshot;image.alt='Chart snapshot when this trade closed';row.appendChild(image); }
            const notesWrap=document.createElement('div');notesWrap.className='trade-notes';
            const noteLabel=document.createElement('label');noteLabel.textContent='Trade notes';const textarea=document.createElement('textarea');textarea.placeholder='What did you see? What would you change?';textarea.value=data.note||'';noteLabel.appendChild(textarea);
            const tagsLabel=document.createElement('label');tagsLabel.className='trade-tags';tagsLabel.textContent='Tags · comma separated';const input=document.createElement('input');input.type='text';input.placeholder='setup, mistake, session';input.value=Array.isArray(data.tags)?data.tags.join(', '):'';tagsLabel.appendChild(input);
            const save=()=>{notes[key]={note:textarea.value,tags:input.value.split(',').map(s=>s.trim()).filter(Boolean)};persistNotes();};textarea.addEventListener('change',save);input.addEventListener('change',save);notesWrap.append(noteLabel,tagsLabel);row.append(facts,notesWrap);listEl.appendChild(row);
        });
    }

    function drawEquity(values) {
        chartEl.replaceChildren(); if(!values.length)return;
        const w=900,h=440,pad=24,min=Math.min(...values),max=Math.max(...values),span=max-min||1;
        const y=v=>h-pad-(v-min)/span*(h-pad*2), x=i=>pad+(values.length===1?0:i/(values.length-1))*(w-pad*2);
        [0.25,0.5,0.75].forEach(frac=>{const line=document.createElementNS('http://www.w3.org/2000/svg','line');line.setAttribute('x1','0');line.setAttribute('x2',String(w));line.setAttribute('y1',String(pad+frac*(h-pad*2)));line.setAttribute('y2',String(pad+frac*(h-pad*2)));line.setAttribute('class','chart-grid');chartEl.appendChild(line);});
        const path=document.createElementNS('http://www.w3.org/2000/svg','polyline');path.setAttribute('points',values.map((v,i)=>x(i)+','+y(v)).join(' '));path.setAttribute('class','equity-line');
        path.setAttribute('stroke', values[values.length-1] >= values[0] ? '#12805c' : '#b42318');chartEl.appendChild(path);
    }

    function exportCsv() {
        const rows=selectedTrades();const fields=['id','pair','side','units','openedAt','closedAt','entryPrice','exitPrice','stopLoss','takeProfit','pnl','note','tags'];
        const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
        const content=[fields.map(quote).join(','),...rows.map((t,i)=>{const n=notes[tradeId(t,trades.indexOf(t))]||{};return fields.map(k=>quote(k==='note'?n.note:k==='tags'?(n.tags||[]).join('|'):t[k])).join(',');})].join('\r\n');
        const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='trade-journal.csv';a.click();URL.revokeObjectURL(url);
    }
})();
