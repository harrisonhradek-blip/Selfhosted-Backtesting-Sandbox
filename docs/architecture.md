# Application architecture

The application downloads and displays bid candles for 28 supported currency pairs and supports browser-side replay, paper trading, and chart drawings. Python and the vendored Lightweight Charts bundle are sufficient to run the application.

## Data flow

```text
GET /api/candles
        -> app/web/routes_api.py
        -> app/data/fetch_dukascopy.py (downloads missing months)
        -> data/parquet/<SYMBOL>/YYYY-MM.parquet

Browser -> Flask page and /api/candles -> app/data/store.py -> Parquet
                                      -> local Lightweight Charts bundle
```

## Components

- `app/data/fetch_dukascopy.py` downloads the requested supported currency pair by calendar month, converts timestamps to UTC, and atomically writes Parquet files. Completed months have a `.complete` marker so reruns can skip them.
- `app/data/store.py` reads monthly files, filters timestamps to `[start, end)`, and formats rows as UTC Unix-second OHLC records.
- `app/web/routes_api.py` serves `GET /api/candles` for the 28 supported pairs. It validates the date range, downloads missing month files, and caps responses at 1,000,000 candles.
- `app/web/routes_pages.py` renders the single page. `index.html` provides the date controls and chart container; `chart.js` fetches candles and renders them with the locally vendored Lightweight Charts 4.2.3 bundle.
- `app/web/static/js/drawings/geometry.js` contains pure coordinate, clipping, snapping, and hit-test helpers. `store.js` validates and persists drawing data per dataset and manages undo/redo. `tools.js` handles pointer gestures, selection, movement, resizing, magnet snapping, and shortcuts. `primitive.js` renders the drawing layers and axis labels through series primitives. `toolbar.js` builds the toolbar and property controls. `index.js` connects these modules to the chart.
- `run.py` starts the Flask development server.

## Data and time conventions

Parquet files live under `data/parquet/<SYMBOL>/` and are excluded from Git. All date inputs and stored timestamps use UTC. API ranges include the start and exclude the end. Dukascopy has no candle for market-closed periods, so weekends and other feed gaps remain absent.

The API response uses Lightweight Charts' candle format: `time` is a UTC Unix timestamp in seconds, with numeric `open`, `high`, `low`, and `close` fields. Missing month files return 404; invalid requests return 400; ranges exceeding the 1,000,000-candle limit return 413. The server resamples larger chart intervals from stored one-minute candles.

## Execution engine

`app/web/static/js/execution/engine.js` owns the paper account's execution state machine. Chart controls collect input and render engine results; market and limit entries, manual closes, queued latency fills, stop and take-profit exits, liquidation, and cancellations all use the same engine methods. Execution runs against one-minute candles even when the chart displays a resampled timeframe. A fill selects its raw price after latency handling, then applies spread, adverse slippage where allowed, and commission. Take-profit exits use limit-style fills and cannot receive adverse slippage; stop-loss, manual, and liquidation exits retain it.

The saved account keeps the existing shape: `balance`, `positions`, `markers`, `orders`, `history`, `latencyQueue`, `executionSettings`, and counters. Trade history retains its entry and exit fill breakdown, including raw price, spread, slippage in price and account currency, commission, latency, final price, submit and fill times, and end-of-data status. `app/web/static/execution-presets.json` supplies the selectable execution presets.

## Dependencies

Python dependencies are listed in `requirements.txt`: Flask, `dukascopy-python`, pandas, and pyarrow. Lightweight Charts is served from `app/web/static/vendor/`; no frontend package manager or external CDN is needed.

## Drawing integration and coordinates

`chart.js` exposes the chart, candlestick series, chart container, full candle array, visible replay count, and the dataset-loaded event through `window.drawingChartIntegration`. On dataset changes, `index.js` swaps stores and primitives so drawings stay isolated by the `eurusd:<start>:<end>` key. Toolbar availability has a single source of truth: `getCandles().length > 0`, checked at startup, after dataset loads, and after empty or failed loads. A localhost-only `window.__drawings` hook exposes current drawing and toolbar state for development checks.

Each anchor stores a real candle timestamp, a fractional bar offset, and a price. The timestamp is located with a binary search in the full candle array; the offset yields a logical bar index for `logicalToCoordinate`. Pointer coordinates invert through `coordinateToLogical` and `coordinateToPrice`. This keeps gaps from taking horizontal space and places anchors in the unrevealed future area consistently during replay. Drawings attach with `attachPrimitive()` and do not provide autoscale information. Horizontal lines use price-axis views; vertical lines use time-axis views and extrapolate future labels using the median interval of revealed candles (60 seconds when there is insufficient data). Magnet OHLC snapping also reads only revealed candles. The geometry assumes a linear price scale; logarithmic scale is unsupported.

## Drawing checks

Run the dependency-free geometry and store tests with `node --test`. `tests/e2e/drawings.spec.js` is an optional browser check requiring the Playwright development dependency and Chromium. It starts Flask when a Python interpreter is available; otherwise it serves the same templates and static assets with a local Node harness. In both cases it intercepts the candle API with synthetic data. The `window.__drawings` state hook is available on localhost for its assertions.
# Drawing modules

`app/web/static/js/drawings/geometry.js` contains coordinate and hit geometry; `store.js` owns per-range persistence and undo history; `tools.js` handles pointer and keyboard interaction; `primitive.js` renders through Lightweight Charts series primitives; `toolbar.js` builds the toolbar; `index.js` connects these modules to the chart integration object.

Anchors resolve to `fullCandleIndex(time) + offset`, then use logical-to-coordinate conversion. Inverse mapping stores a real candle timestamp and fractional bar offset, including in the future blank area. This relies on a linear price scale; log scale is unsupported. Drawings attach to the candlestick series and do not provide autoscale information.
