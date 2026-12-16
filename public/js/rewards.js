(() => {
  "use strict";

  const KEY = "greedy-court-progress-v1";

  let progress = {
    streak: 0,
    solved: 0,
    lastDate: null,
    best: 0
  };

  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === "object") {
      progress = { ...progress, ...saved };
    }
  } catch {
    // Continue when browser storage is unavailable.
  }

  function dayNumber(date) {
    return Date.parse(date + "T00:00:00Z") / 86400000;
  }

  function displayStreak() {
    const panel = document.querySelector(".daily-trial summary");
    if (!panel) return;

    let badge = document.getElementById("daily-streak");

    if (!badge) {
      badge = document.createElement("div");
      badge.id = "daily-streak";
      panel.append(badge);
    }

    const today = new Date().toISOString().slice(0, 10);

    const active = progress.lastDate &&
      dayNumber(today) - dayNumber(progress.lastDate) <= 1;

    badge.textContent = active
      ? `🔥 ${progress.streak}-day streak · ${progress.solved} solved`
      : "Solve today's challenge to start a streak";
  }

  displayStreak();

  window.addEventListener("daily-verdict", event => {
    const result = event.detail;
    const container = document.getElementById("daily-rewards");

    if (!container) return;

    let saved = true;

    if (result.optimal && progress.lastDate !== result.date) {
      const consecutive = progress.lastDate &&
        dayNumber(result.date) - dayNumber(progress.lastDate) === 1;

      progress.streak = consecutive ? progress.streak + 1 : 1;
      progress.solved += 1;
      progress.lastDate = result.date;
      progress.best = Math.max(progress.best, progress.streak);

      try {
        localStorage.setItem(KEY, JSON.stringify(progress));
      } catch {
        saved = false;
      }
    }

    displayStreak();

    const badge = result.optimal
      ? "🏆 Master Strategist"
      : result.beaten
      ? "⚖️ Greedy Slayer"
      : "📜 Apprentice Advocate";

    const title = document.createElement("h4");
    title.className = "reward-title";
    title.textContent = badge;

    const stats = document.createElement("p");
    stats.className = "reward-stats";
    stats.textContent =
      `${progress.solved} solved · Best streak: ${progress.best} days`;

    const message = document.createElement("p");
    message.textContent = !saved
      ? "Progress is available for this session only."
      : result.optimal
      ? "Today's case has been solved."
      : "Find the optimal solution to earn today's streak.";

    const share = document.createElement("button");
    share.type = "button";
    share.className = "daily-button daily-primary";
    share.textContent = "Share Verdict";

    const feedback = document.createElement("p");
    feedback.setAttribute("role", "status");

    const grid = Array.from({ length: 6 }, (_, i) =>
      result.selected.includes(i) ? "🟩" : "⬜"
    ).join("");

    const text = [
      "⚖️ The Daily Optimum",
      result.date,
      grid,
      badge,
      `💰 ${result.gold}/${result.optimalScore} gold`,
      `🎯 ${result.accuracy}% of optimal`,
      result.beaten ? "I beat the greedy algorithm!" : "Can you beat Greedy?",
      location.origin + location.pathname
    ].join("\n");

    share.addEventListener("click", async () => {
      try {
        if (navigator.share) {
          await navigator.share({
            title: "The Daily Optimum",
            text
          });
        } else {
          await navigator.clipboard.writeText(text);
          feedback.textContent = "Verdict copied to clipboard!";
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          window.prompt("Copy your verdict:", text);
        }
      }
    });

    container.replaceChildren(title, stats, message, share, feedback);
  });
})();
