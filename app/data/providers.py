"""Candle provider extension point used by the chart API."""

from __future__ import annotations

from datetime import datetime
from typing import Protocol

from app.data.fetch_dukascopy import download_range
from app.data.store import load_candles, missing_months


class CandleProvider(Protocol):
    def get_candles(self, symbol: str, timeframe: str, start: datetime, end: datetime) -> list[dict]:
        """Return candles for a provider symbol and requested range."""


class DukascopyProvider:
    """Dukascopy-backed provider; symbols are normalized spot symbols."""

    def get_candles(self, symbol: str, timeframe: str, start: datetime, end: datetime) -> list[dict]:
        unavailable = missing_months(start, end, symbol=symbol)
        if unavailable:
            download_range(start, end, symbol=symbol)
            unavailable = missing_months(start, end, symbol=symbol)
            if unavailable:
                raise LookupError(f"Missing data for months: {', '.join(unavailable)}.")
        return load_candles(start, end, timeframe=timeframe, symbol=symbol)


PROVIDERS: dict[str, CandleProvider] = {"dukascopy": DukascopyProvider()}
