import unittest
from unittest.mock import patch

from app import create_app
from app.data.futures import get_future, resolve_data_source, search_futures
from app.web.routes_api import SUPPORTED_INSTRUMENTS, SUPPORTED_SYMBOLS


class FuturesInstrumentTests(unittest.TestCase):
    def test_gold_search_returns_gc(self):
        self.assertEqual([item["symbol"] for item in search_futures("gold")], ["GC"])

    def test_gc_resolves_to_spot_source_without_changing_instrument_symbol(self):
        self.assertEqual(resolve_data_source("GC"), "XAUUSD")
        gold = get_future("GC")
        self.assertEqual(gold["symbol"], "GC")
        self.assertEqual(gold["contract_size"], 100)
        self.assertEqual(gold["tick_size"], 0.10)
        self.assertEqual(gold["tick_value"], 10.00)

    def test_candle_route_loads_spot_source_and_returns_gc_as_symbol(self):
        class FakeProvider:
            def __init__(self):
                self.args = None

            def get_candles(self, symbol, timeframe, start, end):
                self.args = (symbol, timeframe)
                return []

        provider = FakeProvider()
        app = create_app()
        with patch("app.web.routes_api.PROVIDERS", {"dukascopy": provider}):
            response = app.test_client().get("/api/candles?symbol=GC&start=2024-01-01&end=2024-01-02&tf=1m")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["symbol"], "GC")
        self.assertEqual(response.json["data_source"], "XAUUSD")
        self.assertEqual(provider.args, ("XAUUSD", "1m"))

    def test_existing_forex_catalog_is_unchanged(self):
        self.assertIn("EURUSD", SUPPORTED_SYMBOLS)
        self.assertIn("GBPUSD", SUPPORTED_SYMBOLS)
        self.assertIn("GC", SUPPORTED_INSTRUMENTS)


if __name__ == "__main__":
    unittest.main()
