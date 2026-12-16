(function (root) {
  "use strict";

  const names = [
    "Royal Crown",
    "Ruby Ring",
    "Silver Dagger",
    "Golden Chalice",
    "Emerald Brooch",
    "Sapphire Necklace"
  ];

  function randomGenerator(seed) {
    return function () {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function greedy(items, capacity) {
    const sorted = [...items].sort(
      (a, b) => b.value / b.weight - a.value / a.weight
    );

    let weight = 0;
    let gold = 0;

    for (const item of sorted) {
      if (weight + item.weight <= capacity) {
        weight += item.weight;
        gold += item.value;
      }
    }

    return gold;
  }

  function optimal(items, capacity) {
    const dp = Array(capacity + 1).fill(0);

    for (const item of items) {
      for (let c = capacity; c >= item.weight; c--) {
        dp[c] = Math.max(
          dp[c],
          dp[c - item.weight] + item.value
        );
      }
    }

    return dp[capacity];
  }

  function create(date = new Date().toISOString().slice(0, 10)) {
    const seed = Number(date.replaceAll("-", ""));
    const random = randomGenerator(seed);
    const capacity = 30 + Math.floor(random() * 16);

    for (let attempt = 0; attempt < 200; attempt++) {
      const items = names.map((name, id) => ({
        id,
        name,
        weight: 5 + Math.floor(random() * 21),
        value: 20 + Math.floor(random() * 101)
      }));

      const greedyScore = greedy(items, capacity);
      const optimalScore = optimal(items, capacity);

      if (optimalScore > greedyScore) {
        return {
          date,
          items,
          capacity,
          greedyScore,
          optimalScore
        };
      }
    }

    const items = [
      [10, 60], [20, 100], [30, 120],
      [45, 10], [46, 12], [48, 15]
    ].map(([weight, value], id) => ({
      id, name: names[id], weight, value
    }));

    return {
      date,
      items,
      capacity: 50,
      greedyScore: greedy(items, 50),
      optimalScore: optimal(items, 50)
    };
  }

  const engine = { create, greedy, optimal };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = engine;
  } else {
    root.DailyChallenge = engine;
  }
})(globalThis);
