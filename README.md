# Trading Sandbox

A local browser app for replaying historical foreign-exchange candles, practicing simulated trades, and annotating charts. Flask serves the page and candle API; the browser handles chart replay, account simulation, and drawings. Historical data is downloaded from Dukascopy and stored on the machine.

This is a single-user paper-trading tool. It does not connect to a broker, place live trades, or provide investment advice.

![Trading Sandbox preview](docs/Animation.gif)
![Trading Sandbox preview of limit orders](docs/Animation-2.gif)
![Journal](docs/image.png)

## Features

- Search and load any of 28 supported currency pairs, using Dukascopy bid candles.
- Choose one-minute, three-minute, five-minute, 15-minute, 30-minute, one-hour, four-hour, daily, weekly, or monthly chart candles. Larger timeframes are resampled from stored one-minute data.
- Select a UTC date range or use the one-year and two-year presets. The end date is exclusive. New ranges start with up to 100 candles revealed.
- Step through candles or play and pause the replay at a configurable interval. Positions, pending orders, stops, targets, and liquidation are evaluated as the replay advances.
- Place simulated market orders at the latest revealed close, or create buy and sell limit orders from the order panel or chart. Edit order levels and optional stop loss / take profit, confirm or cancel orders, and review positions and orders in the account panel.
- Configure per-pair execution spread, commission, slippage, and latency in the Execution settings panel, or select a preset from `app/web/static/execution-presets.json`.
- Track account value, realized and unrealized P&L, and available funds. The paper account starts with $100,000 and can be reset from Settings.
- Draw, select, move, resize, restyle, hide, delete, undo, and redo rectangles, trendlines, horizontal lines, rays, and vertical lines.
- Add configurable SMA, EMA, Bollinger Bands, RSI, and MACD indicators. Indicator settings are saved per currency pair and update from revealed replay candles only.
- Switch between single and synchronized split chart layouts. Each pane has an independent timeframe and viewport; higher-timeframe bars use only candles revealed at the replay cursor.
- Switch the price axis between linear and logarithmic scales; drawing anchors remain in time/price coordinates across scale changes.
- Switch between light and dark themes. The account panel can be resized or collapsed.

## Run the app

Python is required. Node.js is optional and is only needed for the JavaScript drawing tests. The chart library is vendored in the repository; the frontend does not use a CDN or require a build step.

Run the included launcher from the project folder. It creates `.venv` if needed, installs the requirements, and starts the app. The same command works on Windows, macOS, and Linux:

```sh
python launch.py
```

Open <http://127.0.0.1:5000>. Search for a currency pair, choose a date range, and select **Confirm**. On the first request for a month, the server downloads and stores that month's data from Dukascopy before returning candles. The first request can take time and requires internet access. Later requests reuse the local files. The development server runs with Flask debug mode enabled.

## Run with Docker

Install and start Docker Desktop, then run these commands from the project folder:

```powershell
docker compose up --build
```

Open <http://localhost:5000>. Compose stores downloaded candle data in the local `data/` directory, so it remains available after the container is stopped or rebuilt. Stop the app with **Ctrl+C**, or run `docker compose down` in another terminal. The first candle request for a month downloads data from Dukascopy and requires internet access.

After the candles load, use the timeframe buttons to change aggregation. Use the playback controls to reveal candles. To trade, choose Market or Limit and Buy or Sell, enter units, optionally set stop loss and take profit, and submit. Limit orders can also be started with the **+** control at the chart crosshair; adjust the entry and risk levels, then confirm. Open positions and orders appear in the account panel.

Open **Journal** from the chart header or visit `/journal` to review completed trades, filter by pair, add notes and comma-separated tags, inspect performance statistics and the equity curve, or export the selected trades as CSV. Notes and tags are stored separately in browser local storage. New trades save stable IDs, replay candle timestamps, entry and exit prices, and risk levels; older history entries remain readable but do not have the fields that were not recorded at the time.

## Supported instruments and timeframes

The pair search supports these 28 symbols:

`EURUSD`, `GBPUSD`, `USDJPY`, `USDCHF`, `USDCAD`, `AUDUSD`, `NZDUSD`, `EURGBP`, `EURJPY`, `EURCHF`, `EURCAD`, `EURAUD`, `EURNZD`, `GBPJPY`, `GBPCHF`, `GBPCAD`, `GBPAUD`, `GBPNZD`, `AUDJPY`, `AUDCAD`, `AUDCHF`, `AUDNZD`, `CADJPY`, `CADCHF`, `CHFJPY`, `NZDJPY`, `NZDCAD`, and `NZDCHF`.

The API accepts `1m`, `3m`, `5m`, `15m`, `30m`, `1h`, `4h`, `1D`, `1W`, and `1M`. Dukascopy one-minute candles are stored locally; larger intervals are aggregated by the server from those minute candles. Intraday buckets are aligned to UTC epoch boundaries; daily buckets start at 00:00 UTC, weekly buckets at Monday 00:00 UTC, and monthly buckets at the first day of the month. FX market closures remain gaps: the app does not create weekend candles.

## Chart drawings

Use the toolbar on Pane A. Trendlines, rays, and rectangles use two points; horizontal and vertical lines use one. Select a drawing to move or edit it, and drag its handles to resize it. Double-click a drawing tool to keep it active for repeated drawings. The magnet control snaps anchors to nearby candle prices. Drawing properties include color, line width, and line style; rectangles also have fill opacity. Drawings use time/price coordinates and re-project when switching between linear and logarithmic scales.

| Shortcut | Action |
| --- | --- |
| Alt+T / Alt+H / Alt+R / Alt+V / Alt+B | Trendline / horizontal line / ray / vertical line / rectangle |
| Esc | Cancel drawing or deselect |
| Delete / Backspace | Delete selected drawing |
| Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z / Ctrl/Cmd+Y | Undo / redo drawings |

Drawings are saved in browser local storage separately for each pair and selected date range. In split view, drawings are scoped to Pane A. Drawings are limited to 500 per dataset.

## Data storage and account behavior

Monthly source files are saved under `data/parquet/<SYMBOL>/YYYY-MM.parquet`. Completed past months receive a `.complete` marker; the current month can be refreshed on a later request. The `data/` directory is gitignored. There is no separate command-line prefetch script in this repository; requesting a date range in the app or calling the candle API triggers downloads for missing month files.

All dates and candle timestamps use UTC. Selected ranges include the start and exclude the end. API responses are limited to 1,000,000 candles; choose a shorter range if that limit is exceeded.

Replay and paper-account state live in browser local storage. Account state is shared across pairs in that browser profile, while loaded replay progress, selected timeframe, and range are tracked per pair. Settings such as theme and account panel size, pair history, and chart drawings are also stored locally. Clearing browser site data removes these saved values. Data files remain on the server machine and are not synchronized to the browser or other devices.

The account is a simplified practice model using Dukascopy bid candles. Execution settings configure spread per pair; buys and short exits pay the ask, while sells and long exits use the bid. Commission supports per-lot, per-million, and percentage models. Slippage supports fixed and volatility-scaled amounts, plus seeded random slippage for repeatable runs. Latency includes configurable jitter and queues orders until the next available one-minute candle open; execution always runs on one-minute data, regardless of the displayed chart timeframe. If an order's latency runs beyond the available data, the selected end-of-data setting either cancels it or fills it at the last close. Presets live in `app/web/static/execution-presets.json`. When one candle touches both stop loss and take profit, stop loss is applied first. P&L in non-USD quote currencies is converted using the latest loaded USD cross pair when available; without one, it remains in quote-currency units. Financing and swaps are not modeled. Liquidation occurs when marked equity reaches zero. These assumptions still do not represent broker execution.

## API

`GET /api/candles?symbol=EURUSD&start=2024-01-01&end=2024-02-01&tf=1m`

Parameters:

- `symbol`: one of the supported six-letter pairs; defaults to `EURUSD`.
- `start`, `end`: required dates in `YYYY-MM-DD` form, interpreted as UTC. The end is exclusive.
- `tf`: supported timeframe listed above; defaults to `1m`.

The JSON response contains `symbol`, `start`, `end`, `count`, and a `candles` array. Each candle has a UTC Unix timestamp in seconds in `time`, plus numeric `open`, `high`, `low`, and `close` values; `volume` is included when available. Invalid symbols, timeframes, dates, and ranges return `400`; download errors return `502`; unavailable month data returns `404`; requests above the candle cap return `413`.

## Development checks

The dependency-free JavaScript execution, drawing, indicator, and replay aggregation tests require Node.js:

```sh
npm run test:execution
npm run test:drawings
```

The Playwright browser check is optional. Install the declared development dependency and Chromium, then run it:

```sh
npm install
npx playwright install chromium
npm run test:e2e
```

The browser check intercepts the candle API with synthetic data. It starts Flask if Python is available; otherwise it serves the actual template and static assets through a local Node harness. On localhost, `window.__drawings` exposes drawing state for development checks.

## Project layout

```text
app/
  data/
    fetch_dukascopy.py   Dukascopy downloader and monthly Parquet writer
    store.py             Monthly file loading, range filtering, resampling, cache
    timeframes.py        Supported timeframes and UTC candle aggregation
  web/
    routes_api.py        Candle API
    routes_pages.py      Flask page route
    templates/           Page templates
    static/              Styles, chart/replay UI, drawings, vendored chart library
data/parquet/            Downloaded monthly data (gitignored)
docs/                    Architecture notes and preview image
tests/                   Python and optional Playwright checks
run.py                   Flask development server entry point
requirements.txt         Python dependencies
package.json             Optional Node / Playwright development scripts
```
