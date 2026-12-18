(() => {
  "use strict";

  const history = window.CourtHistory;
  const cabinet = document.getElementById("hall-achievements");

  if (!history || !cabinet) return;

  function render() {
    const stats = history.getStats();
    let progress = {};

    try {
      progress = JSON.parse(
        localStorage.getItem("greedy-court-progress-v1")
      ) || {};
    } catch {
      // Continue with available challenge history.
    }

    const solved = Math.max(stats.solved, progress.solved || 0);
    const best = progress.best || 0;

    const badges = [
      ["🎖️", "First Verdict", "Submit a challenge", stats.played > 0 || solved > 0],
      ["⚖️", "Greedy Slayer", "Beat Greedy", stats.beaten > 0 || solved > 0],
      ["🧠", "Perfect Mind", "Find an optimal solution", solved >= 1],
      ["🔥", "On Fire", "Reach a 3-day streak", best >= 3],
      ["🏆", "Court Champion", "Solve 7 challenges", solved >= 7],
      ["👑", "Chief Justice", "Solve 30 challenges", solved >= 30],
      ["💎", "Unstoppable", "Reach a 30-day streak", best >= 30]
    ];

    const unlocked = badges.filter(b => b[3]).length;

    cabinet.innerHTML = `
      <h3 class="hall-heading">Achievement Cabinet</h3>
      <p class="hall-legend">${unlocked} of ${badges.length} unlocked</p>
      <div class="achievement-grid"></div>
    `;

    const grid = cabinet.querySelector(".achievement-grid");

    badges.forEach(([icon, name, description, earned]) => {
      const card = document.createElement("div");
      card.className = `achievement-card ${earned ? "earned" : "locked"}`;

      card.innerHTML = `
        <span class="achievement-icon">${earned ? icon : "🔒"}</span>
        <strong>${name}</strong>
        <small>${description}</small>
        <span class="achievement-status">
          ${earned ? "UNLOCKED" : "LOCKED"}
        </span>
      `;

      grid.append(card);
    });
  }

  window.addEventListener("court-history-updated", render);
  render();
})();
