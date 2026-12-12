# Greedy on Trial — *The Daily Optimum*

[![Tests](https://github.com/riyakumari0/greedy-court/actions/workflows/tests.yml/badge.svg)](https://github.com/riyakumari0/greedy-court/actions/workflows/tests.yml)

A newspaper-styled courtroom where **greedy algorithms are put on trial against dynamic programming**.

You write a greedy rule (for example `v / w`, biggest first). The court:

1. **Prosecutes**: invents thousands of random small puzzles and compares your rule with the exact answer.
2. **Shrinks** the first failure step by step until the *smallest, simplest* counterexample is left.
3. **Shows the evidence**: what your rule did, move by move; the judge's DP table filling up, with the
   traceback path; and a "rap sheet" of how often your rule loses at each puzzle size.

| Case | Problem | Correct greedy? |
|---|---|---|
| 1 The Knapsack Heist | 0/1 knapsack | none exists |
| 2 The Overbooked Hall | activity selection | `e` smallest first |
| 3 The Paid Gigs | weighted interval scheduling | none exists |
| 4 The Deadline Factory | job sequencing with deadlines | `p` biggest first |
| 5 The Coin Counterfeit | coin change (you design the coins) | **proven** either way (Kozen–Zaks bound) |
| 6 The Late Bakery | scheduling to minimize the worst lateness | `d` smallest first (earliest due first) |

## Run it

```bash
python3 server.py          # opens http://localhost:8090
python3 -m unittest discover tests
```

There's nothing to install: it uses only the Python standard library, plus plain HTML, CSS and JS.

On every push, GitHub Actions runs the tests and checks that the Vercel entry point (`api/index.py`) loads. See `.github/workflows/tests.yml`.

## Deploy to Vercel

```bash
vercel        # vercel.json already routes /api/* to api/index.py
```

## How it's built

- `court/rules.py`: a safe math reader for your rule (it uses `ast`, never `eval`).
- `court/problems.py`: each case's random generator, greedy runner, exact DP judge, and shrinker.
- `court/trial.py`: the fuzz → shrink → evidence pipeline (about 0.1–0.4 s per trial).
- `public/`: the newspaper UI (stamp, transcript, exhibits, Hall of Records, share links).
- The tests check every DP judge against brute force on random puzzles.
