"""UTC candle timeframe definitions and resampling helpers."""
from __future__ import annotations

import pandas as pd

# The FX daily boundary. Change this value to move daily bucket alignment.
DAILY_ANCHOR = ("UTC", 0)  # (timezone, hour); e.g. ("America/New_York", 17)

TIMEFRAMES = {
    "1m": None,
    "3m": "3min",
    "5m": "5min",
    "15m": "15min",
    "30m": "30min",
    "1h": "1h",
    "4h": "4h",
    "1D": "1D",
    "1W": "W-MON",
    "1M": "MS",
}


def bucket_start(timestamp: pd.Timestamp, timeframe: str) -> pd.Timestamp:
    """Return the UTC start of the timeframe bucket containing timestamp."""
    timestamp = pd.Timestamp(timestamp)
    if timestamp.tzinfo is None:
        raise ValueError("timestamps must be timezone-aware")
    timestamp = timestamp.tz_convert("UTC")
    if timeframe in {"1m", "3m", "5m", "15m", "30m", "1h", "4h"}:
        delta = pd.Timedelta(TIMEFRAMES[timeframe])
        anchor = pd.Timestamp("1970-01-01", tz="UTC")
        offset = (timestamp - anchor) // delta * delta
        return anchor + offset
    if timeframe == "1D":
        tz, hour = DAILY_ANCHOR
        local = timestamp.tz_convert(tz)
        start = local.normalize() + pd.Timedelta(hours=hour)
        if local < start:
            start -= pd.DateOffset(days=1)
        return start.tz_convert("UTC")
    if timeframe == "1W":
        return timestamp.normalize() - pd.Timedelta(days=timestamp.weekday())
    if timeframe == "1M":
        return timestamp.normalize().replace(day=1)
    raise ValueError(f"unsupported timeframe: {timeframe}")


def resample_candles(frame: pd.DataFrame, timeframe: str) -> pd.DataFrame:
    """Aggregate 1-minute OHLC(V) rows into UTC timeframe buckets."""
    if timeframe not in TIMEFRAMES:
        raise ValueError(f"unsupported timeframe: {timeframe}")
    if not isinstance(frame.index, pd.DatetimeIndex) or frame.index.tz is None:
        raise ValueError("candle index must be a timezone-aware DatetimeIndex")
    frame = frame.copy().sort_index()
    frame.index = frame.index.tz_convert("UTC")
    columns = {"open": "first", "high": "max", "low": "min", "close": "last"}
    if "volume" in frame.columns:
        columns["volume"] = "sum"
    if timeframe == "1m":
        return frame.loc[:, list(columns)].dropna(subset=["open", "high", "low", "close"])

    rule = TIMEFRAMES[timeframe]
    kwargs = {"label": "left", "closed": "left"}
    if timeframe in {"3m", "5m", "15m", "30m", "1h", "4h"}:
        kwargs.update(origin="epoch")
    elif timeframe == "1W":
        kwargs.update(origin="start_day")
    # MS has natural first-of-month boundaries; pandas rejects closed/label for some offsets
    if timeframe == "1D":
        # Grouping by configured local-day starts also handles DST when the
        # anchor is changed to America/New_York at 17:00.
        labels = pd.DatetimeIndex([bucket_start(ts, timeframe) for ts in frame.index])
        aggregated = frame.groupby(labels).agg(columns)
    else:
        aggregated = frame.resample(rule, **kwargs).agg(columns)
    return aggregated.dropna(subset=["open", "high", "low", "close"])

