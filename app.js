// ============================================================
// المحاسب الذكي (نسخة الويب المجانية PWA)
// نفس جداول وصلاحيات النسخة الأصلية (supabase/schema.sql).
// وضعان: تجريبي بأرقام عينة لو config.js لسه مش متملي،
// وحقيقي بمزامنة Supabase أول ما يتملي.
// ============================================================
"use strict";

/* ---------- أدوات عامة ---------- */
const $ = (sel, root) => (root || document).querySelector(sel);
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : "id-" + Date.now() + "-" + Math.random().toString(16).slice(2));
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function todayISO() {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function addDaysISO(iso, days) {
  const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + days);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const diffDays = (from, to) => Math.round(
  (new Date(`${to}T12:00:00`) - new Date(`${from}T12:00:00`)) / 86400000);
const fmt = (n) => (Math.round((Number(n) || 0) * 100) / 100)
  .toLocaleString("en-US", { maximumFractionDigits: 2 });
const money = (n) => `${fmt(n)} ر.س`;
// يقبل أرقام عربية وفواصل آلاف
function parseNumber(text) {
  const cleaned = String(text ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/٫/g, ".").replace(/[٬,\s]/g, "").trim();
  const v = Number(cleaned);
  return Number.isFinite(v) ? v : 0;
}
let toastTimer = null;
function toast(msg) {
  const el = $("#toast"); if (!el) return;
  el.textContent = msg; el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

/* ---------- تصنيفات وجهات وأصناف جاهزة ---------- */
const DEFAULT_CATEGORIES = ["مواد", "معدات", "إيجار", "نقل", "مقاولين باطن", "مصاريف إدارية", "أخرى"];
const PARTY_PRESETS = {
  "مصاريف إدارية": ["مسئول الموقع"],
  "مقاولين باطن": ["النجار", "الحداد", "البنا", "المليس", "مقاول عمالة"],
  "نقل": ["دينا", "سيارة متوسطة", "تريلا"],
  "إيجار": ["مستودع", "محل", "شركة حاويات", "شركة مياه"],
  "معدات": ["مقاول معدات"],
  "مواد": ["شركة البواني للخشب", "شركة جوهرة الطيف لمواد البناء", "مبسط", "شركة مياه"],
  "أخرى": [],
};
const ITEM_PRESETS = {
  "مصاريف إدارية": ["راتب"],
  "مقاولين باطن": ["مصنعية نجار", "مصنعية حداد", "مصنعية بنا", "مصنعية مليس",
    "مصنعية تكسير", "مصنعية حفر", "مصنعية صب", "مصنعية تشوين", "مصنعية نضافة"],
  "نقل": ["رمل", "مخلوط", "اسمنت", "جاكات", "قمط", "تايرود", "كليبسات", "خشب", "زوايا لياسة"],
  "إيجار": ["جاكات", "تايرود", "كليبسات", "قمط", "صاروخ", "تناية كهرباء", "تناية يد",
    "منشار خشب", "هزاز", "دريل تخريم", "هيلتي تكسير", "حاوية", "خزان حديد مياه",
    "مولد كهرباء", "ماتور مياه"],
  "معدات": ["بوبكات", "بوكلين", "رافعة", "رصاصة"],
  "مواد": ["بليوت", "مرابيع", "قمط", "تايرود", "كليبسات", "مسامير صلب", "مسامير عادي",
    "شنبر", "رمل", "اسمنت", "مخلوط", "صبيز", "شبك لياسة", "زوايا لياسة", "بوند",
    "شبك فايبر", "جروف لياسة", "خيط", "أقلام", "مياه"],
  "أخرى": [],
};
const COLLECTION_ITEMS = ["مقدمة", "قواعد", "لبشة", "أعمدة القبو ٢", "أعمدة القبو ١",
  "جدران استنادية القبو ٢", "جدران استنادية القبو ١", "رقابي أعمدة", "ميد علوية", "أرضية",
  "أعمدة الأرضي", "أعمدة الأول", "أعمدة التاني", "أعمدة الملحق", "سقف القبو ٢", "سقف القبو ١",
  "سقف الأرضي", "سقف الأول", "سقف الثاني", "سقف الملحق", "التمتير النهائي", "مقطوعية"];
const UNIT_PRESETS = ["عدد", "متر", "م2", "م3", "كيلو", "طن", "شيكارة", "يوم", "شهر", "مقطوعية"];

/* ---------- الحسابات (نفس منطق النسخة الأصلية) ----------
   الإيرادات والمصروفات والأرباح والسيولة بدون ضريبة القيمة
   المضافة (لأنها بتتسترد)، والمستحقات شاملة الضريبة. */
const netOf = (e) => Number(e.amount_net) || 0;
const grossOf = (e) => Number(e.amount_total) || 0;
const vatOf = (e) => Math.max(0, grossOf(e) - netOf(e));
const sumBy = (arr, fn) => arr.reduce((a, x) => a + fn(x), 0);

function stats(data, projectId, list) {
  const es = (list || data.entries).filter((e) => !projectId || e.project_id === projectId);
  const pick = (type, paid) => es.filter((e) => e.type === type && (paid === undefined || e.paid === paid));
  const projects = projectId ? data.projects.filter((p) => p.id === projectId) : data.projects;
  const con = sumBy(projects, (p) => Number(p.contract_value) || 0);
  const bud = sumBy(projects, (p) => Number(p.cost_budget) || 0);
  const inc = sumBy(pick("in"), netOf), out = sumBy(pick("out"), netOf);
  const expected = con - out;
  return {
    inc, out, con, bud, profit: inc - out, expected,
    margin: con > 0 ? (expected / con) * 100 : null,
    recv: sumBy(pick("in", false), grossOf),
    pay: sumBy(pick("out", false), grossOf),
    cash: sumBy(pick("in", true), netOf) - sumBy(pick("out", true), netOf),
    vatIn: sumBy(pick("in"), vatOf), vatOut: sumBy(pick("out"), vatOf),
  };
}
function groupTotals(entries, key) {
  const map = new Map();
  for (const e of entries) {
    const name = key(e) || "—";
    const row = map.get(name) || { name, total: 0, count: 0 };
    row.total += netOf(e); row.count += 1; map.set(name, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}
const categoryTotals = (data, projectId, list) => groupTotals(
  (list || data.entries).filter((e) => e.type === "out" && (!projectId || e.project_id === projectId)),
  (e) => e.category);

const paymentAmount = (p, y) => Number(y.amount) > 0
  ? Number(y.amount) : ((Number(p.contract_value) || 0) * (Number(y.pct) || 0)) / 100;
const paymentPct = (p, y) => Number(y.pct) > 0 ? Number(y.pct)
  : p.contract_value > 0 ? Math.round((paymentAmount(p, y) / p.contract_value) * 1000) / 10 : 0;
const projectPayments = (data, pid) => data.payments
  .filter((y) => y.project_id === pid).sort((a, b) => a.sort_order - b.sort_order);
const nextPayment = (data, pid) => projectPayments(data, pid).find((y) => !y.collected_entry_id);
const paymentParts = (data, y) => data.entries.filter((e) => e.payment_id === y.id)
  .sort((a,b)=>String(a.created_at||a.entry_date).localeCompare(String(b.created_at||b.entry_date)));
const payGot = (data, y) => y.collected_entry_id && !paymentParts(data,y).length
  ? paymentAmount(data.projects.find(p=>p.id===y.project_id)||{}, y)
  : sumBy(paymentParts(data,y), netOf);
const payLeft = (data, p, y) => y.collected_entry_id ? 0 : Math.max(0, round2(paymentAmount(p,y)-payGot(data,y)));

function rentalInfo(e) {
  if (e.category !== "إيجار" || !e.rental_start || !e.rental_end) return null;
  const duration = diffDays(e.rental_start, e.rental_end) + 1;
  const daysLeft = diffDays(todayISO(), e.rental_end);
  const returnedQty = Number(e.returned_qty) || 0;
  const active = !e.returned_at && !e.renewed_entry_id;
  const lateDays = active && daysLeft < 0 ? -daysLeft : 0;
  const latePerDay = (Number(e.qty) || 0) * (Number(e.rental_daily_rate) || 0);
  let status;
  if (returnedQty >= Number(e.qty) && e.returned_at) status = `مرتجع كامل ${e.returned_at}`;
  else if (returnedQty > 0) status = `مرتجع ${returnedQty} وتم تجديد الباقي`;
  else if (e.renewed_entry_id) status = "تم التجديد";
  else if (daysLeft < 0) status = `منتهي من ${-daysLeft} يوم`;
  else if (daysLeft === 0) status = "ينتهي النهارده";
  else status = `باقي ${daysLeft} يوم`;
  return { duration, daysLeft, returnedQty, active, status, lateDays, latePerDay, lateTotal: latePerDay * lateDays };
}
const activeRentals = (data) => data.entries.filter((e) => { const r = rentalInfo(e); return r && r.active; });
const dueRentals = (data) => activeRentals(data)
  .filter((e) => rentalInfo(e).daysLeft <= 0)
  .sort((a, b) => (a.rental_end || "").localeCompare(b.rental_end || ""));

function buildAlerts(data) {
  const alerts = [];
  for (const p of data.projects) {
    if (p.status === "finished") continue;
    const x = stats(data, p.id);
    if (x.con > 0 && x.out > x.con) alerts.push(`«${p.name}»: المصروف عدّى قيمة العقد`);
    else if (x.bud > 0 && x.out > x.bud) alerts.push(`«${p.name}»: عدّيت ميزانية التكاليف بـ ${money(x.out - x.bud)}`);
    else if (x.bud > 0 && x.out > x.bud * 0.9) alerts.push(`«${p.name}»: وصلت 90% من ميزانية التكاليف`);
    if (x.con > 0 && x.expected >= 0 && x.expected / x.con < 0.1)
      alerts.push(`«${p.name}»: هامش الربح المتوقع أقل من 10%`);
    const cats = Object.fromEntries(categoryTotals(data, p.id).map((c) => [c.name, c.total]));
    for (const b of data.categoryBudgets.filter((cb) => cb.project_id === p.id)) {
      if (b.amount > 0 && (cats[b.category] || 0) > b.amount)
        alerts.push(`«${p.name}» – بند ${b.category}: زيادة ${money((cats[b.category] || 0) - b.amount)} عن الميزانية`);
    }
  }
  const old = data.entries.filter((e) => !e.paid && diffDays(e.entry_date, todayISO()) > 30);
  if (old.length) alerts.push(`${old.length} حركة غير مسدّدة من أكتر من 30 يوم`);
  const expiring = activeRentals(data).filter((e) => {
    const l = rentalInfo(e).daysLeft; return l >= 0 && l <= 3;
  });
  if (expiring.length) alerts.push(`${expiring.length} إيجار بينتهي خلال 3 أيام`);
  const overdue = dueRentals(data).filter((e) => rentalInfo(e).daysLeft < 0);
  if (overdue.length) alerts.push(`${overdue.length} إيجار منتهي ومحتاج قرار تجديد أو استرجاع`);
  return alerts;
}

/* الفترات: الكل / اليوم / الأسبوع (يبدأ السبت) / الشهر / السنة */
function periodRange(kind, anchor) {
  if (kind === "all") return null;
  if (kind === "custom") {
    const c = (typeof S !== "undefined" && S.periodCustom) || {};
    const from = c.from || anchor, to = c.to || anchor;
    return from <= to ? { from, to } : { from: to, to: from };
  }
  if (kind === "day") return { from: anchor, to: anchor };
  if (kind === "month") {
    const [y, m] = anchor.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    return { from: `${anchor.slice(0, 7)}-01`, to: `${anchor.slice(0, 7)}-${String(last).padStart(2, "0")}` };
  }
  if (kind === "year") return { from: `${anchor.slice(0, 4)}-01-01`, to: `${anchor.slice(0, 4)}-12-31` };
  const d = new Date(`${anchor}T12:00:00`);
  const start = new Date(d); start.setDate(d.getDate() - ((d.getDay() + 1) % 7));
  const end = new Date(start); end.setDate(start.getDate() + 6);
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  return { from: iso(start), to: iso(end) };
}
const inPeriod = (e, range) => !range || (e.entry_date >= range.from && e.entry_date <= range.to);

function vatReturn(entries) {
  const ins = entries.filter((e) => e.type === "in");
  const outs = entries.filter((e) => e.type === "out");
  const outputVat = sumBy(ins, vatOf), inputVat = sumBy(outs, vatOf);
  return {
    salesTaxable: sumBy(ins.filter((e) => e.vat_rate > 0), netOf), outputVat,
    salesZero: sumBy(ins.filter((e) => !(e.vat_rate > 0)), netOf),
    purchasesTaxable: sumBy(outs.filter((e) => e.vat_rate > 0), netOf), inputVat,
    purchasesZero: sumBy(outs.filter((e) => !(e.vat_rate > 0)), netOf),
    net: outputVat - inputVat,
  };
}
const emptyZakat = () => ({ equity: 0, longTermLiabilities: 0, fixedAssets: 0, adjustedProfit: null, saudiPct: 100, hijri: false });
function zakatEstimate(data, projectId, year, inputs) {
  const es = data.entries.filter((e) => e.entry_date.slice(0, 4) === String(year)
    && (!projectId || e.project_id === projectId));
  const revenue = sumBy(es.filter((e) => e.type === "in"), netOf);
  const cost = sumBy(es.filter((e) => e.type === "out"), netOf);
  const profit = inputs.adjustedProfit ?? (revenue - cost);
  const base = inputs.equity + inputs.longTermLiabilities + profit - inputs.fixedAssets;
  const finalBase = profit > 0 ? Math.max(base, profit) : base;
  const rate = inputs.hijri ? 2.5 : (2.5 * 365) / 354;
  const total = (Math.max(0, finalBase) * rate) / 100;
  return { revenue, cost, profit, base, finalBase, rate, total, saudiShare: (total * (inputs.saudiPct || 100)) / 100 };
}

/* ---------- بيانات الوضع التجريبي (عينة واضحة) ---------- */
function demoData() {
  const t = todayISO(), d = (n) => addDaysISO(t, n);
  const P1 = "demo-p1", P2 = "demo-p2";
  const E = (o) => Object.assign({
    id: uid(), workspace_id: "demo", project_id: P1, type: "out", category: "مواد",
    party: "", item: "", qty: 0, unit: "", unit_price: 0, amount_net: 0, vat_rate: 15,
    amount_total: 0, paid: true, entry_date: t, note: "", rental_start: null, rental_end: null,
    rental_daily_rate: 0, returned_qty: 0, returned_at: null, renewed_entry_id: null,
    payment_id: null, created_by_name: "محمود",
  }, o, {});
  const fin = (e) => { e.amount_total = round2(e.amount_net * (1 + e.vat_rate / 100)); return e; };
  return {
    projects: [
      { id: P1, name: "فيلا النرجس", client: "شركة البناء الحديث", city: "الرياض", scope: "عظم",
        contract_value: 480000, contract_date: d(-70), payment_vat: 15, cost_budget: 380000,
        terms: "الدفع بعد كل مرحلة", status: "active", created_by_name: "محمود" },
      { id: P2, name: "استراحة العمارية", client: "أبو فهد", city: "العمارية", scope: "عظم ولياسة",
        contract_value: 210000, contract_date: d(-35), payment_vat: 0, cost_budget: 165000,
        terms: "", status: "active", created_by_name: "زميلك" },
    ],
    payments: [
      { id: "demo-pay1", project_id: P1, description: "مقدمة", pct: 15, amount: 0, sort_order: 0, collected_entry_id: "demo-e1" },
      { id: "demo-pay2", project_id: P1, description: "قواعد", pct: 20, amount: 0, sort_order: 1, collected_entry_id: "demo-e2" },
      { id: "demo-pay3", project_id: P1, description: "أعمدة الأرضي", pct: 15, amount: 0, sort_order: 2, collected_entry_id: null },
      { id: "demo-pay4", project_id: P1, description: "سقف الأرضي", pct: 20, amount: 0, sort_order: 3, collected_entry_id: null },
      { id: "demo-pay5", project_id: P1, description: "أعمدة الأول", pct: 15, amount: 0, sort_order: 4, collected_entry_id: null },
      { id: "demo-pay6", project_id: P1, description: "التمتير النهائي", pct: 15, amount: 0, sort_order: 5, collected_entry_id: null },
      { id: "demo-pay7", project_id: P2, description: "مقدمة", pct: 25, amount: 0, sort_order: 0, collected_entry_id: "demo-e3" },
      { id: "demo-pay8", project_id: P2, description: "سقف الأرضي", pct: 35, amount: 0, sort_order: 1, collected_entry_id: null },
      { id: "demo-pay9", project_id: P2, description: "التمتير النهائي", pct: 40, amount: 0, sort_order: 2, collected_entry_id: null },
    ],
    boqItems: [
      { id: uid(), project_id: P1, name: "خرسانة قواعد", unit: "م3", qty: 85, unit_price: 240, sort_order: 0 },
      { id: uid(), project_id: P1, name: "حديد تسليح", unit: "طن", qty: 14, unit_price: 2850, sort_order: 1 },
      { id: uid(), project_id: P1, name: "بلوك 20", unit: "عدد", qty: 6000, unit_price: 3.2, sort_order: 2 },
      { id: uid(), project_id: P2, name: "خرسانة أسقف", unit: "م3", qty: 60, unit_price: 250, sort_order: 0 },
    ],
    categoryBudgets: [
      { id: uid(), project_id: P1, category: "مواد", amount: 150000 },
      { id: uid(), project_id: P1, category: "مقاولين باطن", amount: 140000 },
      { id: uid(), project_id: P1, category: "إيجار", amount: 30000 },
    ],
    entries: [
      fin(E({ id: "demo-e1", type: "in", category: "دفعة", party: "شركة البناء الحديث", item: "مقدمة", amount_net: 72000, entry_date: d(-68), payment_id: "demo-pay1" })),
      fin(E({ id: "demo-e2", type: "in", category: "دفعة", party: "شركة البناء الحديث", item: "قواعد", amount_net: 96000, entry_date: d(-40), payment_id: "demo-pay2" })),
      fin(E({ id: "demo-e3", project_id: P2, type: "in", category: "دفعة", party: "أبو فهد", item: "مقدمة", amount_net: 52500, vat_rate: 0, entry_date: d(-33), created_by_name: "زميلك", payment_id: "demo-pay7" })),
      fin(E({ type: "in", category: "دفعة", party: "شركة البناء الحديث", item: "أعمدة الأرضي (جزئي)", amount_net: 40000, paid: false, entry_date: d(-6) })),
      fin(E({ category: "مواد", party: "مورد مواد بناء", item: "اسمنت", qty: 400, unit: "شيكارة", unit_price: 14.5, amount_net: 5800, entry_date: d(-20) })),
      fin(E({ category: "مواد", party: "مبسط", item: "رمل", qty: 12, unit: "م3", unit_price: 90, amount_net: 1080, entry_date: d(-18), created_by_name: "زميلك" })),
      fin(E({ category: "مواد", party: "مورد مواد بناء", item: "خشب", qty: 300, unit: "عدد", unit_price: 22, amount_net: 6600, paid: false, entry_date: d(-9) })),
      fin(E({ category: "مقاولين باطن", party: "الحداد", item: "مصنعية حداد", amount_net: 18000, vat_rate: 0, entry_date: d(-25) })),
      fin(E({ category: "مقاولين باطن", party: "النجار", item: "مصنعية نجار", amount_net: 15500, vat_rate: 0, paid: false, entry_date: d(-12), created_by_name: "زميلك" })),
      fin(E({ category: "مقاولين باطن", party: "البنا", item: "مصنعية بنا", amount_net: 9200, vat_rate: 0, entry_date: d(-4) })),
      fin(E({ category: "إيجار", party: "مستودع", item: "جاكات", qty: 120, unit: "عدد", unit_price: 6, amount_net: 720,
        entry_date: d(-28), rental_start: d(-28), rental_end: d(2), rental_daily_rate: 0.5 })),
      fin(E({ category: "إيجار", party: "شركة حاويات", item: "حاوية", qty: 1, unit: "عدد", unit_price: 450, amount_net: 450,
        entry_date: d(-35), rental_start: d(-35), rental_end: d(-5), rental_daily_rate: 20, created_by_name: "زميلك" })),
      fin(E({ category: "نقل", party: "دينا", item: "رمل", qty: 4, unit: "عدد", unit_price: 180, amount_net: 720, vat_rate: 0, entry_date: d(-15) })),
      fin(E({ category: "معدات", party: "مقاول معدات", item: "بوبكات", qty: 3, unit: "يوم", unit_price: 650, amount_net: 1950, entry_date: d(-8) })),
      fin(E({ category: "مصاريف إدارية", party: "مسئول الموقع", item: "راتب", amount_net: 3500, vat_rate: 0, entry_date: d(-2) })),
      fin(E({ project_id: P2, category: "مواد", party: "مورد مواد بناء", item: "بليوت", qty: 80, unit: "عدد", unit_price: 95, amount_net: 7600, entry_date: d(-14), created_by_name: "زميلك" })),
      fin(E({ project_id: P2, category: "مقاولين باطن", party: "المليس", item: "مصنعية مليس", amount_net: 11000, vat_rate: 0, paid: false, entry_date: d(-3) })),
    ],
    categories: DEFAULT_CATEGORIES.map((name) => ({ id: uid(), name })),
    attachments: [
      { id: "demo-att1", project_id: P1, entry_id: null, kind: "invoice",
        file_name: "فاتورة-اسمنت.pdf", storage_path: "", mime_type: "application/pdf",
        size_bytes: 184320, vendor: "مورد مواد بناء", doc_date: d(-20), total: 6670,
        created_by_name: "محمود", created_at: d(-20) },
      { id: "demo-att2", project_id: P1, entry_id: null, kind: "contract",
        file_name: "عقد-فيلا-النرجس.pdf", storage_path: "", mime_type: "application/pdf",
        size_bytes: 921600, vendor: "شركة البناء الحديث", doc_date: d(-70), total: 480000,
        created_by_name: "زميلك", created_at: d(-70) },
    ],
    settings: { company_name: "Strucon", company_subtitle: "", zakat: {} },
  };
}

/* ---------- حالة التطبيق وطبقة البيانات ---------- */
const cfg = window.MOHASEB_CONFIG || {};
const isConfigured = () =>
  /^https:\/\/.+\.supabase\.co\/?$/.test(String(cfg.SUPABASE_URL || "").trim()) &&
  String(cfg.SUPABASE_ANON_KEY || "").trim().length > 20 &&
  !String(cfg.SUPABASE_ANON_KEY).includes("PUT_YOUR");

const S = {
  mode: "demo",            // demo | real
  sb: null,                // عميل Supabase
  user: null,              // {id, email, name}
  workspace: null,         // {id, name, invite_code}
  members: [],             // [{user_id, role, name}]
  data: null,              // حزمة البيانات
  view: "home",            // home|projects|project|entries|reports|assistant|settings
  projectId: null,
  period: "all", periodCustom: { from: "", to: "" }, receiptId: null, micOn: false,
  entryFilter: { q: "", type: "all", projectId: "all", paid: "all" },
  projectFilter: { q: "", status: "all" },
  report: { projectId: "all", stmtProjectId: "all", party: "", stmtItem: "__all", vatYear: new Date().getFullYear(), vatQuarter: "all",
    vatMonth: "all", vatType: "all", vatPaid: "all", vatRateF: "all", vatFrom: "", vatTo: "",
    zakatYear: new Date().getFullYear(), zakatProjectId: "all" },
  question: "اعملّي تقرير شامل عن الشركة",
  authError: "", authMsg: "", busy: false, loading: true,
  aiChat: [], aiBusy: false, aiError: "", aiUploadHint: "auto",
  installDismissed: false, dashProject: "all", pkConfirm: "", invProject: "all",
};
const myName = () => S.mode === "demo" ? "محمود"
  : (S.user?.name || S.user?.email?.split("@")[0] || "");
const projectName = (id) => S.data?.projects.find((p) => p.id === id)?.name || "بدون مشروع";

function setDemo() {
  S.mode = "demo";
  S.user = { id: "demo-user", email: "", name: "محمود" };
  S.workspace = { id: "demo", name: "", invite_code: "DEMO12" };
  S.members = [
    { user_id: "demo-user", role: "owner", name: "محمود (أنت)" },
    { user_id: "demo-mate", role: "member", name: "زميلك" },
  ];
  S.data = demoData();
  S.loading = false;
}

/* تحميل البيانات الحقيقية من Supabase */
const TABLES = ["projects", "project_payments", "boq_items", "category_budgets",
  "entries", "categories", "workspace_settings", "attachments"];
let loadTimer = null;
async function loadData() {
  if (S.mode !== "real" || !S.workspace) return;
  const wsId = S.workspace.id;
  const q = (t, order) => {
    let x = S.sb.from(t).select("*").eq("workspace_id", wsId);
    if (order) x = x.order(order, { ascending: order !== "sort_order" ? false : true });
    return x;
  };
  const [projects, payments, boq, budgets, entries, categories, settings, members, attachments] =
    await Promise.all([
      q("projects", "created_at"),
      S.sb.from("project_payments").select("*").eq("workspace_id", wsId).order("sort_order"),
      S.sb.from("boq_items").select("*").eq("workspace_id", wsId).order("sort_order"),
      q("category_budgets"), q("entries", "entry_date"),
      S.sb.from("categories").select("*").eq("workspace_id", wsId).order("created_at"),
      S.sb.from("workspace_settings").select("*").eq("workspace_id", wsId).maybeSingle(),
      S.sb.from("workspace_members").select("*").eq("workspace_id", wsId),
      S.sb.from("attachments").select("*").eq("workspace_id", wsId)
        .order("created_at", { ascending: false }),
    ]);
  const firstErr = [projects, payments, boq, budgets, entries, categories]
    .find((r) => r.error)?.error;
  if (firstErr) throw firstErr;
  S.data = {
    projects: projects.data || [], payments: payments.data || [],
    boqItems: boq.data || [], categoryBudgets: budgets.data || [],
    entries: entries.data || [], categories: categories.data || [],
    attachments: attachments && !attachments.error ? (attachments.data || []) : [],
    settings: settings.data || { company_name: "Strucon", company_subtitle: "", zakat: {} },
  };
  S.members = (members.data || []).map((m) => ({
    ...m, name: m.user_id === S.user.id ? `${myName()} (أنت)` : "عضو في مساحة الشغل",
  }));
}
function scheduleLoad() {
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => loadData().then(render).catch(() => {}), 250);
}
function subscribeRealtime() {
  if (S.mode !== "real" || !S.workspace) return;
  let ch = S.sb.channel(`workspace-${S.workspace.id}-${Date.now()}`);
  for (const t of TABLES) {
    ch = ch.on("postgres_changes",
      { event: "*", schema: "public", table: t, filter: `workspace_id=eq.${S.workspace.id}` },
      scheduleLoad);
  }
  ch.subscribe();
}
async function loadWorkspace() {
  const { data: memberships, error } = await S.sb.from("workspace_members")
    .select("workspace_id").eq("user_id", S.user.id).limit(1);
  if (error) throw error;
  const wsId = memberships?.[0]?.workspace_id;
  if (!wsId) { S.workspace = null; return; }
  const { data: ws, error: e2 } = await S.sb.from("workspaces")
    .select("*").eq("id", wsId).single();
  if (e2) throw e2;
  S.workspace = ws;
  await loadData();
  subscribeRealtime();
}

/* ---------- العمليات (تجريبي في الذاكرة / حقيقي في Supabase) ---------- */
async function act(fn) {
  if (S.busy) return;
  S.busy = true;
  try { await fn(); if (S.mode === "real") await loadData(); render(); }
  catch (e) { toast(e.message || "حصلت مشكلة، جرب تاني"); }
  finally { S.busy = false; }
}
const db = () => S.sb;
const check = (r) => { if (r.error) throw r.error; return r; };

const actions = {
  async saveEntry(id, v) {
    const row = {
      workspace_id: S.workspace.id, project_id: v.projectId, type: v.type,
      category: v.category, party: v.party, item: v.item, qty: v.qty, unit: v.unit,
      unit_price: v.unitPrice, amount_net: v.amountNet, vat_rate: v.vatRate,
      amount_total: v.amountTotal, paid: v.paid, entry_date: v.entryDate, note: v.note,
      rental_start: v.rentalStart || null, rental_end: v.rentalEnd || null,
      rental_daily_rate: v.rentalDailyRate, updated_at: new Date().toISOString(),
    };
    if (S.mode === "demo") {
      if (id) Object.assign(S.data.entries.find((e) => e.id === id), row);
      else S.data.entries.unshift({ ...row, id: uid(), returned_qty: 0, returned_at: null,
        renewed_entry_id: null, payment_id: null, created_by_name: myName() });
      return;
    }
    if (id) check(await db().from("entries").update(row).eq("id", id));
    else check(await db().from("entries").insert(
      { ...row, created_by: S.user.id, created_by_name: myName() }));
  },
  async deleteEntry(id) {
    if (S.mode === "demo") {
      S.data.entries = S.data.entries.filter((e) => e.id !== id);
      S.data.payments.forEach((y) => { if (y.collected_entry_id === id) y.collected_entry_id = null; });
      return;
    }
    check(await db().from("entries").delete().eq("id", id));
  },
  async setEntryPaid(entry, paid) {
    if (S.mode === "demo") { entry.paid = paid; return; }
    check(await db().from("entries").update({ paid, updated_at: new Date().toISOString() }).eq("id", entry.id));
  },
  async saveProject(id, v) {
    const row = {
      workspace_id: S.workspace.id, name: v.name, client: v.client, city: v.city,
      scope: v.scope, contract_value: v.contractValue,
      contract_date: v.contractDate || null, payment_vat: v.paymentVat,
      cost_budget: v.costBudget, terms: v.terms, updated_at: new Date().toISOString(),
    };
    if (S.mode === "demo") {
      let pid = id;
      if (id) Object.assign(S.data.projects.find((p) => p.id === id), row);
      else { pid = uid(); S.data.projects.unshift({ ...row, id: pid, status: "active", created_by_name: myName() }); }
      S.data.payments = S.data.payments.filter((y) => y.project_id !== pid)
        .concat(v.payments.map((y, i) => ({ id: y.id || uid(), project_id: pid,
          description: y.description, pct: y.pct, amount: y.amount, sort_order: i,
          collected_entry_id: y.collectedEntryId })));
      S.data.boqItems = S.data.boqItems.filter((b) => b.project_id !== pid)
        .concat(v.boq.map((b, i) => ({ id: uid(), project_id: pid, name: b.name,
          unit: b.unit, qty: b.qty, unit_price: b.unitPrice, sort_order: i })));
      S.data.categoryBudgets = S.data.categoryBudgets.filter((b) => b.project_id !== pid)
        .concat(v.budgets.map((b) => ({ id: uid(), project_id: pid, category: b.category, amount: b.amount })));
      return pid;
    }
    let pid = id;
    if (id) check(await db().from("projects").update(row).eq("id", id));
    else {
      const r = check(await db().from("projects").insert(
        { ...row, status: "active", created_by: S.user.id, created_by_name: myName() })
        .select("id").single());
      pid = r.data.id;
    }
    // الدفعات: نحافظ على صفوف الدفعات المحصّلة زي ما هي (عشان الربط ما يضيعش)
    const { data: existing } = await db().from("project_payments")
      .select("id, collected_entry_id").eq("project_id", pid);
    const keepIds = new Set(v.payments.map((y) => y.id).filter(Boolean));
    for (const ex of existing || []) {
      if (!keepIds.has(ex.id) && !ex.collected_entry_id)
        check(await db().from("project_payments").delete().eq("id", ex.id));
    }
    for (let i = 0; i < v.payments.length; i++) {
      const y = v.payments[i];
      const prow = { workspace_id: S.workspace.id, project_id: pid,
        description: y.description, pct: y.pct, amount: y.amount, sort_order: i };
      if (y.id) check(await db().from("project_payments").update(prow).eq("id", y.id));
      else check(await db().from("project_payments").insert(
        { ...prow, collected_entry_id: y.collectedEntryId }));
    }
    check(await db().from("boq_items").delete().eq("project_id", pid));
    if (v.boq.length) check(await db().from("boq_items").insert(v.boq.map((b, i) => ({
      workspace_id: S.workspace.id, project_id: pid, name: b.name, unit: b.unit,
      qty: b.qty, unit_price: b.unitPrice, sort_order: i }))));
    check(await db().from("category_budgets").delete().eq("project_id", pid));
    if (v.budgets.length) check(await db().from("category_budgets").insert(v.budgets.map((b) => ({
      workspace_id: S.workspace.id, project_id: pid, category: b.category, amount: b.amount }))));
    return pid;
  },
  async deleteProject(id) {
    if (S.mode === "demo") {
      S.data.projects = S.data.projects.filter((p) => p.id !== id);
      S.data.payments = S.data.payments.filter((y) => y.project_id !== id);
      S.data.boqItems = S.data.boqItems.filter((b) => b.project_id !== id);
      S.data.categoryBudgets = S.data.categoryBudgets.filter((b) => b.project_id !== id);
      S.data.entries = S.data.entries.filter((e) => e.project_id !== id);
      return;
    }
    check(await db().from("projects").delete().eq("id", id));
  },
  async toggleProjectStatus(p) {
    const status = p.status === "finished" ? "active" : "finished";
    if (S.mode === "demo") { p.status = status; return; }
    check(await db().from("projects").update({ status, updated_at: new Date().toISOString() }).eq("id", p.id));
  },
  async collectPayment(project, payment, amountNet) {
    if (payment.collected_entry_id) return;
    const left = payLeft(S.data, project, payment);
    const net = amountNet > 0 ? round2(Math.min(amountNet, left)) : left;
    if (!(net > 0)) throw new Error("اكتب مبلغ صحيح");
    const vat = project.payment_vat || 0;
    const parts = paymentParts(S.data, payment);
    const full = Math.abs(left - net) < 0.01;
    const row = {
      workspace_id: S.workspace.id, project_id: project.id, type: "in", category: "دفعة",
      party: project.client, item: payment.description, qty: 0, unit: "", unit_price: 0,
      amount_net: net, vat_rate: vat,
      amount_total: round2(net * (1 + vat / 100)), paid: true,
      entry_date: todayISO(),
      note: payment.description + (full && !parts.length ? "" : ` (دفعة ${parts.length + 1})`),
      payment_id: payment.id, created_by_name: myName(),
    };
    if (S.mode === "demo") {
      const e = { ...row, id: uid(), rental_start: null, rental_end: null, rental_daily_rate: 0,
        returned_qty: 0, returned_at: null, renewed_entry_id: null, created_at: new Date().toISOString() };
      S.data.entries.unshift(e); if (full) payment.collected_entry_id = e.id; return;
    }
    const r = check(await db().from("entries")
      .insert({ ...row, created_by: S.user.id }).select("id").single());
    if (full) check(await db().from("project_payments")
      .update({ collected_entry_id: r.data.id }).eq("id", payment.id));
  },
  async undoCollectPayment(payment) {
    const parts = paymentParts(S.data, payment);
    const last = parts[parts.length - 1];
    const entryId = last?.id || payment.collected_entry_id;
    if (!entryId) return;
    if (S.mode === "demo") {
      payment.collected_entry_id = null;
      S.data.entries = S.data.entries.filter((e) => e.id !== entryId);
      return;
    }
    if (payment.collected_entry_id)
      check(await db().from("project_payments").update({ collected_entry_id: null }).eq("id", payment.id));
    check(await db().from("entries").delete().eq("id", entryId));
  },
  async renewRental(entry) {
    if (!entry.rental_start || !entry.rental_end) throw new Error("بيانات الإيجار ناقصة.");
    const duration = diffDays(entry.rental_start, entry.rental_end) + 1;
    const start = addDaysISO(entry.rental_end, 1);
    const net = round2((Number(entry.qty) || 0) * (Number(entry.unit_price) || 0));
    const row = {
      workspace_id: S.workspace.id, project_id: entry.project_id, type: "out",
      category: "إيجار", party: entry.party, item: entry.item, qty: entry.qty,
      unit: entry.unit || "عدد", unit_price: entry.unit_price, amount_net: net,
      vat_rate: entry.vat_rate, amount_total: round2(net * (1 + (entry.vat_rate || 0) / 100)),
      paid: entry.paid, entry_date: todayISO(),
      note: `${entry.note ? entry.note + " · " : ""}تجديد`,
      rental_start: start, rental_end: addDaysISO(start, duration - 1),
      rental_daily_rate: entry.rental_daily_rate, created_by_name: myName(),
    };
    if (S.mode === "demo") {
      const e = { ...row, id: uid(), returned_qty: 0, returned_at: null,
        renewed_entry_id: null, payment_id: null };
      S.data.entries.unshift(e); entry.renewed_entry_id = e.id; return;
    }
    const r = check(await db().from("entries")
      .insert({ ...row, created_by: S.user.id }).select("id").single());
    check(await db().from("entries").update(
      { renewed_entry_id: r.data.id, updated_at: new Date().toISOString() }).eq("id", entry.id));
  },
  async returnRental(entry, qty) {
    if (!entry.rental_start || !entry.rental_end) throw new Error("بيانات الإيجار ناقصة.");
    if (!(qty > 0) || qty > Number(entry.qty))
      throw new Error(`اكتب كمية من 1 لحد ${entry.qty}.`);
    if (qty === Number(entry.qty)) {
      if (S.mode === "demo") { entry.returned_qty = qty; entry.returned_at = todayISO(); return; }
      check(await db().from("entries").update({ returned_qty: qty, returned_at: todayISO(),
        updated_at: new Date().toISOString() }).eq("id", entry.id));
      return;
    }
    // استرجاع جزئي: الباقي يتجدد تلقائياً لفترة جديدة بنفس المدة
    const rest = Number(entry.qty) - qty;
    const duration = diffDays(entry.rental_start, entry.rental_end) + 1;
    const start = addDaysISO(entry.rental_end, 1);
    const net = round2(rest * (Number(entry.unit_price) || 0));
    const row = {
      workspace_id: S.workspace.id, project_id: entry.project_id, type: "out",
      category: "إيجار", party: entry.party, item: entry.item, qty: rest,
      unit: entry.unit || "عدد", unit_price: entry.unit_price, amount_net: net,
      vat_rate: entry.vat_rate, amount_total: round2(net * (1 + (entry.vat_rate || 0) / 100)),
      paid: entry.paid, entry_date: todayISO(),
      note: `${entry.note ? entry.note + " · " : ""}تجديد الباقي بعد استرجاع ${qty}`,
      rental_start: start, rental_end: addDaysISO(start, duration - 1),
      rental_daily_rate: entry.rental_daily_rate, created_by_name: myName(),
    };
    if (S.mode === "demo") {
      const e = { ...row, id: uid(), returned_qty: 0, returned_at: null,
        renewed_entry_id: null, payment_id: null };
      S.data.entries.unshift(e);
      entry.returned_qty = qty; entry.returned_at = todayISO(); entry.renewed_entry_id = e.id;
      return;
    }
    const r = check(await db().from("entries")
      .insert({ ...row, created_by: S.user.id }).select("id").single());
    check(await db().from("entries").update({ returned_qty: qty, returned_at: todayISO(),
      renewed_entry_id: r.data.id, updated_at: new Date().toISOString() }).eq("id", entry.id));
  },
  async addCategory(name) {
    if (S.mode === "demo") { S.data.categories.push({ id: uid(), name }); return; }
    check(await db().from("categories").insert(
      { workspace_id: S.workspace.id, name, created_by: S.user.id }));
  },
  async deleteCategory(id) {
    if (S.mode === "demo") {
      S.data.categories = S.data.categories.filter((c) => c.id !== id); return;
    }
    check(await db().from("categories").delete().eq("id", id));
  },
  async saveSettings(companyName, companySubtitle, zakat) {
    if (S.mode === "demo") {
      S.data.settings = { company_name: companyName, company_subtitle: companySubtitle, zakat };
      return;
    }
    check(await db().from("workspace_settings").upsert({
      workspace_id: S.workspace.id, company_name: companyName,
      company_subtitle: companySubtitle, zakat, updated_at: new Date().toISOString(),
    }));
  },
  /* فاتورة متعددة البنود: كل بند بيتحفظ حركة مستقلة (نفس جدول entries) */
  async saveInvoiceLines(header, lines) {
    let saved = 0;
    for (const l of lines) {
      const net = round2(l.amountNet);
      await actions.saveEntry(null, {
        projectId: header.projectId || null, type: header.type,
        category: header.type === "in" ? "دفعة" : (l.category || "أخرى"),
        party: l.party || header.party, item: l.item,
        qty: parseNumber(l.qty), unit: l.unit || "",
        unitPrice: parseNumber(l.unitPrice), amountNet: net,
        vatRate: header.vatRate,
        amountTotal: round2(net * (1 + header.vatRate / 100)),
        paid: header.paid, entryDate: header.entryDate,
        note: [header.note, lines.length > 1 ? `فاتورة متعددة البنود (${lines.length} بنود)` : ""]
          .filter(Boolean).join(" · "),
        rentalStart: "", rentalEnd: "", rentalDailyRate: 0,
      });
      saved += 1;
    }
    return saved;
  },
  /* أرشيف ملفات المشروع: جدول attachments + Bucket خاص بنفس الاسم */
  async uploadAttachment(projectId, file, kind, meta = {}) {
    const row = {
      id: uid(), project_id: projectId || null, entry_id: null,
      kind: kind || "invoice", file_name: file.name, storage_path: "",
      mime_type: file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream"), size_bytes: file.size || 0,
      vendor: meta.vendor || "", doc_date: meta.docDate || todayISO(), total: meta.total || 0,
      created_by_name: myName(), created_at: new Date().toISOString(),
    };
    if (S.mode === "demo") {
      row.localUrl = URL.createObjectURL(file);
      S.data.attachments = [row, ...(S.data.attachments || [])];
      return row;
    }
    const ext = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
    const mimeByExt = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg",
      png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif" };
    const contentType = file.type || mimeByExt[ext] || "application/octet-stream";
    // المسار لازم يبدأ بـ workspace_id عشان RLS؛ اسم ملف بسيط ASCII بس
    let path = `${S.workspace.id}/${Date.now()}-${uid().slice(0, 8)}${ext ? "." + ext : ""}`;
    let up = await S.sb.storage.from("attachments").upload(path, file,
      { contentType, upsert: false });
    if (up.error) { // إعادة محاولة واحدة بمسار أبسط
      path = `${S.workspace.id}/${Date.now()}${ext ? "." + ext : ""}`;
      up = await S.sb.storage.from("attachments").upload(path, file,
        { contentType, upsert: true });
    }
    if (up.error) throw up.error;
    row.storage_path = path;
    const { localUrl, created_at, ...dbRow } = row;
    try {
      check(await db().from("attachments").insert(
        { ...dbRow, workspace_id: S.workspace.id, created_by: S.user.id }));
    } catch (e) {
      await S.sb.storage.from("attachments").remove([path]).catch(() => {});
      throw e;
    }
    S.data.attachments = [row, ...(S.data.attachments || [])];
    return row;
  },
  async deleteAttachment(att) {
    if (S.mode === "demo") {
      S.data.attachments = (S.data.attachments || []).filter((a) => a.id !== att.id);
      return;
    }
    if (att.storage_path)
      await S.sb.storage.from("attachments").remove([att.storage_path]).catch(() => {});
    check(await db().from("attachments").delete().eq("id", att.id));
  },
  async attachmentUrl(att) {
    if (att.localUrl) return att.localUrl;
    if (S.mode !== "real" || !att.storage_path) return "";
    const { data, error } = await S.sb.storage.from("attachments")
      .createSignedUrl(att.storage_path, 3600);
    if (error || !data?.signedUrl) throw error || new Error("تعذّر فتح الملف");
    return data.signedUrl;
  },
  /* أسماء جهات/أصناف محفوظة: بتتزامن داخل workspace_settings (حقل zakat jsonb)
     تحت مفتاح __presets، من غير أي تغيير في قاعدة البيانات */
  async savePresets(presets) {
    const zakat = { ...(S.data.settings?.zakat || {}), __presets: presets };
    await actions.saveSettings(S.data.settings?.company_name || "المحاسب الذكي",
      S.data.settings?.company_subtitle || "", zakat);
    if (S.mode === "demo") S.data.settings.zakat = zakat;
  },
  async signOut() {
    if (S.mode === "real") await S.sb.auth.signOut();
    S.user = null; S.workspace = null; S.data = null; S.view = "home";
    render();
  },
};

/* ---------- العرض ---------- */
const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent || "");

function installCard() {
  if (isStandalone() || S.installDismissed) return "";
  return `<div class="card install">
    <b>حط التطبيق على شاشتك الرئيسية</b>
    <ol>
      <li>افتح الرابط ده في <b>Safari</b> على الآيفون.</li>
      <li>اضغط زر المشاركة <b>⎋</b> تحت.</li>
      <li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b> وبعدين «إضافة».</li>
    </ol>
    <p class="hint" style="margin:0">هيظهر بأيقونة واسمه ويفتح ملء الشاشة زي أي تطبيق. اعمل نفس الخطوات على موبايل زميلك.</p>
    <button class="btn small ghost" data-act="dismiss-install">تمام، فهمت</button>
  </div>`;
}
const demoBanner = () => S.mode === "demo" ? `<div class="card demo">
  <b>الوضع التجريبي</b> — الأرقام دي عينة للتجربة ومش بتتحفظ ولا بتتشارك.
  أول ما قاعدة البيانات تتوصل (config.js) هتسجل دخول وبياناتك الحقيقية هتتزامن مع زميلك.
</div>` : "";

const statCard = (label, value, cls = "") =>
  `<div class="card"><div class="lbl">${label}</div><div class="val ${cls}">${value}</div></div>`;
const line = (k, v, cls = "") =>
  `<div class="rowline"><span class="k">${k}</span><span class="v ${cls}">${v}</span></div>`;
const chips = (options, value, act) => `<div class="chips">${options.map(([v, l]) =>
  `<button class="chip ${value === v ? "on" : ""}" data-act="${act}" data-v="${esc(v)}">${esc(l)}</button>`).join("")}</div>`;

function entryItem(e) {
  const r = rentalInfo(e);
  const rentTxt = r ? `إيجار ${e.rental_start} ← ${e.rental_end} · ${r.status}` : "";
  return `<div class="row"><div><b class="${e.type === "in" ? "pos" : "neg"}" data-act="open-entry" data-id="${e.id}" style="cursor:pointer">${e.type === "in" ? "+" : "−"}${fmt(grossOf(e))}</b> · ${esc(e.category)}${e.item ? " – " + esc(e.item) : ""}${e.qty ? " (" + fmt(e.qty) + " " + esc(e.unit) + ")" : ""} ${!e.paid ? '<span class="wn">(آجل)</span>' : ""}
  <div class="k">${esc(projectName(e.project_id))} · ${esc(e.entry_date)} ${esc(e.party)} ${esc(e.note)}${rentTxt ? "<br>" + esc(rentTxt) : ""}${e.created_by_name ? " · بواسطة " + esc(e.created_by_name) : ""}</div></div>
  <span>${e.type === "in" ? `<button class="s" data-act="receipt" data-id="${e.id}" aria-label="مستخلص / إيصال">${IC.doc || "🧾"}</button> ` : ""}<button class="x" data-act="delete-entry-row" data-id="${e.id}" aria-label="حذف">${IC.trash || "🗑"}</button></span></div>`;
}
const catRows = (pid, list) => {
  const es = (list || S.data.entries).filter((e) => e.project_id === pid && e.type === "out");
  const cats = categoryTotals(S.data, pid, es);
  const mx = Math.max(1, ...cats.map((c) => c.total));
  if (!cats.length) return `<div class="empty">لا مصروفات</div>`;
  return cats.map((c) => {
    const ents = es.filter((e) => e.category === c.name)
      .sort((a,b)=>a.entry_date.localeCompare(b.entry_date));
    const byParty = groupTotals(ents, (e) => e.party || "غير محدد");
    return `<details class="cat"><summary><div class="row" style="border:0;padding:0"><span>${esc(c.name)} <span class="k">(${ents.length} حركة) ▾</span></span><b>${fmt(c.total)}</b></div><div class="bar"><i style="width:${c.total/mx*100}%"></i></div></summary>
    <div class="cd2">${byParty.map((g) => `<div class="gp2"><div class="row" style="padding:6px 0;border:0"><b>${esc(g.name)}</b><b>${fmt(g.total)}</b></div>
      ${ents.filter((e)=>(e.party||"غير محدد")===g.name).map((e)=>`<div class="k ln"><span>${esc(e.entry_date)} · ${esc([e.item, e.qty ? fmt(e.qty)+" "+(e.unit||"") : "", e.note].filter(Boolean).join(" · ") || "—")}${!e.paid ? " · آجل" : ""}</span><span>${fmt(netOf(e))}</span></div>`).join("")}</div>`).join("")}</div></details>`;
  }).join("");
};
const projCats = (list, only) => S.data.projects
  .filter((p) => !only || p.id === only)
  .map((p) => { const x = stats(S.data, p.id, list);
    return x.out ? `<div class="card"><div class="row" style="border:0;padding:0 0 6px"><b>${esc(p.name)}</b><span class="k">إجمالي المصروف ${fmt(x.out)}</span></div>${catRows(p.id, list)}</div>` : ""; })
  .join("") || `<div class="card empty">لا مصروفات</div>`;
const perUI = () => `<select class="ps" id="dash-period" aria-label="المدة">${[["all","كل المدة"],["day","يومي (اليوم)"],["week","أسبوعي (هذا الأسبوع)"],["month","شهري (هذا الشهر)"],["year","سنوي (هذه السنة)"],["custom","مدة محددة"]].map(([k,tx])=>`<option value="${k}" ${S.period===k?"selected":""}>${tx}</option>`).join("")}</select>`;
const perCustom = () => S.period === "custom" ? `<div class="pcu">
  <label>من<input type="date" id="period-from" value="${esc(S.periodCustom.from || todayISO())}"></label>
  <label>إلى<input type="date" id="period-to" value="${esc(S.periodCustom.to || todayISO())}"></label></div>` : "";
const hero = (s, title, ft, t1) => {
  const pct = s.inc > 0 ? Math.min(100, Math.round(s.out / s.inc * 100)) : 0;
  return `<div class="hero"><div class="htop"><div class="hk">${title}</div>${perUI()}</div>${perCustom()}
  <div class="hv ${s.profit < 0 ? "neg2" : ""}">${fmt(s.profit)}</div>
  <div class="meter"><i style="width:${pct}%"></i></div>
  <div class="hrow"><span>المصروفات ${fmt(s.out)}</span><span>الإيرادات ${fmt(s.inc)}</span></div>
  <div class="hfoot"><span>${ft[0]}</span><b>${ft[1]}</b></div></div>
  <div class="tiles"><div class="tile"><div class="k">${t1[0]}</div><div class="v">${t1[1]}</div></div>
  <div class="tile"><div class="k">السيولة الفعلية (بدون ضريبة)</div><div class="v ${s.cash>=0?"pos":"neg"}">${fmt(s.cash)}</div></div>
  <div class="tile"><div class="k"><i class="dot g"></i>مستحق ليّا</div><div class="v">${fmt(s.recv)}</div></div>
  <div class="tile"><div class="k"><i class="dot r"></i>مستحق عليّا</div><div class="v">${fmt(s.pay)}</div></div></div>`;
};
const rentRow = (e) => { const r = rentalInfo(e);
  return `<div class="card"><div class="row" style="border:0"><div><b>${esc(e.item || "إيجار")}</b>
  <div class="k">${esc(projectName(e.project_id))} · ${esc(e.party)} · ${r ? esc(r.status) : ""}${r && r.lateTotal > 0 ? ` · غرامة تأخير ${fmt(r.lateTotal)}` : ""}</div></div>
  <span><button class="s" data-act="renew-rental" data-id="${e.id}">تجديد</button>
  <button class="s" data-act="return-rental" data-id="${e.id}">استرجاع</button></span></div></div>`; };

const svgIcon = (paths) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const IC = {
  home: svgIcon('<path d="M4 11.5 12 4l8 7.5"/><path d="M6 10v10h12V10"/><path d="M10 20v-6h4v6"/>'),
  proj: svgIcon('<path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6"/><path d="M8 9h.01M12 9h.01M16 9h.01"/>'),
  ent: svgIcon('<path d="M7 4v13M7 17l-3-3M7 17l3-3M17 20V7M17 7l-3 3M17 7l3 3"/>'),
  rep: svgIcon('<path d="M5 20V10M12 20V4M19 20v-7"/>'),
  ai: svgIcon('<path d="M12 3l1.7 4.6L18 9.3l-4.3 1.7L12 15.6l-1.7-4.6L6 9.3l4.3-1.7z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  cam: svgIcon('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  doc: svgIcon('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>'),
  trash: svgIcon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'),
  dl: svgIcon('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  img: svgIcon('<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 5-5 3 3 3-3 3 3"/>'),
  mic: svgIcon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  print: svgIcon('<path d="M7 8V4h10v4M7 16H4V8h16v8h-3M7 13h10v7H7z"/>'),
  gear: svgIcon('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.5 4.5l2 2M17.5 17.5l2 2M19.5 4.5l-2 2M6.5 17.5l-2 2"/>'),
};
const initials = (name) => String(name || "المحاسب الذكي").trim().split(/\s+/).slice(0,2).map((w)=>w[0]).join(" ") || "م ذ";
const projColor = (p, i) => ["#059669","#2563eb","#d97706","#7c3aed","#dc2626","#0891b2"][Math.abs(String(p.id||i).split("").reduce((a,c)=>a+c.charCodeAt(0),0)) % 6];

function viewHome() {
  const range = periodRange(S.period, todayISO());
  const list = S.data.entries.filter((e) => inPeriod(e, range));
  const per = !!range;
  const s = stats(S.data, null, list), sa = stats(S.data);
  const mg = s.inc > 0 ? Math.round(s.profit / s.inc * 100) : 0;
  const rlabel = range ? `${range.from} ← ${range.to}` : "";
  let h = `<h1>لوحة التحكم</h1><div class="qa">
    <button data-act="new-project">${IC.proj}<span>مشروع جديد</span></button>
    <button data-act="nav" data-v="entries">${IC.ent}<span>تسجيل حركة</span></button>
    <button data-act="nav" data-v="assistant">${IC.cam}<span>صوّر فاتورة</span></button>
    <button data-act="nav" data-v="reports">${IC.rep}<span>التقارير</span></button></div>`;
  const due = dueRentals(S.data);
  if (due.length) h += `<h2 style="color:var(--wn);margin-top:4px">إيجار ينتهي ويحتاج قرارك (${due.length})</h2>` + due.map(rentRow).join("");
  buildAlerts(S.data).forEach((a) => { h += `<div class="alert">${esc(a)}</div>`; });
  h += hero({ ...s, recv: sa.recv, pay: sa.pay }, "صافي الربح · ر.س · بدون ضريبة",
    per ? ["الفترة", rlabel] : ["الربح المتوقع عند اكتمال العقود", fmt(s.expected)],
    per ? ["هامش الربح", mg + "%"] : ["إجمالي العقود", fmt(s.con)]);
  if (!S.data.projects.length)
    return h + `<div class="card empty" style="margin-top:10px">ابدأ بإضافة مشروع، أو قول للمحاسب في تبويب «المحاسب» وهو يسجّل.</div>`;
  if (S.dashProject !== "all" && !S.data.projects.some((p) => p.id === S.dashProject)) S.dashProject = "all";
  h += `<h2>${per ? "أرباح المشاريع في الفترة" : "أرباح المشاريع"}</h2>
  <div class="card"><div class="k">اختار المشروع</div>
  <select id="dash-project"><option value="all">كل المشاريع</option>
  ${S.data.projects.map((p) => `<option value="${p.id}" ${S.dashProject===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></div>`;
  const prow = (p) => { const x = stats(S.data, p.id, list);
    const m = x.inc > 0 ? Math.round(x.profit / x.inc * 100) : null;
    return `<div class="card"><div class="row" style="border:0;padding:0 0 4px"><b>${esc(p.name)}</b><a class="lk" data-act="open-project" data-id="${p.id}">التفاصيل ←</a></div>
    <div class="row"><span>الإيرادات</span><b>${fmt(x.inc)}</b></div>
    <div class="row"><span>المصروفات</span><b class="wn">${fmt(x.out)}</b></div>
    <div class="row"><span>${per ? "الربح في الفترة" : "الربح الحالي"}</span><b class="${x.profit>=0?"pos":"neg"}">${fmt(x.profit)}</b></div>
    <div class="row"><span>هامش الربح</span><b>${m===null?"—":m+"%"}</b></div>
    ${per ? "" : `<div class="row"><span>قيمة العقد</span><b>${fmt(x.con)}</b></div>
    <div class="row"><span>الربح المتوقع</span><b class="${x.expected>=0?"pos":"neg"}">${fmt(x.expected)}</b></div>`}</div>`; };
  const sel = S.data.projects.filter((p) => S.dashProject === "all"
    ? (!per || stats(S.data,p.id,list).inc || stats(S.data,p.id,list).out)
    : p.id === S.dashProject);
  h += sel.length ? sel.map(prow).join("") : `<div class="card empty">مفيش حركات في الفترة دي</div>`;
  h += `<h2>مصروفات البنود لكل مشروع</h2>${projCats(list, S.dashProject === "all" ? null : S.dashProject)}
  `;
  h += `<button class="s" data-act="csv-all">${IC.dl} تصدير كل الحركات (CSV)</button>`;
  return h;
}

/* ---------- أرشيف فواتير وملفات المشروع ---------- */
const ATT_KINDS = { invoice: "فاتورة", contract: "عقد", other: "ملف" };
const fmtBytes = (n) => {
  const b = Number(n) || 0;
  if (!b) return "";
  return b > 1048576 ? `${fmt(b / 1048576)} م.ب` : `${Math.max(1, Math.round(b / 1024))} ك.ب`;
};
function attachmentRow(a) {
  return `<div class="row"><div><b>${esc(a.vendor || a.file_name || "فاتورة")}</b>
  <div class="k">${esc(a.doc_date || (a.created_at || "").slice(0,10))} · ${fmt(a.total || 0)} ر.س${a.file_name ? " · " + esc(a.file_name) : ""}</div></div>
  <span><button class="s" data-act="open-attachment" data-id="${a.id}">${IC.dl} PDF</button>
  <button class="x" data-act="del-attachment" data-id="${a.id}" aria-label="حذف">${IC.trash}</button></span></div>`;
}
function archiveSection(projectId) {
  const selPid = projectId || (S.invProject !== "all" ? S.invProject : null);
  const list = (S.data.attachments || [])
    .filter((a) => !selPid || a.project_id === selPid)
    .sort((a, b) => String(b.created_at || b.doc_date || "")
      .localeCompare(String(a.created_at || a.doc_date || "")));
  const pid = projectId || "";
  const groups = {};
  list.forEach((a) => { const k = a.project_id || ""; (groups[k] = groups[k] || []).push(a); });
  return `<div class="card">
    ${projectId ? "" : `<div class="k">المشروع</div><select id="inv-project">
      <option value="all">كل المشاريع</option>
      ${S.data.projects.map((p)=>`<option value="${p.id}" ${S.invProject===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select>`}
    ${list.length ? Object.entries(groups).map(([k, arr]) =>
      `${projectId ? "" : `<div class="k" style="margin:10px 0 2px"><b>${esc(projectName(k))}</b> (${arr.length})</div>`}`
      + arr.map(attachmentRow).join("")).join("")
      : `<div class="empty">مفيش فواتير متحفظة. لما تسجّل فاتورة بالتصوير أو الرفع بتتحفظ هنا كملف PDF تحت المشروع اللي اخترته.</div>`}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <select id="att-kind-${pid || "all"}" style="width:auto;margin:0">
        <option value="invoice">فاتورة</option><option value="contract">عقد</option>
        <option value="other">ملف آخر</option></select>
      <input type="file" id="att-file-${pid || "all"}" data-project="${pid}"
        accept="image/*,application/pdf" hidden>
      <button class="s" data-act="pick-attachment" data-p="${pid}">${IC.dl} رفع فاتورة / عقد (صورة أو PDF)</button>
    </div></div>`;
}
/* قسم قابل للطي في تفاصيل المشروع والتقارير */
const fold = (title, body, open = false) =>
  `<details class="fold" ${open ? "open" : ""}><summary>${title}</summary>${body}</details>`;

const rich = (tx) => esc(tx).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
function viewProjects() {
  const f = S.projectFilter, n = S.data.projects.length;
  const nd = S.data.projects.filter((p) => p.status === "finished").length;
  const list = S.data.projects.filter((p) => {
    if (f.status === "active" && p.status === "finished") return false;
    if (f.status === "finished" && p.status !== "finished") return false;
    if (f.q && !`${p.name} ${p.client||""} ${p.city||""} ${p.scope||""}`.toLowerCase().includes(f.q.toLowerCase())) return false;
    return true;
  });
  const sr = (v) => `${fmt(v)} <small>ر.س</small>`;
  const pcard = (p, i) => {
    const x = stats(S.data, p.id), pays = projectPayments(S.data, p.id);
    const np = nextPayment(S.data, p.id), anyDone = pays.some((y) => y.collected_entry_id);
    const terms = (p.terms || "").split("\n").map((s) => s.trim()).filter(Boolean);
    const collected = sumBy(S.data.entries.filter((e)=>e.project_id===p.id && e.type==="in" && e.paid), netOf);
    return `<div class="pc" style="--c:${projColor(p, S.data.projects.indexOf(p))}">
    <div class="tags">${p.scope ? `<span class="tag">${esc(p.scope)}</span>` : ""}${p.status==="finished" ? '<span class="tag dn">منتهي</span>' : ""}</div>
    ${p.contract_date ? `<div class="cd">عقد : ${esc(p.contract_date)}</div>` : ""}
    <h3 data-act="open-project" data-id="${p.id}">${esc(p.name)}</h3>
    <div class="cl">${p.client ? `الطرف الأول (المقاول الرئيسي): <b>${esc(p.client)}</b>` : ""}${p.city ? ` ▪ ${esc(p.city)}` : ""}</div>
    <div class="stats3">
      <div class="st"><div class="k">قيمة العقد المدرجة</div><div class="v">${sr(p.contract_value)}</div></div>
      <div class="st"><div class="k">المحصل من الدفعات (بدون ضريبة)</div><div class="v pos">${sr(collected)}</div></div>
      <div class="st"><div class="k">المصروفات المسجلة (بدون ضريبة)</div><div class="v wn">${sr(x.out)}</div></div>
    </div>
    ${terms.length ? `<div class="terms"><h4>أبرز شروط الدفعات والالتزامات:</h4>${terms.map((s)=>`<div>▪ ${rich(s)}</div>`).join("")}</div>` : ""}
    <div class="pfoot"><span class="k">${np ? `${anyDone || payGot(S.data,np) > 0 ? "الدفعة القادمة" : "أول دفعة مستحقة"}: <b>${fmt(payLeft(S.data,p,np))} ر.س</b>${payGot(S.data,np) > 0 ? " (متبقي من " + fmt(paymentAmount(p,np)) + ")" : " (" + fmt(paymentPct(p,np)) + "%)"}` : (pays.length ? "كل الدفعات اتحصلت" : "لا توجد دفعات مجدولة")}</span>
    <a class="lk" data-act="open-project" data-id="${p.id}">${pays.length ? `عرض الـ ${pays.length} دفعة والبنود` : "عرض التفاصيل"} ←</a></div></div>`;
  };
  let h = `<div class="top"><h1>المشاريع</h1><button class="b" data-act="new-project">+ مشروع جديد</button></div>`;
  if (n) h += `<input id="project-q" type="search" placeholder="ابحث عن مشروع بالاسم أو العميل أو المدينة" value="${esc(f.q)}">
  <select id="project-status-sel">${[["all",`كل المشاريع (${n})`],["active",`الشغّالة (${n-nd})`],["finished",`المنتهية (${nd})`]].map(([k,tx])=>`<option value="${k}" ${f.status===k?"selected":""}>${tx}</option>`).join("")}</select>`;
  h += `<div id="plist">${list.length ? list.map(pcard).join("")
    : `<div class="empty">${n ? "مفيش مشروع بالاسم ده" : "لسه مفيش مشاريع. اضغط «مشروع جديد» أو صوّر العقد وأنا أعبّي البيانات."}</div>`}</div>`;
  if (n) h += `<details class="card"><summary>ميزانية بند داخل مشروع</summary>
    <select id="bp">${S.data.projects.map((p)=>`<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>
    <select id="bc">${categories().map((c)=>`<option>${esc(c)}</option>`).join("")}</select>
    <input id="bv" type="number" inputmode="decimal" placeholder="ميزانية البند">
    <button class="b" data-act="set-cat-budget">حفظ</button></details>`;
  return h;
}

function viewProject() {
  const p = S.data.projects.find((x) => x.id === S.projectId);
  if (!p) { S.view = "projects"; return viewProjects(); }
  const x = stats(S.data, p.id), pays = projectPayments(S.data, p.id);
  const boq = S.data.boqItems.filter((b) => b.project_id === p.id).sort((a,b)=>a.sort_order-b.sort_order);
  const bt = sumBy(boq, (b) => (Number(b.qty)||0) * (Number(b.unit_price)||0));
  const outs = S.data.entries.filter((e) => e.project_id === p.id && e.type === "out");
  const collected = sumBy(S.data.entries.filter((e)=>e.project_id===p.id && e.type==="in" && e.paid), netOf);
  const due = dueRentals(S.data).filter((e) => e.project_id === p.id);
  const atts = (S.data.attachments || []).filter((a) => a.project_id === p.id);
  const tb = (title, rows) => `<h2>${title}</h2><div class="card">${rows.length
    ? rows.map((c) => `<div class="row"><span>${esc(c.name)}</span><b>${fmt(c.total)}</b></div>`).join("")
    : '<div class="empty">—</div>'}</div>`;
  const itemMap = new Map();
  for (const e of outs) { const name = e.item || e.category || "—";
    const row = itemMap.get(name) || { name, total: 0, qtyByUnit: {} };
    row.total += netOf(e);
    if (Number(e.qty) > 0) { const u = e.unit || "وحدة";
      const q = row.qtyByUnit[u] = row.qtyByUnit[u] || { q: 0, a: 0 };
      q.q += Number(e.qty); q.a += netOf(e); }
    itemMap.set(name, row); }
  const byItem = [...itemMap.values()].sort((a,b)=>b.total-a.total);
  return `<div class="doc">
  <div class="noprint" style="display:flex;gap:8px;align-items:center;margin-bottom:10px">
    <button class="s" data-act="nav" data-v="projects">✕ إغلاق</button>
    <span class="k">للحفظ كـ PDF أو الطباعة: من أعلى الصفحة Export ← PDF</span></div>
  <h2>${esc(p.name)}</h2>
  <div class="k">${esc([p.scope, p.client, p.city].filter(Boolean).join(" ▪ "))}</div>
  <div class="card" style="margin-top:10px">
    <div class="row"><span>قيمة العقد</span><b>${fmt(x.con)}</b></div>
    <div class="row"><span>المحصل من الدفعات</span><b class="pos">${fmt(collected)}</b></div>
    <div class="row"><span>إجمالي التكلفة</span><b class="wn">${fmt(x.out)}</b></div>
    <div class="row"><span>الربح الحالي (إيرادات − تكلفة)</span><b class="${x.profit>=0?"pos":"neg"}">${fmt(x.profit)}</b></div>
  </div>
  <div class="noprint" style="display:flex;gap:8px;flex-wrap:wrap">
    <button class="s" data-act="edit-project" data-id="${p.id}">تعديل</button>
    <button class="s" data-act="toggle-project" data-id="${p.id}">${p.status==="finished"?"إعادة فتح":"إنهاء المشروع"}</button>
    <button class="s" data-act="delete-project" data-id="${p.id}">حذف المشروع</button>
    <button class="s" data-act="new-entry" data-v="out" data-p="${p.id}">+ مصروف</button>
    <button class="s" data-act="new-entry" data-v="in" data-p="${p.id}">+ مستخلص</button>
    <button class="s" data-act="new-invoice" data-p="${p.id}">فاتورة متعددة البنود</button>
  </div>
  ${due.length ? `<h2>إيجار يحتاج قرارك</h2>` + due.map(rentRow).join("") : ""}
  ${atts.length ? `<h2>ملفات الفواتير (PDF)</h2>${archiveSection(p.id)}` : ""}
  <h2>الدفعات (${pays.length})${p.payment_vat ? " · تُضاف ضريبة " + fmt(p.payment_vat) + "%" : ""}</h2>
  <div class="card">${pays.length
    ? `<div class="k noprint" style="margin-bottom:6px">لو العميل دفع جزء من الدفعة، اكتب المبلغ اللي استلمته (بدون ضريبة) واضغط «تحصيل». لو سبته فاضي بيتحصّل المتبقي كله.</div>`
      + pays.map((y, i) => { const full = paymentAmount(p,y), got = payGot(S.data,y), left = payLeft(S.data,p,y);
        return `<div class="row" style="align-items:flex-start"><div><b>${i+1}. ${esc(y.description)}</b>
        <div class="k">${fmt(paymentPct(p,y))}% · ${fmt(full)} ر.س</div>
        ${got > 0 && !y.collected_entry_id ? `<div class="k wn">محصّل ${fmt(got)} · المتبقي ${fmt(left)}</div>` : ""}
        <div class="k neg" id="pm-${y.id}"></div></div>
        ${y.collected_entry_id
          ? `<span><span class="pill gp">تم التحصيل</span> <button class="x noprint" data-act="undo-collect" data-id="${y.id}">تراجع</button></span>`
          : `<span class="noprint" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
             <input id="pa-${y.id}" type="number" inputmode="decimal" placeholder="${fmt(left)}" style="width:96px;margin:0;padding:8px 10px">
             <button class="s" data-act="collect" data-id="${y.id}">تحصيل</button>
             ${got > 0 ? `<button class="x" data-act="undo-collect" data-id="${y.id}">تراجع</button>` : ""}</span>`}</div>`; }).join("")
    : '<div class="empty">مفيش دفعات. أضفها من «تعديل».</div>'}</div>
  <h2>بنود الأعمال (${boq.length})</h2>
  ${boq.length ? `<div class="card scroll"><table><tr><th>البند</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr>
    ${boq.map((b)=>`<tr><td>${esc(b.name)}</td><td>${esc(b.unit)}</td><td>${fmt(b.qty)}</td><td>${fmt(b.unit_price)}</td><td>${fmt((Number(b.qty)||0)*(Number(b.unit_price)||0))}</td></tr>`).join("")}
    <tr><td colspan="4"><b>إجمالي البنود</b></td><td><b>${fmt(bt)}</b></td></tr></table></div>`
    : '<div class="card empty">مفيش بنود. أضفها من «تعديل».</div>'}
  <div class="k" style="margin:14px 0 0">التكلفة الفعلية للمشروع</div>
  ${tb("حسب الجهة (حداد، نجار، مورد...)", groupTotals(outs, (e)=>e.party || "غير محدد"))}
  <h2>التكلفة حسب الصنف (الكمية ومتوسط سعر الوحدة)</h2>
  <div class="card">${byItem.length ? byItem.map((c)=>`<div class="row"><span>${esc(c.name)}${Object.entries(c.qtyByUnit).map(([u,q])=>`<div class="k">${fmt(q.q)} ${esc(u)} · متوسط ${fmt(q.a/q.q)} للوحدة</div>`).join("")}</span><b>${fmt(c.total)}</b></div>`).join("") : '<div class="empty">—</div>'}</div>
  <h2>حسب البند (اضغط على البند للتفاصيل)</h2><div class="card">${catRows(p.id)}</div>
  ${atts.length ? "" : `<h2>ملفات الفواتير (PDF)</h2>${archiveSection(p.id)}`}
  <button class="s noprint" data-act="csv-project" data-id="${p.id}">${IC.dl} كل الحركات CSV</button>
  </div>`;
}

const hiddenNames = () => customPresets().hidden || [];
const optsFor = (kind, cat, type) => {
  const field = kind === "party" ? "party" : "item";
  const base = kind === "party"
    ? [...savedPresetNames("party", cat), ...(PARTY_PRESETS[cat] || []),
       ...S.data.projects.map((p)=>p.client).filter(Boolean)]
    : [...savedPresetNames("item", cat),
       ...(type === "in" ? COLLECTION_ITEMS : ITEM_PRESETS[cat] || [])];
  const key = (type === "in" ? "مستخلص" : cat) + "|" + (kind === "party" ? "p" : "i") + "|";
  return [...new Set([...base, ...historyValues(field, type === "in" ? null : cat)])]
    .filter((n) => n && !hiddenNames().includes(key + n));
};
const pkListHtml = (id, kind, cat, type) => optsFor(kind, cat, type).map((n) =>
    `<div class="pkr"><span class="pkn" data-act="pk-pick" data-v="${id}" data-name="${esc(n)}">${esc(n)}</span>
     <button type="button" class="pkx ${S.pkConfirm===id+"|"+n?"cf":""}" data-act="pk-del" data-v="${id}" data-kind="${kind}" data-name="${esc(n)}" aria-label="حذف">✕</button></div>`).join("")
    + `<div class="pkr pka" data-act="pk-new" data-v="${id}">+ أضف جديد (اكتب)</div>`;
const pkHtml = (id, kind, ph) => `<div class="pk"><button type="button" class="pkb" id="${id}B" data-act="pk-toggle" data-v="${id}">
    <span id="${id}T">— اختار —</span><span>▾</span></button>
  <div class="pkl" id="${id}L" style="display:none">${pkListHtml(id, kind, categories()[0] || "مواد", "out")}</div></div>
  <input id="${id}" placeholder="${ph}" style="display:none">`;
const pkRefresh = () => {
  const type = $("#mf-type")?.value || "out", cat = $("#mf-cat")?.value || categories()[0];
  for (const [id, kind] of [["mf-party","party"],["mf-item","item"]]) {
    const l = $("#"+id+"L"), inp = $("#"+id), t = $("#"+id+"T");
    if (l) { l.innerHTML = pkListHtml(id, kind, cat, type); l.style.display = "none"; }
    if (inp) { inp.value = ""; inp.style.display = "none"; }
    if (t) t.textContent = "— اختار —";
  }
};
function viewEntries() {
  let h = `<h1>الحركات</h1>`;
  if (!S.data.projects.length) return h + `<div class="card empty">أضف مشروع الأول</div>`;
  const cats = categories();
  h += aiUploadButton("entry") + `<div class="card"><div class="k">سجّل يدوي</div>
  <select id="mf-project">${S.data.projects.map((p)=>`<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>
  <select id="mf-type"><option value="out">مصروف</option><option value="in">مستخلص</option></select>
  <select id="mf-cat">${cats.map((c)=>`<option>${esc(c)}</option>`).join("")}<option value="__newcat">+ بند جديد (اكتب)</option></select>
  <div id="mf-newcat-box" style="display:none"><input id="mf-newcat" placeholder="اسم البند الجديد (مثال: مصاريف سكن)">
  <button class="s" data-act="manual-add-cat" style="margin-bottom:8px">إضافة البند</button></div>
  <div class="k">الجهة</div>${pkHtml("mf-party", "party", "اكتب اسم الجهة")}
  <div class="k">الصنف</div>${pkHtml("mf-item", "item", "اكتب الصنف / التفصيل")}
  <input id="mf-qty" type="number" inputmode="decimal" placeholder="الكمية (اختياري)">
  <input id="mf-unit" list="dlu" placeholder="الوحدة (شيكارة، متر، كيلو...)">
  <datalist id="dlu">${["شيكارة","متر","متر مكعب","طن","كيلو","قطعة","لوح","حزمة","لفة","كيس","علبة"].map((u)=>`<option value="${u}">`).join("")}</datalist>
  <div class="k">سعر الوحدة (بدون ضريبة)</div>
  <input id="mf-unitprice" type="number" inputmode="decimal" placeholder="سعر الوحدة بدون ضريبة">
  <div id="mf-rentbox" style="display:none"><div class="k" style="margin-bottom:6px"><b>بيانات الإيجار</b></div>
    <div class="k">بداية الإيجار</div><input id="mf-rstart" type="date" value="${todayISO()}">
    <div class="k">نهاية الإيجار</div><input id="mf-rend" type="date">
    <input id="mf-rdaily" type="number" inputmode="decimal" placeholder="سعر اليوم للوحدة بعد انتهاء المدة (اختياري)">
    <div id="mf-rtot" class="k" style="margin-bottom:8px"></div></div>
  <div class="k">المبلغ بدون ضريبة (= الكمية × سعر الوحدة)</div>
  <input id="mf-net" type="number" inputmode="decimal" placeholder="المبلغ بدون ضريبة">
  <select id="mf-vat"><option value="0">بدون ضريبة قيمة مضافة</option><option value="15">ضريبة القيمة المضافة 15%</option></select>
  <div class="k">المبلغ شامل الضريبة</div>
  <input id="mf-total" type="number" inputmode="decimal" placeholder="المبلغ شامل الضريبة">
  <input id="mf-date" type="date" value="${todayISO()}">
  <select id="mf-paid"><option value="1">اتدفع / اتقبض</option><option value="0">آجل (لسه)</option></select>
  <input id="mf-note" placeholder="ملاحظة (اختياري)">
  <div id="mf-msg" class="neg" style="margin-bottom:8px"></div>
  <button class="b" data-act="manual-save">حفظ</button>
  <button class="s" data-act="new-invoice">فاتورة متعددة البنود</button></div>`;
  h += `<h2>ملفات الفواتير (PDF)</h2>${archiveSection(null)}<h2>سجل الحركات</h2>
  <select id="entry-project"><option value="all">كل المشاريع</option>
  ${S.data.projects.map((p)=>`<option value="${p.id}" ${S.entryFilter.projectId===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select>`;
  const es = S.data.entries
    .filter((e) => S.entryFilter.projectId === "all" || e.project_id === S.entryFilter.projectId)
    .sort((a,b)=>b.entry_date.localeCompare(a.entry_date));
  return h + (es.length ? `<div class="card">` + es.map(entryItem).join("") + `</div>`
    : `<div class="empty">لا حركات</div>`);
}

function entriesCsv(entries) {
  const cell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const header = ["التاريخ", "المشروع", "النوع", "البند", "الجهة", "الصنف", "الكمية", "الوحدة",
    "سعر الوحدة (بدون ضريبة)", "المبلغ بدون ضريبة", "الضريبة", "ضريبة%",
    "الإجمالي شامل الضريبة", "الحالة", "بداية الإيجار", "نهاية الإيجار", "كمية مرتجعة", "سجّلها", "ملاحظة"];
  const rows = entries.map((e) => [e.entry_date, projectName(e.project_id),
    e.type === "in" ? "مستخلص" : "مصروف", e.category, e.party, e.item, e.qty || "", e.unit,
    e.unit_price || "", netOf(e).toFixed(2), vatOf(e).toFixed(2), e.vat_rate || 0,
    grossOf(e).toFixed(2), e.paid ? "مسدد" : "آجل", e.rental_start || "", e.rental_end || "",
    e.returned_qty || "", e.created_by_name || "", e.note]);
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\n");
}
async function shareOrDownloadFile(blob, name, title) {
  const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: title || name }); return "shared"; }
    catch (e) { if (e?.name === "AbortError") return "cancelled"; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.target = "_blank"; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return "downloaded";
}
async function downloadCsv(name, entries) {
  const blob = new Blob([entriesCsv(entries)], { type: "text/csv;charset=utf-8" });
  const r = await shareOrDownloadFile(blob, name, name);
  if (r !== "cancelled") toast(r === "shared" ? "اختر حفظ الملف أو إرساله" : "اتنزل ملف CSV، افتحه في Excel");
}
async function printCurrent(selector, name) {
  const src = document.querySelector(selector) || document.querySelector("main.wrap");
  if (!src) { window.print(); return; }
  const clone = src.cloneNode(true);
  clone.querySelectorAll("nav,#nav,#hdr,.noprint,.no-print,button,input,select,textarea,script").forEach((el) => el.remove());
  let css = "";
  try { css = await (await fetch("styles.css?v=70")).text(); } catch {}
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}</title>`
    + `<style>${css}\nbody{background:#fff!important;padding:16px}.wrap{padding-bottom:16px}`
    + `.receipt-back{position:static;background:none;padding:0}.receipt{box-shadow:none;max-width:100%}`
    + `@media print{body{padding:0}}</style></head><body>${clone.outerHTML}`
    + `<script>addEventListener("load",()=>setTimeout(()=>print(),300))<\/script></body></html>`;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank", "noopener");
  if (!win) {
    const r = await shareOrDownloadFile(blob, name + ".html", name);
    if (r !== "cancelled") toast("اختر طباعة أو حفظ كـ PDF من قائمة المشاركة");
  }
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}

/* حركات الضريبة حسب فلاتر التقارير (سنة/ربع/شهر أو فترة مخصصة + نوع/حالة/نسبة) */
function vatEntries() {
  const r = S.report;
  return S.data.entries.filter((e) => {
    if (r.projectId !== "all" && e.project_id !== r.projectId) return false;
    if (r.vatType !== "all" && e.type !== r.vatType) return false;
    if (r.vatPaid === "paid" && !e.paid) return false;
    if (r.vatPaid === "deferred" && e.paid) return false;
    if (r.vatRateF === "taxed" && !(e.vat_rate > 0)) return false;
    if (r.vatRateF === "zero" && e.vat_rate > 0) return false;
    if (r.vatFrom || r.vatTo) {
      if (r.vatFrom && e.entry_date < r.vatFrom) return false;
      if (r.vatTo && e.entry_date > r.vatTo) return false;
      return true;
    }
    if (Number(e.entry_date.slice(0, 4)) !== r.vatYear) return false;
    const m = Number(e.entry_date.slice(5, 7));
    if (r.vatMonth !== "all" && m !== Number(r.vatMonth)) return false;
    if (r.vatQuarter !== "all"
      && Math.floor((m - 1) / 3) + 1 !== Number(r.vatQuarter)) return false;
    return true;
  }).sort((a, b) => a.entry_date.localeCompare(b.entry_date));
}
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

function viewReports() {
  const r = S.report;
  const range = periodRange(S.period, todayISO());
  const list = S.data.entries.filter((e) => inPeriod(e, range)
    && (r.projectId === "all" || e.project_id === r.projectId));
  const cats = categoryTotals(S.data, r.projectId === "all" ? null : r.projectId, list);
  const parties = [...new Set(S.data.entries.filter((e)=>(r.stmtProjectId||"all")==="all"||e.project_id===r.stmtProjectId).map((e) => e.party).filter(Boolean))].sort();
  const stmtAll = r.party === "__all";
  const stmtItems = [...new Set(S.data.entries.filter((e)=>(stmtAll||e.party===r.party)&&((r.stmtProjectId||"all")==="all"||e.project_id===r.stmtProjectId)).map((e)=>e.item).filter(Boolean))].sort();
  const stmt = S.data.entries.filter((e) => (stmtAll || e.party === r.party)
    && ((r.stmtProjectId||"all") === "all" || e.project_id === r.stmtProjectId)
    && ((r.stmtItem||"__all") === "__all" || e.item === r.stmtItem))
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date));
  const stmtIn = stmt.filter((e) => e.type === "in"), stmtOut = stmt.filter((e) => e.type === "out");
  let running = 0;
  const stmtRows = stmt.map((e) => {
    running = round2(running + (e.type === "in" ? netOf(e) : -netOf(e)));
    return `<tr><td>${e.entry_date}</td>${stmtAll ? `<td>${esc(e.party || "—")}</td>` : ""}
      <td>${esc(projectName(e.project_id))}</td>
      <td>${e.type === "in" ? "مستخلص" : "مصروف"}</td><td>${esc(e.category)}</td>
      <td>${esc(e.item || "—")}</td>
      <td>${e.qty ? `${fmt(e.qty)} ${esc(e.unit)}` : "—"}</td>
      <td>${e.unit_price ? fmt(e.unit_price) : "—"}</td>
      <td>${fmt(netOf(e))}</td><td>${fmt(vatOf(e))}</td><td>${fmt(grossOf(e))}</td>
      <td>${e.paid ? "مسدد" : "آجل"}</td><td>${fmt(running)}</td></tr>`;
  }).join("");
  const years = [...new Set(S.data.entries.map((e) => Number(e.entry_date.slice(0, 4))))]
    .sort((a, b) => b - a);
  if (!years.includes(r.vatYear)) years.unshift(r.vatYear);
  if (!years.includes(r.zakatYear)) years.unshift(r.zakatYear);
  const vatList = vatEntries();
  const v = vatReturn(vatList);
  const zakatPid = r.zakatProjectId || "all";
  const zakatKey = `${zakatPid}|${r.zakatYear}`;
  const zIn = Object.assign(emptyZakat(), (S.data.settings?.zakat || {})[zakatKey] || {});
  const z = zakatEstimate(S.data, zakatPid === "all" ? null : zakatPid, r.zakatYear, zIn);
  const zByProject = zakatPid === "all" && S.data.projects.length > 1
    ? S.data.projects.map((p) => {
        const pin = Object.assign(emptyZakat(),
          (S.data.settings?.zakat || {})[`${p.id}|${r.zakatYear}`] || {});
        return { p, z: zakatEstimate(S.data, p.id, r.zakatYear, pin) };
      }) : [];
  const projOptions = `<option value="all" ${r.projectId === "all" ? "selected" : ""}>كل المشاريع</option>` +
    S.data.projects.map((p) => `<option value="${p.id}" ${r.projectId === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("");
  const zakatProjOptions = `<option value="all" ${zakatPid === "all" ? "selected" : ""}>كل المشاريع (الشركة كلها)</option>` +
    S.data.projects.map((p) => `<option value="${p.id}" ${zakatPid === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("");
  const attCount = (S.data.attachments || [])
    .filter((a) => r.projectId === "all" || a.project_id === r.projectId).length;
  const st0 = S.data.settings || {};
  const xs = stats(S.data, r.projectId === "all" ? null : r.projectId, list);
  return `<h1>التقارير والمشاركة</h1>
  <div class="card"><div class="k">اسم الشركة (يظهر في المستخلصات والتقارير)</div>
  <input id="set-company" placeholder="اسم الشركة" value="${esc(st0.company_name || "")}">
  <input id="set-subtitle" placeholder="الاسم بالإنجليزي (اختياري) يظهر تحت الاسم" value="${esc(st0.company_subtitle || "")}">
  <button class="s" data-act="save-company">حفظ</button></div>
  <h2>التقارير</h2><div class="card"><div class="k">المشروع</div>
  <select id="rep-project">${projOptions}</select>
  <div class="k">نوع التقرير</div>
  <select id="rep-type">${[["day","يومي"],["week","أسبوعي"],["month","شهري"],["year","سنوي"]].map(([k,tx])=>`<option value="${k}" ${S.period===k?"selected":""}>${tx}</option>`).join("")}</select>
  <div class="k" style="margin-top:2px">الفترة: <b>${range ? range.from + " ← " + range.to : "كل المدة"}</b></div></div>
  <div class="grid">
    <div class="card"><div class="k">الإيرادات</div><div class="v pos">${fmt(xs.inc)}</div></div>
    <div class="card"><div class="k">المصروفات</div><div class="v wn">${fmt(xs.out)}</div></div>
    <div class="card"><div class="k">صافي الربح الحالي</div><div class="v ${xs.profit>=0?"pos":"neg"}">${fmt(xs.profit)}</div></div>
    <div class="card"><div class="k">هامش الربح</div><div class="v">${xs.inc>0?Math.round(xs.profit/xs.inc*100)+"%":"—"}</div></div>
  </div>
  <div class="card" style="margin-top:8px">
    <div class="row"><span>ضريبة قيمة مضافة محصّلة</span><b>${fmt(xs.vatIn)}</b></div>
    <div class="row"><span>ضريبة قيمة مضافة مدفوعة</span><b>${fmt(xs.vatOut)}</b></div>
    <div class="row"><span>صافي الضريبة المستحقة</span><b class="wn">${fmt(xs.vatIn-xs.vatOut)}</b></div>
  </div>
  ${r.projectId === "all" && S.data.projects.length > 1 ? `<h2>ربح كل مشروع في الفترة</h2>` +
    S.data.projects.map((p) => { const px = stats(S.data, p.id, list);
      return (px.inc || px.out) ? `<div class="card"><b>${esc(p.name)}</b>
      <div class="row"><span>الإيرادات</span><b>${fmt(px.inc)}</b></div>
      <div class="row"><span>المصروفات</span><b class="wn">${fmt(px.out)}</b></div>
      <div class="row"><span>الربح</span><b class="${px.profit>=0?"pos":"neg"}">${fmt(px.profit)}</b></div></div>` : ""; }).join("") : ""}
  <h2>مصروفات البنود لكل مشروع</h2>${projCats(list, r.projectId === "all" ? null : r.projectId)}
  <button class="s" data-act="print">${IC.print} نسخة للطباعة / PDF</button>
  <button class="s" data-act="csv-period">${IC.dl} CSV</button>

  <h2>كشف حساب</h2>
  <div class="card">
    <div class="k">1) اختار المشروع</div>
    <select class="in" id="rep-stmt-project"><option value="all" ${(r.stmtProjectId||"all")==="all"?"selected":""}>كل المشاريع</option>${S.data.projects.map((p)=>`<option value="${p.id}" ${r.stmtProjectId===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select>
    <div class="k">2) اختار الجهة (حداد، نجار، مورد، عميل...)</div>
    <select class="in" id="rep-party">
      <option value="">اختر جهة…</option>
      <option value="__all" ${stmtAll ? "selected" : ""}>كل الجهات</option>
      ${parties.map((p) => `<option value="${esc(p)}" ${r.party === p ? "selected" : ""}>${esc(p)}</option>`).join("")}
    </select>
    <div class="k">3) اختار الصنف</div>
    <select class="in" id="rep-stmt-item">
      <option value="__all" ${(r.stmtItem||"__all")==="__all"?"selected":""}>كل الأصناف</option>
      ${stmtItems.map((i)=>`<option value="${esc(i)}" ${r.stmtItem===i?"selected":""}>${esc(i)}</option>`).join("")}
    </select>
    ${r.party ? `
      ${line(`المدفوع له (مصروفات) — ${stmtOut.length} حركة`, money(sumBy(stmtOut, netOf)), "neg")}
      ${line(`المقبوض منه (مستخلصات) — ${stmtIn.length} حركة`, money(sumBy(stmtIn, netOf)), "pos")}
      ${line("آجل له عندنا (شامل الضريبة)", money(sumBy(stmtOut.filter((e) => !e.paid), grossOf)))}
      ${line("آجل لينا عنده (شامل الضريبة)", money(sumBy(stmtIn.filter((e) => !e.paid), grossOf)))}
      ${line("الرصيد التراكمي (مقبوض − مدفوع، بدون ضريبة)",
        money(sumBy(stmtIn, netOf) - sumBy(stmtOut, netOf)),
        sumBy(stmtIn, netOf) - sumBy(stmtOut, netOf) >= 0 ? "pos" : "neg")}
      <p class="hint">تفاصيل الحركات (${stmt.length}) من الأقدم للأحدث — اسحب الجدول يمين وشمال.</p>
      <div class="tablewrap"><table>
      <tr><th>التاريخ</th>${stmtAll ? "<th>الجهة</th>" : ""}<th>المشروع</th><th>النوع</th>
        <th>البند</th><th>الصنف</th><th>الكمية</th><th>سعر الوحدة</th>
        <th>بدون ضريبة</th><th>الضريبة</th><th>شامل الضريبة</th><th>الحالة</th><th>الرصيد التراكمي</th></tr>
      ${stmtRows}
      <tr><td colspan="${stmtAll ? 8 : 7}"><b>الإجمالي</b></td>
        <td><b>${fmt(sumBy(stmtIn, netOf) - sumBy(stmtOut, netOf))}</b></td>
        <td><b>${fmt(sumBy(stmt, vatOf))}</b></td>
        <td><b>${fmt(sumBy(stmtIn, grossOf) - sumBy(stmtOut, grossOf))}</b></td>
        <td></td><td><b>${fmt(running)}</b></td></tr>
      </table></div>
      <div class="btnrow">
        <button class="btn ghost" data-act="csv-party">كشف حساب CSV</button>
        <button class="btn ghost" data-act="print">طباعة الكشف / PDF</button>
      </div>`
    : `<p class="hint">اختر جهة عشان تشوف كل اللي اتدفع لها واتقبض منها.</p>`}
  </div>

  <h2>إقرار ضريبة القيمة المضافة</h2>
  <div class="card">
    <div class="grid2">
      <div><label class="f">السنة</label><select class="in" id="vat-year">
        ${years.map((y) => `<option value="${y}" ${r.vatYear === y ? "selected" : ""}>${y}</option>`).join("")}</select></div>
      <div><label class="f">الربع</label><select class="in" id="vat-quarter">
        <option value="all" ${r.vatQuarter === "all" ? "selected" : ""}>السنة كلها</option>
        ${[1, 2, 3, 4].map((q) => `<option value="${q}" ${String(r.vatQuarter) === String(q) ? "selected" : ""}>الربع ${q}</option>`).join("")}
      </select></div>
      <div><label class="f">الشهر</label><select class="in" id="vat-month">
        <option value="all" ${r.vatMonth === "all" ? "selected" : ""}>كل الشهور</option>
        ${MONTHS_AR.map((m, i) => `<option value="${i + 1}" ${String(r.vatMonth) === String(i + 1) ? "selected" : ""}>${m}</option>`).join("")}
      </select></div>
      <div><label class="f">النوع</label><select class="in" id="vat-type">
        <option value="all" ${r.vatType === "all" ? "selected" : ""}>مستخلصات ومصروفات</option>
        <option value="in" ${r.vatType === "in" ? "selected" : ""}>مستخلصات بس</option>
        <option value="out" ${r.vatType === "out" ? "selected" : ""}>مصروفات بس</option>
      </select></div>
      <div><label class="f">الحالة</label><select class="in" id="vat-paid">
        <option value="all" ${r.vatPaid === "all" ? "selected" : ""}>مسدد وآجل</option>
        <option value="paid" ${r.vatPaid === "paid" ? "selected" : ""}>مسدد بس</option>
        <option value="deferred" ${r.vatPaid === "deferred" ? "selected" : ""}>آجل بس</option>
      </select></div>
      <div><label class="f">الضريبة</label><select class="in" id="vat-ratef">
        <option value="all" ${r.vatRateF === "all" ? "selected" : ""}>الكل</option>
        <option value="taxed" ${r.vatRateF === "taxed" ? "selected" : ""}>خاضعة للضريبة بس</option>
        <option value="zero" ${r.vatRateF === "zero" ? "selected" : ""}>بدون ضريبة بس</option>
      </select></div>
      <div><label class="f">من تاريخ (اختياري، بيغطي السنة/الربع/الشهر)</label>
        <input class="in" type="date" id="vat-from" value="${esc(r.vatFrom)}"></div>
      <div><label class="f">إلى تاريخ</label>
        <input class="in" type="date" id="vat-to" value="${esc(r.vatTo)}"></div>
    </div>
    ${r.vatFrom || r.vatTo ? `<button class="btn small ghost" data-act="vat-clear-range">مسح الفترة المخصصة</button>` : ""}
    <p class="hint">${vatList.length} حركة مطابقة للفلاتر${r.projectId !== "all" ? ` في مشروع ${esc(projectName(r.projectId))}` : ""}.</p>
    ${line("مبيعات خاضعة (مستخلصات بضريبة)", money(v.salesTaxable))}
    ${line("ضريبة المخرجات", money(v.outputVat))}
    ${line("مبيعات بدون ضريبة", money(v.salesZero))}
    ${line("مشتريات خاضعة (مصروفات بضريبة)", money(v.purchasesTaxable))}
    ${line("ضريبة المدخلات", money(v.inputVat))}
    ${line("مشتريات بدون ضريبة", money(v.purchasesZero))}
    ${line(v.net >= 0 ? "صافي الضريبة المستحقة للهيئة" : "صافي ضريبة مستردة / تُرحّل",
      money(Math.abs(v.net)), v.net >= 0 ? "neg" : "pos")}
    <button class="btn ghost" data-act="csv-vat">حركات الضريبة CSV</button>
  </div>

  <h2>تقدير الزكاة السنوية</h2>
  <div class="card">
    <label class="f">المشروع</label><select class="in" id="zakat-project">${zakatProjOptions}</select>
    <label class="f">السنة</label><select class="in" id="zakat-year">
      ${years.map((y) => `<option value="${y}" ${r.zakatYear === y ? "selected" : ""}>${y}</option>`).join("")}</select>
    <label class="f">حقوق الملكية (رأس المال + أرباح مرحّلة)</label>
    <input class="in" id="z-equity" inputmode="decimal" value="${zIn.equity || ""}">
    <label class="f">التزامات طويلة الأجل</label>
    <input class="in" id="z-liab" inputmode="decimal" value="${zIn.longTermLiabilities || ""}">
    <label class="f">أصول ثابتة تُخصم</label>
    <input class="in" id="z-assets" inputmode="decimal" value="${zIn.fixedAssets || ""}">
    <label class="f">ربح معدّل (سيبه فاضي لاستخدام ربح الحركات)</label>
    <input class="in" id="z-profit" inputmode="decimal" value="${zIn.adjustedProfit ?? ""}">
    <label class="f">نسبة الشريك السعودي %</label>
    <input class="in" id="z-saudi" inputmode="decimal" value="${zIn.saudiPct}">
    <label class="f">نوع السنة</label>
    <div class="seg" id="z-hijri">
      <button type="button" data-v="0" class="${!zIn.hijri ? "on" : ""}">ميلادية (${fmt((2.5 * 365) / 354)}%)</button>
      <button type="button" data-v="1" class="${zIn.hijri ? "on" : ""}">هجرية (2.5%)</button>
    </div>
    ${line("إيرادات السنة", money(z.revenue))}
    ${line("تكاليف السنة", money(z.cost))}
    ${line("الربح", money(z.profit), z.profit >= 0 ? "pos" : "neg")}
    ${line("الوعاء الزكوي النهائي", money(z.finalBase))}
    ${line(zakatPid === "all" ? "الزكاة التقديرية على الشركة كلها" : "الزكاة التقديرية لهذا المشروع",
      money(z.total), "warn")}
    ${line("حصة الشريك السعودي", money(z.saudiShare))}
    ${zakatPid !== "all" ? `<p class="hint">الزكاة بتتحسب قانونًا على مستوى الشركة كلها. تقدير المشروع ده توزيع داخلي للاسترشاد، وحقوق الملكية والالتزامات والأصول اللي بتدخلها هنا خاصة بالمشروع ده بس.</p>` : ""}
    ${zByProject.length ? `<h3>الزكاة التقديرية لكل مشروع (${r.zakatYear})</h3>
      <div class="tablewrap"><table>
        <tr><th>المشروع</th><th>الإيرادات</th><th>التكاليف</th><th>الربح</th><th>الوعاء</th><th>الزكاة التقديرية</th></tr>
        ${zByProject.map(({ p, z: pz }) => `<tr><td>${esc(p.name)}</td><td>${fmt(pz.revenue)}</td>
          <td>${fmt(pz.cost)}</td><td>${fmt(pz.profit)}</td><td>${fmt(pz.finalBase)}</td>
          <td><b>${fmt(pz.total)}</b></td></tr>`).join("")}
        <tr><td><b>مجموع المشاريع</b></td><td></td><td></td><td></td><td></td>
          <td><b>${fmt(sumBy(zByProject, (x) => x.z.total))}</b></td></tr>
      </table></div>
      <p class="hint">تقدير كل مشروع بيستخدم مدخلاته المحفوظة لو موجودة، وإلا ربح حركاته بس. المجموع استرشادي ومش بديل عن حساب الشركة كلها فوق.</p>` : ""}
    <p class="hint">ده تقدير استرشادي من أرقامك المسجلة، مش إقرار رسمي. راجع محاسبك قبل التقديم لهيئة الزكاة والضريبة والجمارك.</p>
    <button class="btn" data-act="save-zakat">احسب</button>
  </div>

  <h2>إضافة أشخاص معاك</h2>
  <div class="card k">ابعت كود الدعوة <code class="code">${esc(S.workspace.invite_code)}</code>
  <button class="s" data-act="copy-invite">نسخ</button> لزميلك: يعمل حسابه هنا ويختار «الانضمام بكود دعوة» ويدخله،
  وساعتها هتشوفوا وتسجلوا نفس البيانات لحظة بلحظة. كل حركة بيسجلها بتظهر باسمه في تبويب الحركات.</div>
`;
}

/* المحاسب: ذكاء اصطناعي حقيقي (OpenRouter عبر Edge Function،
   أو Gemini بمفتاح المستخدم كبديل) + تقارير قواعد ثابتة */
const QUESTIONS = ["اعملّي تقرير شامل عن الشركة", "فين بصرف زيادة؟",
  "مين لازم أطالبه بفلوس؟", "أي مشروع خطر على الربح؟"];
function assistantAnswer(question) {
  const data = S.data, s = stats(data);
  if (question === QUESTIONS[0]) {
    const lines = [
      `إجمالي العقود ${money(s.con)}، والمستخلصات المسجلة ${money(s.inc)}، والمصروفات ${money(s.out)} (كلها بدون ضريبة).`,
      `صافي الربح الحالي ${money(s.profit)}، والربح المتوقع عند اكتمال العقود ${money(s.expected)}${s.margin !== null ? ` بهامش ${fmt(s.margin)}%` : ""}.`,
      `السيولة الفعلية ${money(s.cash)}، ومستحق ليك ${money(s.recv)}، ومستحق عليك ${money(s.pay)} (المستحقات شاملة الضريبة).`,
      `صافي ضريبة القيمة المضافة ${money(s.vatIn - s.vatOut)} (${s.vatIn - s.vatOut >= 0 ? "مستحقة للهيئة" : "مستردة/ترحّل"}).`,
    ];
    const alerts = buildAlerts(data);
    if (alerts.length) lines.push(`تنبيهات محتاجة انتباهك: ${alerts.join(" · ")}`);
    return lines;
  }
  if (question === QUESTIONS[1]) {
    const cats = categoryTotals(data);
    if (!cats.length) return ["لسه مفيش مصروفات مسجلة عشان أحللها."];
    const lines = cats.slice(0, 4).map((c, i) =>
      `${i + 1}. بند ${c.name}: ${money(c.total)} (${c.count} حركة، ${s.out > 0 ? fmt((c.total / s.out) * 100) : 0}% من المصروفات).`);
    const parties = groupTotals(data.entries.filter((e) => e.type === "out"), (e) => e.party);
    if (parties[0]) lines.push(`أكتر جهة صرفت لها: ${parties[0].name} بمبلغ ${money(parties[0].total)}.`);
    for (const p of data.projects) {
      const x = stats(data, p.id);
      const catsP = Object.fromEntries(categoryTotals(data, p.id).map((c) => [c.name, c.total]));
      for (const b of data.categoryBudgets.filter((cb) => cb.project_id === p.id)) {
        if (b.amount > 0 && (catsP[b.category] || 0) > b.amount)
          lines.push(`بند ${b.category} في «${p.name}» عدّى ميزانيته بـ ${money((catsP[b.category] || 0) - b.amount)}.`);
      }
      if (x.bud > 0 && x.out > x.bud * 0.9)
        lines.push(`«${p.name}» وصل ${fmt((x.out / x.bud) * 100)}% من ميزانية تكاليفه.`);
    }
    return lines;
  }
  if (question === QUESTIONS[2]) {
    const open = data.entries.filter((e) => e.type === "in" && !e.paid)
      .sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    if (!open.length) return ["مفيش مستخلصات آجلة مفتوحة. كل اللي سجلته اتقبض."];
    const lines = groupTotals(open, (e) => e.party || "بدون جهة").map((g) => {
      const gross = sumBy(open.filter((e) => (e.party || "بدون جهة") === g.name), grossOf);
      return `${g.name}: ${money(gross)} شامل الضريبة (${g.count} مستخلص).`;
    });
    const oldest = open[0];
    lines.push(`أقدم مستخلص مفتوح من ${oldest.entry_date} (${diffDays(oldest.entry_date, todayISO())} يوم) بمبلغ ${money(grossOf(oldest))}. ابدأ بيه.`);
    lines.push(`الإجمالي المستحق ليك: ${money(s.recv)}.`);
    return lines;
  }
  const risky = data.projects.filter((p) => p.status !== "finished")
    .map((p) => ({ p, x: stats(data, p.id) }))
    .filter(({ x }) => x.con > 0 && (x.out > x.con || x.expected / x.con < 0.1 || (x.bud > 0 && x.out > x.bud * 0.9)))
    .sort((a, b) => (a.x.margin ?? 0) - (b.x.margin ?? 0));
  const lines = risky.length ? risky.map(({ p, x }) =>
    `«${p.name}»: عقد ${money(x.con)}، مصروف ${money(x.out)}، ربح متوقع ${money(x.expected)} بهامش ${x.margin !== null ? fmt(x.margin) : "—"}%.`)
    : ["مفيش مشروع في خطر واضح دلوقتي: المصروفات تحت العقود والهوامش فوق 10%."];
  const due = dueRentals(data);
  if (due.length) lines.push(`وفيه ${due.length} إيجار منتهي محتاج قرار: ${due.map((e) => `${e.item || "إيجار"} (${rentalInfo(e).status})`).join("، ")}.`);
  const alerts = buildAlerts(data);
  if (alerts.length) lines.push(`تنبيهات: ${alerts.join(" · ")}`);
  return lines;
}
/* ---------- الذكاء الاصطناعي ----------
   الطريق الأساسي: Edge Function اسمها ai على Supabase بتكلم
   موديلات OpenRouter المجانية بمفتاح محفوظ على السيرفر، فالمحاسب
   بيشتغل تلقائياً لأي مستخدم مسجل دخول (محمود وزميله) من غير ما
   حد يلصق مفتاح على موبايله.
   البديل الاختياري: مفتاح Gemini مجاني يلصقه المستخدم في الإعدادات
   وبيتحفظ في localStorage على جهازه بس.
   كل تسجيل من الذكاء الاصطناعي بيعدي على مراجعة المستخدم في
   نموذج الإدخال قبل الحفظ. */
const AI_KEY_LS = "mohaseb_gemini_key";
const AI_MODEL = "gemini-flash-latest";
const aiKey = () => { try { return (localStorage.getItem(AI_KEY_LS) || "").trim(); } catch { return ""; } };
function aiSaveKey() {
  const v = $("#ai-key")?.value.trim() || "";
  if (v.length < 20) { toast("الصق مفتاح Gemini كامل الأول"); return; }
  try { localStorage.setItem(AI_KEY_LS, v); } catch { toast("المتصفح رفض الحفظ على الجهاز"); return; }
  toast("اتحفظ المفتاح على الجهاز ده بس"); render();
}
function aiClearKey() {
  try { localStorage.removeItem(AI_KEY_LS); } catch {}
  toast("اتمسح المفتاح من الجهاز"); render();
}
const aiFileInputs = () => `<input type="file" id="ai-file" accept="image/*,application/pdf" hidden>
  <input type="file" id="ai-cam" accept="image/*" capture="environment" hidden>`;
function aiUploadButton(hint) {
  // شاشة الحركات: فاتورة بس، من غير عقد/أمر تعميد.
  // شاشة المحاسب (auto): زي ما هي، فيها قراءة العقد.
  const invoiceOnly = hint === "entry";
  const cur = invoiceOnly ? "entry" : "auto";
  return `<div class="card scan"><div class="k">${invoiceOnly
    ? "صوّر أو ارفع فاتورة (صورة أو PDF) والمحاسب يقرأها ويسجّلها"
    : "صوّر أو ارفع أي مستند (فاتورة، عقد، أمر تعميد، PDF) والمحاسب يعرف نوعه ويسجّله"}</div>
  <button class="b" style="width:100%;margin-top:6px" data-act="ai-upload" data-v="${cur}" ${S.aiBusy?"disabled":""}>${IC.cam} صوّر أو ارفع ملف</button>
  ${S.aiBusy ? `<div class="empty">بقرا المستند...</div>` : ""}
  ${aiFileInputs()}
  ${S.aiError ? `<div class="neg" style="margin-top:8px">${esc(S.aiError)}</div>` : ""}</div>`;
}
function aiAvailable() {
  // الأساسي: مسجل دخول في النسخة الحقيقية. البديل: مفتاح Gemini اختياري.
  return S.mode === "real" || !!aiKey();
}
function aiPickFile(hint, camera) {
  if (!aiAvailable()) {
    S.aiError = "سجل دخول الأول عشان أقرأ الصور والـPDF.";
    render(); return;
  }
  if (["auto", "entry", "project", "invoice"].includes(hint)) S.aiUploadHint = hint;
  if (hint === "invoice" && modal?.kind === "invoice") readInvoiceDraft();
  $(camera ? "#ai-cam" : "#ai-file")?.click();
}
function aiChatCard() {
  const has = aiAvailable();
  return `${has ? "" : `<div class="card k">سجل دخول عشان المحاسب يرد بذكاء اصطناعي حقيقي ويسجل من كلامك.</div>`}
  ${S.aiChat.length ? "" : `<div class="card k ai-hint">قوله بالعامية وهو يسجّل ويحلل: «سجّل مشروع فيلا التجمع عقد 800 ألف» أو «دفعت 5000 للنجار مصنعية نجار في الفيلا» أو «قبضت 100 ألف مستخلص أول بضريبة 15%».</div>`}
  ${S.aiChat.map((m) => `<div class="msg ${m.role === "user" ? "me" : "ai"}">${esc(m.text)}</div>`).join("")}
  ${S.aiBusy ? `<div class="msg ai">بفكر...</div>` : ""}
  ${S.aiError ? `<div class="neg" style="margin-bottom:8px">${esc(S.aiError)}</div>` : ""}
  ${has ? `<textarea id="ai-q" rows="2" placeholder="اكتب للمحاسب أو اتكلم..."></textarea>
  <div style="display:flex;gap:8px">
    <button class="b ${S.micOn?"rec":""}" data-act="ai-mic">${IC.mic}${S.micOn ? " وقّف ونفّذ" : " اتكلم"}</button>
    <button class="s" data-act="ai-ask" ${S.aiBusy?"disabled":""}>إرسال</button></div>` : ""}`;
}
let speechRec = null;
function toggleMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast("الميكروفون الصوتي مش متاح في المتصفح ده، استخدم ميكروفون الكيبورد"); return; }
  if (S.micOn && speechRec) { speechRec.stop(); return; }
  speechRec = new SR();
  speechRec.lang = "ar-EG"; speechRec.interimResults = true; speechRec.continuous = false;
  let finalText = "";
  speechRec.onresult = (ev) => {
    let interim = "";
    for (const r of ev.results) { if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript; }
    const box = $("#ai-q"); if (box) box.value = (finalText + interim).trim();
  };
  speechRec.onerror = () => { S.micOn = false; toast("ما سمعتش كويس، جرب تاني أو اكتب"); render(); };
  speechRec.onend = () => {
    const was = S.micOn; S.micOn = false;
    const q = $("#ai-q")?.value.trim();
    render();
    if (was && q) { const box = $("#ai-q"); if (box) { box.value = q; aiAsk(); } }
  };
  S.micOn = true; render();
  const box = $("#ai-q"); if (box) box.placeholder = "بيسمعك… اتكلم";
  try { speechRec.start(); } catch { S.micOn = false; render(); }
}
async function geminiCall(parts) {
  const key = aiKey();
  if (!key) throw new Error("ضيف مفتاح Gemini المجاني الأول من الإعدادات.");
  let res;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${AI_MODEL}:generateContent`,
      { method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
        }) });
  } catch { throw new Error("مش عارف أوصل لـGoogle، اتأكد من النت وجرب تاني."); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body?.error?.message || "";
    if (res.status === 400 && /api key/i.test(msg))
      throw new Error("المفتاح شكله مش صح، انسخه تاني من Google AI Studio والصقه في الإعدادات.");
    if (res.status === 401 || res.status === 403)
      throw new Error("Google رفض المفتاح، اتأكد إنه مفتاح Gemini API ولسه شغال.");
    if (res.status === 429)
      throw new Error("خلصت حد الاستخدام المجاني دلوقتي، استنى شوية وجرب تاني.");
    throw new Error(`Google رجع خطأ (${res.status})${msg ? `: ${msg}` : ""}`);
  }
  const text = (body?.candidates?.[0]?.content?.parts || [])
    .map((x) => x.text || "").join("").trim();
  if (!text) throw new Error("الذكاء الاصطناعي ما رجعش رد، جرب تاني بصياغة أوضح.");
  return text;
}
async function edgeAiCall(prompt, imageDataUrls, opts = {}) {
  if (S.mode !== "real" || !S.sb) throw new Error("سجل دخول الأول.");
  const { data: sessionData } = await S.sb.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) throw new Error("جلسة الدخول خلصت، سجل دخول تاني.");
  const content = [{ type: "text", text: prompt }];
  for (const url of imageDataUrls || []) content.push({ type: "image_url", image_url: { url } });
  let res;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 70000);
  try {
    res = await fetch(`${cfg.SUPABASE_URL.trim().replace(/\/$/, "")}/functions/v1/ai`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
        "apikey": cfg.SUPABASE_ANON_KEY.trim(),
      },
      // استخراج المستندات JSON قصير: سقف صغير = رد أسرع ومش فاضي
      body: JSON.stringify({ messages: [{ role: "user", content }],
        max_tokens: opts.maxTokens || 900, json: !!opts.json }),
      signal: ctrl.signal,
    });
  } catch (e) {
    if (e?.name === "AbortError") throw new Error("الذكاء الاصطناعي اتأخر زيادة، جرب تاني.");
    throw new Error("مش عارف أوصل لخدمة الذكاء الاصطناعي، اتأكد من النت وجرب تاني.");
  } finally { clearTimeout(timer); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404)
      throw new Error("خدمة الذكاء الاصطناعي لسه ما اتفعّلتش على السيرفر.");
    throw new Error(body?.error?.message || `خدمة الذكاء الاصطناعي رجعت خطأ (${res.status}).`);
  }
  const text = String(body?.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new Error("الذكاء الاصطناعي ما رجعش رد، جرب تاني بصياغة أوضح.");
  return text;
}
/* نقطة الدخول الموحدة: Edge Function الأول، ومفتاح Gemini الاختياري بديل.
   geminiInline: أجزاء inline_data للـPDF لما الطريق يبقى Gemini. */
async function aiCall(prompt, imageDataUrls, geminiInline, opts) {
  if (S.mode === "real") {
    try { return await edgeAiCall(prompt, imageDataUrls, opts); }
    catch (e) {
      if (!aiKey()) throw e;
      // فيه مفتاح اختياري: كمّل بيه بدل ما نوقف المستخدم
    }
  }
  const parts = [{ text: prompt }];
  for (const part of geminiInline || []) parts.push(part);
  if (!(geminiInline || []).length) {
    for (const url of imageDataUrls || []) {
      const m = /^data:([^;]+);base64,(.*)$/.exec(url);
      if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
    }
  }
  return geminiCall(parts);
}
function parseAiJson(text) {
  const clean = String(text || "").replace(/```(?:json)?/gi, "").trim();
  const a = clean.indexOf("{"), b = clean.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("رد الذكاء الاصطناعي ما كانش مفهوم، جرب تاني.");
  try { return JSON.parse(clean.slice(a, b + 1).replace(/,\s*([}\]])/g, "$1")); }
  catch { throw new Error("رد الذكاء الاصطناعي ما كانش مفهوم، جرب تاني."); }
}
const aiNum = (v) => { const n = parseNumber(v); return Number.isFinite(n) ? n : 0; };
const aiDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? v : todayISO();
function matchProjectId(name) {
  const n = String(name || "").trim();
  if (!n) return "";
  const exact = S.data.projects.find((p) => p.name.trim() === n);
  if (exact) return exact.id;
  const part = S.data.projects.find((p) =>
    p.name.includes(n) || n.includes(p.name.trim()));
  return part?.id || "";
}
function normalizeEntryDraft(x) {
  x = x || {};
  const cats = categories();
  let vatRate = (x.vatRate === undefined || x.vatRate === null || x.vatRate === "")
    ? null : aiNum(x.vatRate);
  if (vatRate !== 0 && vatRate !== 15) {
    const vatAmt = aiNum(x.vatAmount), total0 = aiNum(x.total), net0 = aiNum(x.amountNet);
    vatRate = (vatAmt > 0 || (total0 > 0 && net0 > 0 && total0 > net0 * 1.05)) ? 15 : 0;
  }
  let amountNet = aiNum(x.amountNet);
  const total = aiNum(x.total);
  if (!(amountNet > 0) && total > 0) amountNet = round2(total / (1 + vatRate / 100));
  const qty = aiNum(x.qty), unitPrice = aiNum(x.unitPrice);
  if (!(amountNet > 0) && qty > 0 && unitPrice > 0) amountNet = round2(qty * unitPrice);
  return {
    type: x.type === "in" ? "in" : "out",
    projectId: S.data.projects.some((p) => p.id === x.projectId)
      ? x.projectId : matchProjectId(x.projectName || x.project),
    category: cats.includes(x.category) ? x.category : (cats.includes("أخرى") ? "أخرى" : cats[0] || "أخرى"),
    party: String(x.party || "").trim(), item: String(x.item || "").trim(),
    qty: qty || "", unit: String(x.unit || "").trim(),
    unitPrice: unitPrice || "", amountNet: amountNet || "",
    amountTotal: total || (amountNet ? round2(amountNet * (1 + vatRate / 100)) : ""),
    vatRate, paid: x.paid !== false && x.paid !== "false",
    entryDate: aiDate(x.entryDate || x.date), note: String(x.note || "").trim(),
    rentalStart: aiDate(x.rentalStart), rentalEnd: aiDate(x.rentalEnd),
    rentalDailyRate: aiNum(x.rentalDailyRate) || "",
  };
}
function normalizeProjectDraft(x) {
  x = x || {};
  const pays = Array.isArray(x.payments) ? x.payments.slice(0, 30).map((y) => ({
    description: String(y?.description || "دفعة").trim(),
    pct: aiNum(y?.pct) || "", amount: aiNum(y?.amount) || "", collectedEntryId: null,
  })).filter((y) => y.description) : [];
  const boq = Array.isArray(x.boq) ? x.boq.slice(0, 100).map((b) => ({
    name: String(b?.name || "").trim(), unit: String(b?.unit || "").trim(),
    qty: aiNum(b?.qty) || "", unitPrice: aiNum(b?.unitPrice) || "",
  })).filter((b) => b.name) : [];
  return {
    name: String(x.name || "").trim(), client: String(x.client || "").trim(),
    city: String(x.city || "").trim(), scope: String(x.scope || "").trim(),
    contractValue: aiNum(x.contractValue) || "", contractDate: aiDate(x.contractDate || x.date),
    paymentVat: aiNum(x.paymentVat) === 0 ? 0 : 15,
    costBudget: aiNum(x.costBudget) || "", terms: String(x.terms || "").trim(),
    payments: pays.length ? pays : [{ description: "مقدمة", pct: 20, amount: "", collectedEntryId: null }],
    boq, budgets: [],
  };
}

async function savePendingAiFile(projectId, kind, meta) {
  const f = S.pendingAiFile; if (!f) return true;
  try { await actions.uploadAttachment(projectId || null, f, kind || "invoice", meta); S.pendingAiFile = null; return true; }
  catch (e) { console.warn("attachment save failed", e); return false; }
}
function openAiEntryDraft(x, note) {
  const d = normalizeEntryDraft(x);
  openEntryModal(null, d.type, d.projectId || null);
  Object.assign(modal.draft, d);
  modal.fromAi = note || "الذكاء الاصطناعي جهز الحركة دي.";
  render();
}
function openAiProjectDraft(x, note) {
  const d = normalizeProjectDraft(x);
  openProjectModal(null);
  Object.assign(modal.draft, d);
  modal.fromAi = note || "الذكاء الاصطناعي جهز المشروع ده.";
  render();
}
/* فاتورة متعددة البنود من قراءة المحاسب: تعبئة للمراجعة فقط، من غير حفظ */
function normalizeInvoiceDraft(out) {
  out = out || {};
  const head = out.invoice || out.entry || out;
  const cats = categories();
  const rawLines = Array.isArray(head.lines) ? head.lines
    : Array.isArray(out.lines) ? out.lines : [];
  let vatRate = (head.vatRate === undefined || head.vatRate === null || head.vatRate === "")
    ? null : aiNum(head.vatRate);
  if (vatRate !== 0 && vatRate !== 15) {
    const lineVat = rawLines.map((l) => aiNum(l?.vatRate)).find((v) => v === 15);
    const vatAmt = aiNum(head.vatAmount), total0 = aiNum(head.total), net0 = aiNum(head.amountNet);
    vatRate = (lineVat === 15 || vatAmt > 0 ||
      (total0 > 0 && net0 > 0 && total0 > net0 * 1.05)) ? 15 : 0;
  }
  const normLine = (l) => {
    l = l || {};
    const qty = aiNum(l.qty ?? l.quantity);
    let unitPrice = aiNum(l.unitPrice ?? l.price);
    let amountNet = aiNum(l.amountNet ?? l.net);
    const lineTotal = aiNum(l.total ?? l.amountTotal);
    if (!(amountNet > 0) && qty > 0 && unitPrice > 0) amountNet = round2(qty * unitPrice);
    if (!(amountNet > 0) && lineTotal > 0) amountNet = round2(lineTotal / (1 + vatRate / 100));
    if (!(unitPrice > 0) && qty > 0 && amountNet > 0) unitPrice = round2(amountNet / qty);
    return {
      item: String(l.item || l.description || l.name || "").trim(),
      category: cats.includes(l.category) ? l.category
        : (cats.includes(head.category) ? head.category
          : (cats.includes("مواد") ? "مواد" : cats[0] || "أخرى")),
      party: String(l.party || "").trim(),
      qty: qty || "", unit: String(l.unit || "").trim(),
      unitPrice: unitPrice || "", amountNet: amountNet || "",
    };
  };
  let lines = rawLines.slice(0, 100).map(normLine)
    .filter((l) => l.item || parseNumber(l.amountNet) > 0);
  if (!lines.length && (head.item || aiNum(head.amountNet) > 0 || aiNum(head.total) > 0)) {
    // رد ببند واحد (الشكل القديم): صف واحد في نموذج متعدد البنود
    const single = normLine({ ...head, total: head.total });
    if (single.item || parseNumber(single.amountNet) > 0) lines = [single];
  }
  return {
    type: head.type === "in" ? "in" : head.type === "out" ? "out" : "",
    projectId: S.data.projects.some((pr) => pr.id === head.projectId)
      ? head.projectId : matchProjectId(head.projectName || head.project),
    party: String(head.party || head.vendor || head.supplier || "").trim(),
    entryDate: (head.entryDate || head.date) ? aiDate(head.entryDate || head.date) : "",
    paid: head.paid === undefined ? null : head.paid !== false && head.paid !== "false",
    vatRate, note: String(head.note || "").trim(), lines,
  };
}
function applyAiInvoiceDraft(out, note) {
  const d = normalizeInvoiceDraft(out);
  if (!d.lines.length) return false;
  if (modal?.kind !== "invoice") openInvoiceModal(d.projectId || null);
  const cur = modal.draft;
  modal.draft = {
    ...cur,
    type: d.type || cur.type,
    projectId: d.projectId || cur.projectId,
    party: d.party || cur.party,
    entryDate: d.entryDate || cur.entryDate,
    paid: d.paid === null ? cur.paid : d.paid,
    vatRate: d.vatRate, note: d.note || cur.note,
    lines: d.lines,
  };
  modal.step = "edit";
  modal.fromAi = note || "قرأت الفاتورة وجهزت بنودها.";
  S.aiError = "";
  render();
  return true;
}
function aiSummary() {
  const data = S.data, s = stats(data);
  const open = (type) => data.entries.filter((e) => e.type === type && !e.paid)
    .slice(0, 25).map((e) => ({ جهة: e.party, مشروع: projectName(e.project_id),
      مبلغ_شامل_الضريبة: round2(grossOf(e)), تاريخ: e.entry_date }));
  const summary = {
    تاريخ_اليوم: todayISO(), عملة: "ريال سعودي",
    ملحوظة: "الأرباح والسيولة بدون ضريبة، والمستحقات شاملة الضريبة",
    إجماليات: { عقود: round2(s.con), مستخلصات: round2(s.inc), مصروفات: round2(s.out),
      ربح_حالي: round2(s.profit), ربح_متوقع: round2(s.expected),
      هامش_متوقع_بالمية: s.margin === null ? null : round2(s.margin),
      سيولة: round2(s.cash), مستحق_ليا: round2(s.recv), مستحق_عليا: round2(s.pay),
      صافي_ضريبة: round2(s.vatIn - s.vatOut) },
    مشاريع: data.projects.slice(0, 30).map((p) => { const x = stats(data, p.id); return {
      اسم: p.name, عميل: p.client, مدينة: p.city, عقد: round2(x.con),
      مستخلصات: round2(x.inc), مصروفات: round2(x.out), ربح: round2(x.profit),
      ربح_متوقع: round2(x.expected), حالة: p.status === "finished" ? "منتهي" : "شغال" }; }),
    بنود_المصروفات: categories(),
    مستحق_ليا_آجل: open("in"), مستحق_عليا_آجل: open("out"),
    إيجارات_محتاجة_قرار: dueRentals(data).slice(0, 15).map((e) => ({
      صنف: e.item, جهة: e.party, مشروع: projectName(e.project_id),
      نهاية: e.rental_end, حالة: rentalInfo(e).status })),
    تنبيهات: buildAlerts(data).slice(0, 15),
    آخر_حركات: [...data.entries].sort((a, b) => b.entry_date.localeCompare(a.entry_date))
      .slice(0, 40).map((e) => ({ تاريخ: e.entry_date, نوع: e.type === "in" ? "مستخلص" : "مصروف",
        مشروع: projectName(e.project_id), بند: e.category, جهة: e.party, صنف: e.item,
        مبلغ_بدون_ضريبة: round2(netOf(e)), حالة: e.paid ? "مسدد" : "آجل" })),
  };
  let text = JSON.stringify(summary);
  while (text.length > 14000 && summary.آخر_حركات.length > 5) {
    summary.آخر_حركات.pop(); text = JSON.stringify(summary);
  }
  return text;
}
const AI_ENTRY_SCHEMA = `{"type":"out|in","projectName":"","category":"","party":"","item":"","qty":0,"unit":"","unitPrice":0,"amountNet":0,"vatRate":15,"vatAmount":0,"total":0,"paid":true,"entryDate":"YYYY-MM-DD","note":"","rentalStart":"","rentalEnd":"","rentalDailyRate":0}`;
const AI_PROJECT_SCHEMA = `{"name":"","client":"","city":"","scope":"","contractValue":0,"contractDate":"YYYY-MM-DD","paymentVat":15,"costBudget":0,"terms":"","payments":[{"description":"","pct":0,"amount":0}],"boq":[{"name":"","unit":"","qty":0,"unitPrice":0}]}`;
async function aiAsk() {
  const q = $("#ai-q")?.value.trim() || "";
  if (!q) { toast("اكتب سؤالك الأول"); return; }
  S.aiError = ""; S.aiBusy = true;
  S.aiChat.push({ role: "user", text: q }); render();
  try {
    const prompt = `انت محاسب شركة مقاولات في السعودية وبترد بالمصري البسيط وبأرقام واضحة.
دي بيانات الشركة الحالية JSON:
${aiSummary()}
طلب المستخدم: ${q}
لو الطلب سؤال أو تحليل: رد JSON بس بالشكل {"kind":"answer","reply":"ردك بالمصري مع الأرقام"}
لو الطلب تسجيل حركة (مصروف أو مستخلص): رد {"kind":"entry","reply":"جملة قصيرة تلخص اللي فهمته","draft":${AI_ENTRY_SCHEMA}}
لو الطلب إنشاء مشروع: رد {"kind":"project","reply":"جملة قصيرة","draft":${AI_PROJECT_SCHEMA}}
قواعد: البند لازم يكون من بنود المصروفات اللي في البيانات. amountNet بدون ضريبة. vatRate يا 0 يا 15. paid false لو آجل. التاريخ بصيغة YYYY-MM-DD والنهاردة ${todayISO()}. ما تخترعش أرقام مش موجودة، ولو معلومة ناقصة اسأل عنها في reply وخلي kind answer. JSON بس من غير أي كلام براه.`;
    const out = parseAiJson(await aiCall(prompt));
    if (out.reply) S.aiChat.push({ role: "ai", text: String(out.reply) });
    S.aiBusy = false;
    if (out.kind === "entry" && out.draft) { openAiEntryDraft(out.draft, "جهزتها من كلامك."); return; }
    if (out.kind === "project" && out.draft) { openAiProjectDraft(out.draft, "جهزته من كلامك."); return; }
    if (!out.reply) S.aiChat.push({ role: "ai", text: "ما فهمتش الطلب، جرب تصيغه تاني." });
  } catch (e) { S.aiError = e.message || "حصلت مشكلة، جرب تاني."; }
  S.aiBusy = false; render();
}
function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ""));
    r.onerror = () => reject(new Error("مش عارف أقرأ الملف، جرب ملف تاني."));
    r.readAsDataURL(file);
  });
}

/* تصغير الصورة قبل الإرسال عشان الموديلات المجانية ترفض الصور الكبيرة */
async function imageFileToDataUrl(file) {
  const raw = await fileToDataUrl(file);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = raw; });
    const max = 1280;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight, 1));
    if (scale >= 1 && file.size < 400 * 1024) return raw;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.floor(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } catch { return raw; }
}
/* تحويل أول صفحات الـPDF لصور JPEG على الجهاز نفسه (pdf.js من CDN)
   عشان الموديلات المجانية بتقرأ صور مش PDF مباشرة. */
async function pdfToImageDataUrls(file, maxPages = 2) {
  let pdfjs;
  try {
    pdfjs = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.5.136/build/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc =
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.5.136/build/pdf.worker.min.mjs";
  } catch {
    throw new Error("مش عارف أحمّل قارئ الـPDF، اتأكد من النت أو صوّر الصفحات وارفعها صور.");
  }
  const buf = await file.arrayBuffer();
  let pdf;
  try { pdf = await pdfjs.getDocument({ data: buf }).promise; }
  catch { throw new Error("الـPDF ده مش مقروء أو محمي بكلمة سر، جرب ملف تاني."); }
  const urls = [];
  const pages = Math.min(pdf.numPages, maxPages);
  for (let i = 1; i <= pages; i++) {
    const page = await pdf.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(1.5, 1100 / Math.max(base.width, 1));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    urls.push(canvas.toDataURL("image/jpeg", 0.85));
  }
  if (!urls.length) throw new Error("الـPDF فاضي، جرب ملف تاني.");
  return urls;
}

/* استخراج نص الـPDF مباشرة إن كان فيه طبقة نص، أسرع بكتير من OCR */
async function pdfText(file, maxPages = 40) {
  const pdfjs = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.5.136/build/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.5.136/build/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let text = "";
  for (let i = 1; i <= Math.min(pdf.numPages, maxPages); i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    text += "\n" + tc.items.map((it) => it.str).join(" ");
  }
  return text.trim();
}
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(new Error("مش عارف أقرأ الملف، جرب ملف تاني."));
    r.readAsDataURL(file);
  });
}

/* رفع الصورة لتخزين Supabase ورابط موقّع مؤقت، لأن مزودي الموديلات
   المجانية بيرفضوا الصور المضمّنة data URL */
async function hostedImageUrls(dataUrls) {
  if (S.mode !== "real" || !S.sb || !S.workspace) return dataUrls;
  const out = [];
  for (let i = 0; i < dataUrls.length; i++) {
    try {
      const blob = await (await fetch(dataUrls[i])).blob();
      const path = `${S.workspace.id}/ai-${Date.now()}-${i}.jpg`;
      const { error } = await S.sb.storage.from("attachments").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      const { data, error: e2 } = await S.sb.storage.from("attachments").createSignedUrl(path, 900);
      if (e2 || !data?.signedUrl) throw e2 || new Error("no signed url");
      out.push(data.signedUrl);
    } catch { out.push(dataUrls[i]); }
  }
  return out;
}

/* بديل قراءة الصور: OCR على الجهاز (عربي+إنجليزي) ثم تحليل النص،
   لأن موديلات الرؤية المجانية مزحومة غالبًا */
async function ocrDataUrls(dataUrls) {
  if (!window.Tesseract) {
    await new Promise((res, rej) => {
      const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      sc.onload = res; sc.onerror = rej;
      document.head.appendChild(sc);
    });
  }
  let text = "";
  for (const url of dataUrls) {
    const r = await window.Tesseract.recognize(url, "ara+eng");
    text += "\n" + (r?.data?.text || "");
  }
  return text.trim();
}
/* اختيار الأجزاء المهمة من مستند طويل قبل إرساله للموديل المجاني.
   العقود الطويلة قيمة العقد وجدول الدفعات وبنود الكميات فيها بييجوا
   بعد أول صفحات، فأخذ أول 5000 حرف بس كان بيخفيهم عن الموديل.
   هنا بناخد بداية المستند + نوافذ حوالين الكلمات المفتاحية، مدموجة
   من غير تكرار، وبحد أقصى يناسب طلب واحد سريع. */
function smartDocExcerpt(text, maxChars = 8000) {
  const t = String(text || "");
  if (t.length <= maxChars) return t;
  const keywords = [
    "قيمة العقد", "إجمالي العقد", "اجمالي العقد", "المبلغ الإجمالي",
    "جدول الدفعات", "الدفعات", "دفعة", "مستخلص", "ضريبة القيمة المضافة",
    "جدول الكميات", "بنود الأعمال", "بنود الاعمال", "الكميات", "سعر الوحدة",
    "نطاق العمل", "الأعمال المطلوبة", "الاعمال المطلوبة", "مدة التنفيذ",
    "تاريخ العقد", "الطرف الأول", "الطرف الاول", "المقاول الرئيسي",
  ];
  const ranges = [[0, 3000]];
  for (const kw of keywords) {
    let idx = t.indexOf(kw);
    let hits = 0;
    while (idx !== -1 && hits < 4) {
      ranges.push([Math.max(0, idx - 400), Math.min(t.length, idx + 2200)]);
      idx = t.indexOf(kw, idx + kw.length);
      hits++;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  let out = "";
  for (const [a, b] of merged) {
    const part = t.slice(a, b);
    if (out.length + part.length + 8 > maxChars) {
      const room = maxChars - out.length - 8;
      if (room > 300) out += "\n…\n" + part.slice(0, room);
      break;
    }
    out += (out ? "\n…\n" : "") + part;
  }
  return out;
}
async function aiExtractFile(file) {
  S.aiError = "";
  if (file.size > 15 * 1024 * 1024) {
    S.aiError = "الملف أكبر من 15 ميجا، صغّره أو صوّر الفاتورة من قريب وجرب تاني.";
    render(); return;
  }
  const mime = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
  if (!mime.startsWith("image/") && mime !== "application/pdf") {
    S.aiError = "الملف لازم يكون صورة أو PDF."; render(); return;
  }
  S.aiBusy = true; S.pendingAiFile = file; render();
  try {
    const useGeminiPdf = mime === "application/pdf" && S.mode !== "real" && !!aiKey();
    let imageDataUrls = [];
    let geminiInline = [];
    let pdfExtractedText = "";
    if (mime === "application/pdf" && !useGeminiPdf) {
      pdfExtractedText = await pdfText(file).catch(() => "");
      if (pdfExtractedText.length < 200) imageDataUrls = await pdfToImageDataUrls(file);
    } else if (mime === "application/pdf") {
      geminiInline = [{ inline_data: { mime_type: mime, data: await fileToBase64(file) } }];
    } else {
      imageDataUrls = [await imageFileToDataUrl(file)];
    }
    const invoiceMode = S.aiUploadHint === "invoice";
    const hint = S.aiUploadHint === "project"
      ? "المستخدم رافع من شاشة المشاريع، فغالباً ده عقد أو مستند مشروع."
      : S.aiUploadHint === "entry"
        ? "المستخدم رافع من شاشة الحركات، فغالباً دي فاتورة أو إيصال أو مستخلص."
        : invoiceMode
          ? "المستخدم رافع من نافذة فاتورة متعددة البنود، فدي فاتورة ولازم تستخرج كل بند فيها لوحده."
          : "";
    const prompt = invoiceMode ? `اقرأ الفاتورة المرفقة واستخرج بياناتها وكل بنودها بدقة.
المشاريع الموجودة: ${JSON.stringify(S.data.projects.map((p) => p.name))}
بنود المصروفات المسموحة: ${JSON.stringify(categories())}
رد JSON بس بالشكل:
{"docType":"invoice","invoice":{"type":"out|in","projectName":"","party":"","entryDate":"YYYY-MM-DD","paid":true,"vatRate":15,"vatAmount":0,"amountNet":0,"total":0,"note":"","lines":[{"item":"","category":"","qty":0,"unit":"","unitPrice":0,"amountNet":0,"vatRate":15}]},"notes":"أي ملحوظة مهمة أو حاجة مش واضحة"}
قواعد:
- كل بند في الفاتورة صف لوحده في lines بنفس ترتيبه، حتى لو بند واحد بس. ما تجمعش البنود في إجمالي واحد.
- item هو اسم الصنف/البيان زي ما هو مكتوب، وcategory أقرب بند من بنود المصروفات المسموحة.
- qty الكمية وunit الوحدة وunitPrice سعر الوحدة بدون ضريبة، وamountNet مبلغ البند بدون ضريبة (= الكمية × سعر الوحدة لو باينين).
- vatRate يا 0 يا 15 حسب ضريبة الفاتورة، وamountNet وtotal في رأس الفاتورة إجمالياتها بدون وبشامل الضريبة.
- party هي الجهة/المورد، وtype out للمصروف وin للمستخلص اللي الشركة بتقبضه.
- projectName: أقرب مشروع موجود بالاسم لو باين في الفاتورة، وإلا سيبه فاضي.
- paid: true لو باين إنه مدفوع/مقبوض، وfalse لو آجل أو مستحق.
- التاريخ YYYY-MM-DD، والنهاردة ${todayISO()} لو مش باين تاريخ.
- ما تخترعش أرقام ولا بنود. اللي مش باين سيبه 0 أو فاضي واكتبه في notes.
JSON بس من غير أي كلام براه.` : `اقرأ المستند المرفق (فاتورة أو إيصال أو مستخلص أو عقد مقاولات) واستخرج بياناته بدقة.
${hint}
المشاريع الموجودة: ${JSON.stringify(S.data.projects.map((p) => p.name))}
بنود المصروفات المسموحة: ${JSON.stringify(categories())}
رد JSON بس بالشكل:
{"docType":"invoice|contract|unknown","entry":${AI_ENTRY_SCHEMA},"project":${AI_PROJECT_SCHEMA},"notes":"أي ملحوظة مهمة أو حاجة مش واضحة"}
قواعد:
- فاتورة/إيصال/مستخلص: docType invoice واملأ entry. type out للمصروف وin للمستخلص اللي الشركة بتقبضه.
- عقد أو اتفاقية مشروع: docType contract واملأ project بجدول الدفعات وبنود الأعمال لو موجودة.
- amountNet وunitPrice بدون ضريبة، وtotal شامل الضريبة، وvatRate يا 0 يا 15.
- فاتورة فيها بنود كتير: حركة واحدة بإجمالي الفاتورة، واكتب ملخص البنود في note، إلا لو بنود منفصلة تماماً فاختار الإجمالي ووضّح في notes.
- projectName: أقرب مشروع موجود بالاسم لو باين في المستند، وإلا سيبه فاضي.
- paid: true لو باين إنه مدفوع/مقبوض، وfalse لو آجل أو مستحق.
- التاريخ YYYY-MM-DD، والنهاردة ${todayISO()} لو مش باين تاريخ.
- عقد: contractValue هو إجمالي قيمة العقد المكتوب صراحة في العقد، مش مجموع بنود الكميات. استخرج كل دفعات جدول الدفعات بالنسبة والمبلغ والشرط، وكل بنود الكميات. لو الضريبة مش مذكورة أو العقد شامل/غير شامل وضّح في notes وخلي vatRate حسب النص.
- ما تخترعش أرقام. اللي مش باين سيبه 0 أو فاضي واكتبه في notes.
JSON بس من غير أي كلام براه.`;
    let out;
    const extractOpts = { maxTokens: 2200, json: true };
    const fromText = async (docText) => {
      const textPrompt = prompt + "\n\nنص المستند المستخرج (أجزاء مختارة من المستند كله لو طويل):\n"
        + smartDocExcerpt(docText, 20000)
        + "\n\nرد JSON صالح فقط، من غير شرح ولا تفكير ولا markdown.";
      try { return parseAiJson(await aiCall(textPrompt, null, null, extractOpts)); }
      catch (e) {
        // إعادة واحدة بس لو الرد جه مش JSON؛ لو الخدمة وقعت/اتأخرت ما نعيدش
        // الطلب كله من الأول عشان ما ناخدش دقيقتين تاني.
        if (!/ما كانش مفهوم/.test(e.message || "")) throw e;
        return parseAiJson(await aiCall(prompt + "\n\nنص المستند المستخرج (أجزاء مختصرة):\n"
          + smartDocExcerpt(docText, 3000)
          + "\n\nرد JSON صالح فقط، من غير شرح ولا تفكير ولا markdown.", null, null, extractOpts));
      }
    };
    if (mime === "application/pdf") {
      // Gemini يقرأ PDF نفسه أدق من نص مستخرج متلخبط الترتيب
      try {
        const pdfDataUrl = "data:application/pdf;base64," + await fileToBase64(file);
        out = parseAiJson(await aiCall(prompt, [pdfDataUrl], geminiInline, extractOpts));
      } catch (pdfErr) {
        if (pdfExtractedText.length < 200) throw pdfErr;
        out = await fromText(pdfExtractedText);
      }
    } else if (pdfExtractedText.length >= 200) {
      out = await fromText(pdfExtractedText);
    } else if (imageDataUrls.length) {
      // صورة فاتورة: موديل الرؤية الأول (أسرع من OCR على الجهاز)،
      // وOCR بديل لو الرؤية فشلت.
      try {
        out = parseAiJson(await aiCall(prompt, await hostedImageUrls(imageDataUrls), geminiInline, extractOpts));
      } catch (visionErr) {
        const ocr = await ocrDataUrls(imageDataUrls).catch(() => "");
        if (!ocr || ocr.length <= 30) throw visionErr;
        out = await fromText(ocr);
      }
    } else {
      out = parseAiJson(await aiCall(prompt, [], geminiInline, extractOpts));
    }
    S.aiBusy = false;
    const note = out.notes ? `قرأت الملف. ${out.notes}` : "قرأت الملف وجهزت البيانات.";
    if (invoiceMode) {
      if (applyAiInvoiceDraft(out, note)) return;
      S.aiError = "ما لقيتش بنود واضحة في الملف ده. صوّره أوضح أو اكتب البنود يدويًا، النموذج زي ما هو.";
      render(); return;
    }
    if (out.docType === "contract" && out.project) { openAiProjectDraft(out.project, note); return; }
    if (out.docType === "invoice" && out.entry) { openAiEntryDraft(out.entry, note); return; }
    if (out.entry && aiNum(out.entry.total || out.entry.amountNet) > 0) {
      openAiEntryDraft(out.entry, note); return;
    }
    if (out.project?.name) { openAiProjectDraft(out.project, note); return; }
    S.aiError = "مش عارف أقرأ المستند ده كفاتورة أو عقد، صوّره أوضح أو ارفع PDF أوضح.";
  } catch (e) { S.aiError = e.message || "حصلت مشكلة في قراءة الملف، جرب تاني."; }
  S.aiBusy = false; render();
}

function viewAssistant() {
  return `<h1>المحاسب</h1>` + aiUploadButton("auto")
    + `<div class="chips">${QUESTIONS.map((q)=>`<button class="s" data-act="ai-ready" data-v="${esc(q)}">${esc(q)}</button>`).join("")}</div>`
    + aiChatCard();
}
function settingsSections() { return ""; }
/* الإعدادات مدمجة في شاشة التقارير زي المرجع؛ زر الترس بيوديك لنفس الشاشة */
function viewSettings() { return viewReports(); }

/* شاشات الدخول ومساحة الشغل (الوضع الحقيقي) */
function viewAuth() {
  return `<div class="wrap">
    <div class="boot auth-boot">
      <img src="icons/icon-192.png?v=70" alt="" width="72" height="72">
      <h1 class="title">Strucon</h1>
    </div>
    ${installCard()}
    <div class="card">
      <div class="seg" id="auth-mode">
        <button type="button" data-v="in" class="on">تسجيل دخول</button>
        <button type="button" data-v="up">حساب جديد</button>
      </div>
      <div id="auth-name-wrap" style="display:none">
        <label class="f">اسمك (هيظهر جنب حركاتك)</label>
        <input class="in" id="auth-name" autocomplete="name" placeholder="محمود">
      </div>
      <label class="f">الإيميل</label>
      <input class="in" id="auth-email" type="email" autocomplete="email" dir="ltr" style="text-align:left">
      <label class="f">كلمة السر</label>
      <input class="in" id="auth-pass" type="password" autocomplete="current-password" dir="ltr" style="text-align:left">
      <label style="display:flex;gap:8px;align-items:center;margin:10px 0;justify-content:flex-start"><input type="checkbox" id="auth-remember" checked style="width:20px;height:20px;margin:0;flex:0 0 auto"> <span>الإبقاء متصلاً</span></label>
      ${S.authError ? `<p class="err">${esc(S.authError)}</p>` : ""}
      ${S.authMsg ? `<p class="okmsg">${esc(S.authMsg)}</p>` : ""}
      <button class="btn" data-act="auth-submit" ${S.busy ? "disabled" : ""}>دخول</button>
      <p class="hint">كل واحد فيكم يعمل حسابه بإيميله، وبعدين واحد ينشئ مساحة الشغل ويبعت كود الدعوة للتاني.</p>
    </div>
  </div>`;
}
function viewWorkspaceGate() {
  return `<div class="wrap">
    <h1 class="title">مساحة الشغل</h1>
    <p class="sub">أهلاً ${esc(myName())}. أنشئ مساحة شغل شركتك، أو انضم لمساحة زميلك بكود الدعوة.</p>
    ${installCard()}
    <div class="card">
      <b>إنشاء مساحة جديدة</b>
      <label class="f">اسم الشركة</label>
      <input class="in" id="ws-name" placeholder="اسم الشركة">
      <button class="btn" data-act="ws-create" ${S.busy ? "disabled" : ""}>إنشاء مساحة الشغل</button>
    </div>
    <div class="card">
      <b>الانضمام بكود دعوة</b>
      <label class="f">الكود (6 حروف وأرقام)</label>
      <input class="in" id="ws-code" dir="ltr" style="text-align:left;text-transform:uppercase" maxlength="6" placeholder="ABC123">
      <button class="btn" data-act="ws-join" ${S.busy ? "disabled" : ""}>انضمام</button>
    </div>
    ${S.authError ? `<p class="err">${esc(S.authError)}</p>` : ""}
    <button class="btn danger" data-act="sign-out">تسجيل الخروج</button>
  </div>`;
}

/* ---------- نماذج الإدخال ---------- */
let modal = null; // {kind:'entry'|'project', id, draft}
const categories = () => S.data.categories.map((c) => c.name);
function historyValues(field, category) {
  const fromData = S.data.entries
    .filter((e) => !category || e.category === category)
    .map((e) => e[field]).filter(Boolean);
  return [...new Set(fromData)];
}
const customPresets = () => {
  const p = S.data?.settings?.zakat?.__presets || {};
  return { party: p.party || {}, item: p.item || {}, hidden: p.hidden || [] };
};
const savedPresetNames = (kind, category) =>
  (customPresets()[kind]?.[category] || []).filter(Boolean);
async function toggleSavedPreset(kind, category, name, add) {
  const presets = customPresets();
  const list = new Set(presets[kind][category] || []);
  const key = category + "|" + (kind === "party" ? "p" : "i") + "|" + name;
  if (add) { list.add(name); presets.hidden = presets.hidden.filter((x) => x !== key); }
  else { list.delete(name); presets.hidden = [...new Set([...presets.hidden, key])]; }
  presets[kind] = { ...presets[kind], [category]: [...list] };
  await actions.savePresets(presets);
}
function openEntryModal(entry, presetType, presetProjectId) {
  const e = entry || {};
  modal = { kind: "entry", id: entry?.id || null, draft: {
    type: e.type || presetType || "out",
    projectId: e.project_id ?? presetProjectId ?? (S.data.projects[0]?.id || ""),
    category: e.category && e.category !== "دفعة" ? e.category : "مواد",
    party: e.party || "", item: e.item || "", qty: e.qty || "", unit: e.unit || "",
    unitPrice: e.unit_price || "", amountNet: e.amount_net ?? "", amountTotal: e.amount_total ?? "",
    vatRate: e.vat_rate ?? 15, paid: e.paid ?? true,
    entryDate: e.entry_date || todayISO(), note: e.note || "",
    rentalStart: e.rental_start || todayISO(), rentalEnd: e.rental_end || addDaysISO(todayISO(), 29),
    rentalDailyRate: e.rental_daily_rate || "",
  }};
  render();
}
function entryModalHtml() {
  const d = modal.draft;
  const isIn = d.type === "in";
  const savedParties = savedPresetNames("party", d.category);
  const savedItems = savedPresetNames("item", d.category);
  const partyOpts = [...new Set([...savedParties, ...(PARTY_PRESETS[d.category] || []),
    ...historyValues("party", isIn ? null : d.category),
    ...S.data.projects.map((p) => p.client).filter(Boolean)])];
  const itemOpts = [...new Set([...savedItems,
    ...(isIn ? COLLECTION_ITEMS : ITEM_PRESETS[d.category] || []),
    ...historyValues("item", isIn ? null : d.category)])];
  const presetChips = (opts, saved, value, pickAct, delAct) => opts.length
    ? `<div class="chips presets">${opts.slice(0, 14).map((o) =>
      `<span class="chip ${value === o ? "on" : ""}" data-act="${pickAct}" data-v="${esc(o)}">${esc(o)}${saved.includes(o)
        ? ` <button type="button" class="chipx" data-act="${delAct}" data-v="${esc(o)}" aria-label="حذف ${esc(o)} من المحفوظة">×</button>` : ""}</span>`).join("")}</div>` : "";
  const net = parseNumber(d.amountNet);
  const total = round2(net * (1 + d.vatRate / 100));
  const existing = modal.id ? S.data.entries.find((e) => e.id === modal.id) : null;
  const r = existing ? rentalInfo(existing) : null;
  return `<div class="modal-back" data-act="modal-back"><div class="modal" role="dialog" aria-label="حركة">
    <h2>${modal.id ? "تعديل حركة" : isIn ? "مستخلص جديد" : "مصروف جديد"}</h2>
    ${modal.fromAi ? `<p class="okmsg">${esc(modal.fromAi)} راجع الأرقام وعدّل اللي تحتاجه، ومش هيتسجل حاجة إلا لما تضغط حفظ.</p>` : ""}
    <div class="seg" id="f-type">
      <button type="button" data-v="out" class="${!isIn ? "on red" : ""}">مصروف</button>
      <button type="button" data-v="in" class="${isIn ? "on" : ""}">مستخلص</button>
    </div>
    <label class="f">المشروع</label>
    <select class="in" id="f-project">
      <option value="" ${!d.projectId ? "selected" : ""}>بدون مشروع</option>
      ${S.data.projects.map((p) => `<option value="${p.id}" ${d.projectId === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
    </select>
    ${isIn ? "" : `<label class="f">البند</label>
    <select class="in" id="f-category">
      ${categories().map((c) => `<option value="${esc(c)}" ${d.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
    </select>`}
    <label class="f">${isIn ? "العميل / الجهة" : "الجهة"}</label>
    <input class="in" id="f-party" list="party-list" value="${esc(d.party)}" placeholder="اختر أو اكتب…">
    <datalist id="party-list">${partyOpts.map((o) => `<option value="${esc(o)}">`).join("")}</datalist>
    ${presetChips(partyOpts, savedParties, d.party, "preset-party", "del-preset-party")}
    <button type="button" class="btn small ghost" data-act="save-preset-party">＋ حفظ الجهة المكتوبة في الجاهزة</button>
    <label class="f">${isIn ? "المرحلة / الصنف" : "الصنف"}</label>
    <input class="in" id="f-item" list="item-list" value="${esc(d.item)}" placeholder="اختر أو اكتب…">
    <datalist id="item-list">${itemOpts.map((o) => `<option value="${esc(o)}">`).join("")}</datalist>
    ${presetChips(itemOpts, savedItems, d.item, "preset-item", "del-preset-item")}
    <button type="button" class="btn small ghost" data-act="save-preset-item">＋ حفظ الصنف المكتوب في الجاهزة</button>
    <p class="hint">الأسماء المحفوظة بتتزامن مع زميلك، وحذفها من علامة × جنب الاسم.</p>
    <div class="grid2">
      <div><label class="f">الكمية</label>
        <input class="in" id="f-qty" inputmode="decimal" value="${esc(d.qty)}"></div>
      <div><label class="f">الوحدة</label>
        <input class="in" id="f-unit" list="unit-list" value="${esc(d.unit)}">
        <datalist id="unit-list">${UNIT_PRESETS.map((u) => `<option value="${u}">`).join("")}</datalist></div>
      <div><label class="f">سعر الوحدة (بدون ضريبة)</label>
        <input class="in" id="f-unitprice" inputmode="decimal" value="${esc(d.unitPrice)}"></div>
      <div><label class="f">المبلغ بدون ضريبة</label>
        <input class="in" id="f-net" inputmode="decimal" value="${esc(d.amountNet)}"></div>
      <div><label class="f">الإجمالي شامل الضريبة</label>
        <input class="in" id="f-total" inputmode="decimal" value="${esc(d.amountTotal !== "" && d.amountTotal != null ? d.amountTotal : (net ? total : ""))}"></div>
    </div>
    <p class="hint">حساب ثلاثي الاتجاه: الكمية × سعر الوحدة = بدون ضريبة، وتعديل أي خانة (بدون/شامل) يحدّث الباقي لحظياً.</p>
    <label class="f">ضريبة القيمة المضافة</label>
    <div class="seg" id="f-vat">
      <button type="button" data-v="0" class="${d.vatRate === 0 ? "on" : ""}">بدون ضريبة</button>
      <button type="button" data-v="15" class="${d.vatRate === 15 ? "on" : ""}">15%</button>
    </div>
    ${line("قيمة الضريبة", money(round2(total - net)))}
    <label class="f">الحالة</label>
    <div class="seg" id="f-paid">
      <button type="button" data-v="1" class="${d.paid ? "on" : ""}">${isIn ? "مقبوض" : "مدفوع"}</button>
      <button type="button" data-v="0" class="${!d.paid ? "on" : ""}">آجل</button>
    </div>
    <label class="f">التاريخ</label>
    <input class="in" id="f-date" type="date" value="${esc(d.entryDate)}">
    ${!isIn && d.category === "إيجار" ? `
    <div class="grid2">
      <div><label class="f">بداية الإيجار</label>
        <input class="in" id="f-rstart" type="date" value="${esc(d.rentalStart)}"></div>
      <div><label class="f">نهاية الإيجار</label>
        <input class="in" id="f-rend" type="date" value="${esc(d.rentalEnd)}"></div>
    </div>
    <label class="f">غرامة التأخير لليوم للوحدة (اختياري)</label>
    <input class="in" id="f-rdaily" inputmode="decimal" value="${esc(d.rentalDailyRate)}">
    ${r ? `<p class="hint">حالة الإيجار: ${esc(r.status)}${r.lateTotal > 0 ? ` · غرامة تأخير ${money(r.lateTotal)}` : ""}</p>
    ${r.active ? `<div class="btnrow">
      <button class="btn ghost" data-act="renew-rental" data-id="${existing.id}">تجديد الإيجار</button>
      <button class="btn ghost" data-act="return-rental" data-id="${existing.id}">استرجاع</button>
    </div>` : ""}` : ""}` : ""}
    <label class="f">ملاحظة</label>
    <textarea class="in" id="f-note">${esc(d.note)}</textarea>
    ${existing?.created_by_name ? `<p class="hint">سجّلها ${esc(existing.created_by_name)}</p>` : ""}
    <button class="btn" data-act="save-entry" ${S.busy ? "disabled" : ""}>حفظ</button>
    ${modal.id ? `<button class="btn ghost" data-act="receipt" data-id="${modal.id}">🧾 إيصال الحركة / طباعة</button>
    <div class="btnrow">
      <button class="btn ghost" data-act="toggle-paid" data-id="${modal.id}">${existing?.paid ? "تحويل لآجل" : "تحويل لمسدد"}</button>
      <button class="btn danger" data-act="delete-entry" data-id="${modal.id}">حذف الحركة</button>
    </div>` : ""}
    <button class="btn ghost" data-act="close-modal">إلغاء</button>
  </div></div>`;
}
function readEntryDraft() {
  const d = modal.draft, g = (id) => $(id)?.value ?? "";
  d.projectId = g("#f-project");
  if ($("#f-category")) d.category = g("#f-category");
  d.party = g("#f-party").trim(); d.item = g("#f-item").trim();
  d.qty = g("#f-qty"); d.unit = g("#f-unit").trim(); d.unitPrice = g("#f-unitprice");
  d.amountNet = g("#f-net"); d.amountTotal = g("#f-total"); d.entryDate = g("#f-date") || todayISO();
  d.note = g("#f-note").trim();
  if ($("#f-rstart")) {
    d.rentalStart = g("#f-rstart"); d.rentalEnd = g("#f-rend");
    d.rentalDailyRate = g("#f-rdaily");
  }
  return d;
}
/* ---------- فاتورة متعددة البنود ---------- */
const blankInvLine = (category) => ({ item: "", category: category || "مواد", party: "",
  qty: "", unit: "", unitPrice: "", amountNet: "" });
function openInvoiceModal(presetProjectId) {
  modal = { kind: "invoice", id: null, step: "edit", draft: {
    type: "out", projectId: presetProjectId || (S.data.projects[0]?.id || ""),
    party: "", entryDate: todayISO(), paid: true, vatRate: 15, note: "",
    lines: [blankInvLine(), blankInvLine()],
  }};
  render();
}
const invLineNet = (l) => {
  const q = parseNumber(l.qty), pr = parseNumber(l.unitPrice);
  return q > 0 && pr > 0 ? round2(q * pr) : round2(parseNumber(l.amountNet));
};
function readInvoiceDraft() {
  const d = modal.draft, g = (id) => $(id)?.value ?? "";
  if (!$("#inv-party")) return d;
  d.projectId = g("#inv-project"); d.party = g("#inv-party").trim();
  d.entryDate = g("#inv-date") || todayISO(); d.note = g("#inv-note").trim();
  d.lines = d.lines.map((l, i) => ({
    item: g(`#inv-item-${i}`).trim(),
    category: g(`#inv-cat-${i}`) || l.category,
    party: g(`#inv-lparty-${i}`).trim(),
    qty: g(`#inv-qty-${i}`), unit: g(`#inv-unit-${i}`).trim(),
    unitPrice: g(`#inv-price-${i}`), amountNet: g(`#inv-net-${i}`),
  }));
  return d;
}
function invoiceModalHtml() {
  const d = modal.draft, isIn = d.type === "in";
  const valid = d.lines.map((l) => ({ ...l, net: invLineNet(l) })).filter((l) => l.net > 0);
  const netSum = round2(sumBy(valid, (l) => l.net));
  const vatSum = round2(netSum * d.vatRate / 100);
  if (modal.step === "review") {
    return `<div class="modal-back" data-act="modal-back"><div class="modal" role="dialog" aria-label="مراجعة فاتورة">
    <h2>مراجعة الفاتورة قبل الحفظ</h2>
    <p class="hint">${isIn ? "مستخلص" : "مصروف"} · ${esc(projectName(d.projectId || null))} ·
      ${esc(d.party || "بدون جهة")} · ${esc(d.entryDate)} · ${d.paid ? "مسدد" : "آجل"}</p>
    <div class="card"><div class="tablewrap"><table>
      <tr><th>الصنف</th><th>البند</th><th>الجهة</th><th>الكمية</th><th>سعر الوحدة</th><th>بدون ضريبة</th></tr>
      ${valid.map((l) => `<tr><td>${esc(l.item || "—")}</td>
        <td>${esc(isIn ? "دفعة" : l.category)}</td><td>${esc(l.party || d.party || "—")}</td>
        <td>${l.qty ? `${fmt(parseNumber(l.qty))} ${esc(l.unit)}` : "—"}</td>
        <td>${l.unitPrice ? fmt(parseNumber(l.unitPrice)) : "—"}</td>
        <td>${fmt(l.net)}</td></tr>`).join("")}
    </table></div>
    ${line(`الإجمالي بدون ضريبة (${valid.length} بند)`, money(netSum))}
    ${line(`ضريبة القيمة المضافة ${d.vatRate ? fmt(d.vatRate) + "%" : ""}`, money(vatSum))}
    ${line("الإجمالي شامل الضريبة", money(round2(netSum + vatSum)))}
    <p class="hint">كل بند هيتحفظ حركة مستقلة في الحركات، وتقدر تعدّل أو تحذف أي بند بعدين لوحده. لسه ما اتحفظش حاجة.</p></div>
    <button class="btn" data-act="save-invoice" ${S.busy ? "disabled" : ""}>تأكيد وحفظ ${valid.length} بند</button>
    <button class="btn ghost" data-act="invoice-back">رجوع للتعديل</button>
    <button class="btn ghost" data-act="close-modal">إلغاء</button>
    </div></div>`;
  }
  const partyOpts = [...new Set([...Object.values(PARTY_PRESETS).flat(),
    ...Object.values(customPresets().party).flat(),
    ...historyValues("party", null),
    ...S.data.projects.map((p) => p.client).filter(Boolean)])];
  const itemOpts = [...new Set([...Object.values(ITEM_PRESETS).flat(),
    ...Object.values(customPresets().item).flat(), ...historyValues("item", null)])];
  return `<div class="modal-back" data-act="modal-back"><div class="modal" role="dialog" aria-label="فاتورة متعددة البنود">
    <h2>🧾 فاتورة متعددة البنود</h2>
    <p class="hint">اكتب بنود الفاتورة، وبعدين راجعها قبل الحفظ. كل بند هيتسجل حركة لوحده.</p>
    <button class="b" style="width:100%;margin-top:6px" data-act="ai-upload" data-v="invoice" ${S.aiBusy?"disabled":""}>${IC.cam} صوّر أو ارفع ملف</button>
    ${S.aiBusy ? `<div class="empty">بقرا المستند...</div>` : ""}
    ${aiFileInputs()}
    ${modal.fromAi ? `<p class="okmsg">${esc(modal.fromAi)} راجع البنود وعدّل اللي تحتاجه، ومش هيتسجل حاجة إلا لما تضغط مراجعة ثم تأكيد الحفظ.</p>` : ""}
    ${S.aiError ? `<div class="neg" style="margin-top:8px">${esc(S.aiError)}</div>` : ""}
    <div class="seg" id="inv-type">
      <button type="button" data-v="out" class="${!isIn ? "on red" : ""}">مصروف</button>
      <button type="button" data-v="in" class="${isIn ? "on" : ""}">مستخلص</button>
    </div>
    <label class="f">المشروع</label>
    <select class="in" id="inv-project">
      <option value="" ${!d.projectId ? "selected" : ""}>بدون مشروع</option>
      ${S.data.projects.map((p) => `<option value="${p.id}" ${d.projectId === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
    </select>
    <label class="f">${isIn ? "العميل / الجهة" : "الجهة (المورد)"}</label>
    <input class="in" id="inv-party" list="inv-party-list" value="${esc(d.party)}" placeholder="اختر أو اكتب…">
    <datalist id="inv-party-list">${partyOpts.map((o) => `<option value="${esc(o)}">`).join("")}</datalist>
    <datalist id="inv-item-list">${itemOpts.map((o) => `<option value="${esc(o)}">`).join("")}</datalist>
    <div class="grid2">
      <div><label class="f">التاريخ</label>
        <input class="in" id="inv-date" type="date" value="${esc(d.entryDate)}"></div>
      <div><label class="f">الحالة</label>
        <div class="seg" id="inv-paid">
          <button type="button" data-v="1" class="${d.paid ? "on" : ""}">${isIn ? "مقبوض" : "مدفوع"}</button>
          <button type="button" data-v="0" class="${!d.paid ? "on" : ""}">آجل</button>
        </div></div>
    </div>
    <label class="f">ضريبة القيمة المضافة على الفاتورة</label>
    <div class="seg" id="inv-vat">
      <button type="button" data-v="0" class="${d.vatRate === 0 ? "on" : ""}">بدون ضريبة</button>
      <button type="button" data-v="15" class="${d.vatRate === 15 ? "on" : ""}">15%</button>
    </div>
    <h2 class="sec">بنود الفاتورة (${d.lines.length})</h2>
    ${d.lines.map((l, i) => `<div class="dynrow">
      <div class="rowline"><span class="k"><b>بند ${i + 1}</b></span>
        <span><b id="inv-linetotal-${i}">${money(invLineNet(l))}</b>
        ${d.lines.length > 1 ? `<button type="button" class="btn small ghost" data-act="del-inv-line" data-i="${i}">حذف البند</button>` : ""}</span></div>
      <label class="f">الصنف</label>
      <input class="in inv-calc" id="inv-item-${i}" list="inv-item-list" value="${esc(l.item)}" placeholder="اسمنت، خشب، مصنعية…">
      <div class="cols">
        ${isIn ? "" : `<div><label class="f">البند</label>
          <select class="in" id="inv-cat-${i}">
            ${categories().map((c) => `<option value="${esc(c)}" ${l.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
          </select></div>`}
        <div><label class="f">جهة البند (اختياري)</label>
          <input class="in" id="inv-lparty-${i}" list="inv-party-list" value="${esc(l.party)}" placeholder="نفس جهة الفاتورة"></div>
        <div><label class="f">الكمية</label>
          <input class="in inv-calc" id="inv-qty-${i}" inputmode="decimal" value="${esc(l.qty)}"></div>
        <div><label class="f">الوحدة</label>
          <input class="in" id="inv-unit-${i}" list="unit-list" value="${esc(l.unit)}">
          <datalist id="unit-list">${UNIT_PRESETS.map((u) => `<option value="${u}">`).join("")}</datalist></div>
        <div><label class="f">سعر الوحدة (بدون ضريبة)</label>
          <input class="in inv-calc" id="inv-price-${i}" inputmode="decimal" value="${esc(l.unitPrice)}"></div>
        <div><label class="f">مبلغ البند بدون ضريبة</label>
          <input class="in inv-calc" id="inv-net-${i}" inputmode="decimal" value="${esc(l.amountNet)}"
            placeholder="بيتحسب من الكمية × السعر"></div>
      </div>
    </div>`).join("")}
    <button class="btn ghost" data-act="add-inv-line">+ إضافة بند</button>
    <div class="card">
      ${line("الإجمالي بدون ضريبة", `<span id="inv-sum-net">${money(netSum)}</span>`)}
      ${line("الضريبة", `<span id="inv-sum-vat">${money(vatSum)}</span>`)}
      ${line("الإجمالي شامل الضريبة", `<span id="inv-sum-gross">${money(round2(netSum + vatSum))}</span>`)}
    </div>
    <label class="f">ملاحظة على الفاتورة</label>
    <textarea class="in" id="inv-note">${esc(d.note)}</textarea>
    <button class="btn" data-act="invoice-review">مراجعة قبل الحفظ</button>
    <button class="btn ghost" data-act="close-modal">إلغاء</button>
  </div></div>`;
}
function openProjectModal(project) {
  const p = project || {};
  modal = { kind: "project", id: project?.id || null, draft: {
    name: p.name || "", client: p.client || "", city: p.city || "", scope: p.scope || "",
    contractValue: p.contract_value ?? "", contractDate: p.contract_date || todayISO(),
    paymentVat: p.payment_vat ?? 15, costBudget: p.cost_budget ?? "", terms: p.terms || "",
    payments: project ? projectPayments(S.data, p.id).map((y) => ({
      id: y.id, description: y.description, pct: y.pct || "", amount: y.amount || "",
      collectedEntryId: y.collected_entry_id }))
      : [{ description: "مقدمة", pct: 20, amount: "", collectedEntryId: null }],
    boq: project ? S.data.boqItems.filter((b) => b.project_id === p.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((b) => ({ name: b.name, unit: b.unit, qty: b.qty, unitPrice: b.unit_price })) : [],
    budgets: project ? S.data.categoryBudgets.filter((b) => b.project_id === p.id)
      .map((b) => ({ category: b.category, amount: b.amount })) : [],
  }};
  render();
}
function projectModalHtml() {
  const d = modal.draft;
  return `<div class="modal-back" data-act="modal-back"><div class="modal" role="dialog" aria-label="مشروع">
    <h2>${modal.id ? "تعديل المشروع" : "مشروع جديد"}</h2>
    <button class="b" style="width:100%;margin-bottom:8px" data-act="ai-upload" data-v="project">${IC.cam} صوّر أو ارفع (صورة / PDF) العقد أو جدول الكميات وأنا أعبّي البيانات</button>
    ${aiFileInputs()}
    ${modal.fromAi ? `<p class="okmsg">${esc(modal.fromAi)} راجع البيانات وعدّل اللي تحتاجه، ومش هيتسجل حاجة إلا لما تضغط حفظ المشروع.</p>` : ""}
    <label class="f">اسم المشروع</label>
    <input class="in" id="p-name" value="${esc(d.name)}" placeholder="اسم المشروع">
    
    <input class="in" id="p-client" value="${esc(d.client)}" placeholder="الطرف الأول (المقاول الرئيسي)">
    <div class="grid2">
      <div><label class="f">المدينة</label><input class="in" id="p-city" value="${esc(d.city)}"></div>
      <div><label class="f">نوع الشغل</label><input class="in" id="p-scope" value="${esc(d.scope)}" placeholder="نوع العمل (مثلاً: مقاول باطن عظم ▪ مصنعيات وشدة/عدد)"></div>
      <div><label class="f">قيمة العقد (بدون ضريبة)</label>
        <input class="in" id="p-contract" inputmode="decimal" value="${esc(d.contractValue)}"></div>
      <div><label class="f">تاريخ العقد</label>
        <input class="in" id="p-date" type="date" value="${esc(d.contractDate)}"></div>
      <div><label class="f">ميزانية التكاليف</label>
        <input class="in" id="p-budget" inputmode="decimal" value="${esc(d.costBudget)}"></div>
    </div>
    <label class="f">ضريبة دفعات العميل</label>
    <div class="seg" id="p-vat">
      <button type="button" data-v="0" class="${d.paymentVat === 0 ? "on" : ""}">بدون ضريبة</button>
      <button type="button" data-v="15" class="${d.paymentVat === 15 ? "on" : ""}">15%</button>
    </div>
    <label class="f">شروط / ملاحظات العقد</label>
    <textarea class="in" id="p-terms">${esc(d.terms)}</textarea>

    <h2 class="sec">جدول الدفعات</h2>
    <p class="hint">اكتب النسبة أو المبلغ لكل دفعة. الدفعات المحصّلة ما بتتمسحش من هنا.</p>
    ${d.payments.map((y, i) => `<div class="dynrow">
      <div class="cols">
        <div><label class="f">المرحلة</label>
          <input class="in pay-desc" data-i="${i}" list="item-list-p" value="${esc(y.description)}"></div>
        <div><label class="f">النسبة %</label>
          <input class="in pay-pct" data-i="${i}" inputmode="decimal" value="${esc(y.pct)}"></div>
        <div><label class="f">أو المبلغ</label>
          <input class="in pay-amt" data-i="${i}" inputmode="decimal" value="${esc(y.amount)}"></div>
      </div>
      ${y.collectedEntryId ? `<span class="tag green">اتحصّلت</span>`
        : `<button class="btn small danger" data-act="del-pay-row" data-i="${i}">حذف الدفعة</button>`}
    </div>`).join("")}
    <datalist id="item-list-p">${COLLECTION_ITEMS.map((o) => `<option value="${o}">`).join("")}</datalist>
    <button class="btn ghost" data-act="add-pay-row">+ دفعة</button>

    <h2 class="sec">بنود الأعمال (BOQ)</h2>
    ${d.boq.map((b, i) => `<div class="dynrow"><div class="cols">
      <div><label class="f">البند</label><input class="in boq-name" data-i="${i}" value="${esc(b.name)}"></div>
      <div><label class="f">الوحدة</label><input class="in boq-unit" data-i="${i}" list="unit-list-p" value="${esc(b.unit)}"></div>
      <div><label class="f">الكمية</label><input class="in boq-qty" data-i="${i}" inputmode="decimal" value="${esc(b.qty)}"></div>
      <div><label class="f">سعر الوحدة</label><input class="in boq-price" data-i="${i}" inputmode="decimal" value="${esc(b.unitPrice)}"></div>
    </div><button class="btn small danger" data-act="del-boq-row" data-i="${i}">حذف البند</button></div>`).join("")}
    <datalist id="unit-list-p">${UNIT_PRESETS.map((u) => `<option value="${u}">`).join("")}</datalist>
    <button class="btn ghost" data-act="add-boq-row">+ بند أعمال</button>

    <h2 class="sec">ميزانية كل بند مصروفات</h2>
    ${d.budgets.map((b, i) => `<div class="dynrow"><div class="cols">
      <div><label class="f">البند</label><select class="in bud-cat" data-i="${i}">
        ${categories().map((c) => `<option value="${esc(c)}" ${b.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
      </select></div>
      <div><label class="f">الميزانية</label><input class="in bud-amt" data-i="${i}" inputmode="decimal" value="${esc(b.amount)}"></div>
    </div><button class="btn small danger" data-act="del-bud-row" data-i="${i}">حذف</button></div>`).join("")}
    <button class="btn ghost" data-act="add-bud-row">+ ميزانية بند</button>

    <button class="btn" data-act="save-project" ${S.busy ? "disabled" : ""}>حفظ المشروع</button>
    <button class="btn ghost" data-act="close-modal">إلغاء</button>
  </div></div>`;
}
function readProjectDraft() {
  const d = modal.draft, g = (id) => $(id)?.value ?? "";
  d.name = g("#p-name").trim(); d.client = g("#p-client").trim();
  d.city = g("#p-city").trim(); d.scope = g("#p-scope").trim();
  d.contractValue = g("#p-contract"); d.contractDate = g("#p-date");
  d.costBudget = g("#p-budget"); d.terms = g("#p-terms").trim();
  document.querySelectorAll(".pay-desc").forEach((el) => {
    const i = Number(el.dataset.i);
    d.payments[i].description = el.value.trim();
    d.payments[i].pct = document.querySelector(`.pay-pct[data-i="${i}"]`).value;
    d.payments[i].amount = document.querySelector(`.pay-amt[data-i="${i}"]`).value;
  });
  document.querySelectorAll(".boq-name").forEach((el) => {
    const i = Number(el.dataset.i);
    d.boq[i].name = el.value.trim();
    d.boq[i].unit = document.querySelector(`.boq-unit[data-i="${i}"]`).value.trim();
    d.boq[i].qty = document.querySelector(`.boq-qty[data-i="${i}"]`).value;
    d.boq[i].unitPrice = document.querySelector(`.boq-price[data-i="${i}"]`).value;
  });
  document.querySelectorAll(".bud-cat").forEach((el) => {
    const i = Number(el.dataset.i);
    d.budgets[i].category = el.value;
    d.budgets[i].amount = document.querySelector(`.bud-amt[data-i="${i}"]`).value;
  });
  return d;
}

function receiptHtml() {
  const e = S.data?.entries.find((x) => x.id === S.receiptId);
  if (!e) return "";
  const company = S.data.settings?.company_name || "المحاسب الذكي";
  const vat = vatOf(e);
  return `<div class="receipt-back"><div class="receipt" role="dialog" aria-label="إيصال حركة">
    <div class="rhead"><div class="logo"><img src="icons/icon-192.png?v=70" alt="Strucon" style="width:100%;height:100%;object-fit:cover;border-radius:inherit"></div>
      <div><b>${esc(company)}</b><div class="meta">SMART ACCOUNTANT</div></div></div>
    <h2>${e.type === "in" ? "إيصال مستخلص" : "إيصال مصروف"}</h2>
    ${line("التاريخ", esc(e.entry_date))}
    ${line("المشروع", esc(projectName(e.project_id)))}
    ${line(e.type === "in" ? "العميل / الجهة" : "الجهة", esc(e.party || "—"))}
    ${line("البند", esc(e.category))}
    ${line("الصنف / المرحلة", esc(e.item || "—"))}
    ${e.qty ? line("الكمية × سعر الوحدة", `${fmt(e.qty)} ${esc(e.unit)} × ${fmt(e.unit_price)}`) : ""}
    ${line("المبلغ بدون ضريبة", money(netOf(e)))}
    ${line(`ضريبة القيمة المضافة ${e.vat_rate ? fmt(e.vat_rate) + "%" : ""}`, money(vat))}
    <div class="rtotal">${line("الإجمالي شامل الضريبة", money(grossOf(e)))}</div>
    ${line("الحالة", e.paid ? (e.type === "in" ? "مقبوض ✔" : "مدفوع ✔") : "آجل")}
    ${e.note ? line("ملاحظة", esc(e.note)) : ""}
    ${e.created_by_name ? line("سجّلها", esc(e.created_by_name)) : ""}
    <div class="rsign"><span>التوقيع</span><span>الختم</span></div>
    <div class="btnrow no-print">
      <button class="btn" data-act="print-receipt">طباعة / PDF</button>
      <button class="btn ghost" data-act="close-receipt">إغلاق</button>
    </div></div></div>`;
}

/* ---------- هيكل الشاشة والأحداث ---------- */
const NAV = [["home", IC.home, "التحكم"], ["projects", IC.proj, "المشاريع"],
  ["entries", IC.ent, "الحركات"], ["reports", IC.rep, "التقارير"], ["assistant", IC.ai, "المحاسب"]];
function accountSheetHtml() {
  return `<div class="modal-back" data-act="modal-back"><div class="modal" role="dialog" aria-label="الحساب">
    <h2>${esc(S.data.settings?.company_name || "المحاسب الذكي")}</h2>
    <div class="rowline"><span class="k">كود الدعوة</span>
      <span><code class="code">${esc(S.workspace.invite_code)}</code>
      <button class="btn small ghost" data-act="copy-invite">نسخ</button></span></div>
    <p class="hint">ابعت الكود لزميلك يعمل حسابه ويختار «الانضمام بكود دعوة».</p>
    ${(S.members||[]).map((m) => line(esc(m.name), m.role === "owner" ? "مالك" : "عضو")).join("")}
    ${S.mode === "real" ? `<button class="btn danger" data-act="sign-out">تسجيل الخروج</button>` : ""}
    <button class="btn ghost" data-act="close-modal">إغلاق</button>
  </div></div>`;
}
function render() {
  const app = $("#app"); if (!app) return;
  if (S.loading) {
    app.innerHTML = `<div class="boot"><img src="icons/icon-192.png?v=70" alt="" width="72" height="72"><div class="boot-name">Strucon</div></div>`;
    return;
  }
  if (S.mode === "real" && !S.user) { app.innerHTML = viewAuth(); return; }
  if (S.mode === "real" && !S.workspace) { app.innerHTML = viewWorkspaceGate(); return; }
  const views = { home: viewHome, projects: viewProjects, project: viewProject,
    entries: viewEntries, reports: viewReports, assistant: viewAssistant, settings: viewSettings };
  const company = S.data.settings?.company_name || "المحاسب الذكي";
  app.innerHTML = `
    <header id="hdr"><div class="hbar">
      <div class="brand" data-act="account-sheet" role="button" aria-label="الحساب والمشاركة" style="cursor:pointer;flex:1"><div class="logo"><img src="icons/icon-192.png?v=70" alt="Strucon" style="width:100%;height:100%;object-fit:cover;border-radius:inherit"></div>
        <div style="min-width:0"><div class="bn">${esc(company)}</div>
        ${S.data.settings?.company_subtitle ? `<div class="bs">${esc(S.data.settings.company_subtitle)}</div>` : ""}</div></div>
      <span class="sy2"><i class="${S.mode === "real" ? "on" : ""}"></i>${S.mode === "real" ? "مزامنة سحابية" : "على الجهاز"}</span>
    </div></header>
    <main class="wrap">${(views[S.view] || viewHome)()}</main>
    <nav id="nav" class="${S.view==="assistant"?"nav-low":""}">${NAV.map(([v, ic, l]) =>
      `<button data-act="nav" data-v="${v}" class="${S.view === v || (v === "projects" && S.view === "project") || (v === "reports" && S.view === "settings") ? "on" : ""}">
       <span>${ic}</span>${l}</button>`).join("")}</nav>
    ${modal ? (modal.kind === "entry" ? entryModalHtml()
      : modal.kind === "invoice" ? invoiceModalHtml()
      : modal.kind === "account" ? accountSheetHtml() : projectModalHtml()) : ""}
    ${receiptHtml()}`;
  document.body.classList.toggle("has-receipt", !!S.receiptId);
}

document.addEventListener("click", async (ev) => {
  const segBtn = ev.target.closest(".seg button");
  if (segBtn) {
    const seg = segBtn.parentElement;
    seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === segBtn));
    if (seg.id === "auth-mode") {
      $("#auth-name-wrap").style.display = segBtn.dataset.v === "up" ? "" : "none";
      $("[data-act='auth-submit']").textContent = segBtn.dataset.v === "up" ? "إنشاء الحساب" : "دخول";
      seg.dataset.mode = segBtn.dataset.v;
    }
    if (modal?.kind === "entry") {
      readEntryDraft();
      if (seg.id === "f-type") modal.draft.type = segBtn.dataset.v;
      if (seg.id === "f-vat") { modal.draft.vatRate = Number(segBtn.dataset.v);
        const n = parseNumber(modal.draft.amountNet);
        if (n > 0) modal.draft.amountTotal = round2(n * (1 + modal.draft.vatRate / 100)); }
      if (seg.id === "f-paid") modal.draft.paid = segBtn.dataset.v === "1";
      render();
    }
    if (modal?.kind === "invoice") {
      readInvoiceDraft();
      if (seg.id === "inv-type") modal.draft.type = segBtn.dataset.v;
      if (seg.id === "inv-vat") modal.draft.vatRate = Number(segBtn.dataset.v);
      if (seg.id === "inv-paid") modal.draft.paid = segBtn.dataset.v === "1";
      render();
    }
    if (modal?.kind === "project" && seg.id === "p-vat") {
      readProjectDraft(); modal.draft.paymentVat = Number(segBtn.dataset.v); render();
    }
    return;
  }
  const el = ev.target.closest("[data-act]");
  if (!el) return;
  const actName = el.dataset.act, id = el.dataset.id, v = el.dataset.v;
  if (actName === "modal-back" && ev.target !== el) return;
  switch (actName) {
    case "nav": S.view = v; modal = null; render(); window.scrollTo(0, 0); break;
    case "dismiss-install": S.installDismissed = true; render(); break;
    case "period": S.period = v; render(); break;
    case "question": S.question = v; render(); break;
    case "entry-type": S.entryFilter.type = v; render(); break;
    case "project-status": S.projectFilter.status = v; render(); break;
    case "entry-paid": S.entryFilter.paid = v; render(); break;
    case "open-project": S.projectId = id; S.view = "project"; render(); window.scrollTo(0, 0); break;
    case "new-project": openProjectModal(null); break;
    case "edit-project": openProjectModal(S.data.projects.find((p) => p.id === id)); break;
    case "new-entry": openEntryModal(null, v, el.dataset.p || null); break;
    case "open-entry": openEntryModal(S.data.entries.find((e) => e.id === id)); break;
    case "close-modal": case "modal-back": modal = null; render(); break;
    case "add-pay-row": readProjectDraft();
      modal.draft.payments.push({ description: "", pct: "", amount: "", collectedEntryId: null }); render(); break;
    case "del-pay-row": readProjectDraft();
      modal.draft.payments.splice(Number(el.dataset.i), 1); render(); break;
    case "add-boq-row": readProjectDraft();
      modal.draft.boq.push({ name: "", unit: "عدد", qty: "", unitPrice: "" }); render(); break;
    case "del-boq-row": readProjectDraft();
      modal.draft.boq.splice(Number(el.dataset.i), 1); render(); break;
    case "add-bud-row": readProjectDraft();
      modal.draft.budgets.push({ category: categories()[0] || "مواد", amount: "" }); render(); break;
    case "del-bud-row": readProjectDraft();
      modal.draft.budgets.splice(Number(el.dataset.i), 1); render(); break;
    case "save-entry": {
      const d = readEntryDraft();
      const net = parseNumber(d.amountNet);
      if (!(net > 0)) { toast("اكتب مبلغ أكبر من صفر"); break; }
      const isRental = d.type === "out" && d.category === "إيجار";
      if (isRental && d.rentalEnd < d.rentalStart) { toast("نهاية الإيجار قبل بدايته"); break; }
      await act(async () => {
        await actions.saveEntry(modal.id, {
          projectId: d.projectId || null, type: d.type,
          category: d.type === "in" ? "دفعة" : d.category,
          party: d.party, item: d.item, qty: parseNumber(d.qty), unit: d.unit,
          unitPrice: parseNumber(d.unitPrice), amountNet: round2(net),
          vatRate: d.vatRate, amountTotal: parseNumber(d.amountTotal) > 0 ? round2(parseNumber(d.amountTotal)) : round2(net * (1 + d.vatRate / 100)),
          paid: d.paid, entryDate: d.entryDate, note: d.note,
          rentalStart: isRental ? d.rentalStart : "", rentalEnd: isRental ? d.rentalEnd : "",
          rentalDailyRate: isRental ? parseNumber(d.rentalDailyRate) : 0,
        });
        const pid2 = d.projectId || null; modal = null;
        toast(await savePendingAiFile(pid2, "invoice", { vendor: d.party, docDate: d.entryDate, total: parseNumber(d.amountTotal) || round2(net * (1 + d.vatRate / 100)) }) ? "اتحفظت الحركة ✔" : "الحركات اتسجلت، لكن تعذّر حفظ ملف الفاتورة");
      });
      break;
    }
    case "delete-entry":
      if (confirm("متأكد إنك عايز تحذف الحركة دي؟"))
        await act(async () => { await actions.deleteEntry(id); modal = null; toast("اتحذفت"); });
      break;
    case "toggle-paid": {
      const e = S.data.entries.find((x) => x.id === id);
      await act(async () => { await actions.setEntryPaid(e, !e.paid); modal = null; });
      break;
    }
    case "save-project": {
      const d = readProjectDraft();
      if (!d.name) { toast("اكتب اسم المشروع"); break; }
      await act(async () => {
        const pid = await actions.saveProject(modal.id, {
          name: d.name, client: d.client, city: d.city, scope: d.scope,
          contractValue: parseNumber(d.contractValue), contractDate: d.contractDate,
          paymentVat: d.paymentVat, costBudget: parseNumber(d.costBudget), terms: d.terms,
          payments: d.payments.filter((y) => y.description || parseNumber(y.pct) || parseNumber(y.amount))
            .map((y) => ({ id: y.id || null, description: y.description || "دفعة",
              pct: parseNumber(y.pct), amount: parseNumber(y.amount),
              collectedEntryId: y.collectedEntryId || null })),
          boq: d.boq.filter((b) => b.name).map((b) => ({ name: b.name, unit: b.unit,
            qty: parseNumber(b.qty), unitPrice: parseNumber(b.unitPrice) })),
          budgets: d.budgets.filter((b) => parseNumber(b.amount) > 0)
            .map((b) => ({ category: b.category, amount: parseNumber(b.amount) })),
        });
        modal = null; S.projectId = pid; S.view = "project"; toast("اتحفظ المشروع");
      });
      break;
    }
    case "delete-project":
      if (confirm("حذف المشروع هيمسح كل حركاته ودفعاته. متأكد؟"))
        await act(async () => { await actions.deleteProject(id); S.view = "projects"; toast("اتحذف المشروع"); });
      break;
    case "toggle-project": {
      const p = S.data.projects.find((x) => x.id === id);
      await act(() => actions.toggleProjectStatus(p));
      break;
    }
    case "collect": {
      const p = S.data.projects.find((x) => x.id === S.projectId);
      const y = S.data.payments.find((x) => x.id === id);
      const el = document.getElementById("pa-" + id);
      const msg = document.getElementById("pm-" + id);
      const left = payLeft(S.data, p, y);
      const amt = el && el.value.trim() !== "" ? parseNumber(el.value) : left;
      if (!(amt > 0)) { if (msg) msg.textContent = "اكتب مبلغ صحيح"; break; }
      if (amt > left + 0.01) { if (msg) msg.textContent = "المبلغ أكبر من المتبقي (" + fmt(left) + ")"; break; }
      await act(async () => { await actions.collectPayment(p, y, amt); toast("اتحصّلت الدفعة واتسجلت مستخلص"); });
      break;
    }
    case "undo-collect": {
      const y = S.data.payments.find((x) => x.id === id);
      await act(async () => { await actions.undoCollectPayment(y); toast("اتلغى التحصيل"); });
      break;
    }
    case "csv-project":
      downloadCsv("تكلفة-المشروع.csv",
        S.data.entries.filter((e) => e.project_id === id && e.type === "out")); break;
    case "set-cat-budget": {
      const pid = $("#bp")?.value, cat = $("#bc")?.value, val = parseNumber($("#bv")?.value);
      if (!(val > 0)) { toast("اكتب ميزانية البند"); break; }
      await act(async () => {
        const proj = S.data.projects.find((x) => x.id === pid);
        const budgets = S.data.categoryBudgets.filter((b) => b.project_id === pid)
          .filter((b) => b.category !== cat)
          .map((b) => ({ category: b.category, amount: b.amount }));
        budgets.push({ category: cat, amount: val });
        await actions.saveProject(pid, {
          name: proj.name, client: proj.client, city: proj.city, scope: proj.scope,
          contractValue: proj.contract_value, contractDate: proj.contract_date,
          paymentVat: proj.payment_vat, costBudget: proj.cost_budget, terms: proj.terms,
          payments: projectPayments(S.data, pid).map((y) => ({ id: y.id,
            description: y.description, pct: y.pct, amount: y.amount,
            collectedEntryId: y.collected_entry_id })),
          boq: S.data.boqItems.filter((b) => b.project_id === pid)
            .map((b) => ({ name: b.name, unit: b.unit, qty: b.qty, unitPrice: b.unit_price })),
          budgets,
        });
        toast("اتحفظت ميزانية البند");
      });
      break;
    }
    case "delete-entry-row":
      if (confirm("متأكد إنك عايز تحذف الحركة دي؟"))
        await act(async () => { await actions.deleteEntry(id); toast("اتحذفت"); });
      break;
    case "pk-toggle": {
      const l = document.getElementById(v + "L");
      if (l) {
        if (l.style.display === "none") {
          const type = $("#mf-type")?.value || "out";
          const cat = $("#mf-cat")?.value || categories()[0];
          l.innerHTML = pkListHtml(v, v === "mf-party" ? "party" : "item", cat, type);
          l.style.display = "block";
        } else l.style.display = "none";
      }
      break;
    }
    case "pk-pick": {
      const inp = document.getElementById(v);
      inp.value = el.dataset.name; inp.style.display = "none";
      document.getElementById(v + "T").textContent = el.dataset.name;
      document.getElementById(v + "L").style.display = "none";
      break;
    }
    case "pk-new": {
      const inp = document.getElementById(v);
      inp.value = ""; inp.style.display = "block";
      document.getElementById(v + "T").textContent = "اسم جديد (اكتبه تحت)";
      document.getElementById(v + "L").style.display = "none";
      inp.focus();
      break;
    }
    case "pk-del": {
      const cat = $("#mf-type")?.value === "in" ? "مستخلص" : ($("#mf-cat")?.value || categories()[0]);
      await act(async () => {
        await toggleSavedPreset(el.dataset.kind, cat, el.dataset.name, false);
        toast("اتحذف من القايمة");
      });
      break;
    }
    case "manual-add-cat": {
      const name = $("#mf-newcat")?.value.trim();
      if (!name) { toast("اكتب اسم البند الجديد"); break; }
      if (categories().includes(name)) { toast("البند ده موجود أصلاً"); break; }
      await act(async () => { await actions.addCategory(name); toast("اتضاف البند"); });
      break;
    }
    case "manual-save": {
      const g = (sel) => $(sel)?.value ?? "";
      const type = g("#mf-type"), cat = g("#mf-cat");
      const msg = $("#mf-msg");
      const qty = parseNumber(g("#mf-qty")), price = parseNumber(g("#mf-unitprice"));
      const vat = Number(g("#mf-vat")) || 0;
      let net = parseNumber(g("#mf-net")), total = parseNumber(g("#mf-total"));
      if (!(net > 0) && qty > 0 && price > 0) net = round2(qty * price);
      if (!(total > 0) && net > 0) total = round2(net * (1 + vat / 100));
      if (!(net > 0)) { if (msg) msg.textContent = "اكتب سعر الوحدة والكمية، أو المبلغ"; break; }
      const rent = type === "out" && cat === "إيجار";
      if (rent && !(qty > 0)) { if (msg) msg.textContent = "الكمية مطلوبة للإيجار"; break; }
      if (rent && (!g("#mf-rstart") || !g("#mf-rend") || g("#mf-rend") < g("#mf-rstart"))) {
        if (msg) msg.textContent = "اكتب بداية ونهاية الإيجار (النهاية بعد البداية أو نفس اليوم)"; break; }
      await act(async () => {
        await actions.saveEntry(null, {
          projectId: g("#mf-project") || null, type,
          category: type === "in" ? "دفعة" : cat,
          party: g("#mf-party").trim(), item: g("#mf-item").trim(),
          qty, unit: g("#mf-unit").trim(), unitPrice: price,
          amountNet: round2(net), vatRate: vat, amountTotal: round2(total),
          paid: g("#mf-paid") === "1", entryDate: g("#mf-date") || todayISO(),
          note: g("#mf-note").trim(),
          rentalStart: rent ? g("#mf-rstart") : "", rentalEnd: rent ? g("#mf-rend") : "",
          rentalDailyRate: rent ? parseNumber(g("#mf-rdaily")) : 0,
        });
        toast("اتحفظت الحركة");
      });
      break;
    }
    case "renew-rental": {
      const e = S.data.entries.find((x) => x.id === id);
      await act(async () => { await actions.renewRental(e); modal = null; toast("اتجدد الإيجار لفترة جديدة"); });
      break;
    }
    case "return-rental": {
      const e = S.data.entries.find((x) => x.id === id);
      const qtyText = prompt(`كمية الاسترجاع من أصل ${e.qty}؟ (الاسترجاع الجزئي بيجدد الباقي تلقائياً)`, String(e.qty));
      if (qtyText === null) break;
      await act(async () => {
        await actions.returnRental(e, parseNumber(qtyText)); modal = null; toast("اتسجل الاسترجاع");
      });
      break;
    }
    case "copy-invite":
      try { await navigator.clipboard.writeText(S.workspace.invite_code); toast("اتنسخ كود الدعوة"); }
      catch { toast(`كود الدعوة: ${S.workspace.invite_code}`); }
      break;
    case "save-company":
      await act(async () => {
        await actions.saveSettings($("#set-company").value.trim(),
          $("#set-subtitle").value.trim(), S.data.settings?.zakat || {});
        toast("اتحفظ اسم الشركة");
      });
      break;
    case "add-category": {
      const name = $("#new-category").value.trim();
      if (!name) { toast("اكتب اسم البند"); break; }
      if (categories().includes(name)) { toast("البند ده موجود أصلاً"); break; }
      await act(async () => { await actions.addCategory(name); toast("اتضاف البند"); });
      break;
    }
    case "del-category":
      if (confirm("حذف البند مش هيمسح الحركات القديمة. متأكد؟"))
        await act(() => actions.deleteCategory(id));
      break;
    case "save-zakat": {
      const r = S.report, key = `${r.zakatProjectId || "all"}|${r.zakatYear}`;
      const profitText = $("#z-profit").value.trim();
      const inputs = {
        equity: parseNumber($("#z-equity").value),
        longTermLiabilities: parseNumber($("#z-liab").value),
        fixedAssets: parseNumber($("#z-assets").value),
        adjustedProfit: profitText === "" ? null : parseNumber(profitText),
        saudiPct: parseNumber($("#z-saudi").value) || 100,
        hijri: $("#z-hijri .on")?.dataset.v === "1",
      };
      await act(async () => {
        await actions.saveSettings(S.data.settings?.company_name || "المحاسب الذكي",
          S.data.settings?.company_subtitle || "",
          { ...(S.data.settings?.zakat || {}), [key]: inputs });
        toast("اتحفظت مدخلات الزكاة");
      });
      break;
    }
    case "csv-all": downloadCsv("mohaseb-entries.csv",
      [...S.data.entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date))); break;
    case "csv-period": {
      const range = periodRange(S.period, todayISO());
      downloadCsv("mohaseb-period.csv", S.data.entries.filter((e) => inPeriod(e, range)
        && (S.report.projectId === "all" || e.project_id === S.report.projectId)));
      break;
    }
    case "csv-party":
      downloadCsv("mohaseb-statement.csv", S.data.entries.filter((e) =>
        (S.report.party === "__all" || e.party === S.report.party) && ((S.report.stmtItem||"__all")==="__all" || e.item === S.report.stmtItem)
        && (S.report.projectId === "all" || e.project_id === S.report.projectId))
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date))); break;
    case "csv-vat": downloadCsv("mohaseb-vat.csv", vatEntries()); break;
    case "vat-clear-range":
      S.report.vatFrom = ""; S.report.vatTo = ""; render(); break;
    case "print": await printCurrent("main.wrap", "Strucon-تقرير"); break;
    case "reset-demo": setDemo(); S.view = "home"; render(); toast("رجعنا للبيانات التجريبية الأصلية"); break;
    case "account-sheet": modal = { kind: "account" }; render(); break;
    case "sign-out": await actions.signOut(); break;
    case "auth-submit": await authSubmit(); break;
    case "ai-ask": await aiAsk(); break;
    case "ai-ready": {
      if (aiAvailable()) { const box = $("#ai-q"); if (box) { box.value = v; await aiAsk(); } }
      else { S.question = v; render(); }
      break;
    }
    case "ai-mic": toggleMic(); break;
    case "ai-doc-type": S.aiUploadHint = v; render(); break;
    case "ai-upload": aiPickFile(v, false); break;
    case "ai-camera": aiPickFile(v, true); break;
    case "settle-entry": {
      const e = S.data.entries.find((x) => x.id === id);
      if (e) await act(async () => { await actions.setEntryPaid(e, true);
        toast(e.type === "in" ? "اتسجل القبض ✔" : "اتسجل السداد ✔"); });
      break;
    }
    case "new-invoice": openInvoiceModal(el.dataset.p || null); break;
    case "add-inv-line": readInvoiceDraft();
      modal.draft.lines.push(blankInvLine(modal.draft.lines.at(-1)?.category)); render(); break;
    case "del-inv-line": readInvoiceDraft();
      modal.draft.lines.splice(Number(el.dataset.i), 1); render(); break;
    case "invoice-review": {
      const d = readInvoiceDraft();
      const valid = d.lines.filter((l) => invLineNet(l) > 0);
      if (!valid.length) { toast("اكتب بند واحد على الأقل بمبلغ أكبر من صفر"); break; }
      modal.step = "review"; render(); break;
    }
    case "invoice-back": modal.step = "edit"; render(); break;
    case "save-invoice": {
      const d = modal.draft;
      const lines = d.lines.map((l) => ({ ...l, amountNet: invLineNet(l) }))
        .filter((l) => l.amountNet > 0);
      if (!lines.length) { toast("مفيش بنود بمبلغ"); break; }
      await act(async () => {
        const n = await actions.saveInvoiceLines(d, lines);
        const gross = round2(sumBy(lines, (l) => l.amountNet) * (1 + d.vatRate / 100));
        modal = null;
        toast(await savePendingAiFile(d.projectId || null, "invoice",
          { vendor: d.party, docDate: d.entryDate, total: gross })
          ? `اتحفظت الفاتورة: ${n} بند كحركات مستقلة ✔`
          : "اتحفظت بنود الفاتورة، لكن تعذّر حفظ ملف الفاتورة");
      });
      break;
    }
    case "pick-attachment": {
      const pid = el.dataset.p || "";
      $(`#att-file-${pid || "all"}`)?.click();
      break;
    }
    case "open-attachment": {
      const a = (S.data.attachments || []).find((x) => x.id === id);
      if (!a) break;
      try {
        const url = await actions.attachmentUrl(a);
        if (!url) { toast("الملف ده عينة تجريبية، مفيش ملف حقيقي وراه"); break; }
        try {
          const resp = await fetch(url);
          if (!resp.ok) throw new Error("fetch failed");
          const blob = await resp.blob();
          const ext = (a.file_name || "").split(".").pop() || "pdf";
          const fname = (a.vendor ? a.vendor + "." + ext : a.file_name || "فاتورة.pdf");
          await shareOrDownloadFile(blob, fname, fname);
        } catch { window.open(url, "_blank", "noopener"); }
      } catch (e) { toast(e.message || "تعذّر فتح الملف"); }
      break;
    }
    case "del-attachment": {
      const a = (S.data.attachments || []).find((x) => x.id === id);
      if (a && confirm(`حذف «${a.file_name}» من الأرشيف؟`))
        await act(async () => { await actions.deleteAttachment(a); toast("اتحذف الملف من الأرشيف"); });
      break;
    }
    case "save-preset-party": case "save-preset-item": {
      const d = readEntryDraft();
      const kind = actName === "save-preset-party" ? "party" : "item";
      const name = kind === "party" ? d.party : d.item;
      if (!name) { toast("اكتب الاسم الأول"); break; }
      await act(async () => {
        await toggleSavedPreset(kind, d.category, name, true);
        toast(`اتحفظ «${name}» في الأسماء الجاهزة وهيتزامن مع زميلك`);
      });
      break;
    }
    case "del-preset-party": case "del-preset-item": {
      readEntryDraft();
      const kind = actName === "del-preset-party" ? "party" : "item";
      await act(async () => {
        await toggleSavedPreset(kind, modal.draft.category, v, false);
        toast(`اتحذف «${v}» من الأسماء المحفوظة`);
      });
      break;
    }
    case "del-saved-preset": {
      const [kind, category, name] = [el.dataset.kind, el.dataset.cat, v];
      if (confirm(`حذف «${name}» من الأسماء المحفوظة؟`))
        await act(async () => { await toggleSavedPreset(kind, category, name, false); toast("اتحذف"); });
      break;
    }
    case "preset-party": readEntryDraft(); modal.draft.party = v; render(); break;
    case "preset-item": readEntryDraft(); modal.draft.item = v; render(); break;
    case "receipt": S.receiptId = id; modal = null; render(); break;
    case "close-receipt": S.receiptId = null; render(); break;
    case "print-receipt": await printCurrent(".receipt", "Strucon-إيصال"); break;
    case "ai-save-key": aiSaveKey(); break;
    case "ai-clear-key": aiClearKey(); break;
    case "ws-create": await workspaceCreate(); break;
    case "ws-join": await workspaceJoin(); break;
  }
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "project-q") {
    S.projectFilter.q = ev.target.value;
    const pos = ev.target.selectionStart;
    render();
    const q = $("#project-q"); q.focus(); q.setSelectionRange(pos, pos);
  }
  if (ev.target.id === "entry-q") {
    S.entryFilter.q = ev.target.value;
    const pos = ev.target.selectionStart;
    render();
    const q = $("#entry-q"); q.focus(); q.setSelectionRange(pos, pos);
  }
  if (modal?.kind === "invoice" && ev.target.classList?.contains("inv-calc")) {
    const d = modal.draft;
    let netSum = 0;
    d.lines.forEach((l, i) => {
      const q = parseNumber($(`#inv-qty-${i}`)?.value);
      const pr = parseNumber($(`#inv-price-${i}`)?.value);
      const netEl = $(`#inv-net-${i}`);
      if ((ev.target.id === `inv-qty-${i}` || ev.target.id === `inv-price-${i}`)
          && q > 0 && pr > 0 && netEl) netEl.value = round2(q * pr);
      const net = q > 0 && pr > 0 ? round2(q * pr) : round2(parseNumber(netEl?.value));
      netSum += net;
      const lt = $(`#inv-linetotal-${i}`); if (lt) lt.textContent = money(net);
    });
    const vat = round2(netSum * d.vatRate / 100);
    if ($("#inv-sum-net")) $("#inv-sum-net").textContent = money(round2(netSum));
    if ($("#inv-sum-vat")) $("#inv-sum-vat").textContent = money(vat);
    if ($("#inv-sum-gross")) $("#inv-sum-gross").textContent = money(round2(netSum + vat));
  }
  if (["mf-qty","mf-unitprice","mf-net","mf-total"].includes(ev.target.id)) {
    const vat = Number($("#mf-vat")?.value) || 0;
    const qty = parseNumber($("#mf-qty")?.value), price = parseNumber($("#mf-unitprice")?.value);
    if (ev.target.id === "mf-qty" || ev.target.id === "mf-unitprice") {
      if (qty > 0 && price > 0) { const net = round2(qty * price);
        $("#mf-net").value = net; $("#mf-total").value = round2(net * (1 + vat / 100)); }
    } else if (ev.target.id === "mf-net") {
      const net = parseNumber(ev.target.value);
      $("#mf-total").value = net > 0 ? round2(net * (1 + vat / 100)) : "";
    } else {
      const total = parseNumber(ev.target.value);
      $("#mf-net").value = total > 0 ? round2(total / (1 + vat / 100)) : "";
    }
    const rt = $("#mf-rtot");
    if (rt && $("#mf-rstart")?.value && $("#mf-rend")?.value)
      rt.textContent = "مدة الإيجار: " + (diffDays($("#mf-rstart").value, $("#mf-rend").value) + 1) + " يوم";
  }
  if (["f-qty", "f-unitprice", "f-net", "f-total"].includes(ev.target.id) && modal?.kind === "entry") {
    const rate = modal.draft.vatRate || 0;
    const qty = parseNumber($("#f-qty").value), price = parseNumber($("#f-unitprice").value);
    if (ev.target.id === "f-qty" || ev.target.id === "f-unitprice") {
      if (qty > 0 && price > 0) {
        const net = round2(qty * price);
        $("#f-net").value = net; $("#f-total").value = round2(net * (1 + rate / 100));
      }
    } else if (ev.target.id === "f-net") {
      const net = parseNumber(ev.target.value);
      $("#f-total").value = net > 0 ? round2(net * (1 + rate / 100)) : "";
      if (qty > 0 && net > 0) $("#f-unitprice").value = round2(net / qty);
    } else if (ev.target.id === "f-total") {
      const total = parseNumber(ev.target.value);
      const net = total > 0 ? round2(total / (1 + rate / 100)) : 0;
      $("#f-net").value = net || "";
      if (qty > 0 && net > 0) $("#f-unitprice").value = round2(net / qty);
    }
  }
});
document.addEventListener("change", (ev) => {
  const id = ev.target.id;
  if (id.startsWith("att-file-")) {
    const f = ev.target.files?.[0]; const pid = ev.target.dataset.project || "";
    ev.target.value = "";
    if (!f) return;
    const kind = $(`#att-kind-${pid || "all"}`)?.value || "invoice";
    act(async () => {
      await actions.uploadAttachment(pid || null, f, kind);
      toast("اترفع الملف واتحفظ في أرشيف المشروع ✔");
    });
    return;
  }
  if (id === "ai-file" || id === "ai-cam") { const f = ev.target.files?.[0]; ev.target.value = ""; if (f) aiExtractFile(f); return; }
  if (id === "period-from") { S.periodCustom.from = ev.target.value; S.period = "custom"; render(); }
  if (id === "period-to") { S.periodCustom.to = ev.target.value; S.period = "custom"; render(); }
  if (id === "entry-project") { S.entryFilter.projectId = ev.target.value; render(); }
  if (id === "dash-period") { S.period = ev.target.value; render(); }
  if (id === "dash-project") { S.dashProject = ev.target.value; render(); }
  if (id === "project-status-sel") { S.projectFilter.status = ev.target.value; render(); }
  if (id === "inv-project") { S.invProject = ev.target.value; render(); }
  if (id === "rep-type") { S.period = ev.target.value; render(); }
  if (id === "mf-type" || id === "mf-cat") {
    const type = $("#mf-type")?.value, catEl = $("#mf-cat");
    if (id === "mf-type" && catEl) {
      catEl.innerHTML = type === "in" ? "<option>دفعة</option>"
        : categories().map((c) => `<option>${esc(c)}</option>`).join("")
          + '<option value="__newcat">+ بند جديد (اكتب)</option>';
    }
    const nb = $("#mf-newcat-box");
    if (nb) nb.style.display = catEl?.value === "__newcat" ? "block" : "none";
    const rb = $("#mf-rentbox");
    if (rb) rb.style.display = type !== "in" && catEl?.value === "إيجار" ? "block" : "none";
    pkRefresh();
  }
  if (id === "mf-vat") {
    const net = parseNumber($("#mf-net")?.value), vat = Number(ev.target.value) || 0;
    if (net > 0 && $("#mf-total")) $("#mf-total").value = round2(net * (1 + vat / 100));
  }
  if (id === "rep-project") { S.report.projectId = ev.target.value; render(); }
  if (id === "rep-party") { S.report.party = ev.target.value; S.report.stmtItem = "__all"; render(); }
  if (id === "rep-stmt-item") { S.report.stmtItem = ev.target.value; render(); }
  if (id === "rep-stmt-project") { S.report.stmtProjectId = ev.target.value; S.report.party = ""; S.report.stmtItem = "__all"; render(); }
  if (id === "vat-year") { S.report.vatYear = Number(ev.target.value); render(); }
  if (id === "vat-quarter") { S.report.vatQuarter = ev.target.value; render(); }
  if (id === "zakat-year") { S.report.zakatYear = Number(ev.target.value); render(); }
  if (id === "zakat-project") { S.report.zakatProjectId = ev.target.value; render(); }
  if (id === "vat-month") { S.report.vatMonth = ev.target.value; render(); }
  if (id === "vat-type") { S.report.vatType = ev.target.value; render(); }
  if (id === "vat-paid") { S.report.vatPaid = ev.target.value; render(); }
  if (id === "vat-ratef") { S.report.vatRateF = ev.target.value; render(); }
  if (id === "vat-from") { S.report.vatFrom = ev.target.value; render(); }
  if (id === "vat-to") { S.report.vatTo = ev.target.value; render(); }
  if (id === "f-category" && modal?.kind === "entry") {
    readEntryDraft(); modal.draft.category = ev.target.value; render();
  }
});

/* ---------- الدخول ومساحة الشغل ---------- */
async function authSubmit() {
  const mode = $("#auth-mode")?.dataset.mode || "in";
  const email = $("#auth-email").value.trim();
  const pass = $("#auth-pass").value;
  const name = $("#auth-name")?.value.trim() || "";
  try { localStorage.setItem("strucon-remember", $("#auth-remember")?.checked ? "1" : "0"); } catch {}
  S.authError = ""; S.authMsg = "";
  if (!email || !pass) { S.authError = "اكتب الإيميل وكلمة السر."; render(); return; }
  S.busy = true; render();
  try {
    if (mode === "up") {
      const { data, error } = await S.sb.auth.signUp({
        email, password: pass, options: { data: { display_name: name } },
      });
      if (error) throw error;
      if (!data.session) {
        S.authMsg = "اتعمل الحساب. افتح إيميلك واضغط رابط التأكيد، وبعدين سجل دخول هنا.";
        S.busy = false; render(); return;
      }
    } else {
      const { error } = await S.sb.auth.signInWithPassword({ email, password: pass });
      if (error) throw error;
    }
    // onAuthStateChange هيكمل الباقي
  } catch (e) {
    S.authError = /invalid login/i.test(e.message || "")
      ? "الإيميل أو كلمة السر مش صح، أو الحساب لسه ما اتأكدش من الإيميل."
      : (e.message || "حصلت مشكلة في الدخول، جرب تاني.");
    S.busy = false; render();
  }
}
async function workspaceCreate() {
  const name = $("#ws-name")?.value.trim() || "المحاسب الذكي";
  S.authError = ""; S.busy = true; render();
  try {
    const { data, error } = await S.sb.rpc("create_workspace", { ws_name: name });
    if (error) throw error;
    S.workspace = data;
    await loadData(); subscribeRealtime(); S.view = "home";
    toast(`اتعملت مساحة الشغل، كود الدعوة ${data.invite_code}`);
  } catch (e) { S.authError = e.message || "تعذّر إنشاء مساحة الشغل."; }
  S.busy = false; render();
}
async function workspaceJoin() {
  const code = ($("#ws-code")?.value || "").trim().toUpperCase();
  S.authError = ""; S.busy = true; render();
  try {
    if (code.length !== 6) throw new Error("كود الدعوة 6 حروف وأرقام.");
    const { data, error } = await S.sb.rpc("join_workspace", { code });
    if (error) throw new Error(/كود/.test(error.message) ? error.message : "كود الدعوة مش صح، اتأكد منه من زميلك.");
    S.workspace = data;
    await loadData(); subscribeRealtime(); S.view = "home";
    toast("انضميت لمساحة الشغل، بياناتكم بقت مشتركة");
  } catch (e) { S.authError = e.message; }
  S.busy = false; render();
}

/* ---------- البداية ---------- */
async function init() {
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    // كسر كاش النسخ القديمة نهائياً: إلغاء أي SW قديم، مسح كاشاته،
    // ثم تسجيل sw.js?v=70. إعادة التحميل مرة واحدة بس في الجلسة.
    const SW_VERSION = "v70", SW_CACHE = "mohaseb-v70";
    let swReloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (swReloaded || sessionStorage.getItem("sw-reloaded-" + SW_VERSION)) return;
      swReloaded = true;
      sessionStorage.setItem("sw-reloaded-" + SW_VERSION, "1");
      location.reload();
    });
    (async () => {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        let hadOld = false;
        for (const reg of regs) {
          const url = (reg.active || reg.waiting || reg.installing)?.scriptURL || "";
          if (!url.includes("sw.js?" + SW_VERSION)) { hadOld = true; await reg.unregister(); }
        }
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.filter((k) => k !== SW_CACHE).map((k) => caches.delete(k)));
        }
        const reg = await navigator.serviceWorker.register("sw.js?" + SW_VERSION, { updateViaCache: "none" });
        await reg.update().catch(() => {});
        // لو كان في SW قديم مسيطر على الصفحة، إعادة تحميل واحدة
        // عشان الجديد يسيطر والملفات الجديدة تتحمل من الشبكة
        if (hadOld && navigator.serviceWorker.controller &&
            !sessionStorage.getItem("sw-reloaded-" + SW_VERSION)) {
          sessionStorage.setItem("sw-reloaded-" + SW_VERSION, "1");
          location.reload();
        }
      } catch (_) {}
    })();
  }
  if (!isConfigured() || !window.supabase?.createClient) {
    if (isConfigured() && !window.supabase?.createClient)
      console.warn("مكتبة Supabase ما اتحملتش، شغال تجريبي مؤقتاً");
    setDemo(); render(); return;
  }
  S.mode = "real";
  const authStorage = {
    getItem: (k) => { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } },
    setItem: (k, v) => { try { (localStorage.getItem("strucon-remember") === "0" ? sessionStorage : localStorage).setItem(k, v); } catch {} },
    removeItem: (k) => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch {} },
  };
  S.sb = window.supabase.createClient(cfg.SUPABASE_URL.trim(), cfg.SUPABASE_ANON_KEY.trim(), {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: authStorage },
  });
  S.sb.auth.onAuthStateChange(async (_event, session) => {
    S.busy = false;
    if (!session) {
      S.user = null; S.workspace = null; S.data = null; S.loading = false; render();
      return;
    }
    S.user = { id: session.user.id, email: session.user.email,
      name: session.user.user_metadata?.display_name || "" };
    try { await loadWorkspace(); }
    catch (e) { S.authError = e.message || "تعذّر تحميل بياناتك."; }
    S.loading = false; render();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && S.mode === "real" && S.workspace)
      scheduleLoad();
  });
}
init();

/* خطافات اختبار آلي (مش بتأثر على الاستخدام) */
window.MOHASEB = { S, actions, stats, collectPayment: actions.collectPayment,
  saveEntry: actions.saveEntry, demoData, setDemo, render, assistantAnswer, entriesCsv,
  parseAiJson, normalizeEntryDraft, normalizeProjectDraft, normalizeInvoiceDraft, applyAiInvoiceDraft, aiSummary,
  aiCall, edgeAiCall, aiAvailable, pdfToImageDataUrls, aiExtractFile, aiChatCard,
  viewReports, viewProject, viewEntries, openInvoiceModal, invoiceModalHtml, readInvoiceDraft,
  invLineNet, vatEntries, customPresets, toggleSavedPreset, archiveSection,
  saveInvoiceLines: actions.saveInvoiceLines, getModal: () => modal };
