(function () {
    if (!document.querySelector('#chart-container')) return;

    const topbar = document.querySelector('.topbar');
    const main = document.querySelector('main.full');
    const resetDialog = document.querySelector('#reset-account-dialog');
    let journalView = null;
    let journalCss = null;
    let journalScript = null;
    let loading = false;

    function showChart() {
        if (!journalView) return;
        journalView.remove();
        journalView = null;
        if (journalCss) journalCss.remove();
        if (journalScript) journalScript.remove();
        journalCss = journalScript = null;
        topbar.hidden = false;
        main.hidden = false;
        if (resetDialog) resetDialog.hidden = true;
        document.body.classList.remove('journal-page');
        document.title = 'Trading Sandbox';
        window.dispatchEvent(new Event('resize'));
    }

    async function showJournal() {
        if (journalView || loading) return;
        loading = true;
        try {
            const response = await fetch('/journal', { headers: { 'X-Requested-With': 'chart-navigation' } });
            if (!response.ok) throw new Error('Could not load journal');
            const html = new DOMParser().parseFromString(await response.text(), 'text/html');
            const header = html.querySelector('.journal-header');
            const content = html.querySelector('.journal-main');
            if (!header || !content) throw new Error('Journal page is incomplete');
            journalView = document.createElement('div');
            journalView.className = 'journal-view';
            journalView.append(header, content);
            document.body.appendChild(journalView);
            journalCss = document.createElement('link');
            journalCss.rel = 'stylesheet';
            journalCss.href = '/static/journal.css';
            document.head.appendChild(journalCss);
            topbar.hidden = true;
            main.hidden = true;
            if (resetDialog) resetDialog.hidden = true;
            document.body.classList.add('journal-page');
            document.title = html.title;
            journalScript = document.createElement('script');
            journalScript.src = '/static/js/journal.js';
            document.body.appendChild(journalScript);
        } catch (error) {
            window.location.assign('/journal');
        } finally {
            loading = false;
        }
    }

    document.addEventListener('click', function (event) {
        const link = event.target.closest('a[href]');
        if (!link || link.target || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const url = new URL(link.href, window.location.href);
        if (url.origin !== location.origin) return;
        if (url.pathname.replace(/\/$/, '') === '/journal' && !journalView) {
            event.preventDefault();
            history.pushState({ page: 'journal' }, '', '/journal/');
            showJournal();
        } else if (url.pathname === '/' && journalView) {
            event.preventDefault();
            history.pushState({ page: 'chart' }, '', '/');
            showChart();
        }
    });

    window.addEventListener('popstate', function (event) {
        if (event.state && event.state.page === 'journal') showJournal();
        else showChart();
    });
})();
