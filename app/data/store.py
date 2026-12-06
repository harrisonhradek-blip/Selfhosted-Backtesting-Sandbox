from __future__ import annotations

from datetime import datetime
from typing import Iterator
from pathlib import Path

import pandas as pd

from app.data.fetch_dukascopy import PROJECT_ROOT, _validate_range
from app.data.timeframes import TIMEFRAMES, resample_candles

_RESAMPLED_CACHE: dict[tuple, list[dict[str, int | float]]] = {}
_RESAMPLED_CACHE_CANDLE_LIMIT = 1_000_000


def _data_root(data_dir: Path | None) -> Path:
    return Path(data_dir) if data_dir is not None else PROJECT_ROOT / "data"


def _requested_months(start: datetime, end: datetime) -> Iterator[datetime]:
    month = start.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    while month < end:
        yield month
        year, number = month.year, month.month + 1
        if number == 13:
            year, number = year + 1, 1
        month = month.replace(year=year, month=number)


def missing_months(start: datetime, end: datetime, *, symbol: str = "EURUSD", data_dir: Path | None = None) -> list[str]:
    _validate_range(start, end)
    base = _data_root(data_dir) / "parquet" / symbol
    return [month.strftime("%Y-%m") for month in _requested_months(start, end)
            if not (base / f"{month:%Y-%m}.parquet").is_file()]


def load_candles(start: datetime, end: datetime, *, timeframe: str = "1m", symbol: str = "EURUSD", data_dir: Path | None = None) -> list[dict[str, int | float]]:
    _validate_range(start, end)
    if timeframe not in TIMEFRAMES:
        raise ValueError(f"unsupported timeframe: {timeframe}")
    base = _data_root(data_dir) / "parquet" / symbol
    files = [base / f"{month:%Y-%m}.parquet" for month in _requested_months(start, end)]
    files = [path for path in files if path.is_file()]
    signature = tuple((str(path.resolve()), path.stat().st_mtime_ns, path.stat().st_size) for path in files)
    cache_key = (symbol, timeframe, start.isoformat(), end.isoformat(), signature)
    cached = _RESAMPLED_CACHE.get(cache_key)
    if cached is not None:
        return [dict(candle) for candle in cached]
    frames = [pd.read_parquet(path) for path in files]
    if not frames:
        return []
    frame = pd.concat(frames).sort_index()
    if not isinstance(frame.index, pd.DatetimeIndex):
        raise ValueError("Parquet candles must have a timestamp index")
    if frame.index.tz is None:
        raise ValueError("Parquet candle timestamps must be timezone-aware")
    frame.index = frame.index.tz_convert("UTC")
    frame = frame.loc[(frame.index >= pd.Timestamp(start)) & (frame.index < pd.Timestamp(end))]
    frame = resample_candles(frame, timeframe)
    candles = []
    for timestamp, row in frame.iterrows():
        candle = {
            "time": int(timestamp.timestamp()),
            "open": float(row.open),
            "high": float(row.high),
            "low": float(row.low),
            "close": float(row.close),
        }
        if "volume" in frame.columns and pd.notna(row.volume):
            candle["volume"] = float(row.volume)
        candles.append(candle)
    # Bound memory when callers request multi-year minute ranges. Keep each
    # useful smaller result cached, evicting older entries as needed.
    if timeframe != "1m" and len(candles) <= _RESAMPLED_CACHE_CANDLE_LIMIT:
        cached_candle_count = sum(len(value) for value in _RESAMPLED_CACHE.values())
        while _RESAMPLED_CACHE and cached_candle_count + len(candles) > _RESAMPLED_CACHE_CANDLE_LIMIT:
            evicted_key = next(iter(_RESAMPLED_CACHE))
            evicted = _RESAMPLED_CACHE.pop(evicted_key)
            cached_candle_count -= len(evicted)
        _RESAMPLED_CACHE[cache_key] = candles
    return candles
