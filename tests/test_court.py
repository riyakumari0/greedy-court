"""Run:  python3 -m unittest discover tests"""
import io
import json
import os
import random
import sys
import unittest
from itertools import combinations, permutations

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from court.problems import Bakery, Intervals, Jobs, Knapsack, WeightedIntervals  # noqa: E402
from court.rules import RuleError, compile_rule  # noqa: E402
from court.trial import TrialError, run  # noqa: E402
from court.webapp import app  # noqa: E402


def worst_late(items, order):
    clock = worst = 0
    for i in order:
        clock += items[i]["t"]
        worst = max(worst, clock - items[i]["d"])
    return worst


def brute(case, inst):
    """Try every subset (or every order): the slow, obviously-correct answer."""
    items = inst["items"]
    if isinstance(case, Bakery):
        return min(worst_late(items, p) for p in permutations(range(len(items))))
    best = 0
    for k in range(len(items) + 1):
        for sub in combinations(range(len(items)), k):
            if isinstance(case, Knapsack):
                if sum(items[i]["w"] for i in sub) <= inst["cap"]:
                    best = max(best, sum(items[i]["v"] for i in sub))
            elif isinstance(case, Intervals):
                if all(not case.overlap(items[a], items[b]) for a, b in combinations(sub, 2)):
                    best = max(best, sum(case.weight(items[i]) for i in sub))
            elif isinstance(case, Jobs):
                ds = sorted(items[i]["d"] for i in sub)
                if all(d >= t + 1 for t, d in enumerate(ds)):
                    best = max(best, sum(items[i]["p"] for i in sub))
    return best


class JudgeIsRight(unittest.TestCase):
    def test_dp_matches_brute_force(self):
        rng = random.Random(42)
        for case in (Knapsack(), Intervals(), WeightedIntervals(), Jobs(), Bakery()):
            for _ in range(300):
                inst = case.generate(rng, rng.randint(1, 7))
                self.assertEqual(case.judge(inst), brute(case, inst), (case.id, inst))
                value, picked, _ = case.judge(inst, trace=True)
                self.assertEqual(value, case.judge(inst))

    def test_bakery_judge_order_is_real(self):
        rng = random.Random(7)
        case = Bakery()
        for _ in range(200):
            inst = case.generate(rng, rng.randint(1, 7))
            value, order, trace = case.judge(inst, trace=True)
            self.assertEqual(sorted(order), list(range(len(inst["items"]))))
            self.assertEqual(max(0, worst_late(inst["items"], order)), value)
            self.assertEqual(trace["groups"][-1]["best"], value)


class Rules(unittest.TestCase):
    def test_math(self):
        f = compile_rule("v / w + max(v, 2) - abs(-1)", {"v": "", "w": ""})
        self.assertAlmostEqual(f({"v": 6, "w": 3}), 2 + 6 - 1)

    def test_divide_by_zero_is_safe(self):
        self.assertEqual(compile_rule("v / w", {"v": "", "w": ""})({"v": 1, "w": 0}), float("inf"))

    def test_rejects_code(self):
        for bad in ("__import__('os')", "v.real", "[v]", "lambda: 1", "w", "v if v else 1", "True"):
            with self.assertRaises(RuleError, msg=bad):
                compile_rule(bad, {"v": ""})


class Verdicts(unittest.TestCase):
    def test_known_correct_rules_walk_free(self):
        self.assertEqual(run("activity", "e", "asc", seed=1)["verdict"], "acquitted")
        self.assertEqual(run("jobs", "p", "desc", seed=1)["verdict"], "acquitted")

    def test_known_wrong_rules_are_convicted_with_real_proof(self):
        for case_id, expr, order in [("knapsack", "v / w", "desc"), ("activity", "s", "asc"),
                                     ("gigs", "v", "desc"), ("jobs", "d", "asc")]:
            res = run(case_id, expr, order, seed=3)
            self.assertEqual(res["verdict"], "guilty", case_id)
            ev = res["evidence"]
            self.assertLess(ev["greedy"]["value"], ev["judge"]["value"])

    def test_coins(self):
        self.assertEqual(run("coins", coins=[1, 2, 5, 10, 20, 50, 100])["verdict"], "innocent")
        res = run("coins", coins=[4, 1, 3])
        self.assertEqual((res["verdict"], res["evidence"]["amount"]), ("guilty", 6))
        self.assertEqual(run("coins", coins=[1, 3, 6, 12, 24, 30])["evidence"]["amount"], 48)
        with self.assertRaises(TrialError):
            run("coins", coins=[2, 5])

    def test_bakery(self):
        self.assertEqual(run("bakery", "d", "asc", seed=1)["verdict"], "acquitted")
        for expr, order in [("t", "asc"), ("s", "asc"), ("t", "desc")]:
            res = run("bakery", expr, order, seed=3)
            self.assertEqual(res["verdict"], "guilty", expr)
            ev = res["evidence"]
            self.assertGreater(ev["greedy"]["value"], ev["judge"]["value"])

    def test_bad_rule_message(self):
        with self.assertRaises(TrialError):
            run("knapsack", "x * 2", "desc")


class Web(unittest.TestCase):
    def call(self, method, path, body=None):
        raw = json.dumps(body).encode() if body is not None else b""
        env = {"REQUEST_METHOD": method, "PATH_INFO": path, "CONTENT_LENGTH": str(len(raw)), "wsgi.input": io.BytesIO(raw)}
        out = {}
        data = b"".join(app(env, lambda status, headers: out.update(status=status)))
        return int(out["status"].split()[0]), data

    def test_api(self):
        code, data = self.call("GET", "/api/docket")
        self.assertEqual(code, 200)
        self.assertEqual(len(json.loads(data)["cases"]), 6)
        code, data = self.call("POST", "/api/trial", {"case": "knapsack", "expr": "v", "order": "desc", "seed": 1})
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(data)["verdict"], "guilty")
        code, _ = self.call("POST", "/api/trial", {"case": "knapsack", "expr": "import os"})
        self.assertEqual(code, 400)
        code, _ = self.call("GET", "/../server.py")
        self.assertEqual(code, 404)
        code, _ = self.call("GET", "/")
        self.assertEqual(code, 200)


if __name__ == "__main__":
    unittest.main()
