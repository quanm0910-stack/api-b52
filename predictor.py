# -*- coding: utf-8 -*-
import math
from typing import Optional


def _opposite(side: str) -> str:
    return "P" if side == "B" else "B"


def _clean_bp(seq) -> list[str]:
    if isinstance(seq, str):
        items = list(seq)
    else:
        items = list(seq or [])
    out = []
    for x in items:
        s = str(x).strip().upper()
        if s in ("B", "BANKER", "TÀI", "TAI"):
            out.append("B")
        elif s in ("P", "PLAYER", "XỈU", "XIU"):
            out.append("P")
    return out


def _get_streak(history: list[str]) -> dict:
    if not history:
        return {"side": None, "len": 0}
    side = history[-1]
    length = 1
    for i in range(len(history) - 2, -1, -1):
        if history[i] == side:
            length += 1
        else:
            break
    return {"side": side, "len": length}


def _runs(history: list[str]) -> list[dict]:
    runs = []
    for s in history:
        if s not in ("B", "P"):
            continue
        if not runs or runs[-1]["v"] != s:
            runs.append({"v": s, "n": 1})
        else:
            runs[-1]["n"] += 1
    return runs


def _wilson(wins: int, total: int, z: float = 1.96) -> float:
    if total <= 0:
        return 0.0
    p = wins / total
    denom = 1.0 + (z * z) / total
    centre = p + (z * z) / (2.0 * total)
    margin = z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * total)) / total)
    return max(0.0, min(1.0, (centre - margin) / denom))


def _markov(history: list[str], order: int) -> Optional[dict]:
    if len(history) < order + 3:
        return None
    current = "".join(history[-order:])
    cnt = {"B": 0, "P": 0}
    for i in range(len(history) - order):
        if "".join(history[i:i + order]) == current:
            nxt = history[i + order]
            if nxt in cnt:
                cnt[nxt] += 1
    total = cnt["B"] + cnt["P"]
    if total < 2:
        return None
    if cnt["B"] > cnt["P"]:
        return {"pred": "B", "conf": _wilson(cnt["B"], total), "reason": f"Markov{order}_B", "type": "stat"}
    if cnt["P"] > cnt["B"]:
        return {"pred": "P", "conf": _wilson(cnt["P"], total), "reason": f"Markov{order}_P", "type": "stat"}
    return None


def algo_trend(history: list[str]) -> Optional[dict]:
    n = 5
    if len(history) < n:
        return None
    recent = history[-n:]
    b_cnt = recent.count("B")
    p_cnt = n - b_cnt
    if b_cnt / n > 0.6:
        return {"pred": "B", "conf": _wilson(b_cnt, n), "reason": "Trend_B", "type": "trend"}
    if p_cnt / n > 0.6:
        return {"pred": "P", "conf": _wilson(p_cnt, n), "reason": "Trend_P", "type": "trend"}
    return None


def algo_revert(history: list[str]) -> Optional[dict]:
    n = 8
    if len(history) < n:
        return None
    recent = history[-n:]
    b_cnt = recent.count("B")
    if b_cnt / n > 0.75:
        return {"pred": "P", "conf": 0.65, "reason": "Revert_Over_B", "type": "counter"}
    if (n - b_cnt) / n > 0.75:
        return {"pred": "B", "conf": 0.65, "reason": "Revert_Over_P", "type": "counter"}
    return None


def algo_momentum(history: list[str]) -> Optional[dict]:
    if len(history) < 10:
        return None
    last5 = history[-5:]
    prev5 = history[-10:-5]
    b_last = last5.count("B")
    b_prev = prev5.count("B")
    if b_last - b_prev >= 2:
        return {"pred": "B", "conf": 0.60, "reason": "Momentum_B", "type": "trend"}
    if (5 - b_last) - (5 - b_prev) >= 2:
        return {"pred": "P", "conf": 0.60, "reason": "Momentum_P", "type": "trend"}
    return None


def algo_markov1(h: list[str]) -> Optional[dict]:
    return _markov(h, 1)


def algo_markov2(h: list[str]) -> Optional[dict]:
    return _markov(h, 2)


def algo_markov3(h: list[str]) -> Optional[dict]:
    return _markov(h, 3)


def algo_stk_follow(history: list[str]) -> Optional[dict]:
    s = _get_streak(history)
    if s["len"] in (2, 3):
        return {"pred": s["side"], "conf": 0.55, "reason": f"Streak_Follow_{s['len']}", "type": "pattern"}
    return None


def algo_stk_break(history: list[str]) -> Optional[dict]:
    s = _get_streak(history)
    if 4 <= s["len"] < 7:
        return {"pred": _opposite(s["side"]), "conf": 0.60 + s["len"] * 0.02, "reason": f"Streak_Break_{s['len']}", "type": "counter"}
    return None


def algo_dragon(history: list[str]) -> Optional[dict]:
    s = _get_streak(history)
    if s["len"] >= 7:
        return {"pred": s["side"], "conf": 0.75, "reason": f"Dragon_{s['len']}", "type": "pattern"}
    return None


def algo_pingpong(history: list[str]) -> Optional[dict]:
    if len(history) < 6:
        return None
    recent = history[-6:]
    if all(recent[i] != recent[i - 1] for i in range(1, 6)):
        return {"pred": _opposite(recent[-1]), "conf": 0.70, "reason": "PingPong", "type": "pattern"}
    return None


def algo_pattern_2_2(history: list[str]) -> Optional[dict]:
    if len(history) < 4:
        return None
    tail = "".join(history[-3:])
    if tail == "BBP":
        return {"pred": "P", "conf": 0.65, "reason": "Pattern_2_2", "type": "pattern"}
    if tail == "PPB":
        return {"pred": "B", "conf": 0.65, "reason": "Pattern_2_2", "type": "pattern"}
    return None


def algo_hotzone(history: list[str]) -> Optional[dict]:
    if len(history) < 8:
        return None
    last4 = history[-4:].count("B") / 4.0
    prev4 = history[-8:-4].count("B") / 4.0
    if last4 - prev4 > 0.25 and last4 >= 0.6:
        return {"pred": "B", "conf": 0.65, "reason": "Hotzone_B", "type": "stat"}
    if (1.0 - last4) - (1.0 - prev4) > 0.25 and (1.0 - last4) >= 0.6:
        return {"pred": "P", "conf": 0.65, "reason": "Hotzone_P", "type": "stat"}
    return None


def algo_runlen(history: list[str]) -> Optional[dict]:
    if len(history) < 10:
        return None
    streaks = []
    cur = 1
    for i in range(1, len(history)):
        if history[i] == history[i - 1]:
            cur += 1
        else:
            streaks.append(cur)
            cur = 1
    streaks.append(cur)
    avg = sum(streaks) / len(streaks) if streaks else 1.0
    cur_len = _get_streak(history)["len"]
    if cur_len >= avg * 2.0:
        return {"pred": _opposite(history[-1]), "conf": 0.65, "reason": "RunLen_Break", "type": "counter"}
    return None


def algo_bayesian(history: list[str]) -> Optional[dict]:
    if len(history) < 5:
        return None
    w_b = w_p = 0.0
    for i, res in enumerate(history):
        w = math.pow(1.08, i)
        if res == "B":
            w_b += w
        else:
            w_p += w
    total = w_b + w_p
    if total <= 0:
        return None
    p_b = w_b / total
    if p_b > 0.54:
        return {"pred": "B", "conf": p_b, "reason": "Bayesian_B", "type": "stat"}
    if p_b < 0.46:
        return {"pred": "P", "conf": 1.0 - p_b, "reason": "Bayesian_P", "type": "stat"}
    return None


def algo_cycle_detect(history: list[str]) -> Optional[dict]:
    runs = _runs(history)
    if len(runs) < 5:
        return None
    closed = runs[:-1]
    cur = runs[-1]
    best = None
    for length in range(1, 5):
        if len(closed) < length * 2:
            continue
        pat = [closed[i]["n"] for i in range(len(closed) - length, len(closed))]
        if length == 1:
            pat = [pat[0], pat[0]]
        reps = 1
        idx = len(closed) - length - 1
        p = length - 1
        while idx >= 0:
            if closed[idx]["n"] != pat[p]:
                break
            idx -= 1
            p -= 1
            if p < 0:
                p = length - 1
                reps += 1
        if reps < 2:
            continue
        next_len = pat[0]
        expected_side = _opposite(closed[-1]["v"])
        if cur["v"] != expected_side:
            continue
        if cur["n"] < next_len:
            cand = {
                "pred": cur["v"],
                "conf": 0.60 + min(0.12, reps * 0.02),
                "reason": f"Cycle_L{length}_x{reps}_fill",
                "type": "pattern",
            }
        else:
            cand = {
                "pred": _opposite(cur["v"]),
                "conf": 0.62 + min(0.12, reps * 0.02),
                "reason": f"Cycle_L{length}_x{reps}",
                "type": "pattern",
            }
        if best is None or cand["conf"] > best["conf"]:
            best = cand
    return best


def algo_majority_short(history: list[str]) -> Optional[dict]:
    if len(history) < 7:
        return None
    recent = history[-7:]
    b_cnt = recent.count("B")
    if b_cnt >= 5:
        return {"pred": "B", "conf": 0.58 + (b_cnt - 5) * 0.04, "reason": "Maj7_B", "type": "trend"}
    if b_cnt <= 2:
        return {"pred": "P", "conf": 0.58 + (2 - b_cnt) * 0.04, "reason": "Maj7_P", "type": "trend"}
    return None


ALGO_FUNCS = [
    algo_trend, algo_revert, algo_momentum,
    algo_markov1, algo_markov2, algo_markov3,
    algo_stk_follow, algo_stk_break, algo_dragon,
    algo_pingpong, algo_pattern_2_2,
    algo_hotzone, algo_runlen, algo_bayesian,
    algo_cycle_detect, algo_majority_short,
]

ALGO_WEIGHTS = {
    "pattern": 1.15,
    "stat": 1.0,
    "counter": 0.95,
    "trend": 0.88,
}


def predict_ensemble(history) -> Optional[dict]:
    bp_hist = _clean_bp(history)
    if len(bp_hist) < 5:
        return None

    details = []
    score = {"B": 0.0, "P": 0.0}
    votes = {"B": 0, "P": 0}

    for fn in ALGO_FUNCS:
        try:
            res = fn(bp_hist)
        except Exception as e:
            details.append({"fn": fn.__name__, "error": str(e)})
            continue
        if not res:
            continue
        pred = res.get("pred")
        if pred not in ("B", "P"):
            continue
        weight = ALGO_WEIGHTS.get(res.get("type", "stat"), 1.0)
        conf = float(res.get("conf", 0.0)) * weight
        score[pred] += conf
        votes[pred] += 1
        details.append({
            "fn": fn.__name__,
            "pred": pred,
            "conf": round(conf, 4),
            "reason": res.get("reason"),
            "type": res.get("type"),
        })

    total = score["B"] + score["P"]
    if total <= 0:
        return None

    if score["B"] >= score["P"]:
        rec = "B"
        conf = score["B"] / total
    else:
        rec = "P"
        conf = score["P"] / total

    prob_b = score["B"] / total
    prob_p = score["P"] / total

    return {
        "rec": rec,
        "conf": round(conf, 4),
        "probB": round(prob_b, 4),
        "probP": round(prob_p, 4),
        "score": {k: round(v, 4) for k, v in score.items()},
        "votes": votes,
        "details": details,
        "reason": f"ensemble_{len(details)}_algos",
    }


class SmartBCRPredictor:
    def __init__(self, window_size=15):
        self.window_size = max(5, int(window_size))
        self.history: list[str] = []

    def load_history(self, seq):
        self.history = [str(c).upper() for c in (seq or []) if str(c).upper() in ("B", "P", "T")]

    def add_result(self, res):
        c = str(res or "").upper()
        if c in ("B", "P", "T"):
            self.history.append(c)

    def predict(self):
        recent = self.history[-self.window_size:]
        out = predict_ensemble(recent)
        if not out:
            bp = _clean_bp(recent)
            fallback = bp[-1] if bp else "B"
            return {
                "rec": fallback,
                "conf": 0.50,
                "probB": 0.50 if fallback == "B" else 0.50,
                "probP": 0.50 if fallback == "P" else 0.50,
                "votes": {"B": 0, "P": 0},
                "reason": "insufficient_history",
            }
        return out


def backtest(seq, window_size=15):
    clean = [str(c).upper() for c in (seq or []) if str(c).upper() in ("B", "P", "T")]
    if len(clean) < 2:
        return {"correct": 0, "wrong": 0, "total": 0, "accuracy": 0.0}

    pred = SmartBCRPredictor(window_size=window_size)
    pred.load_history(clean[:1])
    correct = wrong = total = 0

    for i in range(1, len(clean)):
        out = pred.predict()
        actual = clean[i]
        if actual != "T":
            total += 1
            if out["rec"] == actual:
                correct += 1
            else:
                wrong += 1
        pred.add_result(actual)

    acc = round((correct / total) * 100, 2) if total else 0.0
    return {"correct": correct, "wrong": wrong, "total": total, "accuracy": acc}
