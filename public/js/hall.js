(() => {
  "use strict";

  const history = window.CourtHistory;
  const challenge = document.querySelector(".daily-trial");

  if (!history || !challenge || document.querySelector(".court-hall")) {
    return;
  }

  const hall = document.createElement("details");
  hall.className = "court-hall";

  hall.innerHTML = `
    <summary>
      <div class="hall-label">OFFICIAL COURT RECORDS</div>
      <h2>Hall of Fame</h2>
      <div class="hall-caption">
        Your victories, defeats and finest verdicts ↓
      </div>
    </summary>

    <div class="hall-stats" id="hall-stats"></div>

    <div class="hall-month">
      <button type="button" id="hall-prev"
        aria-label="Previous month">←</button>
      <h3 class="hall-heading" id="hall-month"></h3>
      <button type="button" id="hall-next"
        aria-label="Next month">→</button>
    </div>

    <div class="hall-calendar" id="hall-calendar"></div>

    <div class="hall-legend">
      🟩 Optimal &nbsp; 🟧 Attempted &nbsp; □ No record
    </div>

    <div id="hall-achievements"></div>

    <h3 class="hall-heading">The Court Archives</h3>
    <div class="hall-table-wrap" id="hall-records"></div>
  `;

  challenge.after(hall);

  const find = id => hall.querySelector("#" + id);
  const now = new Date();

  let month = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    1
  ));

  function renderCalendar(records) {
    const year = month.getUTCFullYear();
    const index = month.getUTCMonth();
    const today = new Date().toISOString().slice(0, 10);

    find("hall-month").textContent = month.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    });

    find("hall-next").disabled =
      month.toISOString().slice(0, 7) >= today.slice(0, 7);

    const calendar = find("hall-calendar");
    calendar.replaceChildren();

    const byDate = new Map(records.map(r => [r.date, r]));

    for (const weekday of ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]) {
      const label = document.createElement("div");
      label.className = "hall-weekday";
      label.textContent = weekday;
      calendar.append(label);
    }

    const blanks = (month.getUTCDay() + 6) % 7;

    for (let i = 0; i < blanks; i++) {
      calendar.append(document.createElement("div"));
    }

    const days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();

    for (let day = 1; day <= days; day++) {
      const date = new Date(Date.UTC(year, index, day))
        .toISOString().slice(0, 10);

      const record = byDate.get(date);
      const cell = document.createElement("div");

      cell.className = "hall-day";
      cell.textContent = day;

      if (record) {
        cell.classList.add(record.optimal ? "solved" : "attempted");
      }

      if (date === today) cell.classList.add("today");
      if (date > today) cell.classList.add("future");

      cell.title = record
        ? `${date}: ${record.gold}/${record.optimalScore} gold`
        : `${date}: No recorded attempt`;

      cell.setAttribute("aria-label", cell.title);
      calendar.append(cell);
    }
  }

  function render() {
    const stats = history.getStats();
    const records = history.getHistory();

    const numbers = [
      [stats.played, "Cases tried"],
      [stats.solved, "Perfect verdicts"],
      [stats.beaten, "Greedy defeated"],
      [stats.accuracy + "%", "Avg. accuracy"]
    ];

    const statsBox = find("hall-stats");
    statsBox.replaceChildren();

    numbers.forEach(([value, label]) => {
      const box = document.createElement("div");
      box.className = "hall-stat";

      const number = document.createElement("strong");
      number.textContent = value;

      const caption = document.createElement("span");
      caption.textContent = label;

      box.append(number, caption);
      statsBox.append(box);
    });

    renderCalendar(records);

    const archive = find("hall-records");
    archive.replaceChildren();

    if (!records.length) {
      const empty = document.createElement("p");
      empty.className = "hall-empty";
      empty.textContent =
        "The archives await your first recorded verdict.";
      archive.append(empty);
      return;
    }

    const table = document.createElement("table");
    table.className = "hall-table";

    table.innerHTML = `
      <thead>
        <tr>
          <th>Date</th>
          <th>Your Best</th>
          <th>Greedy</th>
          <th>Optimal</th>
          <th>Attempts</th>
          <th>Verdict</th>
        </tr>
      </thead>
    `;

    const body = table.createTBody();

    records.forEach(record => {
      const row = body.insertRow();

      const values = [
        record.date,
        record.gold,
        record.greedyScore,
        record.optimalScore,
        record.attempts,
        record.optimal ? "🏆 Perfect"
          : record.beaten ? "Won"
          : record.gold === record.greedyScore ? "Draw"
          : "Lost"
      ];

      values.forEach(value => {
        row.insertCell().textContent = value;
      });
    });

    archive.append(table);
  }

  find("hall-prev").addEventListener("click", () => {
    month.setUTCMonth(month.getUTCMonth() - 1);
    renderCalendar(history.getHistory());
  });

  find("hall-next").addEventListener("click", () => {
    month.setUTCMonth(month.getUTCMonth() + 1);
    renderCalendar(history.getHistory());
  });

  window.addEventListener("court-history-updated", render);
  render();
})();
