"""Run a trial: hunt for a counterexample, shrink it, and build the evidence."""
from __future__ import annotations

import random
import time

from .problems import Bakery, Coins, Intervals, Jobs, Knapsack, WeightedIntervals, label
from .rules import RuleError, compile_rule

CASES = [Knapsack(), Intervals(), WeightedIntervals(), Jobs(), Coins(), Bakery()]
BY_ID = {c.id: c for c in CASES}

PER_SIZE = 1500      # random puzzles per size
TIME_LIMIT = 4.0     # seconds (Vercel-friendly)
MAX_SHRINK = 600


class TrialError(ValueError):
    pass


def docket():
    return [c.info() for c in CASES]


def run(case_id, expr=None, order="desc", coins=None, seed=None):
    case = BY_ID.get(case_id)
    if case is None:
        raise TrialError("There is no such case on the docket.")
    if isinstance(case, Coins):
        return _coin_trial(case, coins)
    if order not in ("asc", "desc"):
        raise TrialError("Order must be 'asc' or 'desc'.")
    try:
        score = compile_rule(expr, case.letters)
    except RuleError as e:
        raise TrialError(str(e))
    return _rule_trial(case, score, expr.strip(), order, seed)


def _fails(case, score, order):
    def check(inst):
        got = case.greedy(inst, score, order)[0]
        return case.worse(got, case.judge(inst))
    return check


def _rule_trial(case, score, expr, order, seed):
    if seed is None:
        seed = random.randrange(1 << 30)
    rng = random.Random(seed)
    started = time.time()
    tried = wrong = 0
    by_size, first, worst = [], None, None
    fails = _fails(case, score, order)

    for n in range(case.min_n, case.max_n + 1):
        t = w = 0
        for _ in range(PER_SIZE):
            inst = case.generate(rng, n)
            got = case.greedy(inst, score, order)[0]
            best = case.judge(inst)
            t += 1
            if case.worse(got, best):
                w += 1
                r = case.ratio(got, best)
                if first is None:
                    first = inst
                if worst is None or r < worst["ratio"]:
                    worst = {"ratio": r, "got": got, "best": best, "n": n}
        tried += t
        wrong += w
        by_size.append({"n": n, "tried": t, "wrong": w})
        if time.time() - started > TIME_LIMIT:
            break

    result = {
        "case": case.id, "kind": case.kind, "expr": expr, "order": order, "seed": seed,
        "tried": tried, "wrong": wrong, "by_size": by_size, "worst": worst,
        "max_n": by_size[-1]["n"], "seconds": round(time.time() - started, 2),
    }
    if first is None:
        result.update(verdict="acquitted", proof=False,
                      headline=f"Not proven guilty: survived {tried:,} cases",
                      summary=(f"The court tried {tried:,} random puzzles with up to {result['max_n']} items "
                               "and your rule always matched the judge. That's strong evidence, but tests are not "
                               "a proof. Read the lesson below to see whether it's truly correct."))
        return result

    small, steps = _shrink(first, fails, case)
    result["evidence"] = evidence(case, small, score, order)
    result["shrink_steps"] = steps
    ev = result["evidence"]
    result.update(verdict="guilty", proof=True,
                  headline=(f"Caught: your rule got {ev['greedy']['value']} {case.plural(ev['greedy']['value'])}, "
                            f"the best is {ev['judge']['value']}"),
                  summary=(f"Your rule was wrong in {wrong:,} of {tried:,} random puzzles "
                           f"({100 * wrong / tried:.1f}%). The court shrank the first failure "
                           f"{steps} times to find the smallest, simplest proof below. "
                           "One counterexample is enough to convict."))
    return result


def _shrink(inst, fails, case):
    steps = budget = 0
    improved = True
    while improved and budget < MAX_SHRINK:
        improved = False
        for cand in case.shrink(inst):
            budget += 1
            if case.measure(cand) < case.measure(inst) and fails(cand):
                inst, improved, steps = cand, True, steps + 1
                break
            if budget >= MAX_SHRINK:
                break
    return inst, steps


def evidence(case, inst, score, order):
    g_value, g_picked, g_steps = case.greedy(inst, score, order)
    j_value, j_picked, trace = case.judge(inst, trace=True)
    envs = case.envs(inst)
    for s in g_steps:
        s["label"] = label(s["i"])
    return {
        "instance": inst,
        "labels": [label(i) for i in range(len(inst["items"]))],
        "envs": envs,
        "greedy": {"value": g_value, "picked": g_picked, "steps": g_steps},
        "judge": {"value": j_value, "picked": j_picked, "trace": trace},
    }


# --------------------------------------------------------------------------- coins
def _parse_coins(coins):
    if not isinstance(coins, list) or not coins:
        raise TrialError("Add some coins first, for example 1, 3, 4.")
    try:
        vals = sorted({int(c) for c in coins})
    except (TypeError, ValueError):
        raise TrialError("Coins must be whole numbers.")
    if vals[0] < 1 or vals[-1] > 1000:
        raise TrialError("Coins must be between 1 and 1000.")
    if len(vals) > 10:
        raise TrialError("Use at most 10 different coins.")
    if vals[0] != 1:
        raise TrialError("Include a coin worth 1, otherwise some amounts can't be paid at all.")
    return vals


def _coin_trial(case, coins):
    started = time.time()
    coins = _parse_coins(coins)
    limit = coins[-1] + coins[-2] if len(coins) >= 2 else 2   # Kozen & Zaks bound
    top = max(limit, 120)
    best, last = case.table(coins, top)
    wrong, first, worst, by_size = 0, None, None, []
    bucket = max(1, top // 12)
    t = w = 0
    for a in range(1, top + 1):
        g = len(case.greedy_coins(coins, a))
        t += 1
        if g > best[a]:
            w += 1
            wrong += 1
            if first is None:
                first = a
            r = best[a] / g
            if worst is None or r < worst["ratio"]:
                worst = {"ratio": r, "got": g, "best": best[a], "n": a}
        if a % bucket == 0 or a == top:
            by_size.append({"n": a, "tried": t, "wrong": w, "bucket": True})
            t = w = 0
    result = {
        "case": case.id, "kind": "coins", "coins": coins, "limit": limit, "tried": top, "wrong": wrong,
        "by_size": by_size, "worst": worst, "proof": True, "seconds": round(time.time() - started, 3),
    }
    if first is None:
        result.update(verdict="innocent",
                      headline="Proven innocent: greedy change is always perfect",
                      summary=(f"Every amount below {limit} (the two biggest coins added) was checked, "
                               "and greedy always used the fewest coins. By the Kozen-Zaks theorem that "
                               "settles it for every amount, forever."))
        return result
    amount = first
    path, a = [], amount
    while a > 0:
        path.append(a)
        a -= last[a]
    path.append(0)
    opt = []
    a = amount
    while a > 0:
        opt.append(last[a])
        a -= last[a]
    g = case.greedy_coins(coins, amount)
    result["evidence"] = {
        "amount": amount,
        "greedy": {"value": len(g), "coins": g},
        "judge": {"value": len(opt), "coins": sorted(opt, reverse=True),
                  "trace": {"best": best[:amount + 1], "last": last[:amount + 1], "path": path}},
    }
    result.update(verdict="guilty",
                  headline=f"Caught: {len(g)} coins for {amount} when {len(opt)} would do",
                  summary=(f"For the amount {amount}, greedy grabs the biggest coin and gets stuck with extra small "
                           f"coins. Greedy was beaten on {wrong} of the first {top} amounts. "
                           f"This is the smallest failing amount, so it's a real proof."))
    return result
