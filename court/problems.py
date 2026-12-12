"""The cases on the docket.

Every case has:
  generate(rng, n)        -> a random small puzzle
  greedy(inst, score, o)  -> what the user's greedy rule does
  judge(inst)             -> the true best answer (dynamic programming)
  shrink(inst)            -> smaller versions of a puzzle (to find the simplest proof)
"""
from __future__ import annotations

from .rules import rank

LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def label(i):
    return LABELS[i] if i < len(LABELS) else f"#{i + 1}"


class Case:
    id = ""
    number = 0
    title = ""
    kind = ""
    goal = "max"
    min_n, max_n = 2, 8
    letters: dict = {}
    presets: list = []
    story = ""
    unit = "points"
    lesson = ""

    def info(self):
        return {
            "id": self.id, "number": self.number, "title": self.title, "kind": self.kind,
            "goal": self.goal, "letters": self.letters, "presets": self.presets,
            "story": self.story, "unit": self.unit, "lesson": self.lesson,
            "mode": "rule",
        }

    def measure(self, inst):
        """Shrinking only accepts puzzles with a smaller measure, so it always stops."""
        items = inst["items"]
        return (len(items), sum(sum(it.values()) for it in items) + inst.get("cap", 0))

    def plural(self, k):
        if self.unit.endswith("s") and k == 1:
            return self.unit[:-1]
        return self.unit

    def worse(self, got, best):
        return got < best if self.goal == "max" else got > best

    def ratio(self, got, best):
        if self.goal == "max":
            return got / best if best else 1.0
        return best / got if got else 1.0


# --------------------------------------------------------------------------- 1. knapsack
class Knapsack(Case):
    id, number, kind = "knapsack", 1, "knapsack"
    title = "The Knapsack Heist"
    unit = "gold"
    letters = {"v": "value of the item (gold)", "w": "weight of the item (kg)"}
    presets = [
        {"name": "The Big Spender", "expr": "v", "order": "desc", "note": "most valuable first"},
        {"name": "Featherweight", "expr": "w", "order": "asc", "note": "lightest first"},
        {"name": "The Accountant", "expr": "v / w", "order": "desc", "note": "best gold per kg"},
        {"name": "The Haggler", "expr": "v - w", "order": "desc", "note": "value minus weight"},
    ]
    story = ("A thief has one bag that can hold a limited weight. Each item is all-or-nothing: "
             "you take the whole item or leave it. Your rule decides the order the thief picks items, "
             "and the thief takes every item that still fits. Goal: the most gold.")
    lesson = ("No simple order works for the 0/1 knapsack. Every greedy rule here can be convicted, "
              "even 'best gold per kg', because a great small item can leave a gap no other item fills. "
              "The judge fills a table: best[i][c] = most gold using the first i items with room c. "
              "(If items could be cut into pieces, 'best gold per kg' would be perfect. That is the fractional knapsack.)")

    def generate(self, rng, n):
        items = [{"w": rng.randint(1, 9), "v": rng.randint(1, 12)} for _ in range(n)]
        total = sum(it["w"] for it in items)
        cap = rng.randint(max(1, total // 4), max(1, (total * 3) // 4))
        return {"items": items, "cap": cap}

    def envs(self, inst):
        return [dict(it) for it in inst["items"]]

    def greedy(self, inst, score, order):
        items, cap = inst["items"], inst["cap"]
        idx, scores = rank(self.envs(inst), score, order)
        load = value = 0
        picked, steps = [], []
        for i in idx:
            it = items[i]
            if load + it["w"] <= cap:
                steps.append({"i": i, "take": True, "score": scores[i],
                              "why": f"fits: {load} + {it['w']} ≤ {cap} kg"})
                load += it["w"]
                value += it["v"]
                picked.append(i)
            else:
                steps.append({"i": i, "take": False, "score": scores[i],
                              "why": f"too heavy: {load} + {it['w']} > {cap} kg"})
        return value, picked, steps

    def judge(self, inst, trace=False):
        items, cap = inst["items"], inst["cap"]
        n = len(items)
        dp = [[0] * (cap + 1) for _ in range(n + 1)]
        for i in range(1, n + 1):
            w, v = items[i - 1]["w"], items[i - 1]["v"]
            prev, row = dp[i - 1], dp[i]
            for c in range(cap + 1):
                row[c] = prev[c]
                if w <= c and prev[c - w] + v > row[c]:
                    row[c] = prev[c - w] + v
        if not trace:
            return dp[n][cap]
        picked, path, c = [], [], cap
        for i in range(n, 0, -1):
            path.append([i, c])
            if dp[i][c] != dp[i - 1][c]:
                picked.append(i - 1)
                c -= items[i - 1]["w"]
        path.append([0, c])
        picked.reverse()
        return dp[n][cap], picked, {"table": dp, "path": path,
                                    "rows": ["∅"] + [label(i) for i in range(n)]}

    def shrink(self, inst):
        items, cap = inst["items"], inst["cap"]
        if len(items) > 1:
            for k in range(len(items)):
                yield {"items": items[:k] + items[k + 1:], "cap": cap}
        if cap > 1:
            yield {"items": items, "cap": cap - 1}
        for k, it in enumerate(items):
            for field in ("w", "v"):
                if it[field] > 1:
                    new = [dict(x) for x in items]
                    new[k][field] -= 1
                    yield {"items": new, "cap": cap}


# --------------------------------------------------------------------------- 2 + 3. intervals
class Intervals(Case):
    id, number, kind = "activity", 2, "intervals"
    title = "The Overbooked Hall"
    unit = "events"
    weighted = False
    T = 16
    min_n, max_n = 2, 13
    letters = {"s": "start time", "e": "end time", "d": "duration (e - s)",
               "c": "how many other events it clashes with"}
    presets = [
        {"name": "Early Bird", "expr": "s", "order": "asc", "note": "starts first"},
        {"name": "Quick Exit", "expr": "e", "order": "asc", "note": "ends first"},
        {"name": "Speed Dater", "expr": "d", "order": "asc", "note": "shortest first"},
        {"name": "The Diplomat", "expr": "c", "order": "asc", "note": "fewest clashes first"},
    ]
    story = ("One hall, many event requests. Two events can't overlap (one may start exactly when another ends). "
             "Your rule sets the order you look at requests, and you accept each one that doesn't clash. "
             "Goal: host as many events as possible.")
    lesson = ("'Ends first' is truly correct. Simple reason: the event that ends earliest leaves the most "
              "time for everything else, so swapping it into any best plan never hurts (the 'exchange argument'). "
              "'Fewest clashes' is famous because it looks right and is hard to catch: its smallest counterexample "
              "needs many events, so quick random tests usually miss it. This court runs thousands of puzzles with up to 13 events, so watch what happens.")

    def generate(self, rng, n):
        ev = []
        for _ in range(n):
            s = rng.randint(0, self.T - 1)
            e = min(self.T, s + rng.randint(1, 6))
            item = {"s": s, "e": e}
            if self.weighted:
                item["v"] = rng.randint(1, 9)
            ev.append(item)
        return {"items": ev}

    def measure(self, inst):
        items = inst["items"]
        return (len(items), sum(it["e"] - it["s"] + it.get("v", 0) for it in items), sum(it["s"] for it in items))

    @staticmethod
    def overlap(a, b):
        return a["s"] < b["e"] and b["s"] < a["e"]

    def weight(self, it):
        return it["v"] if self.weighted else 1

    def envs(self, inst):
        items = inst["items"]
        out = []
        for i, it in enumerate(items):
            env = {"s": it["s"], "e": it["e"], "d": it["e"] - it["s"],
                   "c": sum(1 for j, o in enumerate(items) if j != i and self.overlap(it, o))}
            if self.weighted:
                env["v"] = it["v"]
            out.append(env)
        return out

    def greedy(self, inst, score, order):
        items = inst["items"]
        idx, scores = rank(self.envs(inst), score, order)
        picked, steps, value = [], [], 0
        for i in idx:
            clash = next((j for j in picked if self.overlap(items[i], items[j])), None)
            if clash is None:
                picked.append(i)
                value += self.weight(items[i])
                steps.append({"i": i, "take": True, "score": scores[i], "why": "no clash, accepted"})
            else:
                steps.append({"i": i, "take": False, "score": scores[i], "why": f"clashes with {label(clash)}"})
        return value, sorted(picked), steps

    def judge(self, inst, trace=False):
        items = inst["items"]
        order = sorted(range(len(items)), key=lambda i: (items[i]["e"], items[i]["s"], i))
        n = len(order)
        p = []
        for j in range(n):
            sj = items[order[j]]["s"]
            k = j - 1
            while k >= 0 and items[order[k]]["e"] > sj:
                k -= 1
            p.append(k)  # -1 means "nothing before"
        opt = [0] * (n + 1)  # opt[j+1] = best using the first j+1 events by end time
        for j in range(n):
            take = self.weight(items[order[j]]) + opt[p[j] + 1]
            opt[j + 1] = max(opt[j], take)
        if not trace:
            return opt[n]
        picked, path, j = [], [], n - 1
        while j >= 0:
            path.append(j)
            take = self.weight(items[order[j]]) + opt[p[j] + 1]
            if take >= opt[j] and take == opt[j + 1]:
                picked.append(order[j])
                j = p[j]
            else:
                j -= 1
        return opt[n], sorted(picked), {
            "order": order, "p": p, "opt": opt, "path": path,
            "rows": [label(i) for i in order],
        }

    def shrink(self, inst):
        items = inst["items"]
        if len(items) > 1:
            for k in range(len(items)):
                yield {"items": items[:k] + items[k + 1:]}
        for k, it in enumerate(items):
            tweaks = []
            if it["e"] - it["s"] > 1:
                tweaks += [("s", 1), ("e", -1)]
            if it["s"] > 0:
                tweaks.append(("s", -1))
                tweaks.append(("both", -1))
            if self.weighted and it["v"] > 1:
                tweaks.append(("v", -1))
            for field, delta in tweaks:
                new = [dict(x) for x in items]
                if field == "both":
                    new[k]["s"] -= 1
                    new[k]["e"] -= 1
                else:
                    new[k][field] += delta
                yield {"items": new}


class WeightedIntervals(Intervals):
    id, number = "gigs", 3
    title = "The Paid Gigs"
    unit = "coins"
    weighted = True
    T = 12
    min_n, max_n = 2, 8
    letters = {"s": "start time", "e": "end time", "d": "duration (e - s)",
               "v": "how much the gig pays", "c": "how many other gigs it clashes with"}
    presets = [
        {"name": "Gold Digger", "expr": "v", "order": "desc", "note": "best pay first"},
        {"name": "Quick Exit", "expr": "e", "order": "asc", "note": "ends first"},
        {"name": "Hourly Hero", "expr": "v / d", "order": "desc", "note": "best pay per hour"},
        {"name": "Cool Head", "expr": "v / (c + 1)", "order": "desc", "note": "pay shared by clashes"},
    ]
    story = ("A musician gets gig offers. Each gig has a start, an end and a payment, and gigs can't overlap. "
             "Your rule sets the order to consider offers; every offer that fits is accepted. Goal: earn the most.")
    lesson = ("Once gigs pay different amounts, 'ends first' breaks too, and so does every simple order. "
              "The judge sorts gigs by end time and asks one question per gig: 'take it (plus the best plan before "
              "it starts) or skip it?' That's weighted interval scheduling, a classic DP.")


# --------------------------------------------------------------------------- 4. jobs
class Jobs(Case):
    id, number, kind = "jobs", 4, "jobs"
    title = "The Deadline Factory"
    unit = "profit"
    min_n, max_n = 2, 8
    letters = {"p": "profit of the job", "d": "deadline (must finish by this hour)"}
    presets = [
        {"name": "Moneybags", "expr": "p", "order": "desc", "note": "most profit first"},
        {"name": "Panic Mode", "expr": "d", "order": "asc", "note": "earliest deadline first"},
        {"name": "Procrastinator", "expr": "d", "order": "desc", "note": "latest deadline first"},
        {"name": "Urgent Money", "expr": "p / d", "order": "desc", "note": "profit per hour of slack"},
    ]
    story = ("A factory machine does one job per hour. Each job has a profit and a deadline hour. "
             "Your rule sets the order you consider jobs; each job goes into the latest free hour before its "
             "deadline, or is dropped if none is free. Goal: the most profit.")
    lesson = ("'Most profit first' is correct here (placing each job as late as possible keeps early hours free). "
              "This works because the accepted jobs form a 'matroid': a structure where greedy-by-weight is always "
              "optimal. The judge checks with DP: sort jobs by deadline and track the best profit for each number "
              "of jobs done.")

    def generate(self, rng, n):
        top = max(1, min(n, 5))
        return {"items": [{"d": rng.randint(1, top), "p": rng.randint(1, 15)} for _ in range(n)]}

    def envs(self, inst):
        return [dict(it) for it in inst["items"]]

    def greedy(self, inst, score, order):
        items = inst["items"]
        idx, scores = rank(self.envs(inst), score, order)
        horizon = max(it["d"] for it in items)
        slots = [None] * horizon
        steps, value = [], 0
        for i in idx:
            t = min(items[i]["d"], horizon) - 1
            while t >= 0 and slots[t] is not None:
                t -= 1
            if t >= 0:
                slots[t] = i
                value += items[i]["p"]
                steps.append({"i": i, "take": True, "score": scores[i], "slot": t + 1,
                              "why": f"placed in hour {t + 1}"})
            else:
                steps.append({"i": i, "take": False, "score": scores[i],
                              "why": f"no free hour before deadline {items[i]['d']}"})
        picked = sorted(i for i in slots if i is not None)
        return value, picked, steps

    def judge(self, inst, trace=False):
        items = inst["items"]
        order = sorted(range(len(items)), key=lambda i: (items[i]["d"], i))
        n = len(order)
        neg = float("-inf")
        dp = [[neg] * (n + 1) for _ in range(n + 1)]
        dp[0][0] = 0
        for r in range(1, n + 1):
            job = items[order[r - 1]]
            for t in range(n + 1):
                dp[r][t] = dp[r - 1][t]
                if t >= 1 and t <= job["d"] and dp[r - 1][t - 1] != neg:
                    dp[r][t] = max(dp[r][t], dp[r - 1][t - 1] + job["p"])
        best = max(dp[n])
        if not trace:
            return best
        t = dp[n].index(best)
        picked, path = [], []
        for r in range(n, 0, -1):
            path.append([r, t])
            if dp[r][t] != dp[r - 1][t]:
                picked.append(order[r - 1])
                t -= 1
        path.append([0, t])
        table = [[None if x == neg else x for x in row] for row in dp]
        # the judge's schedule: chosen jobs in deadline order fill hours 1, 2, 3...
        chosen = sorted(picked, key=lambda i: (items[i]["d"], i))
        return best, sorted(picked), {"table": table, "path": path, "schedule": chosen,
                                      "rows": ["∅"] + [label(i) for i in order]}

    def shrink(self, inst):
        items = inst["items"]
        if len(items) > 1:
            for k in range(len(items)):
                yield {"items": items[:k] + items[k + 1:]}
        for k, it in enumerate(items):
            for field in ("p", "d"):
                if it[field] > 1:
                    new = [dict(x) for x in items]
                    new[k][field] -= 1
                    yield {"items": new}


# --------------------------------------------------------------------------- 5. coins
class Coins(Case):
    id, number, kind = "coins", 5, "coins"
    title = "The Coin Counterfeit"
    goal = "min"
    unit = "coins"
    story = ("A shopkeeper always gives change the greedy way: the biggest coin that fits, again and again. "
             "You invent the country's coins. Does greedy always give the fewest coins? Here the court can give a "
             "real proof, not just tests.")
    lesson = ("A coin system where greedy always works is called 'canonical' (like 1, 2, 5, 10). "
              "A theorem by Kozen and Zaks (1994) says that if greedy ever fails, it already fails for some amount "
              "smaller than the two biggest coins added together. So the court checks every amount up to that "
              "limit, and the verdict is a proof either way.")
    presets = [
        {"name": "Rupee", "coins": [1, 2, 5, 10, 20, 50, 100], "note": "₹ coins and notes"},
        {"name": "Dollar", "coins": [1, 5, 10, 25], "note": "US cents"},
        {"name": "Tricky Trio", "coins": [1, 3, 4], "note": "a classic trap"},
        {"name": "Old Shilling", "coins": [1, 3, 6, 12, 24, 30], "note": "pre-1971 British pence"},
    ]

    def info(self):
        data = super().info()
        data["mode"] = "coins"
        return data

    @staticmethod
    def greedy_coins(coins, amount):
        out = []
        for c in sorted(coins, reverse=True):
            while amount >= c:
                amount -= c
                out.append(c)
        return out

    @staticmethod
    def table(coins, top):
        best = [0] + [None] * top
        last = [0] * (top + 1)
        for a in range(1, top + 1):
            for c in coins:
                if c <= a and best[a - c] is not None and (best[a] is None or best[a - c] + 1 < best[a]):
                    best[a] = best[a - c] + 1
                    last[a] = c
        return best, last


# --------------------------------------------------------------------------- 6. bakery
class Bakery(Case):
    id, number, kind = "bakery", 6, "lateness"
    title = "The Late Bakery"
    goal = "min"
    unit = "hours late"
    min_n, max_n = 2, 7
    letters = {"t": "hours the cake takes to bake", "d": "hour the cake is due",
               "s": "slack: d - t (how long it could wait)"}
    presets = [
        {"name": "Quick Bake", "expr": "t", "order": "asc", "note": "quickest cake first"},
        {"name": "Promise Keeper", "expr": "d", "order": "asc", "note": "earliest due first"},
        {"name": "Tight Squeeze", "expr": "s", "order": "asc", "note": "least slack first"},
        {"name": "Big Batch", "expr": "t", "order": "desc", "note": "longest bake first"},
    ]
    story = ("A bakery has one oven and a pile of cake orders. Each cake takes some hours to bake and is due at a "
             "certain hour. The oven starts at hour 0, bakes one cake at a time with no breaks, and every cake must "
             "be baked. Your rule sets the baking order. Goal: the latest cake should be as little late as possible.")
    lesson = ("'Earliest due first' is truly correct. Simple reason: if a plan bakes a cake due later right before "
              "a cake due sooner, swapping the two never makes the worst cake any later (the 'exchange argument'). "
              "'Least slack first' sounds even smarter, but it is a famous trap: a quick cake due soon gets stuck "
              "behind a long one. The judge trusts no order. For every group of cakes it asks: 'if exactly these "
              "are baked first, which one should come out of the oven last?' That is a DP over all 2^n groups. "
              "(This is the 'minimize lateness' problem from Kleinberg and Tardos' Algorithm Design.)")

    def plural(self, k):
        return "hour late" if k == 1 else "hours late"

    def generate(self, rng, n):
        cakes = [{"t": rng.randint(1, 6)} for _ in range(n)]
        total = sum(c["t"] for c in cakes)
        for c in cakes:
            c["d"] = rng.randint(1, total)
        return {"items": cakes}

    def envs(self, inst):
        return [{"t": it["t"], "d": it["d"], "s": it["d"] - it["t"]} for it in inst["items"]]

    def greedy(self, inst, score, order):
        items = inst["items"]
        idx, scores = rank(self.envs(inst), score, order)
        clock = worst = 0
        steps = []
        for i in idx:
            start, clock = clock, clock + items[i]["t"]
            late = max(0, clock - items[i]["d"])
            worst = max(worst, late)
            when = f"{late} {self.plural(late)}" if late else "on time"
            steps.append({"i": i, "take": True, "verb": "baked", "score": scores[i],
                          "why": f"hours {start}–{clock}, due by {items[i]['d']}: {when}"})
        return worst, idx, steps

    def judge(self, inst, trace=False):
        items = inst["items"]
        n = len(items)
        size = 1 << n
        bake = [it["t"] for it in items]
        due = [it["d"] for it in items]
        time = [0] * size     # time[S] = hours to bake every cake in group S
        best = [0] * size     # best[S] = smallest worst-lateness if group S is baked first
        last = [-1] * size    # last[S] = which cake of S should come out of the oven last
        for m in range(1, size):
            low = (m & -m).bit_length() - 1
            time[m] = time[m & (m - 1)] + bake[low]
            top = None
            for j in range(n):
                if m >> j & 1:
                    cand = max(best[m ^ (1 << j)], time[m] - due[j])
                    if top is None or cand < top:
                        top, last[m] = cand, j
            best[m] = top
        full = size - 1
        if not trace:
            return best[full]
        order, path, m = [], [full], full
        while m:
            order.append(last[m])
            m ^= 1 << last[m]
            path.append(m)
        order.reverse()
        on_path = set(path)
        show = range(size) if n <= 4 else sorted(on_path)
        groups = []
        for m in sorted(show, key=lambda g: (bin(g).count("1"), g)):
            j = last[m]
            groups.append({"set": [i for i in range(n) if m >> i & 1], "time": time[m],
                           "last": j if m else None, "late": max(0, time[m] - due[j]) if m else 0,
                           "best": best[m], "path": m in on_path})
        return best[full], order, {"groups": groups, "all": n <= 4, "count": size, "order": order}

    def shrink(self, inst):
        items = inst["items"]
        if len(items) > 1:
            for k in range(len(items)):
                yield {"items": items[:k] + items[k + 1:]}
        for k, it in enumerate(items):
            for field in ("t", "d"):
                if it[field] > 1:
                    new = [dict(x) for x in items]
                    new[k][field] -= 1
                    yield {"items": new}
