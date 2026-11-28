// TrueTag: renders the checked deal list, filters, sorting, compare groups
// and a per-deal evidence view. All data is local (deals.js); the only
// outbound links are the store and source links on each card.
import { DEALS, VERDICTS, CHECKED_ON } from "./deals.js";

const state = {
  query: "",
  category: "All",
  store: "All",
  minDiscount: 0,
  verdict: "All",
  sort: "score",
  openId: null,
};

const money = (n) => {
  const cents = Math.round(n * 100) / 100;
  return cents.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Number.isInteger(cents) ? 0 : 2,
  });
};
const discountPct = (d) => Math.round((1 - d.sale / d.usual) * 100);
const saving = (d) => d.usual - d.sale;

function dealScore(d) {
  const base = discountPct(d);
  const bonus = { "new-low": 18, strong: 10, routine: -8, inflated: -16 }[d.verdict] || 0;
  const group = DEALS.filter((x) => x.group && x.group === d.group);
  const cheapest = group.length > 1 && d.sale === Math.min(...group.map((x) => x.sale)) ? 6 : 0;
  return Math.max(5, Math.min(99, Math.round(base * 0.9 + bonus + cheapest + 12)));
}

function checkedLabel(iso) {
  const t = iso.replace("T", " ").replace("Z", " UTC");
  return `Checked ${t}`;
}

function categories() {
  return ["All", ...new Set(DEALS.map((d) => d.category))];
}
function stores() {
  return ["All", ...new Set(DEALS.map((d) => d.store))];
}

function visibleDeals() {
  const q = state.query.trim().toLowerCase();
  const list = DEALS.filter((d) => {
    if (state.category !== "All" && d.category !== state.category) return false;
    if (state.store !== "All" && d.store !== state.store) return false;
    if (state.verdict !== "All" && d.verdict !== state.verdict) return false;
    if (discountPct(d) < state.minDiscount) return false;
    if (q && !`${d.product} ${d.store} ${d.category}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const by = {
    score: (a, b) => dealScore(b) - dealScore(a),
    discount: (a, b) => discountPct(b) - discountPct(a),
    saving: (a, b) => saving(b) - saving(a),
    price: (a, b) => a.sale - b.sale,
  };
  return list.sort(by[state.sort] || by.score);
}

function verdictPill(d) {
  const v = VERDICTS[d.verdict];
  return `<span class="pill pill-${v.tone}">${v.label}</span>`;
}

function compareNote(d) {
  if (!d.group) return "";
  const others = DEALS.filter((x) => x.group === d.group && x.id !== d.id)
    .sort((a, b) => a.sale - b.sale);
  if (!others.length) return "";
  const cheapest = others[0];
  const word = d.sale <= cheapest.sale
    ? "cheapest checked"
    : `${money(d.sale - cheapest.sale)} more than ${cheapest.store}`;
  const list = others.map((x) => `${x.store} ${money(x.sale)}`).join(" · ");
  return `<p class="compare">Also checked: ${list} · ${word}</p>`;
}

function cardHtml(d) {
  const pct = discountPct(d);
  const score = dealScore(d);
  return `<article class="card" data-id="${d.id}">
    <div class="card-top">
      <span class="tile tile-${d.category.replace(/[^a-z]/gi, "").toLowerCase()}">${d.category}</span>
      ${verdictPill(d)}
    </div>
    <h3>${d.product}</h3>
    <p class="store">${d.store}</p>
    <p class="prices"><strong>${money(d.sale)}</strong> <s>${money(d.usual)}</s>
      <span class="save">Save ${money(saving(d))} (${pct}%)</span></p>
    <div class="score" aria-label="Deal score ${score} of 100">
      <span class="score-bar"><i style="width:${score}%"></i></span><b>${score}</b>
    </div>
    <p class="evidence">${d.evidence}</p>
    ${compareNote(d)}
    <p class="meta">${checkedLabel(d.checked)} · Source: ${d.source}</p>
    <p class="actions">
      <a class="buy" href="${d.url}" target="_blank" rel="noopener">View at ${d.store}</a>
      <button class="detail" data-open="${d.id}">Why this verdict</button>
    </p>
  </article>`;
}

function detailHtml(d) {
  const group = DEALS.filter((x) => x.group && x.group === d.group);
  const rows = group
    .map(
      (x) => `<tr${x.id === d.id ? ' class="here"' : ""}><td>${x.store}</td><td>${money(x.sale)}</td><td>${money(x.usual)}</td><td>${discountPct(x)}%</td><td>${VERDICTS[x.verdict].label}</td></tr>`,
    )
    .join("");
  const compare = group.length > 1
    ? `<h4>Same product, checked at ${group.length} stores</h4>
       <table class="compare-table"><thead><tr><th>Store</th><th>Sale</th><th>Usual</th><th>Off</th><th>Verdict</th></tr></thead><tbody>${rows}</tbody></table>`
    : "";
  return `<div class="detail-panel" role="dialog" aria-label="Deal detail">
    <button class="close" data-close aria-label="Close detail">×</button>
    <p class="detail-cat">${d.category} · ${d.store}</p>
    <h3>${d.product}</h3>
    <p class="prices big"><strong>${money(d.sale)}</strong> <s>${money(d.usual)}</s>
      <span class="save">Save ${money(saving(d))} (${discountPct(d)}%)</span></p>
    ${verdictPill(d)}
    <p class="evidence big">${d.evidence}</p>
    <p>${d.note}</p>
    ${compare}
    <dl class="facts">
      <div><dt>Price checked</dt><dd>${checkedLabel(d.checked)}</dd></div>
      <div><dt>Read at</dt><dd>${d.source}</dd></div>
      <div><dt>Deal score</dt><dd>${dealScore(d)} / 100</dd></div>
    </dl>
    <p class="actions">
      <a class="buy" href="${d.url}" target="_blank" rel="noopener">Open at ${d.store}</a>
      <a class="src" href="${d.sourceUrl}" target="_blank" rel="noopener">Open the source</a>
    </p>
  </div>`;
}

function chipRow(label, values, current, attr) {
  const chips = values
    .map((v) => `<button class="chip${v === current ? " on" : ""}" data-${attr}="${v}">${v}</button>`)
    .join("");
  return `<div class="chip-row"><span class="chip-label">${label}</span>${chips}</div>`;
}

function render() {
  const list = visibleDeals();
  const root = document.getElementById("app");
  const byProduct = new Map();
  for (const d of DEALS) {
    const key = d.group || d.id;
    byProduct.set(key, Math.max(byProduct.get(key) || 0, saving(d)));
  }
  const totalSaving = [...byProduct.values()].reduce((sum, n) => sum + n, 0);
  const newLows = DEALS.filter((d) => d.verdict === "new-low").length;
  root.innerHTML = `
  <section class="hero">
    <div>
      <h2>Black Friday deals, checked one by one.</h2>
      <p>Every price below was read on ${CHECKED_ON} at the store or a named deals source,
      including ${newLows} new lows. The verdict says whether the discount is real, routine,
      or padded by an inflated list price.</p>
    </div>
    <dl class="stats">
      <div><dt>Deals checked</dt><dd>${DEALS.length}</dd></div>
      <div><dt>Stores</dt><dd>${stores().length - 1}</dd></div>
      <div><dt>Categories</dt><dd>${categories().length - 1}</dd></div>
      <div><dt>Total savings listed</dt><dd>${money(totalSaving)}</dd></div>
    </dl>
  </section>
  <section class="controls" aria-label="Deal filters">
    <label class="search">Search deals
      <input id="q" type="search" placeholder="Try “MacBook”, “OLED”, “vacuum”…" value="${state.query}">
    </label>
    ${chipRow("Category", categories(), state.category, "cat")}
    ${chipRow("Store", stores(), state.store, "store")}
    <div class="selects">
      <label>Discount at least
        <select id="min-discount">
          ${[0, 25, 40, 50].map((n) => `<option value="${n}"${state.minDiscount === n ? " selected" : ""}>${n === 0 ? "Any" : n + "%"}</option>`).join("")}
        </select>
      </label>
      <label>Verdict
        <select id="verdict">
          <option${state.verdict === "All" ? " selected" : ""}>All</option>
          ${Object.entries(VERDICTS).map(([k, v]) => `<option value="${k}"${state.verdict === k ? " selected" : ""}>${v.label}</option>`).join("")}
        </select>
      </label>
      <label>Sort by
        <select id="sort">
          ${[["score", "Best deal score"], ["discount", "Biggest discount"], ["saving", "Biggest saving"], ["price", "Lowest price"]].map(([k, v]) => `<option value="${k}"${state.sort === k ? " selected" : ""}>${v}</option>`).join("")}
        </select>
      </label>
    </div>
    <p class="count" id="count">${list.length} of ${DEALS.length} deals shown</p>
  </section>
  <section class="grid" aria-label="Deals">${list.map(cardHtml).join("") || '<p class="empty">No deals match those filters. Loosen one and try again.</p>'}</section>
  <section class="method" id="method">
    <h2>How these prices were checked</h2>
    <p>On ${CHECKED_ON} the maker opened each store page or deals roundup named on the card,
    read the sale price and the usual price, and recorded the time in UTC. A deal earns
    “New low” only when its source reports a record or all-time low. “Inflated list” means the
    crossed-out price sits well above what the product sold for recently. “Routine sale” means
    the same price has been running for weeks. Black Friday prices change fast: if the store
    page disagrees with this page, trust the store.</p>
    <p>Four products were checked at more than one store (MacBook Neo, the Switch 2 bundle,
    AirPods Pro 3 at four stores and the Samsung 9100 PRO at three stores), so their cards show the
    cross-store difference instead of hiding it.</p>
  </section>
  ${state.openId ? detailHtml(DEALS.find((d) => d.id === state.openId)) : ""}`;
  wire();
}

function wire() {
  const q = document.getElementById("q");
  q.addEventListener("input", () => {
    state.query = q.value;
    const pos = q.selectionStart;
    render();
    const again = document.getElementById("q");
    again.focus();
    again.setSelectionRange(pos, pos);
  });
  document.querySelectorAll("[data-cat]").forEach((b) =>
    b.addEventListener("click", () => { state.category = b.dataset.cat; render(); }));
  document.querySelectorAll("[data-store]").forEach((b) =>
    b.addEventListener("click", () => { state.store = b.dataset.store; render(); }));
  document.getElementById("min-discount").addEventListener("change", (e) => {
    state.minDiscount = Number(e.target.value); render();
  });
  document.getElementById("verdict").addEventListener("change", (e) => {
    state.verdict = e.target.value; render();
  });
  document.getElementById("sort").addEventListener("change", (e) => {
    state.sort = e.target.value; render();
  });
  document.querySelectorAll("[data-open]").forEach((b) =>
    b.addEventListener("click", () => { state.openId = b.dataset.open; render(); window.scrollTo(0, 0); }));
  const close = document.querySelector("[data-close]");
  if (close) close.addEventListener("click", () => { state.openId = null; render(); });
}

function applyPreset() {
  const p = new URLSearchParams(location.search);
  if (p.get("q")) state.query = p.get("q");
  if (p.get("cat")) state.category = p.get("cat");
  if (p.get("store")) state.store = p.get("store");
  if (p.get("sort")) state.sort = p.get("sort");
  if (p.get("min")) state.minDiscount = Number(p.get("min")) || 0;
  if (p.get("verdict")) state.verdict = p.get("verdict");
  if (p.get("deal")) state.openId = p.get("deal");
}

applyPreset();
render();
