const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../public/js/challenge.js");

function bruteForce(items, capacity) {
  let best = 0;

  for (let mask = 0; mask < (1 << items.length); mask++) {
    let weight = 0;
    let gold = 0;

    items.forEach((item, index) => {
      if (mask & (1 << index)) {
        weight += item.weight;
        gold += item.value;
      }
    });

    if (weight <= capacity) {
      best = Math.max(best, gold);
    }
  }

  return best;
}

test("same date produces the same challenge", () => {
  assert.deepEqual(
    engine.create("2026-12-16"),
    engine.create("2026-12-16")
  );
});

test("consecutive dates produce different puzzles", () => {
  assert.notDeepEqual(
    engine.create("2026-12-16").items,
    engine.create("2026-12-17").items
  );
});

test("every daily puzzle allows greedy to be beaten", () => {
  for (let day = 0; day < 365; day++) {
    const date = new Date(Date.UTC(2026, 0, 1 + day))
      .toISOString().slice(0, 10);

    const puzzle = engine.create(date);

    assert.equal(puzzle.items.length, 6);
    assert.ok(puzzle.optimalScore > puzzle.greedyScore);
    assert.equal(
      puzzle.optimalScore,
      bruteForce(puzzle.items, puzzle.capacity)
    );
  }
});

test("classic knapsack counterexample", () => {
  const items = [
    { weight: 10, value: 60 },
    { weight: 20, value: 100 },
    { weight: 30, value: 120 }
  ];

  assert.equal(engine.greedy(items, 50), 160);
  assert.equal(engine.optimal(items, 50), 220);
});
