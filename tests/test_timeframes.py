import unittest

import pandas as pd

from app.data.timeframes import TIMEFRAMES, bucket_start, resample_candles


def candles(times, *, volume=True):
    rows = len(times)
    data = {
        "open": [1.0 + i for i in range(rows)],
        "high": [1.5 + i for i in range(rows)],
        "low": [0.5 + i for i in range(rows)],
        "close": [1.25 + i for i in range(rows)],
    }
    if volume:
        data["volume"] = [10 + i for i in range(rows)]
    return pd.DataFrame(data, index=pd.DatetimeIndex(times, tz="UTC"))


class ResamplingTests(unittest.TestCase):
    def test_ohlc_and_optional_volume(self):
        frame = candles(["2024-01-02 00:00", "2024-01-02 00:01", "2024-01-02 00:02"])
        result = resample_candles(frame, "3m")
        self.assertEqual(result.iloc[0][["open", "high", "low", "close", "volume"]].tolist(), [1.0, 3.5, 0.5, 3.25, 33])
        without_volume = resample_candles(frame.drop(columns="volume"), "3m")
        self.assertNotIn("volume", without_volume.columns)

    def test_partial_bucket_uses_only_rows_through_replay_time(self):
        frame = candles(["2024-01-02 00:00", "2024-01-02 00:01", "2024-01-02 00:02"])
        replay_time = pd.Timestamp("2024-01-02 00:01", tz="UTC")
        partial = resample_candles(frame.loc[frame.index <= replay_time], "5m")
        self.assertEqual(len(partial), 1)
        self.assertEqual(partial.iloc[0].high, 2.5)
        self.assertEqual(partial.iloc[0].close, 2.25)

    def test_empty_weekend_buckets_are_dropped(self):
        frame = candles(["2024-01-05 23:59", "2024-01-08 00:00"])
        result = resample_candles(frame, "1h")
        self.assertEqual(list(result.index), [pd.Timestamp("2024-01-05 23:00", tz="UTC"), pd.Timestamp("2024-01-08 00:00", tz="UTC")])

    def test_intraday_daily_weekly_and_monthly_boundaries(self):
        samples = {
            "4h": ("2024-01-02 07:59", "2024-01-02 04:00"),
            "1D": ("2024-01-02 00:00", "2024-01-02 00:00"),
            "1W": ("2024-01-07 23:00", "2024-01-01 00:00"),
            "1M": ("2024-02-01 00:00", "2024-02-01 00:00"),
        }
        for timeframe, (sample, expected) in samples.items():
            with self.subTest(timeframe=timeframe):
                self.assertEqual(bucket_start(pd.Timestamp(sample, tz="UTC"), timeframe), pd.Timestamp(expected, tz="UTC"))

    def test_timeframe_whitelist(self):
        self.assertEqual(list(TIMEFRAMES), ["1m", "3m", "5m", "15m", "30m", "1h", "4h", "1D", "1W", "1M"])


if __name__ == "__main__":
    unittest.main()
