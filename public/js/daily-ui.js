(() => {
  "use strict";

  const engine = window.DailyChallenge;
  const masthead = document.querySelector(".masthead");

  if (!engine || !masthead || document.querySelector(".daily-trial")) {
    return;
  }

  const puzzle = engine.create();
  const selected = new Set();
  const icons = ["👑", "💍", "🗡️", "🏆", "💎", "📿"];
  let submitted = false;

  const panel = document.createElement("details");
  panel.className = "daily-trial";

  panel.innerHTML = `
    <summary>
      <span class="daily-stamp">DAILY SPECIAL</span>
      <h2>Can You Beat the Greedy?</h2>
      <div>${new Date(puzzle.date + "T00:00:00Z").toLocaleDateString("en-US", {
        month: "long", day: "numeric", year: "numeric", timeZone: "UTC"
      })} · The Knapsack Heist</div>
      <span class="daily-open">OPEN TODAY'S CASE ↓</span>
    </summary>

    <p class="daily-intro">
      Six treasures. One bag. Collect the most gold
      without exceeding ${puzzle.capacity} kg.
    </p>

    <div class="daily-items" id="daily-items"></div>

    <div class="daily-stats" aria-live="polite">
      <span id="daily-weight"></span>
      <span id="daily-gold"></span>
    </div>

    <div class="daily-meter">
      <div id="daily-fill"></div>
    </div>

    <div class="daily-actions">
      <button type="button" class="daily-button daily-primary"
        id="daily-submit">Submit Verdict</button>
      <button type="button" class="daily-button"
        id="daily-reset">Reset Bag</button>
    </div>

    <p class="daily-message" id="daily-message"
      role="status"></p>

    <section class="daily-verdict" id="daily-verdict"
      aria-live="polite" hidden></section>
  `;

  masthead.after(panel);

  const find = id => panel.querySelector("#" + id);
  const cards = [];

  function totals() {
    return puzzle.items.reduce((sum, item) => {
      if (selected.has(item.id)) {
        sum.weight += item.weight;
        sum.gold += item.value;
      }
      return sum;
    }, { weight: 0, gold: 0 });
  }

  function update() {
    const { weight, gold } = totals();

    find("daily-weight").textContent =
      `Bag: ${weight} / ${puzzle.capacity} kg`;

    find("daily-gold").textContent =
      `Gold: ${gold}`;

    find("daily-fill").style.width =
      `${weight / puzzle.capacity * 100}%`;

    find("daily-submit").disabled =
      submitted || selected.size === 0;

    cards.forEach((card, index) => {
      const item = puzzle.items[index];
      const active = selected.has(item.id);

      card.setAttribute("aria-pressed", String(active));
      card.disabled = submitted;
      card.querySelector(".daily-select").textContent =
        active ? "✓ In your bag" : "+ Select";
    });
  }

  puzzle.items.forEach((item, index) => {
    const card = document.createElement("button");

    card.type = "button";
    card.className = "daily-card";

    card.innerHTML = `
      <span class="daily-icon" aria-hidden="true">${icons[index]}</span>
      <strong>${item.name}</strong>
      <small>${item.weight} kg · ${item.value} gold</small>
      <small class="daily-select">+ Select</small>
    `;

    card.addEventListener("click", () => {
      if (submitted) return;

      find("daily-message").textContent = "";

      if (selected.has(item.id)) {
        selected.delete(item.id);
      } else if (totals().weight + item.weight <= puzzle.capacity) {
        selected.add(item.id);
      } else {
        find("daily-message").textContent =
          "Objection! That treasure exceeds your bag capacity.";
      }

      update();
    });

    cards.push(card);
    find("daily-items").append(card);
  });

  find("daily-submit").addEventListener("click", () => {
    if (submitted || !selected.size) return;

    submitted = true;

    const { gold } = totals();
    const optimal = gold === puzzle.optimalScore;
    const beaten = gold > puzzle.greedyScore;
    const accuracy = Math.round(gold / puzzle.optimalScore * 100);

    const title = optimal
      ? "A Perfect Verdict!"
      : beaten
      ? "You Beat the Greedy!"
      : gold === puzzle.greedyScore
      ? "A Draw in Court!"
      : "Greedy Wins This Round!";

    const result = find("daily-verdict");

    result.innerHTML = `
      <span class="daily-stamp">VERDICT DELIVERED</span>
      <h3>${title}</h3>

      <div class="daily-scores">
        <div>Your score<strong>${gold}</strong></div>
        <div>Greedy<strong>${puzzle.greedyScore}</strong></div>
        <div>Optimal<strong>${puzzle.optimalScore}</strong></div>
      </div>

      <p>You collected ${accuracy}% of the maximum possible gold.</p>
      <p>The greedy algorithm chooses the highest gold per kilogram
      first. Dynamic programming considers combinations of treasures.</p>

      <div id="daily-rewards"></div>
    `;

    result.hidden = false;
    find("daily-message").textContent = "";
    find("daily-reset").textContent = "Play Again";

    update();

    window.dispatchEvent(new CustomEvent("daily-verdict", {
      detail: {
        date: puzzle.date,
        gold,
        optimal,
        beaten,
        accuracy,
        greedyScore: puzzle.greedyScore,
        optimalScore: puzzle.optimalScore,
        selected: [...selected]
      }
    }));
  });

  find("daily-reset").addEventListener("click", () => {
    selected.clear();
    submitted = false;
    find("daily-verdict").hidden = true;
    find("daily-message").textContent = "";
    find("daily-reset").textContent = "Reset Bag";
    update();
  });

  update();
})();
