"""Configured exchange-traded instruments and their candle data mappings."""

from __future__ import annotations

from copy import deepcopy


FUTURES = [
    {
        "symbol": "GC",
        "name": "Gold Futures",
        "exchange": "COMEX",
        "contract_size": 100,  # troy oz
        "tick_size": 0.10,
        "tick_value": 10.00,
        "currency": "USD",
        "icon": "/static/icons/futures/gold.svg",
        "data_source": "XAUUSD",
        "provider": "dukascopy",
        "aliases": ["gold", "gold futures", "comex gold", "XAUUSD"],
        "display_note": "Gold (spot proxy for GC)",
    }
]


def get_futures() -> list[dict]:
    """Return a copy so callers cannot mutate the shared instrument config."""
    return deepcopy(FUTURES)


def get_future(symbol: str) -> dict | None:
    normalized = str(symbol).strip().upper()
    return next((deepcopy(item) for item in FUTURES if item["symbol"] == normalized), None)


def resolve_data_source(symbol: str) -> str | None:
    instrument = get_future(symbol)
    return instrument["data_source"] if instrument else None


def search_futures(query: str) -> list[dict]:
    normalized = str(query).strip().casefold()
    return [
        item for item in get_futures()
        if not normalized or any(normalized in str(value).casefold() for value in (
            item["symbol"], item["name"], item["exchange"], item["data_source"], *item.get("aliases", [])
        ))
    ]
