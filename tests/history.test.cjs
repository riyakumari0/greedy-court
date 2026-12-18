const test = require("node:test");
const assert = require("node:assert/strict");

function freshHistory() {
  const file = require.resolve("../public/js/history.js");
  delete require.cache[file];

  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {}
  };

  return require(file);
}

function result(date, gold) {
  return {
    date,
    gold,
    greedyScore: 160,
    optimalScore: 220
  };
}

test("new player starts with empty history", () => {
  const history = freshHistory();
  assert.equal(history.getHistory().length, 0);
  assert.equal(history.getStats().accuracy, 0);
});

test("records a completed challenge", () => {
  const history = freshHistory();

  history.record(result("2026-12-18", 220));

  assert.equal(history.getStats().solved, 1);
  assert.equal(history.getStats().accuracy, 100);
});

test("retains the highest score across attempts", () => {
  const history = freshHistory();

  history.record(result("2026-12-18", 220));
  history.record(result("2026-12-18", 100));

  assert.equal(history.getHistory()[0].gold, 220);
  assert.equal(history.getStats().attempts, 2);
  assert.equal(history.getStats().solved, 1);
});

test("repeated attempts count as one daily challenge", () => {
  const history = freshHistory();

  history.record(result("2026-12-18", 100));
  history.record(result("2026-12-18", 180));

  assert.equal(history.getStats().played, 1);
  assert.equal(history.getStats().beaten, 1);
  assert.equal(history.getStats().solved, 0);
});

test("sorts newest challenges first", () => {
  const history = freshHistory();

  history.record(result("2026-12-16", 120));
  history.record(result("2026-12-18", 220));
  history.record(result("2026-12-17", 180));

  assert.equal(history.getHistory()[0].date, "2026-12-18");
  assert.equal(history.getStats().played, 3);
});
