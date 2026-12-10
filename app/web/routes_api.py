from datetime import datetime, timezone

from flask import Blueprint, jsonify, request

from app.data.futures import get_futures, get_future
from app.data.providers import PROVIDERS
from app.data.timeframes import TIMEFRAMES
import math

bp = Blueprint("api", __name__)
# Two calendar years of EUR/USD minute data are roughly 750k market minutes.
MAX_CANDLES = 1_000_000
SUPPORTED_SYMBOLS = {"EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD", "EURGBP", "EURJPY", "EURCHF", "EURCAD", "EURAUD", "EURNZD", "GBPJPY", "GBPCHF", "GBPCAD", "GBPAUD", "GBPNZD", "AUDJPY", "AUDCAD", "AUDCHF", "AUDNZD", "CADJPY", "CADCHF", "CHFJPY", "NZDJPY", "NZDCAD", "NZDCHF"}
SUPPORTED_INSTRUMENTS = SUPPORTED_SYMBOLS | {item["symbol"] for item in get_futures()}


def _error(code: str, message: str, status: int):
    return jsonify({"error": {"code": code, "message": message}}), status


@bp.post("/api/execution-settings/validate")
def validate_execution_settings():
    payload = request.get_json(silent=True) or {}
    settings = payload.get("executionSettings")
    if not isinstance(settings, dict):
        return _error("invalid_execution_settings", "Execution settings must be an object.", 400)

    commission = settings.get("commission", {})
    if (not isinstance(commission, dict) or commission.get("model") not in {"per_lot", "per_million", "percent"}
            or not _bounded_number(commission.get("amount"), 0, 1_000_000)):
        return _error("invalid_commission", "Commission model or amount is invalid.", 400)

    slippage = settings.get("slippage", {})
    slip_model = slippage.get("model") if isinstance(slippage, dict) else None
    slip_max = 1 if slip_model == "volatility" else 100
    if (slip_model not in {"fixed", "random", "volatility"}
            or not _bounded_number(slippage.get("amount"), 0, slip_max)
            or not _integer_between(slippage.get("seed"), -2**31, 2**31 - 1)):
        return _error("invalid_slippage", "Slippage model, amount, or seed is invalid.", 400)

    for field in ("latency_ms", "jitter_ms"):
        if not _integer_between(settings.get(field, 0), 0, 86_400_000):
            return _error("invalid_latency", "Latency values must be integers from 0 to 86400000.", 400)
    if settings.get("end_of_data", "fill_at_last_close") not in {"fill_at_last_close", "cancel_order"}:
        return _error("invalid_end_of_data", "End of data behavior is invalid.", 400)

    spread = settings.get("spread", {})
    if not isinstance(spread, dict) or any(key not in SUPPORTED_INSTRUMENTS or not _bounded_number(value, 0, 100) for key, value in spread.items()):
        return _error("invalid_spread", "Spread entries must use supported pairs and finite nonnegative values.", 400)
    return jsonify({"valid": True})


def _bounded_number(value, minimum, maximum):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and minimum <= value <= maximum


def _integer_between(value, minimum, maximum):
    return isinstance(value, int) and not isinstance(value, bool) and minimum <= value <= maximum


@bp.get("/api/instruments")
def instruments():
    return jsonify({"futures": get_futures()})


@bp.get("/api/candles")
def candles():
    symbol = request.args.get("symbol", "EURUSD").upper()
    future = get_future(symbol)
    if symbol not in SUPPORTED_SYMBOLS and future is None:
        return _error("unsupported_symbol", "Unsupported instrument.", 400)
    data_source = future["data_source"] if future else symbol
    provider_name = future.get("provider", "dukascopy") if future else "dukascopy"
    provider = PROVIDERS.get(provider_name)
    if provider is None:
        return _error("unsupported_data_source", f"No candle provider is configured for {provider_name}.", 501)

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

    try:
        result = provider.get_candles(data_source, timeframe, start, end)
    except LookupError as exc:
        return _error("data_unavailable", str(exc), 404)
    except Exception as exc:
        return _error("download_failed", f"Could not download candle data: {exc}", 502)
    if len(result) > MAX_CANDLES:
        return _error("range_too_large", f"Range exceeds the {MAX_CANDLES:,} candle limit.", 413)

    return jsonify({
        "symbol": symbol,
        "data_source": data_source,
        "start": start_text,
        "end": end_text,
        "count": len(result),
        "candles": result,
    })
