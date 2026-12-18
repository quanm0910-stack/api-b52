# -*- coding: utf-8 -*-
"""
BCR Baccarat Predictor API — Render Ready (Neo Brutalism Floating UI)
"""

import os
import time
import logging
import json
from datetime import datetime
from threading import Lock

import requests
from flask import Flask, request, jsonify, Response
from flask_cors import CORS
import urllib3

from predictor import SmartBCRPredictor, backtest  # noqa: F401

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

TABLES_URL = os.environ.get(
    "BCR_TABLES_URL",
    "https://bcrsexy.onrender.com/api/baccarat"
).strip()

WINDOW_SIZE = max(5, int(os.environ.get("BCR_WINDOW", "15")))
CACHE_TTL = max(1, int(os.environ.get("BCR_CACHE_TTL", "5")))
HTTP_TIMEOUT = max(5, int(os.environ.get("BCR_HTTP_TIMEOUT", "15")))
HTTP_RETRIES = max(1, int(os.environ.get("BCR_HTTP_RETRIES", "3")))
LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO").upper()

logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s [%(levelname)s] %(message)s",
)
log = logging.getLogger("bcr-api")

app = Flask(__name__)
CORS(app)
app.config["JSON_AS_ASCII"] = False
_START_TIME = time.time()

_lock = Lock()
_cache = {"data": None, "ts": 0.0}
_pushed_tables = {}  # noqa: F841


def _get_table_query():
    val = request.args.get("table")
    if val is None or str(val).strip() == "":
        val = request.args.get("")
    return (val or "").strip()


def _build_hall_headers():
    return {
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
        "User-Agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        "Referer": "https://bcrsexy.onrender.com/",
        "Origin": "https://bcrsexy.onrender.com",
    }


def _extract_table_list(payload):
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        data = payload.get("data")
        if isinstance(data, list):
            return data
        tables = payload.get("tables")
        if isinstance(tables, list):
            return tables
    return []


def _normalize_table_item(item):
    if not isinstance(item, dict):
        return None

    tbl = item.get("table") or item.get("tableId") or item.get("id") or item.get("name")
    if tbl is None or str(tbl).strip() == "":
        return None

    raw_res = item.get("result") or item.get("history") or item.get("seq") or ""
    if isinstance(raw_res, list):
        raw_str = "".join(str(x) for x in raw_res)
    else:
        raw_str = str(raw_res)

    res_str = "".join([c for c in raw_str.upper() if c in ("B", "P", "T")])

    return {
        "table": str(tbl).strip(),
        "result": res_str,
        "shoeId": str(item.get("shoeId", "")),
        "round": str(item.get("round", "")),
        "status": "active",
        "updated_at": datetime.now().isoformat(),
    }


def _fetch_remote_tables(force=False):  # noqa: ARG001
    last_err = None
    headers = _build_hall_headers()

    for attempt in range(1, HTTP_RETRIES + 1):
        try:
            r = requests.get(TABLES_URL, headers=headers, timeout=HTTP_TIMEOUT, verify=False)
            r.raise_for_status()

            js = r.json()
            raw_list = _extract_table_list(js)

            normalized = []
            for item in raw_list:
                norm = _normalize_table_item(item)
                if norm:
                    normalized.append(norm)

            return normalized, None
        except Exception as e:
            last_err = f"{type(e).__name__}: {e}"
            log.warning(f"Lỗi fetch API (lần {attempt}/{HTTP_RETRIES}): {last_err}")
            if attempt < HTTP_RETRIES:
                time.sleep(1)

    return None, last_err


def _fetch_tables(force: bool = False):
    now = time.time()
    with _lock:
        cached_valid = (not force) and (_cache["data"] is not None) and ((now - _cache["ts"]) < CACHE_TTL)
        cached_data = list(_cache["data"]) if _cache["data"] is not None else None
        cached_ts = _cache["ts"]

    if cached_valid:
        return cached_data, "cache"

    normalized, err = _fetch_remote_tables(force=force)
    if normalized is not None:
        with _lock:
            _cache["data"] = normalized
            _cache["ts"] = now
        return normalized, "fresh"

    if cached_data is not None and cached_ts > 0:
        log.warning(f"Dùng cache cũ do lỗi API: {err}")
        return cached_data, "stale"

    return None, f"error: {err}"


def _seq(s):
    if isinstance(s, (list, tuple)):
        return [str(c).upper() for c in s if str(c).upper() in ("B", "P", "T")]
    return [c for c in str(s or "").upper() if c in ("B", "P", "T")]


def _round(x, n=2):
    try:
        return round(float(x), n)
    except Exception:
        return x


def _predict_for_seq(seq, window_size=WINDOW_SIZE):
    if not seq:
        return None
    pred = SmartBCRPredictor(window_size=window_size)
    pred.load_history(seq[:1])
    for i in range(1, len(seq)):
        pred.predict()
        pred.add_result(seq[i])
    return pred.predict()


def _thongke_for_seq(seq, window_size=WINDOW_SIZE):
    if len(seq) < 2:
        return None
    pred = SmartBCRPredictor(window_size=window_size)
    pred.load_history(seq[:1])
    correct = wrong = total = streak = max_streak = 0
    for i in range(1, len(seq)):
        out = pred.predict()
        actual = seq[i]
        if actual != "T":
            total += 1
            if out["rec"] == actual:
                correct += 1
                streak = 0
            else:
                wrong += 1
                streak += 1
                if streak > max_streak:
                    max_streak = streak
        pred.add_result(actual)
    return correct, wrong, total, max_streak


def _history_for_seq(seq, window_size=WINDOW_SIZE):
    if not seq:
        return {
            "total_hands": 0, "evaluated_hands": 0, "correct": 0, "wrong": 0,
            "accuracy": 0, "banker_hits": 0, "banker_total": 0,
            "max_win_streak": 0, "max_lose_streak": 0, "recent_14": [],
            "full_seq": [], "next_prediction": None, "hands": [],
        }

    pred = SmartBCRPredictor(window_size=window_size)
    pred.load_history(seq[:1])

    hands = []
    correct_count = wrong_count = total_eval = 0
    win_streak = max_win_streak = lose_streak = max_lose_streak = 0
    banker_pred_count = banker_hit_count = 0

    for i in range(1, len(seq)):
        out = pred.predict()
        actual = seq[i]
        rec = out["rec"]

        if rec == "B":
            banker_pred_count += 1
            if actual == "B":
                banker_hit_count += 1

        if actual == "T":
            is_correct = None
        else:
            total_eval += 1
            is_correct = (rec == actual)
            if is_correct:
                correct_count += 1
                win_streak += 1
                lose_streak = 0
                if win_streak > max_win_streak:
                    max_win_streak = win_streak
            else:
                wrong_count += 1
                lose_streak += 1
                win_streak = 0
                if lose_streak > max_lose_streak:
                    max_lose_streak = lose_streak

        hands.append({
            "van": i + 1,
            "du_doan": "BANKER" if rec == "B" else "PLAYER",
            "du_doan_code": rec,
            "ket_qua": "BANKER" if actual == "B" else ("PLAYER" if actual == "P" else "TIE"),
            "ket_qua_code": actual,
            "dung": is_correct,
            "conf": _round(out["conf"] * 100),
            "probB": _round(out["probB"] * 100),
            "probP": _round(out["probP"] * 100),
        })
        pred.add_result(actual)

    next_pred = pred.predict()
    hands.reverse()

    next_pred_obj = None
    if next_pred:
        next_pred_obj = {
            "du_doan": "BANKER" if next_pred["rec"] == "B" else "PLAYER",
            "code": next_pred["rec"],
            "conf": _round(next_pred["conf"] * 100),
            "probB": _round(next_pred["probB"] * 100),
            "probP": _round(next_pred["probP"] * 100),
        }

    return {
        "total_hands": len(seq), "evaluated_hands": total_eval,
        "correct": correct_count, "wrong": wrong_count,
        "accuracy": _round((correct_count / total_eval * 100) if total_eval else 0, 1),
        "banker_hits": banker_hit_count, "banker_total": banker_pred_count,
        "max_win_streak": max_win_streak, "max_lose_streak": max_lose_streak,
        "recent_14": seq[-14:], "full_seq": seq,
        "next_prediction": next_pred_obj,
        "hands": hands,
    }


def _json_response(data, status=200):
    return Response(
        json.dumps(data, ensure_ascii=False), status=status, mimetype="application/json",
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-transform, no-cache"},
    )


HOME_HTML = r"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>Tool BCR Menu Nổi VIP - Neo Brutalism</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@700&family=VT323&display=swap');

  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    font-family: 'Space Mono', 'Courier New', monospace;
    user-select: none;
    -webkit-user-select: none;
  }

  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background-color: #F0F0F0;
  }

  #game-frame {
    width: 100vw;
    height: 100vh;
    border: none;
    display: block;
  }

  #bot-cluster {
    position: fixed;
    top: 72px;
    left: 14px;
    display: inline-flex;
    align-items: center;
    gap: 0;
    z-index: 9999;
    cursor: grab;
    transform-origin: top left;
    transition: transform 0.12s ease-out;
    will-change: transform;
  }

  #bot-cluster:active { cursor: grabbing; }

  .robot-stage {
    position: relative;
    width: 100px;
    height: 100px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .robot-avatar {
    width: 96px;
    height: 96px;
    object-fit: contain;
    animation: botFloat 1.5s steps(2, end) infinite;
  }

  @keyframes botFloat {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-4px); }
  }

  .thought-trail {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: -4px;
    margin-right: 4px;
    flex-shrink: 0;
  }

  .t-bubble {
    background: #000;
    border: 2px solid #000;
    border-radius: 0;
  }

  .t-b1 { width: 8px; height: 8px; animation: bubblePulse 1s steps(2, end) infinite 0s; }
  .t-b2 { width: 12px; height: 12px; animation: bubblePulse 1s steps(2, end) infinite 0.2s; }
  .t-b3 { width: 16px; height: 16px; animation: bubblePulse 1s steps(2, end) infinite 0.4s; }

  @keyframes bubblePulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(0.6); }
  }

  #bot-panel {
    position: relative;
    width: 250px;
    background: #FFFFFF;
    border: 3px solid #000;
    border-radius: 0;
    box-shadow: 6px 6px 0 #000;
    color: #000;
    padding: 12px;
  }

  .zoom-controls {
    position: absolute;
    top: -14px;
    right: -14px;
    display: flex;
    gap: 4px;
    z-index: 10;
  }

  .zoom-btn {
    width: 26px;
    height: 26px;
    background: #FFFF00;
    border: 2px solid #000;
    border-radius: 0;
    color: #000;
    font-size: 16px;
    font-weight: 900;
    line-height: 1;
    display: grid;
    place-items: center;
    cursor: pointer;
    box-shadow: 2px 2px 0 #000;
    padding: 0;
    font-family: 'Space Mono', monospace;
  }

  .zoom-btn:active { transform: translate(2px, 2px); box-shadow: 0 0 0 #000; }
  .zoom-btn:disabled { background: #DDD; color: #888; cursor: not-allowed; box-shadow: 2px 2px 0 #888; }

  .zoom-indicator {
    position: absolute;
    bottom: -20px;
    right: 0;
    font-size: 9px;
    font-weight: 900;
    color: #000;
    background: #00FF00;
    border: 2px solid #000;
    padding: 1px 5px;
    box-shadow: 2px 2px 0 #000;
    display: none;
  }

  .zoom-indicator.show { display: block; }

  .panel-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 8px;
    margin-bottom: 8px;
    border-bottom: 3px solid #000;
  }

  .panel-title {
    font-size: 14px;
    font-weight: 900;
    color: #000;
    letter-spacing: 1px;
    text-transform: uppercase;
  }

  .vip-badge {
    font-size: 10px;
    font-weight: 900;
    color: #000;
    background: #00FF00;
    border: 2px solid #000;
    padding: 2px 6px;
    display: flex;
    align-items: center;
    gap: 4px;
    box-shadow: 2px 2px 0 #000;
  }

  .vip-dot {
    width: 8px;
    height: 8px;
    background-color: #000;
    border-radius: 50%;
    animation: pulse 1s steps(2, end) infinite;
  }

  @keyframes pulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.3); }
  }

  .info-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 0;
    font-size: 12px;
    gap: 6px;
    border-bottom: 1px dashed #000;
  }

  .info-label { color: #000; font-weight: 800; text-transform: uppercase; }
  .info-value { font-weight: 900; font-size: 13px; color: #000; }

  .table-btn {
    background: #FFFF00;
    color: #000;
    border: 2px solid #000;
    padding: 4px 8px;
    font-size: 12px;
    font-weight: 900;
    cursor: pointer;
    box-shadow: 2px 2px 0 #000;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    text-transform: uppercase;
    max-width: 155px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .table-btn:active { transform: translate(2px, 2px); box-shadow: 0 0 0 #000; }

  .pred-box {
    margin-top: 8px;
    background: #FF00FF;
    border: 2px solid #000;
    padding: 8px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    box-shadow: 3px 3px 0 #000;
  }

  .res-banker, .res-player, .res-wait {
    padding: 4px 8px;
    border: 2px solid #000;
    font-size: 12px;
    font-weight: 900;
    text-transform: uppercase;
    color: #000;
  }

  .res-banker { background: #FF5555; box-shadow: 2px 2px 0 #000; }
  .res-player { background: #55AAFF; box-shadow: 2px 2px 0 #000; }
  .res-wait { background: #FFFF00; box-shadow: 2px 2px 0 #000; }

  .seq-mini {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 3px solid #000;
    display: flex;
    justify-content: space-between;
    gap: 2px;
    flex-wrap: nowrap;
    align-items: center;
  }

  .bead {
    width: 15px;
    height: 15px;
    font-size: 8px;
    font-weight: 900;
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
    border: 2px solid #000;
    color: #000;
  }

  .bead-B { background: #FF5555; }
  .bead-P { background: #55AAFF; }
  .bead-T { background: #00FF00; }

  .table-modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.7);
    z-index: 10002;
    display: none;
    justify-content: center;
    align-items: center;
    padding: 20px;
  }

  .table-modal-overlay.active { display: flex; }

  .table-modal-box {
    width: 100%;
    max-width: 380px;
    background: #2c2c2e;
    border: 3px solid #000;
    box-shadow: 8px 8px 0 #000;
    display: flex;
    flex-direction: column;
    max-height: 80vh;
    overflow: hidden;
  }

  .table-modal-header {
    padding: 16px;
    background: #2c2c2e;
    color: #FFF;
    font-size: 16px;
    font-weight: 900;
    border-bottom: 2px solid #1c1c1e;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .table-list-scroll { overflow-y: auto; padding: 8px 0; }

  .table-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
    border-bottom: 1px solid #3a3a3c;
    color: #FFF;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
  }

  .table-item:last-child { border-bottom: none; }
  .table-item:active { background: #3a3a3c; }
  .table-item-left { display: flex; align-items: center; gap: 8px; }

  .radio-circle {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid #8e8e93;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .table-item.active .radio-circle { border-color: #0A84FF; }
  .table-item.active .radio-circle::after {
    content: '';
    width: 10px;
    height: 10px;
    background: #0A84FF;
    border-radius: 50%;
  }

  #menu-btn {
    position: fixed;
    top: 16px;
    right: 16px;
    height: 40px;
    padding: 0 16px;
    background: #FFFF00;
    border: 3px solid #000;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #000;
    font-size: 14px;
    font-weight: 900;
    letter-spacing: 1px;
    cursor: pointer;
    z-index: 10000;
    box-shadow: 4px 4px 0 #000;
    text-transform: uppercase;
  }

  #menu-btn:active { transform: translate(4px, 4px); box-shadow: 0 0 0 #000; }

  #menu-dropdown {
    position: fixed;
    top: 62px;
    right: 16px;
    width: 180px;
    background: #FFFFFF;
    border: 3px solid #000;
    box-shadow: 5px 5px 0 #000;
    z-index: 10000;
    display: none;
    flex-direction: column;
    overflow: hidden;
  }

  #menu-dropdown.show { display: flex; }

  .menu-item {
    padding: 12px 14px;
    color: #000;
    font-size: 13px;
    font-weight: 800;
    border-bottom: 2px solid #000;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 8px;
    background: #FFFFFF;
  }

  .menu-item:last-child { border-bottom: none; }
  .menu-item:hover, .menu-item:active { background: #00FF00; }

  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.85);
    z-index: 10001;
    display: none;
    justify-content: center;
    align-items: center;
    padding: 12px;
  }

  .modal-overlay.active { display: flex; }

  .modal-box {
    width: 100%;
    max-width: 450px;
    background: #FFFFFF;
    border: 4px solid #000;
    padding: 16px;
    color: #000;
    box-shadow: 8px 8px 0 #FF00FF;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-weight: 900;
    font-size: 16px;
    text-transform: uppercase;
    margin-bottom: 12px;
    border-bottom: 3px solid #000;
    padding-bottom: 8px;
  }

  .tbl-chip {
    background: #000;
    border: 2px solid #000;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 800;
    color: #FFFF00;
  }

  .close-btn { cursor: pointer; font-size: 20px; color: #000; padding: 0 4px; font-weight: 900; }
  .close-btn:hover { color: #FF00FF; }

  .t-head {
    display: grid;
    grid-template-columns: 1.15fr 1.1fr 1.1fr 0.65fr;
    padding: 8px 4px;
    border-bottom: 3px solid #000;
    font-size: 11px;
    font-weight: 900;
    text-transform: uppercase;
  }

  .t-head div:nth-child(2), .t-head div:nth-child(3) { text-align: center; }
  .t-head div:last-child { text-align: right; }

  .t-list { max-height: 430px; overflow-y: auto; background: #F0F0F0; }

  .t-row {
    display: grid;
    grid-template-columns: 1.15fr 1.1fr 1.1fr 0.65fr;
    align-items: center;
    padding: 10px 4px;
    border-bottom: 2px solid #000;
    background: #FFF;
  }

  .t-row:last-child { border-bottom: none; }
  .van-t { font-size: 13px; font-weight: 900; }
  .van-s { font-size: 11px; font-weight: 700; margin-top: 2px; color: #555; }
  .p-cell { display: flex; justify-content: center; }

  .side-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border: 2px solid #000;
    font-size: 11px;
    font-weight: 800;
    min-width: 80px;
    justify-content: center;
    box-shadow: 2px 2px 0 #000;
  }

  .side-pill.B { background: #FF5555; color: #000; }
  .side-pill.P { background: #55AAFF; color: #000; }
  .side-pill.T { background: #00FF00; color: #000; }
  .side-pill.WAIT { background: #DDD; color: #000; }

  .s-dot {
    width: 14px;
    height: 14px;
    border: 2px solid #000;
    display: grid;
    place-items: center;
    font-size: 8px;
    font-weight: 900;
    background: #FFF;
  }

  .c-cell { display: flex; justify-content: flex-end; }

  .chk {
    width: 26px;
    height: 26px;
    border: 2px solid #000;
    display: grid;
    place-items: center;
    font-size: 14px;
    font-weight: 900;
    color: #000;
    box-shadow: 2px 2px 0 #000;
  }

  .chk.win { background: #00FF00; }
  .chk.lose { background: #FF5555; }
  .chk.tie { background: #FFFF00; font-size: 10px; }
  .chk.wait { background: #FFF; color: #000; font-size: 12px; }

  .link-input {
    width: 100%;
    padding: 12px;
    border: 3px solid #000;
    background: #F0F0F0;
    color: #000;
    font-size: 14px;
    font-weight: 700;
    margin-bottom: 16px;
    outline: none;
  }

  .link-input:focus { background: #FFFF00; }

  .btn-save {
    width: 100%;
    padding: 12px;
    background: #00FF00;
    color: #000;
    font-weight: 900;
    font-size: 14px;
    text-transform: uppercase;
    border: 3px solid #000;
    cursor: pointer;
    box-shadow: 4px 4px 0 #000;
  }

  .btn-save:active { transform: translate(4px, 4px); box-shadow: 0 0 0 #000; }

  #toast {
    position: fixed;
    top: 16px;
    left: 50%;
    transform: translateX(-50%);
    background: #FFFF00;
    border: 3px solid #000;
    color: #000;
    padding: 10px 20px;
    font-size: 14px;
    font-weight: 900;
    z-index: 10005;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s;
    box-shadow: 4px 4px 0 #000;
    text-transform: uppercase;
  }
</style>
</head>
<body>

  <iframe id="game-frame" src="about:blank"></iframe>

  <div id="bot-cluster">
    <div class="robot-stage">
      <img class="robot-avatar" src="https://i.ibb.co/VpzXC22c/robot-nen-trong-suot.gif" alt="Robot Dự Đoán">
    </div>

    <div class="thought-trail" aria-hidden="true">
      <span class="t-bubble t-b1"></span>
      <span class="t-bubble t-b2"></span>
      <span class="t-bubble t-b3"></span>
    </div>

    <div id="bot-panel">
      <div class="zoom-controls">
        <button class="zoom-btn" id="zoom-out-btn" title="Thu nhỏ menu">−</button>
        <button class="zoom-btn" id="zoom-in-btn" title="Phóng to menu">+</button>
      </div>
      <div class="zoom-indicator" id="zoom-indicator">100%</div>

      <div class="panel-header">
        <span class="panel-title">BCR ANALYZER</span>
        <span class="vip-badge"><span class="vip-dot"></span>VIP</span>
      </div>

      <div class="info-row">
        <span class="info-label">Bàn</span>
        <button class="table-btn" id="current-table-btn" onclick="openTableModal()">Đang tải...</button>
      </div>

      <div class="info-row">
        <span class="info-label">Ván / Cầu</span>
        <span class="info-value" id="van-val">#---</span>
      </div>

      <div class="info-row">
        <span class="info-label">Tỉ lệ</span>
        <span class="info-value" id="prob-val">—</span>
      </div>

      <div class="pred-box">
        <span class="info-label">Dự Đoán</span>
        <span class="info-value res-wait" id="dudoan-val">Đang tải...</span>
      </div>

      <div class="seq-mini" id="seq-mini"></div>
    </div>
  </div>

  <div id="menu-btn" title="Menu chức năng">Joyboy</div>

  <div id="menu-dropdown">
    <div class="menu-item" onclick="openHistory()">📜 Lịch Sử</div>
    <div class="menu-item" onclick="resetHistory()">🔄 Reset Lịch Sử</div>
    <div class="menu-item" onclick="openChangeLink()">🔗 Đổi Link</div>
  </div>

  <div class="table-modal-overlay" id="table-modal">
    <div class="table-modal-box">
      <div class="table-modal-header">
        <span>Chọn Bàn</span>
        <span class="close-btn" onclick="closeModals()" style="color:#FFF;">✕</span>
      </div>
      <div class="table-list-scroll" id="table-list-container"></div>
    </div>
  </div>

  <div class="modal-overlay" id="history-modal">
    <div class="modal-box">
      <div class="modal-header">
        <span>Lịch sử dự đoán</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="tbl-chip" id="chip-table">—</span>
          <span class="close-btn" onclick="closeModals()">✕</span>
        </div>
      </div>

      <div class="t-head">
        <div>VÁN</div>
        <div>DỰ ĐOÁN</div>
        <div>KẾT QUẢ</div>
        <div>ĐỐI CHIẾU</div>
      </div>

      <div class="t-list" id="history-list">
        <div style="text-align:center; color:#000; font-size:13px; font-weight:800; padding:12px 0;">Chưa có dữ liệu</div>
      </div>
    </div>
  </div>

  <div class="modal-overlay" id="link-modal">
    <div class="modal-box">
      <div class="modal-header">
        <span>Đổi Link Game</span>
        <span class="close-btn" onclick="closeModals()">✕</span>
      </div>
      <input type="text" id="new-url-input" class="link-input" placeholder="NHẬP LINK WEB GAME (HTTPS://...)">
      <button class="btn-save" onclick="saveNewLink()">Xác Nhận Đổi Link</button>
    </div>
  </div>

  <div id="toast"></div>

<script>
  const BCR_API_URL = "/api/dudoan";
  const BCR_API_FALLBACKS = [BCR_API_URL];

  const STORAGE_LINK_KEY = "bcr_floating_game_url";
  const STORAGE_TABLE_KEY = "bcr_floating_selected_table";
  const STORAGE_PRED_SNAPSHOT_KEY = "bcr_pred_snapshots_v2";
  const STORAGE_ZOOM_KEY = "bcr_panel_zoom";
  const ZOOM_MIN = 0.5, ZOOM_MAX = 1.8, ZOOM_STEP = 0.1;

  let tablesCache = [];
  let selectedTable = localStorage.getItem(STORAGE_TABLE_KEY) || "";
  let isResetView = false;
  let isFetching = false;

  let panelZoom = parseFloat(localStorage.getItem(STORAGE_ZOOM_KEY)) || 1;
  if (!Number.isFinite(panelZoom)) panelZoom = 1;
  panelZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, panelZoom));

  let predSnapshots = {};
  try {
    predSnapshots = JSON.parse(localStorage.getItem(STORAGE_PRED_SNAPSHOT_KEY) || "{}") || {};
  } catch (e) { predSnapshots = {}; }

  function savePredSnapshots() {
    try { localStorage.setItem(STORAGE_PRED_SNAPSHOT_KEY, JSON.stringify(predSnapshots)); } catch (e) {}
  }

  function snapKey(table, shoeId, round) {
    return `${String(table)}:${String(shoeId || "")}:${Number(round)}`;
  }

  function getSnapshot(table, shoeId, round) {
    return predSnapshots[snapKey(table, shoeId, round)] || null;
  }

  function setSnapshot(table, shoeId, round, rec, conf) {
    if (!rec) return;
    predSnapshots[snapKey(table, shoeId, round)] = {
      rec,
      conf: Number.isFinite(Number(conf)) ? Number(conf) : null,
      ts: Date.now()
    };
    savePredSnapshots();
  }

  const clusterEl = document.getElementById("bot-cluster");
  const zoomInBtn = document.getElementById("zoom-in-btn");
  const zoomOutBtn = document.getElementById("zoom-out-btn");
  const zoomIndicator = document.getElementById("zoom-indicator");
  let indicatorTimer = null;

  function applyZoom(showIndicator = true) {
    clusterEl.style.transform = `scale(${panelZoom})`;
    zoomInBtn.disabled = panelZoom >= ZOOM_MAX - 0.0001;
    zoomOutBtn.disabled = panelZoom <= ZOOM_MIN + 0.0001;

    if (showIndicator) {
      zoomIndicator.textContent = `${Math.round(panelZoom * 100)}%`;
      zoomIndicator.classList.add("show");
      clearTimeout(indicatorTimer);
      indicatorTimer = setTimeout(() => zoomIndicator.classList.remove("show"), 1200);
    }
    localStorage.setItem(STORAGE_ZOOM_KEY, String(panelZoom));
  }

  function clampClusterPosition() {
    const rect = clusterEl.getBoundingClientRect();
    let left = parseFloat(clusterEl.style.left) || rect.left;
    let top = parseFloat(clusterEl.style.top) || rect.top;
    left = Math.max(0, Math.min(left, Math.max(0, window.innerWidth - rect.width)));
    top = Math.max(0, Math.min(top, Math.max(0, window.innerHeight - rect.height)));
    clusterEl.style.left = left + "px";
    clusterEl.style.top = top + "px";
  }

  zoomInBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    panelZoom = Math.min(ZOOM_MAX, Math.round((panelZoom + ZOOM_STEP) * 100) / 100);
    applyZoom();
  });

  zoomOutBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    panelZoom = Math.max(ZOOM_MIN, Math.round((panelZoom - ZOOM_STEP) * 100) / 100);
    applyZoom();
  });

  window.addEventListener("resize", clampClusterPosition);

  const savedUrl = localStorage.getItem(STORAGE_LINK_KEY);
  if (savedUrl) document.getElementById("game-frame").src = savedUrl;

  function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.style.opacity = "1";
    setTimeout(() => { toast.style.opacity = "0"; }, 2000);
  }

  const menuBtn = document.getElementById("menu-btn");
  const menuDropdown = document.getElementById("menu-dropdown");

  menuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    menuDropdown.classList.toggle("show");
  });

  document.addEventListener("click", (e) => {
    if (!menuDropdown.contains(e.target) && e.target !== menuBtn) {
      menuDropdown.classList.remove("show");
    }
  });

  function normalizeCode(val) {
    if (!val) return null;
    const s = String(val).trim().toUpperCase();
    if (s === "BANKER" || s === "B" || s.includes("BANKER")) return "B";
    if (s === "PLAYER" || s === "P" || s.includes("PLAYER")) return "P";
    if (s === "TIE" || s === "T" || s.includes("HÒA")) return "T";
    return null;
  }

  function formatConf(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return "0%";
    return Number.isInteger(num) ? `${num}%` : `${num.toFixed(2).replace(/\.?0+$/, "")}%`;
  }

  function predictFromPrefix(prefixChars) {
    const filtered = prefixChars.filter(c => c === "B" || c === "P");
    if (!filtered.length) return { rec: "B", conf: 0 };
    const recent = filtered.slice(-15);
    const b = recent.filter(c => c === "B").length;
    const p = recent.filter(c => c === "P").length;
    const total = b + p;
    const freqB = total > 0 ? Math.max(0, 0.5 + (0.5 - b / total)) : 0.5;
    const freqP = total > 0 ? Math.max(0, 0.5 + (0.5 - p / total)) : 0.5;

    const last = filtered[filtered.length - 1];
    let streakLen = 1;
    for (let i = filtered.length - 2; i >= 0; i--) {
      if (filtered[i] === last) streakLen++;
      else break;
    }
    const momentum = streakLen <= 3 ? 0.65 : (streakLen === 4 ? 0.55 : 0.35);
    const streakB = last === "B" ? momentum : 1 - momentum;
    const streakP = 1 - streakB;

    const tb = 0.2 * freqB + 0.3 * streakB + 0.25 * 0.5 + 0.25 * 0.5068;
    const tp = 0.2 * freqP + 0.3 * streakP + 0.25 * 0.5 + 0.25 * 0.4932;
    const rec = tb >= tp ? "B" : "P";
    const conf = Number((Math.abs(tb - tp) * 100).toFixed(2));
    return { rec, conf };
  }

  function getTableWinRateInfo(item) {
    const seq = String(item?.result || "").toUpperCase().split("").filter(c => c === "B" || c === "P" || c === "T");
    if (!seq.length) return { winRate: null, label: "—", emoji: "⏳" };

    let correct = 0, evaluated = 0;
    for (let i = 0; i < seq.length; i++) {
      const actual = seq[i];
      if (actual === "T") continue;
      const stepPred = i === 0 ? { rec: "B" } : predictFromPrefix(seq.slice(0, i));
      evaluated++;
      if (stepPred.rec === actual) correct++;
    }
    if (!evaluated) return { winRate: null, label: "—", emoji: "⏳" };

    const rate = Number(((correct / evaluated) * 100).toFixed(1));
    const emoji = rate >= 60 ? "🔥" : (rate >= 50 ? "✅" : (rate < 40 ? "💀" : "⚠️"));
    const formattedRate = Number.isInteger(rate) ? `${rate}%` : `${rate.toFixed(1)}%`;
    return { winRate: rate, label: `${emoji} ${formattedRate}`, emoji };
  }

  function buildSeriesAnalysis(item) {
    const table = String(item?.table ?? "");
    const shoeId = String(item?.shoeId ?? "");
    const seq = String(item?.result || "").toUpperCase().split("").filter(c => c === "B" || c === "P" || c === "T");
    if (!seq.length) return { hands: [] };

    const hands = [];
    for (let i = 0; i < seq.length; i++) {
      const actual = seq[i];
      const round = i + 1;
      const snap = getSnapshot(table, shoeId, round);
      let rec, conf, source;
      if (snap && snap.rec) {
        rec = snap.rec;
        conf = snap.conf != null ? snap.conf : 0;
        source = "snap";
      } else {
        const stepPred = i === 0 ? { rec: "B", conf: 0 } : predictFromPrefix(seq.slice(0, i));
        rec = stepPred.rec;
        conf = stepPred.conf;
        source = "calc";
      }
      const dung = actual === "T" ? null : (rec === actual);
      hands.push({ van: round, conf, rec, actual, dung, source });
    }

    const futureRound = seq.length + 1;
    const futureSnap = getSnapshot(table, shoeId, futureRound);
    const apiRec = normalizeCode(item?.du_doan);
    const apiConf = item?.confidence;
    const fallback = predictFromPrefix(seq);

    let finalRec, finalConf, finalSource;
    if (futureSnap && futureSnap.rec) {
      finalRec = futureSnap.rec;
      finalConf = futureSnap.conf != null ? futureSnap.conf : 0;
      finalSource = "snap";
    } else if (apiRec && apiRec !== "T") {
      finalRec = apiRec;
      finalConf = Number.isFinite(Number(apiConf)) ? Number(apiConf) : fallback.conf;
      finalSource = "api";
    } else {
      finalRec = fallback.rec;
      finalConf = fallback.conf;
      finalSource = "calc";
    }

    hands.push({ van: futureRound, conf: finalConf, rec: finalRec, actual: null, dung: null, source: finalSource });
    hands.reverse();
    return { hands };
  }

  function renderSeqMini(seqStr) {
    const box = document.getElementById("seq-mini");
    const chars = String(seqStr || "").toUpperCase().slice(-14).split("");
    box.innerHTML = chars.map(c => {
      const cls = c === "B" ? "bead-B" : (c === "P" ? "bead-P" : "bead-T");
      return `<span class="bead ${cls}">${c}</span>`;
    }).join("");
  }

  function renderPanel(item) {
    if (!item) return;
    const seqStr = String(item.result || "").toUpperCase();
    const len = Number.isFinite(Number(item.history_length)) && Number(item.history_length) > 0
      ? Number(item.history_length)
      : seqStr.length;
    const parsedRound = parseInt(item.round, 10);
    const vanNum = Number.isFinite(parsedRound) && parsedRound > 0 ? parsedRound : (len + 1);

    document.getElementById("van-val").textContent = `#${vanNum}`;

    const probEl = document.getElementById("prob-val");
    const probB = Number(item.probB);
    const probP = Number(item.probP);
    if (Number.isFinite(probB) && Number.isFinite(probP)) {
      probEl.textContent = `B ${formatConf(probB)} / P ${formatConf(probP)}`;
    } else {
      probEl.textContent = formatConf(item.confidence);
    }

    const el = document.getElementById("dudoan-val");
    const code = normalizeCode(item.du_doan);
    const conf = Number(item.confidence);

    if (code === "B") {
      el.textContent = "BANKER";
      el.className = "info-value res-banker";
    } else if (code === "P") {
      el.textContent = "PLAYER";
      el.className = "info-value res-player";
    } else {
      el.textContent = "ĐANG PHÂN TÍCH...";
      el.className = "info-value res-wait";
    }

    if (code === "B" || code === "P") {
      setSnapshot(item.table, item.shoeId, vanNum, code, Number.isFinite(conf) ? conf : null);
    }

    renderSeqMini(seqStr);
  }

  function renderHistoryModal() {
    const item = tablesCache.find(t => String(t.table) === String(selectedTable)) || tablesCache[0];
    document.getElementById("chip-table").textContent = item ? String(item.table) : (selectedTable || "—");

    if (isResetView || !item) {
      document.getElementById("history-list").innerHTML =
        `<div style="text-align:center; color:#000; font-size:13px; font-weight:800; padding:14px 0;">Chưa có dữ liệu lịch sử</div>`;
      return;
    }

    const stats = buildSeriesAnalysis(item);
    const listEl = document.getElementById("history-list");
    if (!stats.hands.length) {
      listEl.innerHTML = `<div style="text-align:center; color:#000; font-size:13px; font-weight:800; padding:14px 0;">Bàn này chưa đủ dữ liệu đối chiếu</div>`;
      return;
    }

    listEl.innerHTML = stats.hands.map(h => {
      const pLbl = h.rec === "B" ? "Banker" : "Player";
      let actualPill = `<span class="side-pill WAIT"><span class="s-dot">?</span>CHỜ VÁN</span>`;
      if (h.actual) {
        const aLbl = h.actual === "B" ? "Banker" : (h.actual === "P" ? "Player" : "Tie");
        actualPill = `<span class="side-pill ${h.actual}"><span class="s-dot">${h.actual}</span>${aLbl}</span>`;
      }

      let chk = '<span class="chk wait">⏳</span>';
      if (h.actual) {
        chk = h.dung === true
          ? '<span class="chk win">✓</span>'
          : (h.dung === false ? '<span class="chk lose">✕</span>' : '<span class="chk tie">HÒA</span>');
      }

      const srcBadge = h.source === "snap"
        ? '<span style="font-size:9px;color:#0A84FF;font-weight:900;margin-left:4px;">●</span>'
        : '';

      return `
        <div class="t-row">
          <div>
            <div class="van-t">Ván ${h.van}${srcBadge}</div>
            <div class="van-s">Tin cậy ${formatConf(h.conf)}</div>
          </div>
          <div class="p-cell"><span class="side-pill ${h.rec}"><span class="s-dot">${h.rec}</span>${pLbl}</span></div>
          <div class="p-cell">${actualPill}</div>
          <div class="c-cell">${chk}</div>
        </div>
      `;
    }).join("");
  }

  function renderTableModal() {
    const container = document.getElementById("table-list-container");
    if (!tablesCache.length) {
      container.innerHTML = `<div style="text-align:center; color:#FFF; padding:20px;">Không có dữ liệu bàn</div>`;
      return;
    }

    container.innerHTML = tablesCache.map(t => {
      const winInfo = getTableWinRateInfo(t);
      const isActive = String(t.table) === String(selectedTable);
      return `
        <div class="table-item ${isActive ? 'active' : ''}" data-table="${encodeURIComponent(String(t.table))}">
          <div class="table-item-left">
            <span>BÀN ${t.table} (${winInfo.label})</span>
          </div>
          <div class="radio-circle"></div>
        </div>
      `;
    }).join("");

    container.querySelectorAll(".table-item").forEach(el => {
      el.addEventListener("click", () => {
        const tableId = decodeURIComponent(el.getAttribute("data-table") || "");
        selectTable(tableId);
      });
    });
  }

  function openTableModal() {
    renderTableModal();
    document.getElementById("table-modal").classList.add("active");
  }

  function selectTable(tableId) {
    onTableChange(tableId);
    closeModals();
  }

  function onTableChange(val) {
    selectedTable = String(val);
    isResetView = false;
    localStorage.setItem(STORAGE_TABLE_KEY, selectedTable);

    const item = tablesCache.find(t => String(t.table) === selectedTable);
    if (item) {
      const winInfo = getTableWinRateInfo(item);
      document.getElementById("current-table-btn").innerHTML = `BÀN ${item.table} (${winInfo.label})`;
      renderPanel(item);
    }

    if (document.getElementById("history-modal").classList.contains("active")) renderHistoryModal();
  }

  function updateTableOptions(list) {
    const btn = document.getElementById("current-table-btn");
    if (!list.length) {
      btn.innerHTML = `KHÔNG CÓ BÀN`;
      return;
    }
    if (!selectedTable || !list.some(t => String(t.table) === String(selectedTable))) {
      selectedTable = String(list[0].table);
      localStorage.setItem(STORAGE_TABLE_KEY, selectedTable);
    }

    const currentItem = list.find(t => String(t.table) === String(selectedTable)) || list[0];
    const winInfo = getTableWinRateInfo(currentItem);
    btn.innerHTML = `BÀN ${currentItem.table} (${winInfo.label})`;

    if (document.getElementById("table-modal").classList.contains("active")) renderTableModal();
  }

  function openHistory() {
    menuDropdown.classList.remove("show");
    renderHistoryModal();
    document.getElementById("history-modal").classList.add("active");
  }

  function resetHistory() {
    menuDropdown.classList.remove("show");
    isResetView = true;
    predSnapshots = {};
    savePredSnapshots();
    renderHistoryModal();
    showToast("Đã xóa lịch sử & snapshot!");
  }

  function openChangeLink() {
    menuDropdown.classList.remove("show");
    const currentSrc = document.getElementById("game-frame").src;
    document.getElementById("new-url-input").value = currentSrc === "about:blank" ? "" : currentSrc;
    document.getElementById("link-modal").classList.add("active");
  }

  function saveNewLink() {
    let url = document.getElementById("new-url-input").value.trim();
    if (!url) { showToast("VUI LÒNG NHẬP ĐƯỜNG DẪN!"); return; }
    if (!url.startsWith("http://") && !url.startsWith("https://")) url = "https://" + url;
    document.getElementById("game-frame").src = url;
    localStorage.setItem(STORAGE_LINK_KEY, url);
    closeModals();
    showToast("ĐÃ CẬP NHẬT LINK MỚI!");
  }

  function closeModals() {
    document.querySelectorAll(".modal-overlay, .table-modal-overlay").forEach(m => m.classList.remove("active"));
  }

  let isDragging = false, offsetX = 0, offsetY = 0;

  function startDrag(e) {
    if (e.target.tagName === "BUTTON" || e.target.closest(".table-modal-overlay, .zoom-controls")) return;
    isDragging = true;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const rect = clusterEl.getBoundingClientRect();
    offsetX = clientX - rect.left;
    offsetY = clientY - rect.top;
  }

  function onDrag(e) {
    if (!isDragging) return;
    if (e.cancelable) e.preventDefault();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const rect = clusterEl.getBoundingClientRect();
    const newLeft = Math.max(0, Math.min(clientX - offsetX, Math.max(0, window.innerWidth - rect.width)));
    const newTop = Math.max(0, Math.min(clientY - offsetY, Math.max(0, window.innerHeight - rect.height)));
    clusterEl.style.left = newLeft + "px";
    clusterEl.style.top = newTop + "px";
  }

  function stopDrag() { isDragging = false; }

  clusterEl.addEventListener("mousedown", startDrag);
  document.addEventListener("mousemove", onDrag);
  document.addEventListener("mouseup", stopDrag);
  clusterEl.addEventListener("touchstart", startDrag, { passive: false });
  document.addEventListener("touchmove", onDrag, { passive: false });
  document.addEventListener("touchend", stopDrag);

  async function fetchJsonWithFallback(urls) {
    let lastErr = null;
    for (const url of urls) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        const json = JSON.parse(text);
        if (json && typeof json.contents === "string") {
          return JSON.parse(json.contents);
        }
        return json;
      } catch (err) {
        lastErr = err;
        console.warn("Fetch failed:", url, err);
      }
    }
    throw lastErr || new Error("Fetch failed");
  }

  async function fetchPrediction() {
    if (isFetching) return;
    isFetching = true;
    try {
      const payload = await fetchJsonWithFallback(BCR_API_FALLBACKS);
      const list = Array.isArray(payload?.data) ? payload.data : (Array.isArray(payload) ? payload : []);
      tablesCache = list;
      updateTableOptions(list);

      const currentItem = list.find(t => String(t.table) === String(selectedTable)) || list[0];
      if (!currentItem) {
        document.getElementById("dudoan-val").textContent = "CHƯA CÓ DỮ LIỆU";
        document.getElementById("dudoan-val").className = "info-value res-wait";
        return;
      }

      renderPanel(currentItem);
      if (document.getElementById("history-modal").classList.contains("active")) renderHistoryModal();
    } catch (err) {
      const el = document.getElementById("dudoan-val");
      el.textContent = err && err.name === "AbortError" ? "TIMEOUT" : "LỖI API / CORS";
      el.className = "info-value res-wait";
    } finally {
      isFetching = false;
    }
  }

  applyZoom(false);
  fetchPrediction();
  setInterval(fetchPrediction, 3000);
</script>
</body>
</html>"""


@app.route("/", methods=["GET"])
def index():
    return Response(HOME_HTML, mimetype="text/html; charset=utf-8")


@app.route("/health", methods=["GET"])
def health():
    force = request.args.get("force") in ("1", "true", "yes")
    if force:
        _fetch_tables(force=True)
    with _lock:
        cached_cnt = len(_cache["data"]) if _cache["data"] else 0
        cache_age = int(time.time() - _cache["ts"]) if _cache["ts"] else None
    return jsonify({
        "status": "ok",
        "uptime": int(time.time() - _START_TIME),
        "cached_tables": cached_cnt,
        "cache_age": cache_age,
        "source_url": TABLES_URL,
    })


@app.route("/api/dudoan", methods=["GET"])
def api_dudoan():
    force = request.args.get("force") in ("1", "true", "yes")
    tables, src = _fetch_tables(force=force)
    if tables is None:
        return jsonify({"success": False, "error": src}), 502

    table_q = _get_table_query()
    if table_q:
        tables = [t for t in tables if str(t.get("table", "")).upper() == table_q.upper()]
        if not tables:
            return jsonify({"success": False, "error": f"Không thấy bàn {table_q}"}), 404

    out = []
    for t in tables:
        seq = _seq(t.get("result", ""))
        p = _predict_for_seq(seq)
        if not p:
            du_doan = conf = prob_b = prob_p = None
        else:
            du_doan = "BANKER" if p["rec"] == "B" else "PLAYER"
            conf = _round(p["conf"] * 100)
            prob_b = _round(p["probB"] * 100)
            prob_p = _round(p["probP"] * 100)

        out.append({
            "table": t.get("table"),
            "result": t.get("result", ""),
            "shoeId": t.get("shoeId", ""),
            "round": t.get("round", ""),
            "history_length": len(seq),
            "du_doan": du_doan,
            "confidence": conf,
            "probB": prob_b,
            "probP": prob_p,
        })

    return _json_response({"success": True, "source": src, "count": len(out), "data": out})


@app.route("/api/history", methods=["GET", "POST"])
def api_history():
    raw_seq = request.args.get("result", "")
    if request.method == "POST":
        body = request.get_json(silent=True) or {}
        raw_seq = body.get("result", raw_seq)

    if str(raw_seq).strip():
        seq = _seq(raw_seq)
        hist = _history_for_seq(seq)
        return _json_response({"success": True, "source": "custom", "table": "Custom", **hist})

    tables, src = _fetch_tables()
    if tables is None:
        return jsonify({"success": False, "error": src}), 502

    table_q = _get_table_query()
    if table_q:
        match = next((t for t in tables if str(t.get("table", "")).upper() == table_q.upper()), None)
        if not match:
            return jsonify({"success": False, "error": f"Không thấy bàn {table_q}"}), 404
    else:
        if not tables:
            return _json_response({"success": True, "source": src, "table": None, **_history_for_seq([])})
        match = tables[0]

    seq = _seq(match.get("result", ""))
    hist = _history_for_seq(seq)
    return _json_response({"success": True, "source": src, "table": match.get("table"), **hist})


@app.route("/api/thongke", methods=["GET"])
def api_thongke():
    force = request.args.get("force") in ("1", "true", "yes")
    tables, src = _fetch_tables(force=force)
    if tables is None:
        return jsonify({"success": False, "error": src}), 502

    table_q = _get_table_query()
    if table_q:
        tables = [t for t in tables if str(t.get("table", "")).upper() == table_q.upper()]
        if not tables:
            return jsonify({"success": False, "error": f"Không thấy bàn {table_q}"}), 404

    stats = []
    for t in tables:
        seq = _seq(t.get("result", ""))
        r = _thongke_for_seq(seq)
        if not r:
            continue
        correct, wrong, total, max_streak = r
        acc = (correct / total * 100.0) if total > 0 else 0.0
        hist = _history_for_seq(seq)

        stats.append({
            "bàn": t.get("table"),
            "table": t.get("table"),
            "lịch_sử": len(seq),
            "đúng": f"{correct} ✅",
            "sai": f"{wrong} ❌",
            "tổng": total,
            "_acc_num": round(acc, 4),
            "tỉ_lệ": f"{_round(acc)}%",
            "chuỗi_sai": max_streak,
            "chuỗi_đúng_max": hist["max_win_streak"],
            "mốc_banker": f"{hist['banker_hits']}/{hist['banker_total']}",
            "next_prediction": hist["next_prediction"],
            "hands": hist["hands"],
        })

    stats.sort(key=lambda x: x["_acc_num"], reverse=True)
    for s in stats:
        s.pop("_acc_num", None)

    return _json_response({"success": True, "source": src, "count": len(stats), "data": stats})


@app.route("/tables", methods=["GET"])
def list_tables():
    tables, src = _fetch_tables()
    if tables is None:
        return jsonify({"success": False, "error": src}), 502

    return jsonify({
        "success": True,
        "source": src,
        "count": len(tables),
        "data": [{
            "table": t.get("table"),
            "status": t.get("status", "active"),
            "shoeId": t.get("shoeId", ""),
            "round": t.get("round", ""),
            "length": len(_seq(t.get("result", ""))),
            "result": t.get("result", ""),
        } for t in tables],
    })


@app.route("/api/session/login", methods=["GET", "POST"])
def api_session_login():
    tables, src = _fetch_tables(force=True)
    return _json_response({
        "success": tables is not None,
        "source": src,
        "tables_count": len(tables) if tables else 0,
        "upstream": TABLES_URL,
    })


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    log.info(f"Starting BCR API on port {port}")
    app.run(host="0.0.0.0", port=port, debug=False)
