"""Turn a user's greedy rule like "v / w" into a safe Python function.

We never call eval(). We read the text with `ast` and only allow
numbers, the problem's letters, + - * / // % **, and a few functions.
"""
from __future__ import annotations

import ast
import math
import operator


class RuleError(ValueError):
    """A friendly message about why a rule can't be read."""


def _div(a, b):
    if b == 0:
        return math.inf if a > 0 else (-math.inf if a < 0 else 0.0)
    return a / b


def _floordiv(a, b):
    if b == 0:
        return _div(a, b)
    return a // b


def _mod(a, b):
    return 0 if b == 0 else a % b


def _pow(a, b):
    if abs(b) > 6 or abs(a) > 10_000:
        raise RuleError("That power is too big. Keep exponents small (at most 6).")
    try:
        return float(a) ** b
    except (OverflowError, ZeroDivisionError):
        return math.inf


_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: _div,
    ast.FloorDiv: _floordiv,
    ast.Mod: _mod,
    ast.Pow: _pow,
}

_FUNCS = {
    "min": min,
    "max": max,
    "abs": abs,
    "sqrt": lambda x: math.sqrt(x) if x > 0 else 0.0,
    "log": lambda x: math.log(x) if x > 0 else -math.inf,
}

MAX_LEN = 120


def compile_rule(text, letters):
    """Return f(env) -> float. `letters` is a dict like {"v": "value", "w": "weight"}."""
    text = (text or "").strip()
    names = ", ".join(sorted(letters))
    if not text:
        raise RuleError(f"Write a rule first, for example using: {names}")
    if len(text) > MAX_LEN:
        raise RuleError(f"Keep the rule under {MAX_LEN} characters.")
    try:
        tree = ast.parse(text, mode="eval")
    except SyntaxError:
        raise RuleError(f"I couldn't read that. Use numbers, + - * / ( ) and the letters: {names}")

    def build(node):
        if isinstance(node, ast.Expression):
            return build(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            value = node.value
            return lambda env: value
        if isinstance(node, ast.Name):
            if node.id not in letters:
                raise RuleError(f"Unknown letter '{node.id}'. In this case you can use: {names}")
            key = node.id
            return lambda env: env[key]
        if isinstance(node, ast.BinOp) and type(node.op) in _BINOPS:
            fn, left, right = _BINOPS[type(node.op)], build(node.left), build(node.right)
            return lambda env: fn(left(env), right(env))
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
            inner = build(node.operand)
            if isinstance(node.op, ast.USub):
                return lambda env: -inner(env)
            return inner
        if (isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in _FUNCS
                and not node.keywords and 1 <= len(node.args) <= 4):
            fn = _FUNCS[node.func.id]
            args = [build(a) for a in node.args]
            if node.func.id in ("min", "max") and len(args) < 2:
                raise RuleError(f"{node.func.id}() needs at least two things to compare.")
            if node.func.id not in ("min", "max") and len(args) != 1:
                raise RuleError(f"{node.func.id}() takes exactly one thing.")
            return lambda env: fn(*[a(env) for a in args])
        raise RuleError("Only simple math is allowed: numbers, letters, + - * / // % **, "
                        "and min, max, abs, sqrt, log.")

    fn = build(tree)

    def score(env):
        value = fn(env)
        try:
            value = float(value)
        except (TypeError, ValueError, OverflowError):
            return 0.0
        return 0.0 if math.isnan(value) else value

    return score


def rank(envs, score, order):
    """Indexes sorted by score. order 'desc' = biggest score first. Ties keep input order."""
    scores = [score(e) for e in envs]
    sign = -1 if order == "desc" else 1
    return sorted(range(len(envs)), key=lambda i: (sign * scores[i], i)), scores
