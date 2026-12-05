/* Season'26 Product Performance dashboard – all channels
 * Reads two published Google Sheet CSVs from "Overall Production Report 2026":
 *   2026 Overall : Design | Style | Season | Product | FG Inward date | Production Qty | MRP | Diff | Total Order Qty
 *                  | Retail Order Qty | Retail Alert | Retail Available Qty | Retail Sales
 *                  | Online Order Qty | Online Alert | Online Available Qty | Online Sales
 *                  | Pothys Order | Pothys Alert | Pothys Sale | Instore Order | Instore Alert | Instore Sale
 *                  | MBO Order Qty | MBO Alert | MBO Sale | Kalyan Silks Order | KS Alert | KS Sale
 *   IMG          : Design Code | File Name | File ID | Direct Image URL
 * Columns are found by their header names, so moving columns in the sheet does not break the page.
 * Inward Qty: Retail and Online use their "Alert" columns; Pothys, Instore, MBO and KS have no inward
 * column, so their Order Qty is used as Inward Qty.
 */
const CONFIG = {
  DATA_CSV:
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vTt5L95PUcaxLAMk4S2Orw-BjIHfXAZOYgUOlVifxNXDzzGL9NsyP2C9kEICnUvRwgJe7zAn7ksKobJ/pub?gid=1013287998&single=true&output=csv",
  IMG_CSV:
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vTt5L95PUcaxLAMk4S2Orw-BjIHfXAZOYgUOlVifxNXDzzGL9NsyP2C9kEICnUvRwgJe7zAn7ksKobJ/pub?gid=347274590&single=true&output=csv",
  SEASONS: [
    { name: "SUMMER 2026",    key: "summer",    icon: "☀️" },
    { name: "HI-SUMMER 2026", key: "hisummer",  icon: "🌞" },
    { name: "DIWALI 2026",    key: "diwali",    icon: "🪔" },
  ],
  EXCLUDE_CATS: ["UNIFORM"],
  // Season sale graph by calendar month from each season's launch: [launch+next month], then one month each,
  // then everything from the 5th month to today. month: 1 = Jan … 12 = Dec
  LAUNCH: { summer: { year: 2026, month: 2 }, hisummer: { year: 2026, month: 7 }, diwali: { year: 2026, month: 9 } },
  GOOD: 30,   // Sale % colour bands (Sale ÷ Inward)
  AVG: 10,
  BUCKETS: [[0, 30, "0–30 Days"], [31, 60, "31–60 Days"], [61, 90, "61–90 Days"], [91, 120, "91–120 Days"], [121, Infinity, "121+ Days"]],
  TIMEOUT_SEC: 90,
  // Bill-level sales sheets for the day-wise sale graph (Retail and Online only).
  // dayFirst "auto": the page works out from the file whether dates are day-first (10/10/2026) or month-first (2/13/2026).
  SALES_TIMEOUT_SEC: 150,
  SALES: [
    { k: "retail", n: "Retail", dayFirst: "auto",
      url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ7Q_HfnKsLFGnzRmGK7es3QlBM_6aFItDbfRzsEKZMhsFT6eY0SSXHQ6YiUexHCY24k04NoUY2hz8V/pub?gid=68360902&single=true&output=csv",
      date: ["billdate", "bill date"], design: ["design code"], qty: ["quantity", "qty"] },
    { k: "online", n: "Online", dayFirst: "auto",
      url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRAsA7QJhsMP5EeIpOrC_2UVYSAKDmtVTw70ygFZ8TTcsR-6GRFFyvNTLR4v1TtKNe4xB29f3XAVyIo/pub?gid=0&single=true&output=csv",
      date: ["invoice created", "invoice date", "date"], design: ["design code"], qty: ["quantity", "qty"] },
  ],
};

// Channels: column names in the 2026 Overall tab. inward: null = no inward column, so Sale Qty is used.
const CHANNELS = [
  { k: "retail",  n: "Retail",  ro: true,  order: ["retail order qty"],                 inward: ["retail alert"], sale: ["retail sales", "retail sale"] },
  { k: "online",  n: "Online",  ro: true,  order: ["online order qty"],                 inward: ["online alert"], sale: ["online sales", "online sale"] },
  { k: "pothys",  n: "Pothys",  ro: false, order: ["pothys order", "pothys order qty"], inward: null,             sale: ["pothys sale", "pothys sales"] },
  { k: "instore", n: "Instore", ro: false, order: ["instore order", "instore order qty"], inward: null,           sale: ["instore sale", "instore sales"] },
  { k: "mbo",     n: "MBO",     ro: false, order: ["mbo order qty", "mbo order"],       inward: null,             sale: ["mbo sale", "mbo sales"] },
  { k: "ks",      n: "KS",      ro: false, order: ["kalyan silks order", "ks order"],   inward: null,             sale: ["ks sale", "ks sales"] },
];
const GROUPS = { ro: "Retail & Online", retail: "Retail", online: "Online" };
const GROUP_CH = { ro: ["retail", "online"], retail: ["retail"], online: ["online"] };

const COLOR_MAP = {
  MST: ["Mustard", "#d4a017"], GRN: ["Green", "#2e8b57"], PUR: ["Purple", "#6a2c91"],
  MEJ: ["Magenta", "#b0306e"], MGN: ["Magenta", "#c2185b"], PNK: ["Pink", "#e88aa8"],
  MRN: ["Maroon", "#7b1e2b"], PEA: ["Peach", "#f5b895"], RST: ["Rust", "#b7410e"],
  OWT: ["Off White", "#f4efe3"], TUR: ["Turquoise", "#30b5b0"], BLK: ["Black", "#222"],
  BRN: ["Brown", "#7a4b2a"], LMY: ["Lemon Yellow", "#f2e15c"], BEG: ["Beige", "#d9c4a0"],
  RED: ["Red", "#c62828"], BLU: ["Blue", "#2f5fb3"], WNE: ["Wine", "#6d1a36"],
  LAV: ["Lavender", "#b9a3d9"], NVY: ["Navy", "#1f2f5c"], OGR: ["Olive Green", "#6b7a2e"],
  YLW: ["Yellow", "#f2c12e"], LMG: ["Lime Green", "#8bc34a"], GRY: ["Grey", "#8e8e8e"],
  WHT: ["White", "#ffffff"], LLC: ["Lilac", "#c8a2c8"], ORG: ["Orange", "#ef7d22"], GLD: ["Gold", "#c9a227"],
  SGR: ["Sage Green", "#9caf88"],
};

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(Number(n || 0)).toLocaleString("en-IN");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let DESIGNS = [], ALL = [], SEASON = "", GROUP = "ro", FOOT = "";
// Day-wise sales: SALES_BY[channel] = Map(design → Map(dayUTC → qty)); SALES_STATE: "" | "loading" | "ok" | error text
const SALES_BY = {}, SALES_ST = {}, SALES_AT = {}; let SALES_STATE = "", SALES_NOTE = "";
const salesOk = (k) => SALES_ST[k] === "ok" || SALES_ST[k] === "cached";

/* ---------- CSV ---------- */
function parseCSV(text) {
  const rows = [];
  let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else if (c !== "\r") cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

// Rows → objects; the header row is the first row containing one of these names
function toObjects(rows) {
  const KEYS = ["DESIGN", "DESIGN CODE", "VARIANT", "FILE NAME", "FILE ID"];
  const h = rows.findIndex((r) => r.some((c) => KEYS.includes(c.trim().toUpperCase())));
  if (h < 0) return [];
  const head = rows[h].map((c) => c.trim().toLowerCase().replace(/\s+/g, " "));
  return rows.slice(h + 1)
    .filter((r) => r.some((c) => c.trim() !== ""))
    .map((r) => { const o = {}; head.forEach((k, i) => { if (k && o[k] === undefined) o[k] = (r[i] || "").trim(); }); return o; });
}

const pick = (o, ...keys) => { for (const k of keys.flat()) if (o[k] !== undefined && o[k] !== "") return o[k]; return ""; };
const num = (v) => { const n = parseFloat(String(v).replace(/[^0-9.\-]/g, "")); return isNaN(n) ? 0 : n; };

function driveId(o) {
  const id = pick(o, "file id", "fileid", "id");
  if (id) return id;
  const url = pick(o, "direct image url", "image url", "url");
  const m = url.match(/[?&]id=([\w-]+)/) || url.match(/\/d\/([\w-]+)/);
  return m ? m[1] : "";
}

/* ---------- Dates ---------- */
const MONTHS = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
function parseDate(v) {
  v = String(v || "").trim();
  if (!v) return null;
  let m;
  if (/^\d{5}(\.\d+)?$/.test(v)) return new Date(Date.UTC(1899, 11, 30) + Math.round(+v) * 86400000);
  if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
  if ((m = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) {             // dd/mm/yyyy or dd/mm/yy (India)
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return new Date(Date.UTC(y, m[2] - 1, +m[1]));
  }
  if ((m = v.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s,-]+(\d{2,4})/))) {  // 8-Sep-2026
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return new Date(Date.UTC(y, MONTHS[m[2].toLowerCase()], +m[1]));
  }
  const d = new Date(v);
  return isNaN(d) ? null : d;
}
const showDate = (d) => d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—";
const todayUTC = () => { const n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); };
const bucketOf = (days) => days === null ? -1 : CONFIG.BUCKETS.findIndex(([a, b]) => days >= a && days <= b);

/* Image match: exact colour code (AND26710426MST) → style code (AND26710426) → closest code */
function findImg(map, variant, sku) {
  if (map[variant]) return map[variant];
  if (map[sku]) return map[sku];
  const k = Object.keys(map).find((x) => variant.startsWith(x) || x.startsWith(sku));
  return k ? map[k] : null;
}

/* ---------- Build ---------- */
const sumCh = (chs, only) => chs.reduce((a, c) => (only && !c.ro ? a : { o: a.o + c.o, i: a.i + c.i, s: a.s + c.s }), { o: 0, i: 0, s: 0 });

function build(imgRows, dataRows) {
  const imgMap = {};
  imgRows.forEach((o) => {
    const key = (pick(o, "variant", "design code", "design", "sku", "file name", "filename") || "")
      .toUpperCase().replace(/\.(JPE?G|PNG|WEBP|GIF)$/, "").replace(/\s+/g, "");
    if (!key) return;
    const id = driveId(o);
    const fileKey = (pick(o, "file name", "filename") || "").toUpperCase().replace(/(\.(JPE?G|PNG|WEBP|GIF))+$/, "").replace(/\s+/g, "");
    if (imgMap[key] && imgMap[key].exact && fileKey !== key) return;   // keep the row whose file name is exactly the code
    imgMap[key] = {
      exact: fileKey === key,
      srcs: (id ? [
        `https://lh3.googleusercontent.com/d/${id}=w600`,
        `https://drive.google.com/thumbnail?id=${id}&sz=w600`,
        `https://drive.usercontent.google.com/download?id=${id}&export=view`,
      ] : []).concat(pick(o, "direct image url") ? [pick(o, "direct image url")] : []),
      big: id ? `https://lh3.googleusercontent.com/d/${id}=w1600` : pick(o, "direct image url"),
    };
  });

  DESIGNS = [];
  dataRows.forEach((o) => {
    const variant = pick(o, "design", "variant", "design code").toUpperCase().replace(/\s+/g, "");
    if (!variant) return;
    const catName = (pick(o, "product", "product name") || "").trim().toUpperCase();
    if (CONFIG.EXCLUDE_CATS.includes(catName)) return;   // e.g. Uniform is not shown
    const sku = (pick(o, "style", "sku", "style #") || variant.slice(0, 11)).toUpperCase().replace(/\s+/g, "");
    const ch = CHANNELS.map((c) => {
      const order = num(pick(o, c.order));
      const sale = num(pick(o, c.sale));
      return { k: c.k, n: c.n, ro: c.ro, o: order, i: c.inward ? num(pick(o, c.inward)) : sale, s: sale };
    });
    const t = sumCh(ch);
    const date = parseDate(pick(o, "fg inward date", "inward date", "production date"));
    const days = date ? Math.floor((todayUTC() - date.getTime()) / 86400000) : null;
    const ach = t.o ? (t.s / t.o) * 100 : null;   // Sale % = Sale Qty ÷ Order Qty
    DESIGNS.push({
      sku, variant, suffix: variant.startsWith(sku) ? variant.slice(sku.length) : "",
      ch, order: t.o, inward: t.i, sale: t.s, prod: num(pick(o, "production qty")), fg: num(pick(o, "fg qty", "fg")),
      season: pick(o, "season").toUpperCase().replace(/\s+/g, " ").trim(),
      date, days, bucket: bucketOf(days), ach,
      status: ach === null ? "pending" : ach >= CONFIG.GOOD ? "good" : ach >= CONFIG.AVG ? "avg" : "low",
      product: pick(o, "product", "product name"),
      cat: (pick(o, "product", "product name") || sku.replace(/\d.*$/, "")).trim().toUpperCase(),
      mrp: pick(o, "mrp", "mrp (rs)", "price"),
      img: findImg(imgMap, variant, sku),
    });
  });

  const per = {}, seen = {};
  DESIGNS.forEach((d) => (per[d.sku] = (per[d.sku] || 0) + 1));
  DESIGNS.forEach((d) => { d.nCol = per[d.sku]; d.iCol = (seen[d.sku] = (seen[d.sku] || 0) + 1); });

  const noImg = DESIGNS.filter((d) => !d.img).length;
  FOOT = `${noImg} colour cards without image · Inward Qty: Retail & Online = Alert qty; Pothys, Instore, MBO & KS = Sale Qty (no inward column) · ` +
    `Sale % = Sale Qty ÷ Inward Qty · Day graph: Retail & Online bills counted by days since FG Inward date`;
  ALL = DESIGNS;
  attachWindows();   // after ALL points at the new rows, so fresh data keeps its day-wise sales
}

/* ---------- Season ---------- */
const seasonOf = (key) => CONFIG.SEASONS.find((s) => s.key === key) || CONFIG.SEASONS[0];

function seasonButtons() {
  $("seasons").innerHTML = CONFIG.SEASONS.map((s) => {
    const rows = ALL.filter((d) => d.season === s.name);
    const inw = rows.reduce((a, d) => a + d.inward, 0), sale = rows.reduce((a, d) => a + d.sale, 0);
    const designs = new Set(rows.map((d) => d.sku)).size;
    return `<button type="button" class="season-btn s-${s.key}${s.key === SEASON ? " on" : ""}" data-k="${s.key}" aria-pressed="${s.key === SEASON}">
      <span class="s-ic">${s.icon}</span>
      <span class="s-txt"><b>${esc(s.name)}</b>
        <small>${ALL.length ? `${fmt(designs)} styles · Sale ${fmt(sale)} · ${inw ? ((sale / inw) * 100).toFixed(1) + "%" : "—"}` : "…"}</small></span>
    </button>`;
  }).join("");
}

function setSeason(key, keepFilters) {
  const s = seasonOf(key);
  SEASON = s.key;
  document.body.dataset.season = s.key;
  $("seasonIcon").textContent = s.icon;
  $("seasonName").textContent = s.name;
  document.title = `${s.name} · Product Performance`;
  try { history.replaceState(null, "", "#" + s.key); } catch (e) {}
  DESIGNS = ALL.filter((d) => d.season === s.name);
  if (!keepFilters) { $("search").value = ""; $("statusFilter").value = ""; }
  const prev = keepFilters ? $("catFilter").value : "";
  const cats = [...new Set(DESIGNS.map((d) => d.cat))].filter(Boolean).sort();
  $("catFilter").innerHTML = `<option value="">All Categories</option>` + cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
  if (cats.includes(prev)) $("catFilter").value = prev;
  seasonButtons();
  render();
}

/* ---------- Render pieces ---------- */
const pctOf = (s, i) => (i ? (s / i) * 100 : null);
const pctTxt = (p) => (p === null ? "—" : p.toFixed(1) + "%");
function achColor(a) {
  if (a === null) return "var(--grey)";
  return a >= CONFIG.GOOD ? "var(--green)" : a >= CONFIG.AVG ? "var(--amber)" : "var(--red)";
}
const fmtMRP = (v) => { const n = num(v); return n ? "₹" + n.toLocaleString("en-IN") : esc(v); };

// Channels | Order Qty | Inward Qty | Sale Qty | Sale % (Sale ÷ Order)
function channelTable(chs) {
  const row = (name, t, cls) => {
    const p = pctOf(t.s, t.o);
    return `<tr${cls ? ` class="${cls}"` : ""}><td>${name}</td><td>${fmt(t.o)}</td><td>${fmt(t.i)}</td><td>${fmt(t.s)}</td>
      <td><span class="pc" style="color:${achColor(p)}">${pctTxt(p)}</span></td></tr>`;
  };
  return `<table class="chtab">
    <thead><tr><th>Channels</th><th>Order Qty</th><th>Inward Qty</th><th>Sale Qty</th><th>Sale %</th></tr></thead>
    <tbody>${chs.map((c) => row(c.n, c)).join("")}${row("Grand Total", sumCh(chs), "gt")}</tbody></table>`;
}

/* ---------- Day-wise sale (Retail & Online bills) ---------- */
// Per design and channel: qty sold in each day period after its FG Inward date
function attachWindows() {
  if (!CONFIG.SALES.some((c) => salesOk(c.k))) return;
  ALL.forEach((d) => {
    d.win = {};
    for (const c of CONFIG.SALES) {
      if (!salesOk(c.k)) continue;
      const w = { b: [0, 0, 0, 0, 0], pre: 0, tot: 0 };
      const m = SALES_BY[c.k] && SALES_BY[c.k].get(d.variant);
      if (m && d.date) {
        const t0 = d.date.getTime();
        m.forEach((q, day) => {
          const k = Math.floor((day - t0) / 86400000);
          w.tot += q;
          if (k < 0) { w.pre += q; return; }
          w.b[bucketOf(k)] += q;
        });
      } else if (m) m.forEach((q) => { w.tot += q; w.pre += q; });
      d.win[c.k] = w;
    }
  });
}
// Window totals for the chosen channel group
function winOf(d) {
  const r = { b: [0, 0, 0, 0, 0], pre: 0, tot: 0 };
  if (!d.win) return r;
  for (const k of GROUP_CH[GROUP]) { const w = d.win[k]; if (!w) continue; w.b.forEach((q, i) => (r.b[i] += q)); r.pre += w.pre; r.tot += w.tot; }
  return r;
}
const grpTotals = (d) => d.ch.filter((c) => GROUP_CH[GROUP].includes(c.k)).reduce((a, c) => ({ o: a.o + c.o, i: a.i + c.i, s: a.s + c.s }), { o: 0, i: 0, s: 0 });
// Status of the sales sheets the chosen graph needs; "" when all are ready
function salesWait() {
  const parts = GROUP_CH[GROUP].map((k) => {
    const c = CONFIG.SALES.find((x) => x.k === k), st = SALES_ST[k];
    if (salesOk(k)) return "";
    if (!st || st === "loading") return `${c.n} sales loading…`;
    return `${c.n} sales not loaded: ${st}`;
  }).filter(Boolean);
  return parts.join(" · ");
}
const graphReady = () => GROUP_CH[GROUP].every(salesOk);
function salesStamp() {
  return GROUP_CH[GROUP].filter((k) => SALES_ST[k] === "cached").map((k) =>
    `${CONFIG.SALES.find((x) => x.k === k).n} sales from ${new Date(SALES_AT[k]).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} (saved copy)`).join(" · ");
}

// Card graph: sale in each period since inward (Retail / Online bills)
function cardDays(d) {
  const head = (extra) => `<div class="dg-h">Sale graph · ${GROUPS[GROUP]}${extra || ""}</div>`;
  if (!graphReady()) return `<div class="dg">${head()}<p class="win-note">${esc(salesWait())}</p></div>`;
  if (!d.date) return `<div class="dg">${head()}<p class="win-note">No FG Inward date yet.</p></div>`;
  const w = winOf(d), g = grpTotals(d);
  // Line chart: one point per period that has started; later periods shaded "upcoming"
  const W = 340, H = 132, L = 8, R = 8, T = 30, B = 30, n = CONFIG.BUCKETS.length;
  const slot = (W - L - R) / n, X = (i) => L + slot * i + slot / 2;
  const started = CONFIG.BUCKETS.map(([a]) => d.days >= a);
  const pts = w.b.map((q, i) => ({ q, i })).filter((p) => started[p.i]);
  const max = Math.max(1, ...pts.map((p) => p.q)) * 1.15;
  const Y = (v) => T + (1 - v / max) * (H - T - B);
  const path = pts.map((p, k) => `${k ? "L" : "M"}${X(p.i).toFixed(1)},${Y(p.q).toFixed(1)}`).join(" ");
  const area = pts.length > 1 ? `${path} L${X(pts[pts.length - 1].i).toFixed(1)},${Y(0)} L${X(pts[0].i).toFixed(1)},${Y(0)} Z` : "";
  const svg = CONFIG.BUCKETS.map(([, , l], i) => `
      ${i ? `<line x1="${L + slot * i}" y1="${T - 18}" x2="${L + slot * i}" y2="${H - B}" class="tl-grid"/>` : ""}
      ${started[i] ? "" : `<rect x="${L + slot * i}" y="${T - 18}" width="${slot}" height="${H - B - T + 18}" class="tl-future"/>
        <text x="${X(i)}" y="${(T + H - B) / 2}" class="tl-soon">upcoming</text>`}
      <text x="${X(i)}" y="${H - B + 14}" class="tl-x">${l.replace(" Days", "")}</text>
      <text x="${X(i)}" y="${H - B + 25}" class="tl-x">days</text>`).join("") +
    `<line x1="${L}" y1="${Y(0)}" x2="${W - R}" y2="${Y(0)}" class="tl-base"/>` +
    (area ? `<path d="${area}" class="tl-area"/>` : "") + (pts.length > 1 ? `<path d="${path}" class="tl-line"/>` : "") +
    pts.map((p) => {
      const pc = pctOf(p.q, g.o);
      return `<circle cx="${X(p.i)}" cy="${Y(p.q)}" r="4.5" class="${p.i === d.bucket ? "tl-dot run" : "tl-dot"}"/>
      <text x="${X(p.i)}" y="${Y(p.q) - 16}" class="tl-v">${fmt(p.q)}</text>
      <text x="${X(p.i)}" y="${Y(p.q) - 6}" class="tl-p">${pc === null ? "" : Math.round(pc) + "%"}</text>`;
    }).join("");
  return `<div class="dg">${head(`<span>Day ${fmt(d.days)} since inward (${showDate(d.date)})</span>`)}
    <svg class="dg-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sale per period since inward">${svg}</svg></div>`;
}

function card(d) {
  const tagTxt = { good: "Fast", avg: "Average", low: "Slow", pending: "No Inward" }[d.status];
  const img = d.img && d.img.srcs.length
    ? `<img data-v="${esc(d.variant)}" alt="${esc(d.variant)}" referrerpolicy="no-referrer" class="pending">`
    : `<div class="noimg">No image</div>`;
  const c = COLOR_MAP[d.suffix];
  const colour = c ? c[0] : d.suffix;
  return `
  <article class="card">
    <div class="card-head">
      <span class="lbl">Design Code</span>
      <div class="code-pill">${esc(d.variant)}</div>
      <span class="tag ${d.status}">${tagTxt}</span>
    </div>
    <div class="sub-head">
      ${d.product ? `<span class="pname">${esc(d.product)}</span>` : ""}
      ${colour ? `<span class="variant"><span class="sw" style="background:${c ? c[1] : "#ccc"}"></span>${esc(colour)}</span>` : ""}
      ${d.nCol > 1 ? `<span class="ncol">Colour ${d.iCol} of ${d.nCol}</span>` : ""}
    </div>
    <div class="card-body">
      <div class="left">
        <div class="img-box" data-v="${esc(d.variant)}">${img}</div>
        <div class="img-info">
          <div><span>MRP</span><b>${d.mrp ? fmtMRP(d.mrp) : "—"}</b></div>
          <div><span>Production</span><b>${fmt(d.prod)}</b></div>
        </div>
      </div>
      <div class="right">
        ${channelTable(d.ch)}
        ${cardDays(d)}
      </div>
    </div>
  </article>`;
}

// Several colours of one style: side by side with the sale split
function pairRow(g) {
  const split = g.items.map((d) => {
    const c = COLOR_MAP[d.suffix];
    const share = g.sale ? Math.round((d.sale / g.sale) * 100) : 0;
    return { name: c ? c[0] : d.suffix || d.variant, col: c ? c[1] : "#bbb", sale: d.sale, share };
  });
  const best = Math.max(...split.map((x) => x.sale));
  return `
  <section class="pair">
    <div class="pair-head">
      <div><span class="lbl">Colour comparison</span> <b>${esc(g.sku)}</b>
        ${g.items[0].product ? `<span class="pair-prod">${esc(g.items[0].product)}</span>` : ""}</div>
      <div class="pair-tot">Total sale <b>${fmt(g.sale)}</b> · Sale ${pctTxt(g.ach)}</div>
    </div>
    <div class="split">${split.map((x) =>
      `<i style="width:${g.sale ? Math.max(x.share, 0) : 100 / split.length}%;background:${x.col}" title="${esc(x.name)} ${x.sale}"></i>`).join("")}</div>
    <div class="split-key">${split.map((x) =>
      `<span><span class="sw" style="background:${x.col}"></span>${esc(x.name)} <b>${fmt(x.sale)}</b> (${x.share}%)${g.sale && x.sale === best && split.length > 1 ? " ★" : ""}</span>`).join("")}</div>
    <div class="pair-grid">${g.items.map(card).join("")}</div>
  </section>`;
}

/* Season sale graph periods by calendar month */
const MON_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function monthPeriods(key) {
  const L = CONFIG.LAUNCH[key] || CONFIG.LAUNCH.summer;
  const base = L.year * 12 + (L.month - 1);            // month index of launch
  const name = (m) => MON_SHORT[m % 12] + ((m / 12 | 0) !== L.year ? " '" + String(m / 12 | 0).slice(2) : "");
  const per = [
    { from: base, to: base + 1, l: `${name(base)}–${name(base + 1)}` },
    { from: base + 2, to: base + 2, l: name(base + 2) },
    { from: base + 3, to: base + 3, l: name(base + 3) },
    { from: base + 4, to: base + 4, l: name(base + 4) },
    { from: base + 5, to: Infinity, l: `${name(base + 5)} – till date` },
  ];
  // bills before launch count in the first period
  return { per, of: (dayMs) => { const d = new Date(dayMs); const m = d.getUTCFullYear() * 12 + d.getUTCMonth(); return per.findIndex((x) => m <= x.to); } };
}
function monthSales(list, keys) {
  const mp = monthPeriods(SEASON), tot = [0, 0, 0, 0, 0];
  for (const d of list) for (const k of keys) {
    const m = SALES_BY[k] && SALES_BY[k].get(d.variant);
    if (m) m.forEach((q, day) => { tot[mp.of(day)] += q; });
  }
  return { per: mp.per, tot };
}

/* Product-wise: Product | Production Qty | Order Qty | Sale Qty | Sale % (Sale ÷ Production) */
function productTable(list) {
  const by = new Map();
  list.forEach((d) => {
    const t = by.get(d.cat) || { n: d.cat, p: 0, o: 0, s: 0 };
    t.p += d.prod; t.o += d.order; t.s += d.sale; by.set(d.cat, t);
  });
  const rows = [...by.values()].sort((a, b) => b.p - a.p);
  const row = (t, cls) => {
    const pc = pctOf(t.s, t.p);
    return `<tr${cls ? ` class="${cls}"` : ""}><td>${esc(t.n)}</td><td>${fmt(t.p)}</td><td>${fmt(t.o)}</td><td>${fmt(t.s)}</td>
      <td><span class="pc" style="color:${achColor(pc)}">${pctTxt(pc)}</span></td></tr>`;
  };
  const g = rows.reduce((a, t) => ({ n: "Grand Total", p: a.p + t.p, o: a.o + t.o, s: a.s + t.s }), { n: "Grand Total", p: 0, o: 0, s: 0 });
  return `<table class="chtab">
    <thead><tr><th>Product</th><th>Production Qty</th><th>Order Qty</th><th>Sale Qty</th><th>Sale %</th></tr></thead>
    <tbody>${rows.map((t) => row(t)).join("")}${row(g, "gt")}</tbody></table>`;
}

/* Sale graph by calendar month since the season's launch, for one or more channels.
   chips = true adds the Retail & Online / Retail / Online filter (the combined graph). */
function monthGraph(list, keys, title, chips) {
  const head = `<div class="st-h"><b>${title}</b>${chips ? `<span class="grp">${Object.entries(GROUPS).map(([k, n]) =>
    `<button type="button" class="chip${k === GROUP ? " on" : ""}" data-g="${k}">${n}</button>`).join("")}</span>` : ""}</div>`;
  const wait = keys.filter((k) => !salesOk(k)).map((k) => {
    const st = SALES_ST[k], n = CONFIG.SALES.find((x) => x.k === k).n;
    return !st || st === "loading" ? `${n} sales loading…` : `${n} sales not loaded: ${esc(st)}`;
  });
  if (wait.length) return `<div class="st-card">${head}<p class="win-note">${wait.join(" · ")}</p></div>`;
  const idx = keys.map((k) => CHANNELS.findIndex((x) => x.k === k));
  const order = list.reduce((a, d) => a + idx.reduce((t, i) => t + d.ch[i].o, 0), 0);
  const ms = monthSales(list, keys);
  const nowM = new Date().getFullYear() * 12 + new Date().getMonth();
  const per = ms.per.map((x, b) => ({ d: CONFIG.BUCKETS[b][2], l: x.l, s: ms.tot[b], next: x.from > nowM }));
  const max = Math.max(1, ...per.map((p) => p.s));
  return `<div class="st-card">${head}<div class="st-bars">${per.map((p) => {
    const pc = pctOf(p.s, order);
    return `<div class="st-col">
      <div class="st-val">${p.next ? "&nbsp;<small>&nbsp;</small>" : `${fmt(p.s)}<small>${pc === null ? "" : pc.toFixed(1) + "% of order"}</small>`}</div>
      <div class="st-track">${p.next ? `<span class="st-soon">upcoming</span>` : `<i style="height:${Math.max(2, (p.s / max) * 100)}%"></i>`}</div>
      <div class="st-lbl">${p.d}<em class="st-mon">${p.l}</em></div></div>`;
  }).join("")}</div></div>`;
}

/* Season-level panel: channel table + product table, then Retail and Online month graphs */
function seasonPanel(list) {
  const box = $("seasonTrend");
  if (!list.length) { box.innerHTML = ""; return; }
  const chs = CHANNELS.map((c, i) => list.reduce((a, d) => {
    const x = d.ch[i]; return { n: c.n, ro: c.ro, o: a.o + x.o, i: a.i + x.i, s: a.s + x.s };
  }, { n: c.n, ro: c.ro, o: 0, i: 0, s: 0 }));
  box.innerHTML = `<div class="st-grid">
    <div class="st-col2">
      <div class="st-card"><div class="st-h"><b>Channel-wise sale</b><span>${fmt(list.length)} colour variants shown below</span></div>${channelTable(chs)}</div>
      ${monthGraph(list, GROUP_CH[GROUP], "Sale graph by month since launch", true)}
    </div>
    <div class="st-card"><div class="st-h"><b>Product-wise</b><span>Sale % = Sale Qty ÷ Production Qty</span></div>${productTable(list)}</div>
  </div>`;
}

function render() {
  if (!ALL.length) return;
  const q = $("search").value.trim().toUpperCase();
  const cat = $("catFilter").value, st = $("statusFilter").value, sort = $("sortBy").value;
  let list = DESIGNS.filter((d) => {
    if (cat && d.cat !== cat) return false;
    if (q && !d.variant.includes(q) && !(d.product || "").toUpperCase().includes(q)) return false;
    if (st === "partial") return d.prod > 0 && d.order > 0 && d.prod / d.order < 0.95;
    if (st === "notInward") return !d.date;
    if (st === "inward") return !!d.date;
    if (st && d.status !== st) return false;
    return true;
  });

  const bySku = new Map();
  list.forEach((d) => { if (!bySku.has(d.sku)) bySku.set(d.sku, []); bySku.get(d.sku).push(d); });
  const groups = [...bySku.values()].map((items) => {
    items.sort((a, b) => a.variant.localeCompare(b.variant));
    const t = items.reduce((a, d) => ({ o: a.o + d.order, i: a.i + d.inward, s: a.s + d.sale, m: Math.max(a.m, num(d.mrp)) }), { o: 0, i: 0, s: 0, m: 0 });
    return { sku: items[0].sku, items, order: t.o, inward: t.i, sale: t.s, mrp: t.m, ach: pctOf(t.s, t.o),
      tier: (items.some((d) => d.date) ? 0 : 2) + (items.some((d) => d.img) ? 0 : 1) };
  });
  const achV = (g) => (g.ach === null ? -1 : g.ach);
  const sorters = {
    code: (a, b) => a.sku.localeCompare(b.sku), achDesc: (a, b) => achV(b) - achV(a), achAsc: (a, b) => achV(a) - achV(b),
    saleDesc: (a, b) => b.sale - a.sale, orderDesc: (a, b) => b.order - a.order, mrpDesc: (a, b) => b.mrp - a.mrp,
  };
  groups.sort((a, b) => a.tier - b.tier || sorters[sort](a, b));
  list = groups.flatMap((g) => g.items);

  const t = list.reduce((a, d) => ({ o: a.o + d.order, i: a.i + d.inward, s: a.s + d.sale, p: a.p + d.prod }), { o: 0, i: 0, s: 0, p: 0 });
  $("kDesigns").textContent = fmt(new Set(list.map((d) => d.sku)).size);
  $("kVariants").textContent = `${fmt(list.length)} colour variants`;
  const styles = new Map();
  list.forEach((d) => styles.set(d.sku, (styles.get(d.sku) || false) || !!d.date));
  $("kYet").innerHTML = `Yet to Inward: <b>${fmt([...styles.values()].filter((v) => !v).length)}</b> styles <span>(${fmt(list.filter((d) => !d.date).length)} colours)</span>`;
  $("kOrder").textContent = fmt(t.o);
  $("kProd").textContent = fmt(t.p);
  $("kSale").textContent = fmt(t.s);
  $("kAch").textContent = pctTxt(pctOf(t.s, t.o));
  seasonPanel(list);
  $("foot").textContent = `${seasonOf(SEASON).name}: ${fmt(new Set(DESIGNS.map((d) => d.sku)).size)} styles · ${fmt(DESIGNS.length)} colour variants · ` + FOOT;
  $("count").textContent = `${list.length} of ${DESIGNS.length} variants`;
  $("grid").innerHTML = list.length
    ? groups.map((g) => (g.items.length > 1 ? pairRow(g) : card(g.items[0]))).join("")
    : `<div class="state">${DESIGNS.length ? "No designs match the filters." : `No rows with Season “${esc(seasonOf(SEASON).name)}” in the 2026 Overall sheet.`}</div>`;
  imgActive = 0;
  queueImages();
}

/* ---------- Image loader (a few at a time; Drive blocks 100+ at once) ---------- */
const imgQueue = [];
let imgActive = 0;
const IMG_PARALLEL = 4;
function pumpImages() {
  while (imgActive < IMG_PARALLEL && imgQueue.length) {
    const el = imgQueue.shift();
    if (!el.isConnected) continue;
    imgActive++;
    loadOne(el, 0, 0);
  }
}
function loadOne(el, i, attempt) {
  const d = DESIGNS.find((x) => x.variant === el.dataset.v);
  const srcs = d && d.img ? d.img.srcs : [];
  if (i >= srcs.length) {
    if (attempt === 0) { setTimeout(() => loadOne(el, 0, 1), 4000); return; }
    imgActive--; pumpImages();
    const box = el.closest(".img-box");
    if (box) box.innerHTML = `<div class="noimg retry" data-v="${esc(el.dataset.v)}">Image not loaded<br><u>Tap to retry</u></div>`;
    return;
  }
  el.onload = () => { el.classList.remove("pending"); imgActive--; pumpImages(); };
  el.onerror = () => loadOne(el, i + 1, attempt);
  el.src = srcs[i] + (attempt ? (srcs[i].includes("?") ? "&" : "?") + "r=" + Date.now() : "");
}
const imgObserver = "IntersectionObserver" in window
  ? new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { imgObserver.unobserve(e.target); imgQueue.push(e.target); pumpImages(); }
    }), { rootMargin: "400px" })
  : null;
function queueImages() {
  imgQueue.length = 0;
  document.querySelectorAll("#grid img.pending").forEach((el) => { if (imgObserver) imgObserver.observe(el); else imgQueue.push(el); });
  pumpImages();
}

/* ---------- Load ---------- */
async function getCSV(url, label) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.TIMEOUT_SEC * 1000);
  try {
    const r = await fetch(url + (url.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store", signal: ctrl.signal });
    if (!r.ok) throw new Error(`${label} sheet returned HTTP ${r.status}`);
    const text = await r.text();
    const rows = parseCSV(text);
    const a1 = ((rows[0] || [])[0] || "").trim();
    if (/^#(VALUE|REF|N\/A|ERROR|NAME)/.test(a1)) throw new Error(`the ${label} sheet shows ${a1} in cell A1 – its formula is failing`);
    return { rows: toObjects(rows), loadingCells: (text.match(/Loading\.\.\./g) || []).length };
  } catch (e) {
    if (e.name === "AbortError") throw new Error(`${label} sheet did not answer within ${CONFIG.TIMEOUT_SEC} seconds – the sheet is still calculating`);
    throw e;
  } finally { clearTimeout(timer); }
}

/* Bill-level sales CSVs → Map(design → Map(day → qty)). Fast line parser for big files. */
function splitLine(line) {
  if (line.indexOf('"') < 0) return line.split(",");
  return parseCSV(line)[0] || [];
}
// Date → UTC day. dayFirst: true (10/10/2026 = 10 Oct) or false (2/13/2026 = 13 Feb)
function dayOf(v, dayFirst) {
  v = String(v || "").trim();
  let m = v.match(/^(\d{1,2})[\s\/-]([A-Za-z]{3})[A-Za-z]*[\s,\/-]+(\d{2,4})/);
  if (m) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return Date.UTC(y, MONTHS[m[2].toLowerCase()], +m[1]); }
  if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return Date.UTC(+m[1], m[2] - 1, +m[3]);
  if ((m = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) {
    const a = +m[1], b = +m[2], y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    let d = dayFirst ? a : b, mo = dayFirst ? b : a;
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    return Date.UTC(y, mo - 1, d);
  }
  return null;
}
// Looks at every numeric date: if the first number goes above 12 it's day-first, if the second does it's month-first
function guessDayFirst(vals) {
  let a = 0, b = 0;
  for (const v of vals) {
    const m = String(v).match(/^\s*(\d{1,2})[\/.-](\d{1,2})[\/.-]\d{2,4}/);
    if (!m) continue;
    if (+m[1] > 12) a++; else if (+m[2] > 12) b++;
  }
  return a >= b;
}

// One sales sheet → Map(design → Map(day → qty)), with a time limit
async function fetchSales(c) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.SALES_TIMEOUT_SEC * 1000);
  let text;
  try {
    const r = await fetch(c.url + (c.url.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store", signal: ctrl.signal });
    if (!r.ok) throw new Error(r.status === 400 || r.status >= 500
      ? `Google answered HTTP ${r.status} – the sheet is too big for "Publish to web" to send in time`
      : `Google answered HTTP ${r.status} – check the published CSV link`);
    text = await r.text();
  } catch (e) {
    if (e.name === "AbortError") throw new Error(`no answer from Google in ${CONFIG.SALES_TIMEOUT_SEC} seconds – the sheet is too big to publish quickly`);
    throw e;
  } finally { clearTimeout(timer); }
  const lines = text.split(/\r?\n/);
  const hi = lines.findIndex((l) => /design code/i.test(l));
  if (hi < 0) throw new Error(`no "Design Code" column in the sheet`);
  const H = splitLine(lines[hi]).map((h) => h.trim().toLowerCase());
  const col = (names) => H.findIndex((h) => names.includes(h));
  const di = col(c.date), ki = col(c.design), qi = col(c.qty);
  if (di < 0 || ki < 0 || qi < 0) throw new Error(`the sheet is missing a date, design code or quantity column`);
  const rows = [];
  for (let i = hi + 1; i < lines.length; i++) if (lines[i]) rows.push(splitLine(lines[i]));
  const dayFirst = c.dayFirst === "auto" ? guessDayFirst(rows.map((f) => f[di])) : c.dayFirst;
  const map = new Map(); let bad = 0;
  for (const f of rows) {
    const k = (f[ki] || "").trim().toUpperCase().replace(/\s+/g, "");
    if (!k) continue;
    const q = num(f[qi]); if (!q) continue;
    const day = dayOf(f[di], dayFirst);
    if (day === null || isNaN(day)) { bad++; continue; }
    let m = map.get(k); if (!m) map.set(k, (m = new Map()));
    m.set(day, (m.get(day) || 0) + q);
  }
  return { map, bad };
}

// Saved copy in this browser, so the graph shows at once next time (and if Google is slow)
const CACHE_KEY = (k) => "spp-sales-v1-" + k;
function saveSales(k, map) {
  try {
    const o = {}; map.forEach((m, d) => { o[d] = [...m.entries()]; });
    localStorage.setItem(CACHE_KEY(k), JSON.stringify({ at: Date.now(), o }));
  } catch (e) { /* storage full or blocked – fine, just no saved copy */ }
}
function readSales(k) {
  try {
    const j = JSON.parse(localStorage.getItem(CACHE_KEY(k)) || "null");
    if (!j || !j.o) return null;
    const map = new Map(Object.entries(j.o).map(([d, arr]) => [d, new Map(arr)]));
    return { at: j.at, map };
  } catch (e) { return null; }
}

function loadSales() {
  const notes = {};
  CONFIG.SALES.forEach((c) => {
    const saved = readSales(c.k);
    if (saved) { SALES_BY[c.k] = saved.map; SALES_ST[c.k] = "cached"; SALES_AT[c.k] = saved.at; }
    else SALES_ST[c.k] = "loading";
  });
  attachWindows(); render();
  CONFIG.SALES.forEach(async (c) => {
    try {
      const { map, bad } = await fetchSales(c);
      SALES_BY[c.k] = map; SALES_ST[c.k] = "ok";
      notes[c.k] = bad ? `${fmt(bad)} ${c.n} sales rows had an unreadable date.` : "";
      saveSales(c.k, map);
    } catch (e) {
      console.error(c.n, e);
      if (SALES_ST[c.k] !== "cached") SALES_ST[c.k] = e.message || "error";   // keep showing the saved copy
      else notes[c.k] = `Latest ${c.n} sales didn't load (${e.message}).`;
    }
    SALES_NOTE = Object.values(notes).filter(Boolean).join(" ");
    attachWindows(); render();
  });
}

async function load() {
  const t0 = Date.now();
  const tick = setInterval(() => {
    const sec = Math.round((Date.now() - t0) / 1000);
    $("updated").textContent = `Loading… ${sec}s`;
    const st = document.querySelector("#grid .state");
    if (st && !DESIGNS.length) st.textContent = `Loading data from Google Sheet… ${sec}s`;
  }, 1000);
  try {
    const [data, img] = await Promise.all([
      getCSV(CONFIG.DATA_CSV, "2026 Overall"),
      getCSV(CONFIG.IMG_CSV, "IMG").catch(() => ({ rows: [], loadingCells: 0 })),   // images are optional
    ]);
    build(img.rows, data.rows);
    setSeason(SEASON || (location.hash || "").slice(1), true);
    $("updated").textContent = "Updated " + new Date().toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    loadSales();   // big files: load after the page is showing
    if (data.loadingCells) $("foot").textContent = `⚠ ${data.loadingCells} cells were still "Loading..." – those show as 0. Press Refresh in a minute. · ` + $("foot").textContent;
  } catch (e) {
    console.error(e);
    $("grid").innerHTML = `<div class="state err">Couldn't load the Google Sheet: ${esc(e.message)}.<br><br>Open the 2026 Overall CSV link in a new tab to check it loads, then press Refresh.</div>`;
    $("updated").textContent = "Load failed";
  } finally { clearInterval(tick); }
}

/* ---------- Events ---------- */
["search", "catFilter", "statusFilter", "sortBy"].forEach((id) => $(id).addEventListener("input", render));
$("groupFilter").addEventListener("input", () => { GROUP = $("groupFilter").value; render(); });
$("seasonTrend").addEventListener("click", (e) => {
  const b = e.target.closest(".chip[data-g]");
  if (b) { GROUP = b.dataset.g; $("groupFilter").value = GROUP; render(); }
});
$("refreshBtn").addEventListener("click", load);
$("seasons").addEventListener("click", (e) => {
  const b = e.target.closest(".season-btn");
  if (b && b.dataset.k !== SEASON) { setSeason(b.dataset.k, false); window.scrollTo({ top: 0, behavior: "smooth" }); }
});
window.addEventListener("hashchange", () => {
  const k = location.hash.slice(1);
  if (ALL.length && k && k !== SEASON && CONFIG.SEASONS.some((s) => s.key === k)) setSeason(k, false);
});
$("kYet").addEventListener("click", () => {
  $("statusFilter").value = $("statusFilter").value === "notInward" ? "" : "notInward";
  render();
});
$("grid").addEventListener("click", (e) => {
  const retry = e.target.closest(".noimg.retry");
  if (retry) {
    const box = retry.closest(".img-box");
    box.innerHTML = `<img data-v="${esc(retry.dataset.v)}" alt="${esc(retry.dataset.v)}" referrerpolicy="no-referrer" class="pending">`;
    imgQueue.unshift(box.firstElementChild); pumpImages();
    return;
  }
  const box = e.target.closest(".img-box");
  if (!box) return;
  const d = DESIGNS.find((x) => x.variant === box.dataset.v);
  if (!d || !d.img) return;
  $("lbImg").referrerPolicy = "no-referrer";
  $("lbImg").src = d.img.big;
  $("lbCap").textContent = d.variant;
  $("lightbox").hidden = false;
});
$("lightbox").addEventListener("click", (e) => { if (e.target.id !== "lbImg") $("lightbox").hidden = true; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("lightbox").hidden = true; });

SEASON = seasonOf((location.hash || "").slice(1)).key;
document.body.dataset.season = SEASON;
seasonButtons();
load();
