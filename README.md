# EUR/USD Backtesting Workbench

A self-hosted browser app for exploring historical EUR/USD price action and practicing trades against it. Load one-minute bid candles from Dukascopy, reveal them progressively with candle playback, and use the chart to place simulated market and limit orders with optional stop-loss and take-profit levels.

This is a local, single-market paper-trading and historical replay tool. It does not connect to a broker, execute live trades, or provide a multi-user account service.

![EUR/USD Backtesting Workbench preview](docs/image.png)

## What it does

- Downloads EUR/USD one-minute bid candles from Dukascopy and stores them locally as monthly Parquet files.
- Loads a selected UTC date range and displays it as a responsive candlestick chart.
- Starts each loaded range with up to 100 candles visible. Step through candles one at a time or play/pause the replay at a configurable interval.
- Places simulated long or short market positions at the latest visible candle close. Set units and optional take-profit and stop-loss prices.
- Previews buy or sell limit orders at a chart price. Drag the entry, stop-loss, and take-profit levels, set units, then confirm; confirmed orders remain visible in the chart until filled or cancelled. Sell orders require enough open EUR units.
- Tracks simulated balance, equity, open positions, and outstanding orders. Historical candles trigger pending limit orders and close positions when their stop or target is reached.
- Saves the paper account, positions, and orders in the browser's local storage.

## Requirements

Python is the only development/runtime requirement. The chart library is included locally; Node.js and a CDN are not used.

### Windows (PowerShell)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

### macOS / Linux

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

## Get candle data

The app downloads missing months automatically when you request a date range. You can also prefetch data from the command line:

```sh
python scripts/download_data.py --start 2024-01-01 --end 2024-02-01
```

Dates use UTC, and the end date is exclusive. The downloader fetches whole calendar months touched by the range and stores files at `data/parquet/EURUSD/YYYY-MM.parquet`. Completed past months are marked so reruns can skip them; the `data/` directory is gitignored. Downloads require internet access to Dukascopy. Market closures such as weekends naturally have no candles.

## Run

```sh
python run.py
```

Open <http://127.0.0.1:5000>, choose a start and end date, and select **Confirm**. The requested dates are sent to the local Flask API; missing month files are fetched before the exact selected window is returned. The API caps responses at 50,000 candles, so use a shorter range if that limit is exceeded.

After loading:

1. Use the playback controls to step through the candles or play them at the desired speed.
2. Select **Buy** or **Sell**, enter units, optionally set stop loss and take profit, then submit to open a simulated position at the latest visible close.
3. Use the **+** control beside the chart to preview a limit order at the crosshair price. Adjust the entry and risk levels, set units, then confirm. Review or cancel confirmed orders in the **Orders** tab.
4. Follow balance, equity, positions, and orders in the account panel. Stops, targets, and limit entries are evaluated as replayed candles become visible.

## Data and simulation notes

- The only supported instrument is EUR/USD, using Dukascopy bid candles at one-minute intervals.
- All input dates and candle timestamps use UTC. Selected ranges include the start and exclude the end.
- FX market gaps remain gaps; the app does not synthesize candles for weekends or other closed periods.
- Replay and order/account state run in the browser. Account state is stored in local storage for this browser and is not shared with the server or synced across devices.
- The account is a simplified paper-trading model for historical practice. It does not model spreads, commissions, slippage, margin, financing, or broker execution. If a candle crosses both a stop and target, the current replay logic resolves the target first; results should not be treated as execution-accurate backtest results.

## API

`GET /api/candles?symbol=EURUSD&start=YYYY-MM-DD&end=YYYY-MM-DD` returns the requested candles as UTC Unix-second OHLC records. Invalid dates/ranges return `400`; download failures return `502`; unavailable data returns `404`; ranges over the 50,000-candle cap return `413`.

## Project layout

```text
app/
  data/                 Dukascopy downloader and Parquet store
  web/                  Flask routes, templates, styles, and chart/replay UI
scripts/
  download_data.py      Optional command-line data prefetch
data/parquet/           Downloaded monthly data (gitignored)
docs/                   Architecture notes and preview image
run.py                  Flask development server entry point
```

Python dependencies are listed in `requirements.txt`. Lightweight Charts is served from `app/web/static/vendor/`, so the frontend needs no package manager or external CDN.
