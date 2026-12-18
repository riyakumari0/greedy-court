(function (root) {
  "use strict";

  const KEY = "greedy-court-history-v1";
  let history = {};

  try {
    const saved = JSON.parse(localStorage.getItem(KEY));

    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      history = saved;
    }
  } catch {
    // Keep history in memory when storage is unavailable.
  }

  function record(result) {
    const previous = history[result.date];

    const bestScore = Math.max(
      previous?.gold ?? 0,
      result.gold
    );

    history[result.date] = {
      date: result.date,
      gold: bestScore,
      greedyScore: result.greedyScore,
      optimalScore: result.optimalScore,
      accuracy: Math.round(bestScore / result.optimalScore * 100),
      optimal: bestScore === result.optimalScore,
      beaten: bestScore > result.greedyScore,
      attempts: (previous?.attempts ?? 0) + 1
    };

    try {
      localStorage.setItem(KEY, JSON.stringify(history));
    } catch {
      // Current session remains playable.
    }

    return history[result.date];
  }

  function getHistory() {
    return Object.values(history)
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  function getStats() {
    const records = getHistory();

    return {
      played: records.length,
      solved: records.filter(r => r.optimal).length,
      beaten: records.filter(r => r.beaten).length,
      attempts: records.reduce((sum, r) => sum + r.attempts, 0),
      accuracy: records.length
        ? Math.round(
            records.reduce((sum, r) => sum + r.accuracy, 0)
            / records.length
          )
        : 0
    };
  }

  const api = { record, getHistory, getStats };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.CourtHistory = api;

    root.addEventListener("daily-verdict", event => {
      record(event.detail);
      root.dispatchEvent(new Event("court-history-updated"));
    });
  }
})(globalThis);
