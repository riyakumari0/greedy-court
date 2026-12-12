// Draws the three exhibits (scene, judge's DP notebook, rap sheet) for a verdict.

export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (x) => (x === Infinity ? "∞" : x === -Infinity ? "−∞" : Number.isInteger(x) ? String(x) : (Math.round(x * 100) / 100).toString());

export const FORMULAS = {
  knapsack: "best[i][c] = max( best[i−1][c],  v + best[i−1][c−w] )",
  intervals: "OPT(j) = max( OPT(j−1),  pay(j) + OPT(p(j)) )",
  jobs: "best[i][t] = max( best[i−1][t],  p + best[i−1][t−1] )   if t ≤ d",
  coins: "fewest[a] = 1 + min over coins c ≤ a of fewest[a − c]",
  lateness: "best[S] = min over last cake j in S of max( best[S − j],  time(S) − d_j )",
};

// ------------------------------------------------------------------ Exhibit A
export function sceneHTML(res, info) {
  const ev = res.evidence;
  if (res.kind === "coins") return coinScene(ev);
  const y = new Set(ev.greedy.picked), j = new Set(ev.judge.picked);
  let html = "";
  if (res.kind === "knapsack") html = knapScene(ev, y, j, info);
  if (res.kind === "intervals") html = intervalScene(ev, y, j, info);
  if (res.kind === "jobs") html = jobScene(ev, y, j, info);
  if (res.kind === "lateness") html = bakeScene(ev, info);
  return html + stepsHTML(ev, info);
}

function totals(ev, info, inner = ["", ""]) {
  const unit = info.unit;
  return `<div class="vs">
    <div class="you"><h4>Your rule</h4>${inner[0]}<div class="total">${fmt(ev.greedy.value)} <small>${esc(unit)}</small></div></div>
    <div class="judge"><h4>The judge (DP)</h4>${inner[1]}<div class="total">${fmt(ev.judge.value)} <small>${esc(unit)}</small></div></div>
  </div>`;
}

function itemCards(ev, y, j, line) {
  return `<div class="items">${ev.labels.map((L, i) => `
    <div class="item ${y.has(i) ? "y" : ""} ${j.has(i) ? "j" : ""}" data-item="${i}">
      <b>${L}</b>${line(ev.instance.items[i], i)}
    </div>`).join("")}</div>
    <p class="legend"><span><i class="ly"></i>your rule took it</span><span>★ the judge took it</span></p>`;
}

function knapScene(ev, y, j, info) {
  const { items, cap } = ev.instance;
  const bag = (picked) => {
    const used = picked.reduce((s, i) => s + items[i].w, 0);
    return `<div class="bag" title="bag holds ${cap} kg">${picked.map((i) =>
      `<span data-item="${i}" style="width:${(100 * items[i].w) / cap}%">${ev.labels[i]}</span>`).join("")}</div>
      <div class="bag-cap">${used} of ${cap} kg used</div>`;
  };
  return `<p class="mini-label">The loot &middot; bag holds ${cap} kg</p>` +
    itemCards(ev, y, j, (it) => `${it.w} kg &middot; ${it.v} gold`) +
    totals(ev, info, [bag(ev.greedy.picked), bag(ev.judge.picked)]);
}

function intervalScene(ev, y, j, info) {
  const items = ev.instance.items;
  const T = Math.max(4, ...items.map((it) => it.e));
  const W = 520, L = 30, R = 10, rowH = 22, top = 18;
  const sx = (t) => L + ((W - L - R) * t) / T;
  const H = top + rowH * items.length + 6;
  let svg = `<svg class="timeline" viewBox="0 0 ${W} ${H}" role="img" aria-label="Timeline of the events">`;
  for (let t = 0; t <= T; t++) {
    svg += `<line class="grid" x1="${sx(t)}" x2="${sx(t)}" y1="${top - 4}" y2="${H}"/>`;
    if (T <= 16 || t % 2 === 0) svg += `<text class="tick" x="${sx(t)}" y="10" text-anchor="middle">${t}</text>`;
  }
  items.forEach((it, i) => {
    const yy = top + i * rowH;
    const cls = `ev ${y.has(i) ? "y" : ""} ${j.has(i) ? "j" : ""}`;
    svg += `<text class="lab" x="4" y="${yy + 14}">${ev.labels[i]}</text>
      <rect class="${cls}" data-item="${i}" x="${sx(it.s)}" y="${yy + 2}" width="${Math.max(2, sx(it.e) - sx(it.s))}" height="${rowH - 6}" rx="3"/>`;
    if (it.v !== undefined) svg += `<text class="val" x="${(sx(it.s) + sx(it.e)) / 2}" y="${yy + 14}" text-anchor="middle">${it.v}</text>`;
  });
  svg += "</svg>";
  return `<p class="mini-label">${info.id === "gigs" ? "The gig offers (number = pay)" : "The event requests"} &middot; time 0–${T}</p>${svg}
    <p class="legend"><span><i class="ly"></i>your rule accepted</span><span><i class="lj"></i>the judge accepted</span></p>` +
    totals(ev, info);
}

function jobScene(ev, y, j, info) {
  const items = ev.instance.items;
  const H = Math.max(...items.map((it) => it.d));
  const slotsYou = Array(H).fill(null);
  ev.greedy.steps.forEach((s) => { if (s.take) slotsYou[s.slot - 1] = s.i; });
  const slotsJudge = Array(H).fill(null);
  ev.judge.trace.schedule.forEach((i, k) => { slotsJudge[k] = i; });
  const row = (slots) => `<div class="slots">${slots.map((i, h) => i === null
    ? `<div class="slot empty">hour ${h + 1}<b>·</b>idle</div>`
    : `<div class="slot" data-item="${i}">hour ${h + 1}<b>${ev.labels[i]}</b>+${items[i].p}</div>`).join("")}</div>`;
  return `<p class="mini-label">The orders</p>` +
    itemCards(ev, y, j, (it) => `profit ${it.p}<br>by hour ${it.d}`) +
    totals(ev, info, [row(slotsYou), row(slotsJudge)]);
}

function bakeScene(ev, info) {
  const items = ev.instance.items;
  const total = items.reduce((s, it) => s + it.t, 0);
  const oven = (order) => {
    let clock = 0;
    const done = order.map((i) => {
      clock += items[i].t;
      return { i, end: clock, late: Math.max(0, clock - items[i].d) };
    });
    return `<div class="bag" title="${total} hours of baking">${done.map((c) =>
      `<span data-item="${c.i}" style="width:${(100 * items[c.i].t) / total}%">${ev.labels[c.i]}</span>`).join("")}</div>
      <div class="bag-cap">${done.map((c) => `${ev.labels[c.i]} done at ${c.end}${c.late ? `, <b>${c.late} late</b>` : ", on time"}`).join(" · ")}</div>`;
  };
  return `<p class="mini-label">The cake orders &middot; ${total} hours of baking in all</p>
    <div class="items">${ev.labels.map((L, i) => `<div class="item" data-item="${i}"><b>${L}</b>bakes ${items[i].t} h<br>due hour ${items[i].d}</div>`).join("")}</div>` +
    totals(ev, info, [oven(ev.greedy.picked), oven(ev.judge.picked)]);
}

function coinScene(ev) {
  const row = (coins, cls) => `<div class="coinrow">${coins.map((c, k) =>
    `<span class="coin sm pop ${cls}" style="animation-delay:${k * 0.12}s">${c}</span>`).join("")}</div>`;
  return `<p class="mini-label">The customer needs change for</p>
    <div class="total" style="font:900 54px/1 var(--display)">${ev.amount}</div>
    <div class="vs">
      <div class="you"><h4>Greedy shopkeeper</h4>${row(ev.greedy.coins, "")}<div class="total">${ev.greedy.value} <small>coins</small></div></div>
      <div class="judge"><h4>The judge (DP)</h4>${row(ev.judge.coins, "silver")}<div class="total">${ev.judge.value} <small>coins</small></div></div>
    </div>
    <p class="caption">Greedy grabs ${ev.greedy.coins[0]} first because it's the biggest coin that fits, and then has to
    fill the rest with small coins. The judge found ${ev.judge.coins.join(" + ")}.</p>`;
}

function stepsHTML(ev, info) {
  const scoreName = info.expr ? `score` : "score";
  return `<p class="mini-label">Your rule, move by move</p><ol class="steps">${ev.greedy.steps.map((s) => `
    <li class="${s.take ? "take" : "skip"}" data-item="${s.i}"><b>${s.label}</b> <span title="${scoreName}">(${fmt(s.score)})</span> &rarr; ${s.verb || (s.take ? "taken" : "skipped")}: ${esc(s.why)}</li>`).join("")}</ol>`;
}

// ------------------------------------------------------------------ Exhibit B
export function notebookHTML(res) {
  const ev = res.evidence;
  if (res.kind === "knapsack" || res.kind === "jobs") return gridTable(res);
  if (res.kind === "intervals") return intervalTable(ev);
  if (res.kind === "coins") return coinTable(ev);
  if (res.kind === "lateness") return groupTable(ev);
  return "";
}

function groupTable(ev) {
  const tr = ev.judge.trace;
  const n = ev.labels.length;
  const name = (set) => (set.length ? set.map((i) => ev.labels[i]).join(" ") : "∅ none");
  let h = `<div class="dpwrap"><table class="dp" data-anim><thead><tr><th>baked first</th><th>time</th><th>last out</th><th>its lateness</th><th>best</th></tr></thead><tbody>`;
  tr.groups.forEach((g, r) => {
    const none = g.last === null;
    h += `<tr class="${g.path ? "chosen" : ""}" ${none ? "" : `data-item="${g.last}"`}><th>${name(g.set)}</th>
      <td data-r="${r}">${g.time}</td><td data-r="${r}">${none ? "–" : ev.labels[g.last]}</td>
      <td data-r="${r}">${none ? "–" : g.late}</td>
      <td data-r="${r}" class="${g.path ? "path" : ""} ${g.set.length === n ? "ans" : ""}">${g.best}</td></tr>`;
  });
  h += "</tbody></table></div>";
  const which = tr.all ? "Every group of cakes is listed, smallest groups first."
    : `The judge checked all ${tr.count} groups; only the groups on its best plan are shown here.`;
  return h + `<p class="caption">Each row is a group of cakes baked first, in any order. The judge picks which cake of the
    group comes out last: the worst lateness is then the bigger of that cake's lateness and the best for the rest of the
    group. ${which} Blue = the judge's plan; red box = the answer for all ${n} cakes.</p>`;
}

function gridTable(res) {
  const ev = res.evidence, tr = ev.judge.trace;
  const table = tr.table;
  const path = new Set(tr.path.map(([r, c]) => `${r},${c}`));
  const ans = tr.path[0];
  const isKnap = res.kind === "knapsack";
  const order = isKnap ? ev.labels.map((_, i) => i) : orderByDeadline(ev);
  const chosen = new Set(ev.judge.picked);
  const cols = table[0].length;
  let h = `<div class="dpwrap"><table class="dp" data-anim><thead><tr><th>${isKnap ? "item \\ room" : "job \\ done"}</th>`;
  for (let c = 0; c < cols; c++) h += `<th>${c}</th>`;
  h += "</tr></thead><tbody>";
  table.forEach((row, r) => {
    const i = r > 0 ? order[r - 1] : null;
    const it = i !== null ? ev.instance.items[i] : null;
    const head = r === 0 ? "∅ none" : `${ev.labels[i]} <small>${isKnap ? `${it.w}kg ${it.v}g` : `d${it.d} +${it.p}`}</small>`;
    h += `<tr class="${i !== null && chosen.has(i) ? "chosen" : ""}" ${i !== null ? `data-item="${i}"` : ""}><th>${head}</th>`;
    row.forEach((v, c) => {
      const cls = [path.has(`${r},${c}`) ? "path" : "", r === ans[0] && c === ans[1] ? "ans" : "", v === null ? "none" : ""].join(" ");
      h += `<td class="${cls}" data-r="${r}">${v === null ? "–" : v}</td>`;
    });
    h += "</tr>";
  });
  h += "</tbody></table></div>";
  const cap = isKnap
    ? "Each cell: the most gold using the items so far, if the bag had that much room. Blue cells trace the judge's choices back from the answer (red box)."
    : "Jobs sorted by deadline. Each cell: the most profit if exactly that many jobs are done (– means impossible). Blue cells trace the judge's choices back from the answer (red box).";
  return h + `<p class="caption">${cap}</p>`;
}

function orderByDeadline(ev) {
  const items = ev.instance.items;
  return items.map((_, i) => i).sort((a, b) => items[a].d - items[b].d || a - b);
}

function intervalTable(ev) {
  const tr = ev.judge.trace, items = ev.instance.items;
  const chosen = new Set(ev.judge.picked);
  const weighted = items[0].v !== undefined;
  let h = `<div class="dpwrap"><table class="dp" data-anim><thead><tr><th>by end</th><th>time</th>${weighted ? "<th>pay</th>" : ""}<th>p(j)</th><th>OPT</th></tr></thead><tbody>`;
  h += `<tr><th>∅ none</th><td data-r="0">–</td>${weighted ? '<td data-r="0">–</td>' : ""}<td data-r="0">–</td><td data-r="0">0</td></tr>`;
  tr.order.forEach((i, j) => {
    const it = items[i], pj = tr.p[j];
    const last = j === tr.order.length - 1;
    h += `<tr class="${chosen.has(i) ? "chosen" : ""}" data-item="${i}"><th>${ev.labels[i]}</th>
      <td data-r="${j + 1}">${it.s}–${it.e}</td>${weighted ? `<td data-r="${j + 1}">${it.v}</td>` : ""}
      <td data-r="${j + 1}">${pj < 0 ? "none" : ev.labels[tr.order[pj]]}</td>
      <td data-r="${j + 1}" class="${chosen.has(i) ? "path" : ""} ${last ? "ans" : ""}">${tr.opt[j + 1]}</td></tr>`;
  });
  h += "</tbody></table></div>";
  return h + `<p class="caption">Sorted by end time. p(j) is the last ${weighted ? "gig" : "event"} that ends before j starts.
    OPT is the best total using only the rows so far: either skip j, or take j plus the best up to p(j). Blue = the judge's picks; red box = the answer.</p>`;
}

function coinTable(ev) {
  const tr = ev.judge.trace;
  const path = new Set(tr.path);
  let h = `<div class="dpwrap"><table class="dp" data-anim><tbody><tr><th>amount</th>`;
  tr.best.forEach((_, a) => { h += `<td data-r="${a}">${a}</td>`; });
  h += `</tr><tr><th>fewest</th>`;
  tr.best.forEach((v, a) => {
    h += `<td data-r="${a}" class="${path.has(a) ? "path" : ""} ${a === ev.amount ? "ans" : ""}">${v}</td>`;
  });
  h += `</tr><tr><th>last coin</th>`;
  tr.last.forEach((v, a) => { h += `<td data-r="${a}">${a ? v : "–"}</td>`; });
  h += "</tr></tbody></table></div>";
  return h + `<p class="caption">For every amount from 0 up, the judge writes the fewest coins needed. Blue cells follow
    the judge's path back from ${ev.amount} down to 0, one coin at a time.</p>`;
}

export function animateTable(root) {
  const table = root.querySelector("table.dp");
  if (!table) return;
  const cells = [...table.querySelectorAll("td[data-r]")];
  const rows = Math.max(1, ...cells.map((c) => +c.dataset.r));
  cells.forEach((c) => c.style.setProperty("--r", c.dataset.r));
  table.style.setProperty("--step", `${Math.round(Math.min(110, 1400 / (rows + 1)))}ms`);
  table.classList.remove("go");
  void table.offsetWidth;
  table.classList.add("go");
}

// ------------------------------------------------------------------ Exhibit C
export function rapSheetHTML(res, info) {
  const rows = res.by_size;
  const W = 300, H = 150, L = 30, B = 26, T = 10;
  const pct = rows.map((r) => (r.tried ? (100 * r.wrong) / r.tried : 0));
  const maxP = Math.max(5, Math.ceil(Math.max(...pct) / 10) * 10);
  const bw = (W - L - 6) / rows.length;
  let svg = `<svg class="rapchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="How often your rule lost, by puzzle size">
    <defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="5" stroke="currentColor" stroke-opacity=".15" stroke-width="2"/></pattern></defs>`;
  [0, maxP / 2, maxP].forEach((v) => {
    const yy = H - B - ((H - B - T) * v) / maxP;
    svg += `<text x="${L - 4}" y="${yy + 3}" text-anchor="end">${Math.round(v)}%</text><line x1="${L}" x2="${W}" y1="${yy}" y2="${yy}" stroke="currentColor" stroke-opacity=".12"/>`;
  });
  rows.forEach((r, k) => {
    const x = L + 3 + k * bw, h = ((H - B - T) * pct[k]) / maxP;
    svg += `<rect class="bg" x="${x + 2}" y="${T}" width="${bw - 4}" height="${H - B - T}"/>
      <rect class="bar" x="${x + 2}" y="${H - B - h}" width="${bw - 4}" height="${h}"><title>${r.wrong} of ${r.tried} lost</title></rect>`;
    if (rows.length <= 14 || k % 2 === 0) svg += `<text x="${x + bw / 2}" y="${H - B + 13}" text-anchor="middle">${r.n}</text>`;
  });
  svg += `<line class="axis" x1="${L}" x2="${W}" y1="${H - B}" y2="${H - B}"/>
    <text x="${(L + W) / 2}" y="${H - 2}" text-anchor="middle">${res.kind === "coins" ? "amounts up to" : "puzzle size (items)"}</text></svg>`;

  const rate = res.tried ? ((100 * res.wrong) / res.tried).toFixed(1) : "0";
  const w = res.worst;
  const facts = [
    [res.kind === "coins" ? "Amounts checked" : "Puzzles tried", res.tried.toLocaleString()],
    ["Times your rule lost", res.wrong.toLocaleString()],
    ["Loss rate", `${rate}%`],
  ];
  if (w) facts.push(["Worst day", `${fmt(w.got)} vs best ${fmt(w.best)} (${Math.round(w.ratio * 100)}%)`]);
  if (res.kind === "coins") facts.push(["Proof limit", `every amount < ${res.limit}`]);
  else facts.push(["Biggest puzzle", `${res.max_n} items`], ["Seed", res.seed]);
  if (res.shrink_steps !== undefined) facts.push(["Evidence shrunk", `${res.shrink_steps} times`]);
  facts.push(["Court time", `${res.seconds}s`]);

  const top = res.verdict === "guilty" ? svg
    : `<div class="clean">${res.verdict === "innocent" ? "Proven clean" : "Clean record"}<br><small style="font:12px var(--mono)">0 losses</small></div>`;
  return top + `<ul class="facts">${facts.map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join("")}</ul>`;
}

// ------------------------------------------------------------------ acquittal scene
export function acquittalHTML(res, info) {
  if (res.verdict === "innocent") {
    return `<p class="caption" style="margin-top:0">The court checked every amount from 1 to ${res.limit - 1}. In each one,
      the greedy shopkeeper used exactly as few coins as the judge.</p>
      <div class="coinrow" style="margin-top:12px">${res.coins.map((c, k) => `<span class="coin pop" style="animation-delay:${k * .1}s">${c}</span>`).join("")}</div>
      <p class="caption">This coin system is <b>canonical</b>: greedy change is always perfect.</p>`;
  }
  return `<p class="caption" style="margin-top:0">No crime scene: in ${res.tried.toLocaleString()} random puzzles (up to
    ${res.max_n} items each), your rule always matched the judge's best answer.</p>
    <p class="caption">That's good evidence but not a proof. A rule can be wrong only on rare, cleverly built puzzles.
    The Law Library below explains what's really true.</p>`;
}
