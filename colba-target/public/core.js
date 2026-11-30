// Colba Target — tahlil yadrosi. Server ham, Mini App (demo rejim) ham shu faylni ishlatadi.
// Hech qanday tashqi bog'liqliksiz: faqat oddiy massivlar ustida hisob.

export const fmt = n => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const usd = n => !n || !isFinite(n) ? "—" : Math.abs(n) >= 100 ? "$" + fmt(n) : "$" + n.toFixed(2);
export const pct = n => n == null || !isFinite(n) ? "—" : (Math.round(n * 10) / 10).toString().replace(".", ",") + "%";
const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);

/** Biznes iqtisodidan chegaralar */
export function targets(e) {
  const maxCPA = e.chk * e.mar / 100, tCPA = maxCPA * (1 - e.res / 100), maxCPL = maxCPA * e.cr / 100, auto = tCPA * e.cr / 100;
  return { maxCPA, tCPA, maxCPL, tCPL: e.cplOver > 0 ? e.cplOver : auto, auto, be: 100 / e.mar };
}

/** Agent qoidalari: bitta e'lon uchun verdikt */
export function verdict(m, T, { active = true } = {}) {
  const minS = Math.max(2 * T.tCPL, 5);
  if (!active) return { pr: 9, tag: "PAUZADA", c: "mut", why: "E'lon to'xtatilgan", act: "", k: "off" };
  if (m.leads === 0 && m.spend >= 3 * T.tCPL) return { pr: 0, tag: "P0 · AVTOSTOP", c: "bad", why: `${usd(m.spend)} sarflandi, ariza yo'q (≥ maqsaddan 3×)`, act: "E'lonni pauza qilish", k: "stop" };
  if (m.leads > 0 && m.spend >= minS && m.cpl > 2 * T.tCPL) return { pr: 0, tag: "P0 · PAUZA", c: "bad", why: `CPL ${usd(m.cpl)} — maqsaddan ${(m.cpl / T.tCPL).toFixed(1).replace(".", ",")}× yuqori`, act: "E'lonni pauza qilish, byudjet yetakchiga", k: "pause" };
  if (m.freq >= 4.5) return { pr: 0, tag: "P0 · KREATIV", c: "bad", why: `Chastota ${m.freq.toFixed(1)} — auditoriya charchagan`, act: "Kreativni almashtirish yoki auditoriyani kengaytirish", k: "cre" };
  if (m.won > 0 && m.cpa > T.maxCPA) return { pr: 1, tag: "P1 · ZARAR", c: "bad", why: `Sotuv narxi ${usd(m.cpa)} > maks. ${usd(T.maxCPA)}`, act: "Byudjetni 20% qisqartirish", k: "loss" };
  if (m.won === 0 && m.crm >= 15 && m.spend > T.maxCPA * 1.5) return { pr: 1, tag: "P1 · SOTMAYAPTI", c: "bad", why: `${usd(m.spend)} sarf, ${m.crm} ta lid, lekin 0 sotuv`, act: "Pauza yoki auditoriya/taklifni o'zgartirish", k: "nosale" };
  if (m.spend < minS) return { pr: 8, tag: "KUTAMIZ", c: "mut", why: `Atigi ${usd(m.spend)} — baholashga erta`, act: "", k: "wait" };
  if (m.qRate != null && m.crm >= 10 && m.qRate < .2) return { pr: 1, tag: "P1 · SIFAT", c: "warn", why: `Sifatli lid atigi ${pct(m.qRate * 100)}`, act: "Formaga saralovchi savol, auditoriyani tekshirish", k: "qual" };
  if (m.leads && m.cpl < .7 * T.tCPL && m.freq < 3 && (!m.won || m.cpa <= T.tCPA)) return { pr: 1, tag: "P1 · MASSHTAB", c: "ok", why: `CPL ${usd(m.cpl)} — maqsaddan ${Math.round((1 - m.cpl / T.tCPL) * 100)}% past`, act: "Guruh byudjetini +20% oshirish", k: "scale" };
  if (m.freq >= 3) return { pr: 2, tag: "P2 · DIQQAT", c: "warn", why: `Chastota ${m.freq.toFixed(1)} — charchash boshlanmoqda`, act: "O'rinbosar kreativni tayyorlash", k: "fat" };
  if (m.ctr && m.ctr < .5 && m.impressions > 3000) return { pr: 2, tag: "P2 · CTR PAST", c: "warn", why: `CTR ${pct(m.ctr)} — hook ishlamayapti`, act: "Birinchi 3 soniyani qayta montaj qilish", k: "ctr" };
  return { pr: 7, tag: "ME'YOR", c: "info", why: "Ko'rsatkichlar me'yorda", act: "", k: "norm" };
}

/**
 * Asosiy hisob. data = { rows: ad_daily[], ads: ads[], crm: crm_leads[], fb: fb_leads[], statuses: crm_statuses[], users: crm_users[] }
 * cfg = loyiha sozlamalari, r = { since, until, fromMs, toMs }
 */
export function analyze(data, cfg, r) {
  const T = targets(cfg.econ);
  const rate = cfg.amo.price_currency === "UZS" ? (cfg.econ.usdRate || 12700) : 1;
  const qIds = new Set((cfg.amo.qualified_status_ids || []).map(Number)), wIds = new Set((cfg.amo.won_status_ids || [142]).map(Number)), lIds = new Set((cfg.amo.lost_status_ids || [143]).map(Number));
  const hasQ = qIds.size > 0;
  const isQ = l => qIds.has(+l.status_id) || wIds.has(+l.status_id);
  const isW = l => wIds.has(+l.status_id), isL = l => lIds.has(+l.status_id);
  const rows = data.rows.filter(x => x.date >= r.since && x.date <= r.until);
  const crm = data.crm.filter(l => l.created_at >= r.fromMs && l.created_at < r.toMs);
  const adMeta = Object.fromEntries(data.ads.map(a => [a.ad_id, a]));

  // --- e'lonlar bo'yicha ---
  const by = new Map();
  const blank = (id, x = {}) => ({ ad_id: id, name: x.ad_name || adMeta[id]?.name || "Noma'lum e'lon", adset_id: x.adset_id || adMeta[id]?.adset_id, adset: x.adset_name || adMeta[id]?.adset_name || "", campaign_id: x.campaign_id || adMeta[id]?.campaign_id, campaign: x.campaign_name || adMeta[id]?.campaign_name || "",
    thumb: adMeta[id]?.thumb || "", grad: adMeta[id]?.grad, body: adMeta[id]?.body || "", status: adMeta[id]?.status || "", spend: 0, impressions: 0, reach: 0, clicks: 0, link_clicks: 0, leads: 0, video3s: 0, thruplay: 0, freqW: 0, crm: 0, qual: 0, won: 0, lost: 0, revenue: 0, reasons: {}, days: {} });
  for (const x of rows) {
    const a = by.get(x.ad_id) || blank(x.ad_id, x); by.set(x.ad_id, a);
    for (const k of ["spend", "impressions", "reach", "clicks", "link_clicks", "leads", "video3s", "thruplay"]) a[k] += +x[k] || 0;
    a.freqW += (+x.frequency || 0) * (+x.impressions || 0);
    (a.days[x.date] ||= { spend: 0, leads: 0 }); a.days[x.date].spend += +x.spend || 0; a.days[x.date].leads += +x.leads || 0;
  }
  for (const l of crm) {
    if (!l.ad_id) continue;
    const a = by.get(l.ad_id) || blank(l.ad_id); by.set(l.ad_id, a);
    a.crm++; if (isQ(l)) a.qual++; if (isW(l)) { a.won++; a.revenue += (+l.price || 0) / rate; }
    if (isL(l)) { a.lost++; const rs = l.loss_reason || "Sabab ko'rsatilmagan"; a.reasons[rs] = (a.reasons[rs] || 0) + 1; }
  }
  const ads = [...by.values()].map(a => {
    const leads = a.leads || a.crm;
    const m = { ...a, leads, freq: a.impressions ? a.freqW / a.impressions : 0, ctr: a.impressions ? a.link_clicks / a.impressions * 100 : 0, cpm: a.impressions ? a.spend / a.impressions * 1000 : 0,
      hook: a.impressions && a.video3s ? a.video3s / a.impressions * 100 : null, cpl: leads ? a.spend / leads : 0, qRate: hasQ && a.crm ? a.qual / a.crm : null,
      cpql: a.qual ? a.spend / a.qual : 0, cpa: a.won ? a.spend / a.won : 0, roas: a.spend ? a.revenue / a.spend : 0, winRate: a.crm ? a.won / a.crm : null,
      lossRate: a.crm ? a.lost / a.crm : null, crmGap: a.leads ? Math.max(0, a.leads - a.crm) : 0 };
    m.active = !a.status || ["ACTIVE", "IN_PROCESS", "WITH_ISSUES", "PENDING_REVIEW"].includes(a.status);
    m.v = verdict(m, T, { active: m.active || a.spend > 0 && !a.status });
    // Kreativ bali (0–100): narx, sifat va sotuv birga
    const sc = [];
    if (m.cpl) sc.push(Math.max(0, Math.min(1, T.tCPL / m.cpl / 1.5)));
    if (m.qRate != null) sc.push(Math.min(1, m.qRate / .5));
    if (m.won || m.crm >= 10) sc.push(m.cpa ? Math.max(0, Math.min(1, T.tCPA / m.cpa / 1.3)) : 0);
    m.score = sc.length && a.spend >= 3 ? Math.round(sc.reduce((s, x) => s + x, 0) / sc.length * 100) : null;
    delete m.freqW;
    return m;
  }).sort((x, y) => y.spend - x.spend);

  // --- belgilar ---
  const pick = (arr, f, min = () => true) => { const c = arr.filter(min); return c.length ? c.reduce((b, x) => f(x) > f(b) ? x : b) : null; };
  const badges = {
    leads: pick(ads, a => a.leads),
    quality: hasQ ? pick(ads, a => a.qRate, a => a.crm >= 8) : null,
    sales: pick(ads, a => a.won, a => a.won > 0),
    cheap: pick(ads, a => -a.cpa, a => a.won > 0),
    worst: pick(ads, a => -(a.score ?? 0) * 1000 + a.spend, a => a.spend >= T.tCPL * 3 && (a.score ?? 0) < 60),
  };
  for (const [k, a] of Object.entries(badges)) if (a) (a.badges ||= []).push(k);

  // --- jami ---
  const tot = { spend: sum(ads, a => a.spend), impressions: sum(ads, a => a.impressions), link_clicks: sum(ads, a => a.link_clicks), leads: sum(ads, a => a.leads),
    crm: crm.length, crmAds: crm.filter(l => l.ad_id).length, qual: crm.filter(isQ).length, won: crm.filter(isW).length, lost: crm.filter(isL).length,
    revenue: sum(crm.filter(isW), l => (+l.price || 0) / rate) };
  Object.assign(tot, { cpl: tot.leads ? tot.spend / tot.leads : 0, cpql: tot.qual ? tot.spend / tot.qual : 0, cpa: tot.won ? tot.spend / tot.won : 0, roas: tot.spend ? tot.revenue / tot.spend : 0,
    qRate: hasQ && tot.crm ? tot.qual / tot.crm : null, winRate: tot.crm ? tot.won / tot.crm : null, ctr: tot.impressions ? tot.link_clicks / tot.impressions * 100 : 0, cpm: tot.impressions ? tot.spend / tot.impressions * 1000 : 0 });

  // --- guruh / kampaniya ---
  const group = key => { const m = new Map(); for (const a of ads) { const id = a[key + "_id"] || a[key] || "—"; const g = m.get(id) || { id, name: a[key === "adset" ? "adset" : "campaign"] || "—", spend: 0, leads: 0, crm: 0, qual: 0, won: 0, revenue: 0, ads: 0 }; m.set(id, g);
    g.spend += a.spend; g.leads += a.leads; g.crm += a.crm; g.qual += a.qual; g.won += a.won; g.revenue += a.revenue; g.ads++; }
    return [...m.values()].map(g => ({ ...g, cpl: g.leads ? g.spend / g.leads : 0, cpa: g.won ? g.spend / g.won : 0, qRate: hasQ && g.crm ? g.qual / g.crm : null, roas: g.spend ? g.revenue / g.spend : 0 })).sort((a, b) => b.spend - a.spend); };

  // --- voronka ---
  const pipe = cfg.amo.pipeline_id || (crm[0]?.pipeline_id) || data.statuses[0]?.pipeline_id;
  const st = data.statuses.filter(s => +s.pipeline_id === +pipe && !wIds.has(+s.status_id) && !lIds.has(+s.status_id)).sort((a, b) => a.sort - b.sort);
  const sortOf = Object.fromEntries(data.statuses.map(s => [s.status_id, s.sort]));
  const fl = crm.filter(l => +l.pipeline_id === +pipe || !pipe);
  const funnel = st.map(s => ({ name: s.name, n: fl.filter(l => isW(l) || (!isL(l) && (sortOf[l.status_id] ?? 0) >= s.sort)).length }));
  if (st.length) { funnel.unshift({ name: "Jami lidlar", n: fl.length }); funnel.push({ name: "Sotuv", n: fl.filter(isW).length }); }

  // --- rad etish sabablari, menejerlar ---
  const reasons = {}; for (const l of crm.filter(isL)) { const k = l.loss_reason || "Sabab ko'rsatilmagan"; reasons[k] = (reasons[k] || 0) + 1; }
  const uname = Object.fromEntries(data.users.map(u => [u.id, u.name]));
  const mg = new Map(); for (const l of crm) { const id = l.responsible_id || 0; const g = mg.get(id) || { id, name: uname[id] || "Biriktirilmagan", leads: 0, qual: 0, won: 0, lost: 0, revenue: 0 }; mg.set(id, g);
    g.leads++; if (isQ(l)) g.qual++; if (isW(l)) { g.won++; g.revenue += (+l.price || 0) / rate; } if (isL(l)) g.lost++; }
  const managers = [...mg.values()].map(g => ({ ...g, conv: g.leads ? g.won / g.leads : 0 })).sort((a, b) => b.won - a.won || b.leads - a.leads);

  // --- kunlik qator ---
  const days = {}; for (const x of rows) { const d = days[x.date] ||= { date: x.date, spend: 0, leads: 0, crm: 0, won: 0 }; d.spend += +x.spend || 0; d.leads += +x.leads || 0; }
  const dOf = ms => new Date(ms + 5 * 3600e3).toISOString().slice(0, 10);
  for (const l of crm) { const d = days[dOf(l.created_at)] ||= { date: dOf(l.created_at), spend: 0, leads: 0, crm: 0, won: 0 }; d.crm++; if (isW(l)) d.won++; }
  const series = Object.values(days).sort((a, b) => a.date.localeCompare(b.date));

  // --- yo'qolgan arizalar ---
  const fbIn = data.fb.filter(f => f.created_at >= r.fromMs && f.created_at < r.toMs);
  const missing = fbIn.filter(f => !f.crm_lead_id && !f.pushed && f.created_at < Date.now() - 15 * 60000);

  // --- harakatlar (bir vaqtda 3 tagacha shoshilinch) ---
  const actions = ads.filter(a => a.v.pr <= 2).sort((a, b) => a.v.pr - b.v.pr || b.spend - a.spend);

  return { T, tot, ads, adsets: group("adset"), campaigns: group("campaign"), badges: Object.fromEntries(Object.entries(badges).map(([k, a]) => [k, a?.ad_id || null])),
    funnel, reasons: Object.entries(reasons).sort((a, b) => b[1] - a[1]), managers, series, missing: { n: missing.length, fb: fbIn.length, list: missing.slice(0, 100) }, actions, hasQ };
}

/** Oy oxirigacha prognoz (kunlik o'rtacha bo'yicha) */
export function forecast(series, today) {
  const month = today.slice(0, 7), inM = series.filter(d => d.date.startsWith(month));
  const [y, m] = month.split("-").map(Number), dim = new Date(Date.UTC(y, m, 0)).getUTCDate(), passed = +today.slice(8, 10);
  const s = sum(inM, d => d.spend), l = sum(inM, d => d.leads), w = sum(inM, d => d.won);
  const k = passed ? dim / passed : 0;
  return { spend: s, leads: l, won: w, pSpend: s * k, pLeads: l * k, pWon: w * k, left: dim - passed };
}

/** Telegram uchun tonggi hisobot (HTML parse_mode) */
export function reportText(p, A, label) {
  const e = s => String(s ?? "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const t = A.tot, T = A.T;
  const dot = a => !a.leads ? "🔴" : a.cpl <= T.tCPL ? "🟢" : a.cpl <= 1.5 * T.tCPL ? "🟡" : "🔴";
  let s = `☀️ <b>${e(p.name)}</b> · ${e(label)}\n\n💰 ${usd(t.spend)}  🎯 ${fmt(t.leads)} lid  ${t.cpl && t.cpl <= T.tCPL ? "🟢" : "🟡"} CPL ${usd(t.cpl)} <i>(maqsad ${usd(T.tCPL)})</i>\n`;
  if (t.crm) s += `💾 CRM'da: ${fmt(t.crm)}${A.hasQ ? ` · sifatli ${fmt(t.qual)} (${pct(t.qRate * 100)}) · CPQL ${usd(t.cpql)}` : ""}\n`;
  if (t.won) s += `🏆 Sotuv: ${fmt(t.won)} · CPA ${usd(t.cpa)} · ROAS ${t.roas.toFixed(1)}×\n`;
  if (A.missing.n) s += `❗ CRM'ga yetib bormagan: ${A.missing.n} ta ariza\n`;
  s += "\n" + A.ads.filter(a => a.spend > 0).slice(0, 12).map(a => `${dot(a)} ${e(a.name)} — ${fmt(a.leads)} lid, CPL ${usd(a.cpl)}${a.won ? `, ${a.won} sotuv` : ""}`).join("\n");
  const b = A.badges, name = id => e(A.ads.find(a => a.ad_id === id)?.name || "");
  const bl = [b.leads && `📈 Eng ko'p lid: ${name(b.leads)}`, b.quality && `💎 Eng sifatli: ${name(b.quality)}`, b.sales && `🏆 Eng ko'p sotuv: ${name(b.sales)}`, b.worst && `⚠️ Eng yomoni: ${name(b.worst)}`].filter(Boolean);
  if (bl.length) s += "\n\n" + bl.join("\n");
  const acts = A.actions.slice(0, 3);
  s += "\n\n🎯 <b>Harakatlar:</b>\n" + (acts.length ? acts.map(a => `${a.v.tag.split(" · ")[0]} · ${e(a.name)}: ${e(a.v.act)}`).join("\n") : "— shoshilinch harakat yo'q");
  return s;
}

/** Claude uchun ixcham ma'lumot va ko'rsatma */
export function aiPayload(p, A, label, journal = []) {
  return {
    loyiha: p.name, davr: label, iqtisod: { chek_usd: p.cfg.econ.chk, marja_foiz: p.cfg.econ.mar, liddan_sotuvga_foiz: p.cfg.econ.cr, maqsadli_CPL: +A.T.tCPL.toFixed(2), maks_CPL: +A.T.maxCPL.toFixed(2), maqsadli_CPA: +A.T.tCPA.toFixed(2), maks_CPA: +A.T.maxCPA.toFixed(2), kunlik_limit: p.cfg.econ.dailyCap },
    jami: Object.fromEntries(Object.entries(A.tot).map(([k, v]) => [k, typeof v === "number" ? +v.toFixed(2) : v])),
    elonlar: A.ads.slice(0, 40).map(a => ({ nom: a.name, guruh: a.adset, sarf: +a.spend.toFixed(2), lid: a.leads, crm: a.crm, sifatli: a.qual, sotuv: a.won, CPL: +a.cpl.toFixed(2), CPA: +a.cpa.toFixed(2), sifat_foiz: a.qRate == null ? null : +(a.qRate * 100).toFixed(1), chastota: +a.freq.toFixed(2), CTR: +a.ctr.toFixed(2), hook_foiz: a.hook == null ? null : +a.hook.toFixed(1), qoida: a.v.tag, sabab: a.v.why, rad_sabablari: a.reasons })),
    voronka: A.funnel, rad_sabablari: A.reasons.slice(0, 8), menejerlar: A.managers.slice(0, 10).map(m => ({ ism: m.name, lid: m.leads, sotuv: m.won, konv_foiz: +(m.conv * 100).toFixed(1) })),
    yoqolgan_arizalar: A.missing.n, oxirgi_qarorlar: journal.slice(0, 10),
  };
}
export const AI_SYSTEM = `Sen «Colba Target» — Meta Ads va AmoCRM bilan ishlaydigan tajribali AI-targetolog (Head of Paid)san. Faqat berilgan raqamlarga tayan, raqam o'ylab topma; ma'lumot yetmasa, shuni ayt. O'zbek tilida (lotin yozuvida), qisqa va aniq yoz. Markdown sarlavha va jadval ishlatma; oddiy matn va «•» bandlar. Byudjetni kuniga 20% dan ortiq o'zgartirishni tavsiya qilma, o'chirish o'rniga pauza de. Kreativlarni lid narxi bo'yicha emas, sifatli lid va sotuv narxi bo'yicha bahola.`;
export const AI_PLAN = `Quyidagi ma'lumot bo'yicha reja yoz:
1) Holat — 2–3 gap: CPL/CPA maqsadga nisbatan, asosiy muammo.
2) Kreativlar — eng yaxshi va eng yomon 2 tadan, nima uchun (raqam bilan).
3) Harakatlar — ko'pi bilan 3 ta (P0/P1): «P0 · nom — nima qilish», «Nega:», «Kutilgan natija:», «Agar qilinmasa:».
4) Sotuv bo'limi — voronka va rad sabablaridan 1–2 tavsiya.
5) Ertangi test g'oyasi — 1 ta (hook yoki auditoriya).`;

/* ===================== Ads Manager CSV import ===================== */
// Ads Manager → Hisobotlar → Eksport (CSV yoki Excel'dan nusxa) faylini e'lonlar statistikasiga aylantiradi.
// Rus, ingliz va o'zbek interfeys sarlavhalarini taniydi. Eng yaxshi natija: «По дням» (Day) bo'yicha taqsimot bilan eksport.
export function parseNum(v) {
  let s = String(v ?? "").replace(/[\s $€₽%]/g, "").replace(/USD|UZS/gi, "");
  if (!s || s === "—" || s === "-") return 0;
  const c = s.lastIndexOf(","), d = s.lastIndexOf(".");
  if (c > -1 && d > -1) s = c > d ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (c > -1) s = /,\d{1,2}$/.test(s) && (s.match(/,/g) || []).length === 1 ? s.replace(",", ".") : s.replace(/,/g, "");
  const n = parseFloat(s); return isFinite(n) ? n : 0;
}
function parseDate(v) {
  const s = String(v || "").trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/))) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}
function splitCsv(text) {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/)[0] || "";
  const d = first.includes("\t") ? "\t" : (first.split(";").length > first.split(",").length ? ";" : ",");
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true; else if (ch === d) { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); if (row.some(x => x.trim())) rows.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  row.push(cur); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}
const COLS = {
  name: /^(ad name|название объявления|e'lon nomi|объявление)$/i,
  ad_id: /^(ad id|id объявления|e'lon id)$/i,
  adset: /^(ad set name|название группы объявлений|группа объявлений)$/i,
  campaign: /^(campaign name|название кампании|кампания)$/i,
  date: /^(day|день|kun|date|дата)$/i,
  end: /^(reporting ends|конец отчетности|окончание отчетности)$/i,
  spend: /^(amount spent|потраченная сумма|сумма затрат|xarajat|sarflangan)/i,
  impressions: /^(impressions|показы|ko'rsatuvlar)$/i,
  reach: /^(reach|охват|qamrov)$/i,
  frequency: /^(frequency|частота|chastota)$/i,
  link_clicks: /^(link clicks|клики по ссылке)$/i,
  clicks: /^(clicks \(all\)|клики \(все\)|clicks|клики)$/i,
  leads: /^(leads|лиды|lidlar|on-facebook leads|лиды на facebook)$/i,
  results: /^(results|результаты|natijalar)$/i,
  video3s: /(3-second video plays|просмотры видео (длительностью )?(не менее )?3 сек)/i,
  status: /^(ad delivery|доставка объявления|статус)$/i,
};
/** CSV matn → { rows (ad_daily), ads, warnings } */
export function parseAdsCsv(text) {
  const t = splitCsv(text); if (t.length < 2) return { rows: [], ads: [], warnings: ["Fayl bo'sh yoki sarlavha qatori yo'q"] };
  const H = t[0].map(h => h.trim().replace(/^"|"$/g, ""));
  const ix = Object.fromEntries(Object.entries(COLS).map(([k, re]) => [k, H.findIndex(h => re.test(h))]));
  const warnings = [];
  if (ix.name < 0 && ix.ad_id < 0) return { rows: [], ads: [], warnings: ["«Название объявления / Ad name» ustuni topilmadi — eksportni «Объявления» darajasida qiling"] };
  if (ix.spend < 0) return { rows: [], ads: [], warnings: ["«Потраченная сумма / Amount spent» ustuni topilmadi"] };
  if (ix.date < 0) warnings.push("Kunlar bo'yicha taqsimot yo'q — barcha raqamlar hisobot oxirgi kuniga yoziladi. Aniqroq tahlil uchun «Разбивка → По времени → День» bilan eksport qiling.");
  if (ix.leads < 0 && ix.results >= 0) warnings.push("«Лиды» ustuni yo'q — «Результаты» ustuni lid sifatida olindi.");
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  const g = (r, k) => ix[k] >= 0 ? r[ix[k]] : "";
  const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return "csv" + Math.abs(h); };
  const agg = new Map(), ads = new Map();
  for (const r of t.slice(1)) {
    const name = String(g(r, "name") || "").trim();
    if (!name || /^(итого|всего|total|results from)/i.test(name)) continue;
    const date = parseDate(g(r, "date")) || parseDate(g(r, "end")) || today;
    const ad_id = String(g(r, "ad_id") || "").trim() || hash(name + "|" + g(r, "adset"));
    const key = date + "|" + ad_id;
    const row = agg.get(key) || { date, ad_id, ad_name: name, adset_id: hash("as" + g(r, "adset")), adset_name: String(g(r, "adset") || "").trim(), campaign_id: hash("c" + g(r, "campaign")), campaign_name: String(g(r, "campaign") || "").trim(),
      spend: 0, impressions: 0, reach: 0, clicks: 0, link_clicks: 0, leads: 0, video3s: 0, thruplay: 0, frequency: 0 };
    row.spend += parseNum(g(r, "spend")); row.impressions += parseNum(g(r, "impressions")); row.reach += parseNum(g(r, "reach"));
    row.clicks += parseNum(g(r, "clicks")); row.link_clicks += parseNum(g(r, "link_clicks")); row.video3s += parseNum(g(r, "video3s"));
    row.leads += Math.round(parseNum(ix.leads >= 0 ? g(r, "leads") : g(r, "results")));
    row.frequency = parseNum(g(r, "frequency")) || (row.reach ? row.impressions / row.reach : 0);
    agg.set(key, row);
    const st = String(g(r, "status") || "").toLowerCase();
    ads.set(ad_id, { ad_id, name, adset_id: row.adset_id, adset_name: row.adset_name, campaign_id: row.campaign_id, campaign_name: row.campaign_name,
      status: /inactive|not delivering|неактив|приостан|paused|off|выключ|завершен|completed/.test(st) ? "PAUSED" : "ACTIVE", thumb: "", body: "" });
  }
  const rows = [...agg.values()].map(r => ({ ...r, spend: +r.spend.toFixed(2) }));
  if (!rows.length) warnings.push("Hech qanday e'lon qatori o'qilmadi");
  return { rows, ads: [...ads.values()], warnings, days: [...new Set(rows.map(r => r.date))].sort() };
}
