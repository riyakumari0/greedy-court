import { esc, FORMULAS, sceneHTML, notebookHTML, animateTable, rapSheetHTML, acquittalHTML } from "./exhibits.js";

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = { cases: [], current: null, coins: [1, 3, 4], last: null, busy: false };

// ---------------------------------------------------------------- storage (optional)
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: fine */ } },
};
const records = () => store.get("got.records", []);

// ---------------------------------------------------------------- theme
function initTheme() {
  const saved = store.get("got.theme", null);
  if (saved) document.documentElement.dataset.theme = saved;
  const btn = $("#edition");
  const isDark = () => document.documentElement.dataset.theme === "dark" ||
    (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  const label = () => { btn.textContent = isDark() ? "Morning Edition" : "Night Edition"; };
  label();
  btn.onclick = () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store.set("got.theme", next);
    label();
  };
}

// ---------------------------------------------------------------- mugshot faces
const FACES = [
  // fedora
  `<path d="M8 22h48v4H8z"/><path d="M16 22c2-10 6-14 16-14s14 4 16 14z"/><circle cx="32" cy="34" r="11"/><path d="M8 72c0-14 10-22 24-22s24 8 24 22z"/>`,
  // glasses
  `<circle cx="32" cy="26" r="13"/><g fill="none" stroke="var(--paper)" stroke-width="2.4"><circle cx="26" cy="26" r="4.5"/><circle cx="38" cy="26" r="4.5"/><path d="M30.5 26h3"/></g><path d="M8 72c0-15 10-24 24-24s24 9 24 24z"/>`,
  // beanie
  `<path d="M18 22c0-9 6-15 14-15s14 6 14 15z"/><rect x="16" y="20" width="32" height="5" rx="2"/><circle cx="32" cy="32" r="11"/><path d="M8 72c0-14 10-22 24-22s24 8 24 22z"/>`,
  // mustache + bowtie
  `<circle cx="32" cy="27" r="13"/><path fill="var(--paper)" d="M24 31c3 3 6 0 8-1 2 1 5 4 8 1-3 4-6 2-8 1-2 1-5 3-8-1z"/><path d="M8 72c0-15 10-24 24-24s24 9 24 24z"/><path fill="var(--red)" d="M26 50l6 4 6-4v8l-6-4-6 4z"/>`,
];
const face = (k) => `<svg class="face" viewBox="0 0 64 72" fill="currentColor" aria-hidden="true">${FACES[k % FACES.length]}</svg>`;

// ---------------------------------------------------------------- docket + charges
function renderDocket() {
  const recs = records();
  $("#docket").innerHTML = state.cases.map((c) => {
    const mine = recs.filter((r) => r.case === c.id);
    const g = mine.filter((r) => r.verdict === "guilty").length;
    const rec = mine.length ? `${g} convicted · ${mine.length - g} walked` : "no trials yet";
    return `<button type="button" data-case="${c.id}" aria-current="${state.current?.id === c.id}">
      <span class="no">Case No. ${c.number}</span><span class="nm">${esc(c.title)}</span><span class="rec">${rec}</span></button>`;
  }).join("");
  $("#docket").querySelectorAll("button").forEach((b) => (b.onclick = () => selectCase(b.dataset.case)));
  const all = recs.length, g = recs.filter((r) => r.verdict === "guilty").length;
  $("#tally").textContent = all ? `${all} trials · ${g} convictions · ${all - g} walked free` : "";
}

function selectCase(id, preset = 0) {
  const c = state.cases.find((x) => x.id === id) || state.cases[0];
  state.current = c;
  $("#case-title").textContent = c.title;
  $("#case-goal").textContent = c.goal === "max" ? `Goal: the most ${c.unit}` : `Goal: the fewest ${c.unit}`;
  $("#case-story").textContent = c.story;
  const coinMode = c.mode === "coins";
  $("#rule-mode").hidden = coinMode;
  $("#coin-mode").hidden = !coinMode;
  $("#letters").innerHTML = coinMode
    ? `<li><button type="button" disabled><b>¢</b><span>The rule is fixed: biggest coin that fits. You choose the coins.</span></button></li>`
    : Object.entries(c.letters).map(([k, v]) => `<li><button type="button" data-letter="${k}"><b>${k}</b><span>${esc(v)}</span></button></li>`).join("") +
      `<li><button type="button" data-letter="min(, )"><b>fn</b><span>also: + − × ÷, min, max, abs, sqrt, log</span></button></li>`;
  $("#letters-tip").hidden = coinMode;
  $("#letters").querySelectorAll("[data-letter]").forEach((b) => (b.onclick = () => insertAtCursor(b.dataset.letter)));
  renderLineup();
  if (preset !== null) usePreset(preset);
  renderDocket();
  $("#error").textContent = "";
}

function renderLineup() {
  const c = state.current;
  const recs = records().filter((r) => r.case === c.id);
  $("#lineup").innerHTML = c.presets.map((p, k) => {
    const sig = c.mode === "coins" ? p.coins.join(",") : `${p.expr}|${p.order}`;
    const past = recs.find((r) => r.sig === sig);
    const rap = past ? `<span class="rap ${past.verdict === "guilty" ? "g" : "a"}">${past.verdict === "guilty" ? "guilty" : "walked"}</span>` : "";
    const plate = c.mode === "coins" ? p.coins.join(" ") : `${p.expr} ${p.order === "desc" ? "↓" : "↑"}`;
    return `<button type="button" class="mug" data-k="${k}" aria-pressed="false" title="${esc(p.note)}">
      ${rap}${face(k)}<span class="plate">${esc(plate)}</span><span class="alias">${esc(p.name)}</span></button>`;
  }).join("");
  $("#lineup").querySelectorAll(".mug").forEach((b) => (b.onclick = () => usePreset(+b.dataset.k)));
}

function usePreset(k) {
  const c = state.current, p = c.presets[k];
  if (!p) return;
  if (c.mode === "coins") { state.coins = [...p.coins]; renderCoins(); }
  else { $("#expr").value = p.expr; setOrder(p.order); }
  markLineup();
  updatePlain();
}

function markLineup() {
  const c = state.current;
  const sig = currentSig();
  $("#lineup").querySelectorAll(".mug").forEach((b) => {
    const p = c.presets[+b.dataset.k];
    const ps = c.mode === "coins" ? p.coins.join(",") : `${p.expr}|${p.order}`;
    b.setAttribute("aria-pressed", String(ps === sig));
  });
}

const getOrder = () => document.querySelector('input[name="order"]:checked').value;
const setOrder = (o) => { document.querySelector(`input[name="order"][value="${o}"]`).checked = true; };
const currentSig = () => (state.current.mode === "coins"
  ? [...state.coins].sort((a, b) => a - b).join(",")
  : `${$("#expr").value.trim()}|${getOrder()}`);

function insertAtCursor(text) {
  const el = $("#expr");
  const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, a) + text + el.value.slice(b);
  const pos = a + (text.startsWith("min(") ? 4 : text.length);
  el.focus();
  el.setSelectionRange(pos, pos);
  updatePlain();
}

const ACTION = {
  knapsack: "and the thief takes every item that still fits.",
  intervals: "and every request that doesn't clash gets accepted.",
  jobs: "and each job goes in the latest free hour before its deadline.",
  lateness: "and the oven bakes every cake in that order, one after another.",
};
const NOUN = { knapsack: "items", activity: "requests", gigs: "gigs", jobs: "jobs", bakery: "cakes" };

function updatePlain() {
  const c = state.current;
  markLineup();
  if (c.mode === "coins") {
    const cs = [...state.coins].sort((a, b) => b - a);
    $("#plain").innerHTML = cs.length ? `Give change with the biggest coin that fits: <code>${cs.join(" → ")}</code>` : "";
    return;
  }
  const expr = $("#expr").value.trim();
  $("#expr").classList.remove("bad");
  $("#plain").innerHTML = expr
    ? `Look at the ${NOUN[c.id] || "items"} with the
       <b>${getOrder() === "desc" ? "biggest" : "smallest"}</b> <code>${esc(expr)}</code> first, ${ACTION[c.kind]}`
    : "";
}

// ---------------------------------------------------------------- coin editor
function renderCoins() {
  const cs = [...new Set(state.coins)].sort((a, b) => a - b);
  state.coins = cs;
  $("#coins-edit").innerHTML = cs.map((c) =>
    `<span class="coin">${c}<button type="button" class="x" data-c="${c}" aria-label="Remove coin ${c}">×</button></span>`).join("");
  $("#coins-edit").querySelectorAll(".x").forEach((b) => (b.onclick = () => {
    state.coins = state.coins.filter((c) => c !== +b.dataset.c);
    renderCoins();
  }));
  updatePlain();
}

function addCoin() {
  const v = parseInt($("#coin-input").value, 10);
  if (!Number.isFinite(v) || v < 1 || v > 1000) { $("#error").textContent = "A coin must be a whole number from 1 to 1000."; return; }
  if (state.coins.length >= 10) { $("#error").textContent = "At most 10 coins."; return; }
  $("#error").textContent = "";
  state.coins.push(v);
  $("#coin-input").value = "";
  renderCoins();
}

// ---------------------------------------------------------------- the trial
async function callTrial(seed) {
  if (state.busy) return;
  const c = state.current;
  const body = { case: c.id, seed };
  if (c.mode === "coins") body.coins = state.coins;
  else { body.expr = $("#expr").value; body.order = getOrder(); }
  state.busy = true;
  $("#go").disabled = true;
  $("#go").classList.add("swing");
  $("#error").textContent = "";
  const log = $("#log");
  log.innerHTML = "";
  setMeters(0, 0);
  addLine(`ORDER IN THE COURT. Case No. ${c.number}: ${c.title}.`, "dim");
  addLine(c.mode === "coins" ? `Coins on trial: ${state.coins.join(", ")}` : `The accused: sort by ${body.expr} (${body.order === "desc" ? "biggest" : "smallest"} first)`);

  let res;
  try {
    const [r] = await Promise.all([fetch("/api/trial", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }), sleep(reduced() ? 0 : 700)]);
    res = await r.json();
    if (!r.ok) throw new Error(res.error || "The court is closed.");
  } catch (e) {
    $("#error").textContent = e.message;
    $("#expr").classList.add("bad");
    addLine(`Objection! ${e.message}`, "hit");
    state.busy = false;
    $("#go").disabled = false;
    $("#go").classList.remove("swing");
    return;
  }
  await playTranscript(res);
  showVerdict(res);
  saveRecord(res);
  state.busy = false;
  $("#go").disabled = false;
  $("#go").classList.remove("swing");
}

function addLine(text, cls = "") {
  const li = document.createElement("li");
  li.className = cls;
  li.innerHTML = text;
  $("#log").appendChild(li);
  $("#log").scrollTop = $("#log").scrollHeight;
  return li;
}

function setMeters(t, w) {
  $("#m-tried").textContent = t.toLocaleString();
  $("#m-wrong").textContent = w.toLocaleString();
}

async function playTranscript(res) {
  const fast = reduced();
  const gap = fast ? 0 : Math.max(60, 1300 / res.by_size.length);
  let t = 0, w = 0, prev = 0;
  addLine(res.kind === "coins" ? "The prosecutor checks every amount, one by one…" : "The prosecutor starts inventing random puzzles…", "dim");
  for (const r of res.by_size) {
    t += r.tried; w += r.wrong;
    setMeters(t, w);
    const pct = r.tried ? (100 * r.wrong) / r.tried : 0;
    const what = res.kind === "coins" ? `amounts ${prev + 1}–${r.n}` : `size ${r.n}: ${r.tried.toLocaleString()} puzzles`;
    prev = r.n;
    addLine(`${what} → ${r.wrong ? `<b>${r.wrong} lost</b>` : "0 lost"}${r.wrong ? `<span class="bar" style="width:${Math.max(3, pct * 0.8)}px"></span>` : ""}`,
      r.wrong ? "hit" : "");
    await sleep(gap);
  }
  if (res.verdict === "guilty") {
    if (res.shrink_steps !== undefined) {
      addLine(`Shrinking the first failure… ${res.shrink_steps} cuts later, the simplest proof remains.`, "dim");
      await sleep(fast ? 0 : 350);
    }
    addLine("The prosecution rests. GUILTY.", "hit");
  } else {
    addLine(res.verdict === "innocent" ? "Every amount below the limit checked. PROVEN INNOCENT." : "No counterexample found. The accused walks.", "ok");
  }
}

function showVerdict(res) {
  state.last = res;
  const info = state.current;
  const v = $("#verdict");
  v.hidden = false;
  const stamp = $("#stamp");
  stamp.className = "stamp";
  stamp.textContent = res.verdict === "guilty" ? "Guilty" : res.verdict === "innocent" ? "Proven innocent" : "Not proven";
  if (res.verdict !== "guilty") stamp.classList.add("free");
  $("#headline").textContent = res.headline;
  $("#summary").textContent = res.summary;
  $("#lesson").textContent = info.lesson;
  $("#formula").textContent = FORMULAS[res.kind] || "";

  if (res.verdict === "guilty") {
    $("#ex-a-body").innerHTML = sceneHTML(res, info);
    $("#ex-b-body").innerHTML = notebookHTML(res);
    $("#ex-b").hidden = false;
  } else {
    $("#ex-a-body").innerHTML = acquittalHTML(res, info);
    $("#ex-b").hidden = true;
  }
  document.querySelector(".exhibits").classList.toggle("two", res.verdict !== "guilty");
  $("#ex-c-body").innerHTML = rapSheetHTML(res, info);
  linkHover(v);
  v.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
  setTimeout(() => {
    void stamp.offsetWidth;
    stamp.classList.add("slam");
    setTimeout(() => { v.classList.remove("shake"); void v.offsetWidth; v.classList.add("shake"); }, 180);
    animateTable($("#ex-b-body"));
  }, reduced() ? 0 : 450);
  history.replaceState(null, "", "#" + shareParams(res).toString());
}

function linkHover(root) {
  root.querySelectorAll("[data-item]").forEach((el) => {
    el.addEventListener("mouseenter", () => root.querySelectorAll(`[data-item="${el.dataset.item}"]`).forEach((x) => x.classList.add("hl")));
    el.addEventListener("mouseleave", () => root.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl")));
  });
}

// ---------------------------------------------------------------- records, ticker, share
function saveRecord(res) {
  const c = state.current;
  const rec = {
    case: c.id, title: c.title, verdict: res.verdict, headline: res.headline,
    sig: currentSig(), rule: c.mode === "coins" ? `coins ${res.coins.join(", ")}` : `${res.expr} ${res.order === "desc" ? "↓" : "↑"}`,
    expr: res.expr, order: res.order, coins: res.coins, when: Date.now(),
  };
  const list = records().filter((r) => !(r.case === rec.case && r.sig === rec.sig));
  list.unshift(rec);
  store.set("got.records", list.slice(0, 40));
  renderRecords();
  renderDocket();
  renderLineup();
  markLineup();
}

function renderRecords() {
  const list = records();
  $("#issue-no").textContent = String(list.length + 1);
  const box = $("#records");
  if (!list.length) {
    box.innerHTML = `<p class="empty-records">No trials yet. Every verdict you get will be printed here.</p>`;
  } else {
    box.innerHTML = list.map((r, k) => `<button type="button" class="ad" data-k="${k}">
      <span class="v ${r.verdict === "guilty" ? "g" : "a"}">${r.verdict === "guilty" ? "Convicted" : r.verdict === "innocent" ? "Proven innocent" : "Walked free"}</span>
      <code>${esc(r.rule)}</code><small>${esc(r.title)} — ${esc(r.headline)}</small></button>`).join("");
    box.querySelectorAll(".ad").forEach((b) => (b.onclick = () => loadRecord(list[+b.dataset.k])));
  }
  renderTicker(list);
}

function loadRecord(r) {
  selectCase(r.case, null);
  if (r.coins) { state.coins = [...r.coins]; renderCoins(); }
  else { $("#expr").value = r.expr; setOrder(r.order); updatePlain(); }
  $("#rule-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

function renderTicker(list) {
  const base = [
    "Coin system 1, 3, 4 <b>convicted</b> on amount 6",
    "'Ends first' walks free <b>again</b> in the Overbooked Hall",
    "Best-value-per-kg thief <b>caught</b> with an empty corner in the bag",
    "Old British shillings: 48 pence in 3 coins when 2 would do",
    "Least-slack baker <b>caught</b> serving a cake hours late",
    "Dynamic Programming named <b>judge of the year</b>",
  ];
  const mine = list.slice(0, 6).map((r) => `${esc(r.rule)}: <b>${r.verdict === "guilty" ? "guilty" : "walks"}</b> — ${esc(r.headline)}`);
  const items = [...mine, ...base];
  $("#ticker").innerHTML = items.map((t) => `<span>◆ ${t}</span>`).join("");
}

function shareParams(res) {
  const p = new URLSearchParams({ case: res.case });
  if (res.kind === "coins") p.set("coins", res.coins.join(","));
  else { p.set("expr", res.expr); p.set("order", res.order); p.set("seed", res.seed); }
  return p;
}

function reportText(res) {
  const c = state.current;
  const lines = [`THE DAILY OPTIMUM — ${c.title}`, `Rule: ${res.kind === "coins" ? "coins " + res.coins.join(", ") : `sort by ${res.expr} (${res.order === "desc" ? "biggest" : "smallest"} first)`}`,
    `Verdict: ${res.verdict.toUpperCase()} — ${res.headline}`, res.summary];
  const ev = res.evidence;
  if (ev && res.kind === "coins") lines.push(`Evidence: amount ${ev.amount}: greedy ${ev.greedy.coins.join("+")} vs judge ${ev.judge.coins.join("+")}`);
  else if (ev) lines.push(`Evidence: ${JSON.stringify(ev.instance)}`, `Your pick: ${ev.greedy.picked.map((i) => ev.labels[i]).join(", ") || "nothing"} = ${ev.greedy.value}`,
    `Judge's pick: ${ev.judge.picked.map((i) => ev.labels[i]).join(", ")} = ${ev.judge.value}`);
  return lines.join("\n");
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove("show"), 1800);
}

async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { toast("Couldn't copy. Your browser blocked it."); }
}

// ---------------------------------------------------------------- boot
async function boot() {
  initTheme();
  $("#today").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  try {
    const r = await fetch("/api/docket");
    state.cases = (await r.json()).cases;
  } catch {
    $("#case-story").textContent = "The court server isn't running. Start it with: python3 server.py";
    return;
  }
  $("#rule-form").addEventListener("submit", (e) => { e.preventDefault(); callTrial(); });
  $("#expr").addEventListener("input", updatePlain);
  document.querySelectorAll('input[name="order"]').forEach((i) => i.addEventListener("change", updatePlain));
  $("#coin-add").onclick = addCoin;
  $("#coin-input").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addCoin(); } });
  $("#retry").onclick = () => callTrial();
  $("#share").onclick = () => state.last && copy(location.origin + location.pathname + "#" + shareParams(state.last), "Link copied. Send it to a friend.");
  $("#report").onclick = () => state.last && copy(reportText(state.last), "Case report copied.");
  $("#clear-records").onclick = () => { store.set("got.records", []); renderRecords(); renderDocket(); renderLineup(); };

  renderRecords();
  const h = new URLSearchParams(location.hash.slice(1));
  const want = h.get("case");
  if (want && state.cases.some((c) => c.id === want)) {
    selectCase(want, null);
    if (h.get("coins")) { state.coins = h.get("coins").split(",").map(Number).filter((n) => n > 0); renderCoins(); }
    if (h.get("expr")) { $("#expr").value = h.get("expr"); setOrder(h.get("order") === "asc" ? "asc" : "desc"); updatePlain(); }
    const seed = parseInt(h.get("seed"), 10);
    callTrial(Number.isFinite(seed) ? seed : undefined);
  } else {
    selectCase(state.cases[0].id, 2);
  }
}

boot();
