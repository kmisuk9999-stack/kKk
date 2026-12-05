/* Ledger — document model.
   Pure functions only: totals, numbering, formatting, validation.
   Kept free of DOM so the maths can be checked on its own. */

export const CURRENCIES = [
  { code: "USD", name: "US dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British pound" },
  { code: "CAD", name: "Canadian dollar" },
  { code: "AUD", name: "Australian dollar" },
  { code: "NZD", name: "New Zealand dollar" },
  { code: "CHF", name: "Swiss franc" },
  { code: "SEK", name: "Swedish krona" },
  { code: "NOK", name: "Norwegian krone" },
  { code: "DKK", name: "Danish krone" },
  { code: "PLN", name: "Polish złoty" },
  { code: "JPY", name: "Japanese yen" },
  { code: "KRW", name: "Korean won" },
  { code: "CNY", name: "Chinese yuan" },
  { code: "HKD", name: "Hong Kong dollar" },
  { code: "SGD", name: "Singapore dollar" },
  { code: "INR", name: "Indian rupee" },
  { code: "AED", name: "UAE dirham" },
  { code: "ZAR", name: "South African rand" },
  { code: "BRL", name: "Brazilian real" },
  { code: "MXN", name: "Mexican peso" }
];

const DECIMALS = {
  JPY: 0, KRW: 0, CLP: 0, ISK: 0, VND: 0, HUF: 0, TWD: 0, KWD: 3, BHD: 3, OMR: 3
};

export function decimalsFor(code) {
  if (Object.prototype.hasOwnProperty.call(DECIMALS, code)) return DECIMALS[code];
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code })
      .resolvedOptions().maximumFractionDigits;
  } catch (_) {
    return 2;
  }
}

export function money(value, code, opts = {}) {
  const d = decimalsFor(code);
  const n = Number.isFinite(Number(value)) ? Number(value) : 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: opts.min == null ? d : opts.min,
      maximumFractionDigits: d
    }).format(n);
  } catch (_) {
    return n.toFixed(d);
  }
}

export function num(value) {
  const n = typeof value === "number" ? value : parseFloat(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function round(value, decimals = 2) {
  const f = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * f) / f;
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export const KIND = {
  invoice: { label: "Invoice", labelLower: "invoice", prefix: "INV", due: "Due date", total: "Amount due" },
  quote: { label: "Quote", labelLower: "quote", prefix: "QUO", due: "Valid until", total: "Quote total" },
  credit: { label: "Credit note", labelLower: "credit note", prefix: "CRN", due: "Reference date", total: "Credit total" }
};

export function kindOf(doc) {
  return KIND[doc.type] || KIND.invoice;
}

export function computeTotals(doc) {
  const code = doc.currency || "USD";
  const d = decimalsFor(code);
  const items = (doc.items || []).map((it) => {
    const qty = num(it.qty);
    const rate = num(it.rate);
    return {
      ...it,
      qty,
      rate,
      amount: round(qty * rate, d)
    };
  });

  const subtotal = round(items.reduce((sum, it) => sum + it.amount, 0), d);
  const mode = doc.discount && doc.discount.mode ? doc.discount.mode : "none";
  const rawDiscount = num(doc.discount && doc.discount.value);
  let discount = 0;
  if (mode === "percent") {
    discount = round(subtotal * (clamp(rawDiscount, 0, 100) / 100), d);
  } else if (mode === "amount") {
    discount = round(clamp(rawDiscount, 0, subtotal), d);
  }

  const net = round(subtotal - discount, d);
  const taxRate = clamp(num(doc.taxRate), 0, 100);
  const rate = taxRate / 100;
  let tax = 0;
  let total = 0;
  if (doc.taxInclusive) {
    tax = rate > 0 ? round(net - net / (1 + rate), d) : 0;
    total = round(net + num(doc.fee), d);
  } else {
    tax = round(net * rate, d);
    total = round(net + tax + num(doc.fee), d);
  }

  const paid = round(Math.max(0, num(doc.paid)), d);
  const balance = round(total - paid, d);

  return {
    items,
    count: items.length,
    subtotal,
    discount,
    net,
    tax,
    taxRate,
    total,
    fee: round(num(doc.fee), d),
    paid,
    balance,
    decimals: d,
    currency: code,
    discountLabel: mode === "percent" ? `${clamp(rawDiscount, 0, 100)}%` : mode === "amount" ? "fixed" : ""
  };
}

export function todayISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso, days) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
  return dt.toISOString().slice(0, 10);
}

export function formatISODate(iso, style = "medium") {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const opts = style === "short"
    ? { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }
    : { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat("en-GB", opts).format(dt);
}

export function nextNumber(docs, type, issueDate) {
  const prefix = kindOf({ type }).prefix;
  const year = String(issueDate || todayISO()).slice(0, 4);
  const re = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let max = 0;
  (docs || []).forEach((doc) => {
    const m = re.exec(String(doc.number || "").trim());
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return `${prefix}-${year}-${String(max + 1).padStart(3, "0")}`;
}

export function displayStatus(doc, today = todayISO()) {
  if (doc.status === "void") return "void";
  if (doc.status === "paid") return "paid";
  if (doc.status === "draft") return "draft";
  const t = computeTotals(doc);
  if (t.balance <= 0 && t.total > 0) return "paid";
  if (doc.type === "invoice" && doc.dueDate && doc.dueDate < today && t.balance > 0) return "overdue";
  return doc.status || "sent";
}

export function validate(doc, docs = []) {
  const out = [];
  const totals = computeTotals(doc);
  const push = (level, text) => out.push({ level, text });

  if (!String(doc.from && doc.from.name || "").trim()) push("error", "Add your business name");
  if (!String(doc.to && doc.to.name || "").trim()) push("error", "Add who this is for");
  if (!String(doc.number || "").trim()) push("error", "Add a document number");
  else {
    const dup = docs.some((d) => d.number === doc.number && d.savedAt && d.id !== doc.id);
    if (dup) push("warn", `Number ${doc.number} is already in the register`);
  }
  if (doc.dueDate && doc.issueDate && doc.dueDate < doc.issueDate) push("warn", "Due date is before the issue date");
  if (totals.total <= 0) push("warn", "The total is zero — add a line or a rate");
  const badLine = totals.items.find((it) => it.qty < 0 || it.rate < 0);
  if (badLine) push("error", "A line has a negative quantity or rate");
  const noDesc = totals.items.find((it) => !String(it.description || "").trim() && it.amount !== 0);
  if (noDesc) push("warn", "A line has an amount but no description");
  if (totals.paid > totals.total) push("warn", "The deposit is larger than the total");
  if (num(doc.taxRate) > 0 && totals.net === 0) push("warn", "Tax rate set but the subtotal is zero");
  if (!String(doc.payment || "").trim()) push("info", "Add payment details so the client knows where to send money");
  if (!String(doc.to && doc.to.address || "").trim()) push("info", "Add the client's billing address");
  return out;
}

export function makeBlank(overrides = {}) {
  const issue = todayISO();
  return Object.assign({
    id: "",
    type: "invoice",
    number: "",
    issueDate: issue,
    dueDate: addDays(issue, 30),
    currency: "USD",
    status: "draft",
    template: "modern",
    accent: "#1f3fd1",
    from: { name: "", tagline: "", email: "", phone: "", website: "", address: "", taxId: "" },
    to: { name: "", contact: "", email: "", address: "" },
    items: [{ description: "", qty: 1, rate: 0 }],
    discount: { mode: "none", value: 0 },
    fee: 0,
    taxLabel: "VAT",
    taxRate: 0,
    taxInclusive: false,
    paid: 0,
    po: "",
    project: "",
    payment: "",
    notes: "",
    terms: ""
  }, overrides);
}

export function makeExample() {
  const issue = todayISO();
  return makeBlank({
    number: "",
    issueDate: issue,
    dueDate: addDays(issue, 30),
    status: "draft",
    from: {
      name: "Northline Studio",
      tagline: "Brand & packaging design",
      email: "hello@northline.studio",
      phone: "+1 415 555 0142",
      website: "northline.studio",
      address: "2140 Bryant Street, Studio 4\nSan Francisco, CA 94110\nUnited States",
      taxId: "EIN 92-1844720"
    },
    to: {
      name: "Harbor & Co.",
      contact: "Dana Whitfield",
      email: "ap@harbor.co",
      address: "500 Terry Francois Blvd\nSan Francisco, CA 94158\nUnited States"
    },
    po: "PO-8814",
    project: "Spring catalogue",
    items: [
      { description: "Brand identity — logo, type system, colour, usage guide", qty: 1, rate: 3200 },
      { description: "Packaging design — three SKUs, dielines and print-ready artwork", qty: 1, rate: 1850 },
      { description: "Studio time — revisions and production support", qty: 6, rate: 120 }
    ],
    discount: { mode: "percent", value: 5 },
    taxLabel: "Sales tax",
    taxRate: 8.5,
    paid: 2000,
    payment: "Bank transfer — Northline Studio\nMercury Bank · Routing 121145307 · Account 8842 1709 66\nReference: the invoice number",
    notes: "Includes two rounds of revision per item. Source files hand over on final payment.",
    terms: "Net 30. Late payments carry 1.5% interest per month."
  });
}

export function toCSV(docs) {
  const head = ["Number", "Type", "Status", "Client", "Issued", "Due", "Currency", "Subtotal", "Discount", "Tax", "Total", "Paid", "Balance", "PO", "Project"];
  const rows = docs.map((doc) => {
    const t = computeTotals(doc);
    return [
      doc.number, doc.type, displayStatus(doc), doc.to && doc.to.name || "",
      doc.issueDate, doc.dueDate, t.currency,
      t.subtotal.toFixed(t.decimals), t.discount.toFixed(t.decimals), t.tax.toFixed(t.decimals),
      t.total.toFixed(t.decimals), t.paid.toFixed(t.decimals), t.balance.toFixed(t.decimals),
      doc.po || "", doc.project || ""
    ];
  });
  const esc = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [head, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
}
