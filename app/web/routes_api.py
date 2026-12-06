from datetime import datetime, timezone

from flask import Blueprint, jsonify, request

from app.data.store import load_candles, missing_months
from app.data.fetch_dukascopy import download_range
from app.data.timeframes import TIMEFRAMES

bp = Blueprint("api", __name__)
# Two calendar years of EUR/USD minute data are roughly 750k market minutes.
MAX_CANDLES = 1_000_000
SUPPORTED_SYMBOLS = {"EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD", "EURGBP", "EURJPY", "EURCHF", "EURCAD", "EURAUD", "EURNZD", "GBPJPY", "GBPCHF", "GBPCAD", "GBPAUD", "GBPNZD", "AUDJPY", "AUDCAD", "AUDCHF", "AUDNZD", "CADJPY", "CADCHF", "CHFJPY", "NZDJPY", "NZDCAD", "NZDCHF"}


def _error(code: str, message: str, status: int):
    return jsonify({"error": {"code": code, "message": message}}), status


@bp.get("/api/candles")
def candles():
    symbol = request.args.get("symbol", "EURUSD").upper()
    if symbol not in SUPPORTED_SYMBOLS:
        return _error("unsupported_symbol", "Unsupported currency pair.", 400)

    timeframe = request.args.get("tf", "1m")
    if timeframe not in TIMEFRAMES:
        return _error("invalid_timeframe", "Unsupported timeframe.", 400)

    start_text, end_text = request.args.get("start"), request.args.get("end")
    try:
        if not start_text or not end_text:
            raise ValueError
        start = datetime.strptime(start_text, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        end = datetime.strptime(end_text, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        if start.strftime("%Y-%m-%d") != start_text or end.strftime("%Y-%m-%d") != end_text:
            raise ValueError
    except ValueError:
        return _error("invalid_date", "Start and end must be dates in YYYY-MM-DD format.", 400)

    if start >= end:
        return _error("invalid_range", "Start must be before end.", 400)

    unavailable = missing_months(start, end, symbol=symbol)
    if unavailable:
        try:
            # Downloads are stored by calendar month; load_candles below trims
            # the result to the exact start/end window selected in the page.
            download_range(start, end, symbol=symbol)
        except Exception as exc:
            return _error("download_failed", f"Could not download candle data: {exc}", 502)

        unavailable = missing_months(start, end, symbol=symbol)
        if unavailable:
            return _error("data_unavailable", f"Missing data for months: {', '.join(unavailable)}.", 404)

    result = load_candles(start, end, timeframe=timeframe, symbol=symbol)
    if len(result) > MAX_CANDLES:
        return _error("range_too_large", f"Range exceeds the {MAX_CANDLES:,} candle limit.", 413)

    return jsonify({
        "symbol": symbol,
        "start": start_text,
        "end": end_text,
        "count": len(result),
        "candles": result,
    })
