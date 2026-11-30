import { config } from "./config.js";

/** Berilgan vaqtning loyiha vaqt zonasidagi sanasi: YYYY-MM-DD */
export function ymd(ts = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: config.tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ts));
}
export function hourNow() {
  return +new Intl.DateTimeFormat("en-GB", { timeZone: config.tz, hour: "2-digit", hour12: false }).format(new Date());
}
export function minuteNow() { return new Date().getUTCMinutes(); }
export function addDays(d, n) { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
/** Sana boshlanishi (zona bo'yicha) ms; Toshkent UTC+5 kabi DST'siz zonalar uchun aniq */
export function dayStartMs(d) {
  const guess = Date.parse(d + "T00:00:00Z");
  const off = tzOffsetMin(guess);
  return guess - off * 60000;
}
function tzOffsetMin(ts) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: config.tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ts)).map(x => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return Math.round((asUTC - ts) / 60000);
}

/** Davr nomidan sana oralig'i */
export function range(period = "7d") {
  const today = ymd();
  const map = {
    today: [today, today], yesterday: [addDays(today, -1), addDays(today, -1)],
    "3d": [addDays(today, -2), today], "7d": [addDays(today, -6), today], "14d": [addDays(today, -13), today],
    "30d": [addDays(today, -29), today], month: [today.slice(0, 8) + "01", today],
  };
  const [since, until] = map[period] || (/^\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}$/.test(period) ? period.split("_") : map["7d"]);
  return { since, until, fromMs: dayStartMs(since), toMs: dayStartMs(addDays(until, 1)) };
}
export const PERIOD_LABEL = { today: "Bugun", yesterday: "Kecha", "3d": "3 kun", "7d": "7 kun", "14d": "14 kun", "30d": "30 kun", month: "Shu oy" };

export const normPhone = s => { const d = String(s || "").replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
export const fmt = n => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const usd = n => !n || !isFinite(n) ? "—" : Math.abs(n) >= 100 ? "$" + fmt(n) : "$" + n.toFixed(2);
export const pct = n => n == null || !isFinite(n) ? "—" : (Math.round(n * 10) / 10).toString().replace(".", ",") + "%";
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const escHtml = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
