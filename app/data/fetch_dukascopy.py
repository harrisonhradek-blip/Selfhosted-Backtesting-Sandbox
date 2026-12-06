from __future__ import annotations

import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
from dukascopy_python import OfferSide, TimeUnit, fetch_candles, to_dataframe

PROJECT_ROOT = Path(__file__).resolve().parents[2]


def _validate_range(start: datetime, end: datetime) -> None:
    for value in (start, end):
        if value.tzinfo is None or value.utcoffset() is None or value.utcoffset().total_seconds() != 0:
            raise ValueError("start and end must be timezone-aware UTC datetimes")
    if start >= end:
        raise ValueError("start must be earlier than end")


def _month_start(value: datetime) -> datetime:
    return value.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def _next_month(value: datetime) -> datetime:
    year, month = value.year, value.month + 1
    if month == 13:
        year, month = year + 1, 1
    return value.replace(year=year, month=month, day=1)


def download_range(
    start: datetime,
    end: datetime,
    *,
    data_dir: Path | None = None,
    offer_side: OfferSide = OfferSide.BID,
    symbol: str = "EURUSD",
) -> list[Path]:
    _validate_range(start, end)
    root = Path(data_dir) if data_dir is not None else PROJECT_ROOT / "data"
    if len(symbol) != 6 or not symbol.isalpha():
        raise ValueError("symbol must be a six-letter currency pair")
    dukascopy_symbol = symbol[:3] + "-" + symbol[3:]
    target_dir = root / "parquet" / symbol
    target_dir.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc)
    written: list[Path] = []
    month = _month_start(start)
    while month < end:
        month_end = _next_month(month)
        label = month.strftime("%Y-%m")
        path = target_dir / f"{label}.parquet"
        marker = path.with_suffix(".complete")
        whole_month_past = month_end <= now
        if month >= now.replace(day=1, hour=0, minute=0, second=0, microsecond=0) and month > now:
            print(f"{label}: skipped (future month)")
            month = month_end
            continue
        if path.exists() and whole_month_past and marker.exists():
            print(f"{label}: skipped (already stored and complete)")
            month = month_end
            continue
        print(f"{label}: downloading whole calendar month")
        try:
            fetch_end = min(month_end, now)
            candles = fetch_candles(
                dukascopy_symbol, 1, TimeUnit.MINUTE, offer_side, month, fetch_end
            )
            frame = to_dataframe(candles)
            if not isinstance(frame.index, pd.DatetimeIndex):
                raise ValueError("Dukascopy returned candles without a timestamp index")
            if frame.index.tz is None:
                raise ValueError("Dukascopy returned timestamps without a UTC timezone")
            frame.index = frame.index.tz_convert("UTC")
            columns = [name for name in ("open", "high", "low", "close", "volume") if name in frame.columns]
            required = {"open", "high", "low", "close"}
            if not required.issubset(columns):
                raise ValueError(f"Dukascopy response is missing OHLC columns: {sorted(required - set(columns))}")
            frame = frame.loc[:, columns].sort_index()
            fd, temp_name = tempfile.mkstemp(prefix=f".{label}-", suffix=".parquet", dir=target_dir)
            os.close(fd)
            temp_path = Path(temp_name)
            try:
                frame.to_parquet(temp_path, index=True)
                os.replace(temp_path, path)
            finally:
                temp_path.unlink(missing_ok=True)
            if whole_month_past:
                marker.touch()
            else:
                marker.unlink(missing_ok=True)
            written.append(path)
            print(f"{label}: wrote {path}")
        except Exception as exc:
            raise RuntimeError(f"Failed to download {label}: {exc}") from exc
        month = month_end
    return written
