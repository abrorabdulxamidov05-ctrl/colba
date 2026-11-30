// Colba Target — Telegram Mini App
import { analyze, forecast, reportText, aiPayload, AI_SYSTEM, AI_PLAN, fmt, usd, pct, targets, parseAdsCsv } from "./core.js";

const TG = window.Telegram?.WebApp;
const initData = TG?.initData || "";
try { TG?.ready(); TG?.expand(); TG?.setHeaderColor?.("#0D3B51"); TG?.setBackgroundColor?.("#F4F7FA"); } catch {}
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const RM = matchMedia("(prefers-reduced-motion:reduce)").matches;
const haptic = t => { try { TG?.HapticFeedback?.impactOccurred(t || "light"); } catch {} };
const LBL = { today: "Bugun", yesterday: "Kecha", "7d": "7 kun", "14d": "14 kun", "30d": "30 kun", month: "Shu oy" };
const S = { view: "home", period: "7d", pid: null, me: null, demo: false, sort: "score", lvl: "ads", chat: [], ai: null, more: "imp", busy: false };
let sample = null, DEMO = null, desktop = null, canInstall = false;
const app = $("#app");

function toast(t) { $$(".toast").forEach(x => x.remove()); const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 2600); }
async function copy(text) { try { await navigator.clipboard.writeText(text); toast("✓ Nusxalandi"); } catch { sheet(`<h2>Nusxalash</h2><p class="note" style="margin:6px 0 10px">Belgilab, nusxalang.</p><div class="fld"><textarea rows="10" readonly>${esc(text)}</textarea></div>`); } }
const bubbles = n => RM ? "" : `<div class="bubbles">${Array.from({ length: n }, () => { const s = 6 + Math.random() * Math.random() * 40, t = 9 + Math.random() * 10; return `<span style="--x:${(Math.random() * 100).toFixed(1)}%;--s:${s.toFixed(0)}px;--t:${t.toFixed(1)}s;--dl:${(-Math.random() * t).toFixed(1)}s"></span>`; }).join("")}</div>`;
const LOGO = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M15 5h10M17 5v10L8 31a4 4 0 0 0 3.5 6h17a4 4 0 0 0 3.5-6L23 15V5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M11.5 27h17l2.4 4.4a2 2 0 0 1-1.8 2.9H10.9a2 2 0 0 1-1.8-2.9z" fill="#90E0EF"/><circle cx="18" cy="22" r="1.6" fill="#fff"/><circle cx="22.5" cy="19" r="1.1" fill="#fff"/></svg>`;

/* ================= API ================= */
async function api(path, { method = "GET", body } = {}) {
  if (S.demo) return demoApi(path, method, body);
  const r = await fetch(path, { method, headers: { "Content-Type": "application/json", "X-Tg-Init-Data": initData }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || r.statusText); e.status = r.status; throw e; }
  return j;
}

/* ================= DEMO (server'siz sinov) ================= */
const TZ = 5 * 3600e3, today = () => new Date(Date.now() + TZ).toISOString().slice(0, 10);
const addD = (d, n) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
function rangeOf(p) {
  const t = today(), m = { today: [t, t], yesterday: [addD(t, -1), addD(t, -1)], "3d": [addD(t, -2), t], "7d": [addD(t, -6), t], "14d": [addD(t, -13), t], "30d": [addD(t, -29), t], month: [t.slice(0, 8) + "01", t] }[p] || [addD(t, -6), t];
  return { since: m[0], until: m[1], fromMs: Date.parse(m[0] + "T00:00:00Z") - TZ, toMs: Date.parse(addD(m[1], 1) + "T00:00:00Z") - TZ };
}
function demoA(period) {
  const cfg = DEMO.project.cfg, A = analyze(DEMO.data, cfg, rangeOf(period));
  A.forecast = forecast(analyze(DEMO.data, cfg, rangeOf("month")).series, today()); A.period = { key: period, label: LBL[period] || period, ...rangeOf(period) }; return A;
}
function demoDecisions() {
  for (const a of demoA("3d").actions.filter(x => x.v.pr <= 1)) {
    if (DEMO.dec.find(d => d.ad_id === a.ad_id && d.kind === a.v.k)) continue;
    DEMO.dec.push({ id: DEMO.decId++, created_at: Date.now(), ad_id: a.ad_id, ad_name: a.name, kind: a.v.k, pr: a.v.pr, tag: a.v.tag, why: a.v.why, act: a.v.act, status: "new" });
  }
}
async function demoApi(path, method, body = {}) {
  await new Promise(r => setTimeout(r, 120));
  const [p, q] = path.split("?"), qs = new URLSearchParams(q || ""), period = qs.get("period") || body.period || "7d";
  const P = DEMO.project, ev = (type, text) => DEMO.events.unshift({ created_at: Date.now(), type, text });
  const A = () => demoA(period);
  if (p === "/api/me") return { user: { id: 0, first_name: "Mehmon" }, isAdmin: true, ai: !!sample, projects: [{ id: 1, name: P.name, role: "admin" }] };
  if (p.endsWith("/overview") && DEMO.imported) DEMO.project.connected = { meta: false, amo: false, tg: false };
  if (p.endsWith("/overview")) { const a = A(); return { project: { id: 1, name: P.name, code: P.code, role: "admin", connected: DEMO.imported ? { meta: false, amo: false, tg: false } : { meta: true, amo: true, tg: true } }, period: a.period, T: a.T, tot: a.tot, forecast: a.forecast, funnel: a.funnel, series: a.series, badges: a.badges, hasQ: a.hasQ,
    badgeAds: Object.fromEntries(Object.entries(a.badges).map(([k, id]) => [k, id && a.ads.find(x => x.ad_id === id)])), missing: { n: a.missing.n, fb: a.missing.fb }, decisions: DEMO.dec.filter(d => d.status === "new").sort((x, y) => x.pr - y.pr), lastSync: DEMO.lastSync, report: reportText(P, a, a.period.label) }; }
  if (p.endsWith("/creatives")) { const a = A(); return { ads: a.ads, adsets: a.adsets, campaigns: a.campaigns, badges: a.badges, T: a.T, hasQ: a.hasQ }; }
  if (p.endsWith("/leads")) { const a = A(); return { missing: a.missing, reasons: a.reasons, managers: a.managers, funnel: a.funnel, tot: a.tot, hasQ: a.hasQ }; }
  if (p.endsWith("/journal")) return { events: DEMO.events, decisions: DEMO.dec.slice().reverse() };
  const dm = p.match(/\/decisions\/(\d+)$/);
  if (dm) { const d = DEMO.dec.find(x => x.id === +dm[1]); d.status = body.action; d.resolved_at = Date.now();
    let result = body.action === "ok" ? (["stop", "pause", "cre", "nosale"].includes(d.kind) ? "E'lon pauza qilindi" : d.kind === "scale" ? "Guruh byudjeti +20%" : "Qabul qilindi") : body.action === "skip" ? "O'tkazib yuborildi" : "24 soatga qoldirildi";
    if (body.action === "ok" && result.includes("pauza")) { const ad = DEMO.data.ads.find(a => a.ad_id === d.ad_id); if (ad) ad.status = "PAUSED"; }
    d.result = result; ev(body.action, `${d.tag}: ${d.ad_name} — ${result}`); return { d, result }; }
  if (p.endsWith("/refresh-decisions")) { demoDecisions(); return { decisions: DEMO.dec.filter(d => d.status === "new") }; }
  if (p.endsWith("/sync")) { await new Promise(r => setTimeout(r, 900)); DEMO.lastSync = Date.now(); return { meta: { rows: 30, ads: 10, leads: 0 }, amo: { leads: 42, linked: 42 } }; }
  if (p.endsWith("/missing/push")) { const ids = body.ids; let n = 0; for (const f of DEMO.data.fb) if (!f.crm_lead_id && !f.pushed && (!ids || ids.includes(f.id))) { f.pushed = 1; n++; } ev("push", `${n} ta yo'qolgan ariza CRM'ga qaytarildi`); return { pushed: n }; }
  if (p.endsWith("/ai/plan") || p.endsWith("/ai/chat")) {
    if (!sample) throw new Error("Demo rejimda AI faqat claude.ai'da ochilganda ishlaydi. Serverda esa ANTHROPIC_API_KEY bilan ishlaydi.");
    const data = aiPayload(P, A(), LBL[period], DEMO.events.slice(0, 8).map(e => e.text));
    if (p.endsWith("/plan")) { const r = await sample(`${AI_SYSTEM}\n\n${AI_PLAN}\n\nMA'LUMOTLAR (JSON):\n${JSON.stringify(data)}`, { modelTier: "default" }); ev("ai", "AI-reja tuzildi"); return { text: r.text }; }
    const msgs = body.messages.slice(-10).map(m => ({ role: m.role, content: m.content })); while (msgs[0]?.role !== "user") msgs.shift();
    msgs[0] = { role: "user", content: `${AI_SYSTEM}\n\nLoyiha ma'lumotlari (JSON):\n${JSON.stringify(data)}\n\nSavol: ${msgs[0].content}` };
    const r = await sample(msgs, { modelTier: "default", cache: false }); return { text: r.text };
  }
  if (p.endsWith("/import/ads")) { const r = parseAdsCsv(body.text || ""); if (!r.rows.length) throw new Error(r.warnings.join(" ") || "Fayl o'qilmadi");
    DEMO.data.rows = r.rows; DEMO.data.ads = r.ads; DEMO.data.crm = []; DEMO.data.fb = []; DEMO.dec = []; P.name = "Mening reklamam (CSV)"; DEMO.imported = true;
    ev("man", `CSV import: ${r.ads.length} e'lon, ${r.days.length} kun`); demoDecisions();
    if (!body.restore) try { localStorage.setItem("ct-csv", body.text); } catch {} return { ads: r.ads.length, rows: r.rows.length, days: r.days, warnings: r.warnings }; }
  if (p.endsWith("/settings") && method === "GET") return { name: P.name, code: P.code, cfg: P.cfg, statuses: DEMO.data.statuses, members: DEMO.members, bot: false };
  if (p.endsWith("/settings") && method === "PUT") { for (const k of Object.keys(body.cfg || {})) P.cfg[k] = typeof P.cfg[k] === "object" ? { ...P.cfg[k], ...body.cfg[k] } : body.cfg[k]; if (body.name) P.name = body.name; ev("man", "Sozlamalar yangilandi"); try { localStorage.setItem("ct-cfg", JSON.stringify({ name: P.name, cfg: P.cfg })); } catch {} return { ok: true }; }
  if (p.endsWith("/members") && method === "POST") { DEMO.members = DEMO.members.filter(m => m.tg_id !== +body.tg_id).concat({ tg_id: +body.tg_id, role: body.role }); return { ok: true }; }
  if (/\/members\/\d+$/.test(p)) { DEMO.members = DEMO.members.filter(m => m.tg_id !== +p.split("/").pop()); return { ok: true }; }
  if (p.endsWith("/test")) return { meta: "demo rejim (namuna ma'lumot)", amo: "demo rejim (namuna ma'lumot)", ai: sample ? "✓ claude.ai orqali" : "claude.ai'da ochilganda ishlaydi" };
  if (p === "/api/projects") throw new Error("Demo rejimda yangi loyiha yaratilmaydi — serverga o'rnatgach ishlaydi");
  throw new Error("Demo: " + p);
}

/* ================= helpers ================= */
const kp = (l, v, e, c = "", sd = 0) => `<div class="kp sheen" style="--sd:${sd}s"><small>${l}</small><b>${v}</b><em class="${c}">${e}</em></div>`;
const chips = (cur, list, attr) => `<div class="chips">${list.map(([k, l]) => `<button class="chip ${k === cur ? "on" : ""}" data-${attr}="${k}">${l}</button>`).join("")}</div>`;
const periods = () => chips(S.period, Object.entries(LBL), "per");
const cls = (v, good, bad) => !v ? "" : v <= good ? "g" : v > bad ? "r" : "";
const projSel = () => S.me.projects.length ? `<select class="psel" id="psel" aria-label="Loyiha">${S.me.projects.map(p => `<option value="${p.id}" ${p.id === S.pid ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>` : "";
const hero = (inner, n = 10) => `<header class="hero">${bubbles(n)}<div class="hrow"><span class="logo">${LOGO}Colba Target</span>${projSel()}</div>${inner}</header>`;
const installNote = () => canInstall ? `<div class="demo" style="background:rgba(0,180,216,.1);color:#075985;display:flex;gap:10px;align-items:center"><span style="flex:1"><b>Kompyuterga ilova qilib o'rnating</b> — o'z oynasi va ikonkasi bilan ochiladi.</span><button class="btn p sm" data-install>💻 O'rnatish</button></div>` : "";
const demoNote = () => installNote() + (S.demo ? (DEMO.imported ? `<div class="demo"><b>Sinov rejimi · sizning CSV.</b> Fayl faqat shu brauzerda saqlanadi. Sifat va sotuv uchun AmoCRM kerak — serverga o'rnatilgach ulanadi.</div>` : `<div class="demo"><b>Sinov rejimi.</b> Bu namuna ma'lumotlar. O'z reklamangizni ko'rish uchun Ko'proq → <b>Import</b> bo'limidan Ads Manager CSV faylini yuklang.</div>`) : "");
const ago = ms => { if (!ms) return "hali yo'q"; const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "hozirgina" : m < 60 ? m + " daq oldin" : Math.round(m / 60) + " soat oldin"; };
const thumb = a => `<div class="th" style="${a.thumb && /^https:/.test(a.thumb) ? `background-image:url('${esc(a.thumb)}')` : `--g:linear-gradient(160deg,${esc(a.grad || "#1689BF,#0D3B51")})`}">${a.thumb ? "" : "▶"}${a.score != null ? `<span class="sc">${a.score}</span>` : ""}</div>`;
const BADGE = { leads: "📈 Eng ko'p lid", quality: "💎 Eng sifatli", sales: "🏆 Eng ko'p sotuv", cheap: "💰 Eng arzon sotuv", worst: "⚠️ Eng yomoni" };
function sheet(html) { const s = document.createElement("div"); s.className = "sheet"; s.innerHTML = `<div role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`; document.body.append(s);
  s.addEventListener("click", e => { if (e.target === s || e.target.closest("[data-close]")) s.remove(); }); return s; }

/* ================= VIEWS ================= */
async function vHome() {
  const o = await api(`/api/p/${S.pid}/overview?period=${S.period}`);
  S.role = o.project.role; S.code = o.project.code;
  const t = o.tot, T = o.T, c = o.project.connected, ed = S.role !== "viewer";
  const mx = Math.max(1, ...o.series.map(d => d.spend)), ml = Math.max(1, ...o.series.map(d => d.leads));
  const plain = o.report.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const dc = { bad: "var(--bad)", warn: "var(--warn)", ok: "var(--ok)" };
  const vc = d => d.tag.startsWith("P0") ? "bad" : d.kind === "scale" ? "ok" : "warn";
  return hero(`${periods()}<div class="conn"><span><i class="${c.meta ? "on" : ""}"></i>Meta</span><span><i class="${c.amo ? "on" : ""}"></i>AmoCRM</span><span><i class="${c.tg ? "on" : ""}"></i>Telegram</span><span>· ${ago(o.lastSync)}</span></div>
    <div class="kpis">${kp("Sarf", usd(t.spend), `CPM ${usd(t.cpm)}`)}${kp("Lidlar", fmt(t.leads), `CTR ${pct(t.ctr)}`, "", .5)}${kp("CPL", usd(t.cpl), `maqsad ${usd(T.tCPL)}`, cls(t.cpl, T.tCPL, T.maxCPL), 1)}
    ${kp("CRM'da", fmt(t.crm), o.hasQ ? `sifatli ${pct(t.qRate * 100)}` : "sifat sozlanmagan", "", 1.5)}${kp("CPQL", usd(t.cpql), `sifatli: ${fmt(t.qual)}`, "", 2)}${kp("Sotuv", fmt(t.won), `konversiya ${pct((t.winRate || 0) * 100)}`, "", 2.5)}
    ${kp("CPA", usd(t.cpa), `maqsad ${usd(T.tCPA)}`, cls(t.cpa, T.tCPA, T.maxCPA), 3)}${kp("ROAS", t.roas ? t.roas.toFixed(1).replace(".", ",") + "×" : "—", `tushum ${usd(t.revenue)}`, t.roas ? (t.roas >= T.be ? "g" : "r") : "", 3.5)}</div>`, 14)
  + demoNote() + `<div class="main">
    ${!t.spend ? `<section class="card"><h2>Hali reklama ma'lumoti yo'q</h2><p class="muted" style="margin:6px 0 12px;font-size:14px">Meta token ulanguncha Ads Manager'dan CSV eksportni yuklab, darhol tahlil qilishingiz mumkin.</p><button class="btn p" data-goimp>📄 CSV import</button></section>` : ""}
    ${o.missing.n ? `<div class="alert"><b>${o.missing.n}</b><div style="flex:1"><h3>ariza CRM'ga yetib bormagan</h3><p class="note">Facebook'da ${o.missing.fb} ta lid · pul to'langan, lekin hech kim qo'ng'iroq qilmagan</p></div>${ed ? `<button class="btn p sm" id="push">Yuklash</button>` : ""}</div>` : ""}
    <section class="card"><div class="ch"><div><h2>Hozir nima qilish kerak</h2><p>Qoidalar bo'yicha · bir vaqtda 3 tagacha</p></div>${ed ? `<button class="btn s sm" id="refDec">↻</button>` : ""}</div>
      ${o.decisions.length ? o.decisions.slice(0, 3).map(d => `<div class="dec" style="--c:${dc[vc(d)]}"><div class="row" style="justify-content:space-between"><b class="tag t-${vc(d)}">${esc(d.tag)}</b></div><h3>${esc(d.ad_name)}</h3><p>${esc(d.why)}</p><div class="act"><b>Harakat:</b> ${esc(d.act)}</div>
        ${ed ? `<div class="decb"><button class="y" data-d="${d.id}" data-a="ok">✅ Qabul qilish</button><button data-d="${d.id}" data-a="skip">✗ O'tkazish</button><button data-d="${d.id}" data-a="snz">💤 24 soat</button></div>` : ""}</div>`).join("")
        + (o.decisions.length > 3 ? `<p class="note" style="margin-top:8px">Yana ${o.decisions.length - 3} ta — birinchilari hal bo'lgach chiqadi.</p>` : "") : `<div class="empty">✓ Shoshilinch harakat yo'q — ko'rsatkichlar me'yorda.</div>`}</section>
    <section class="card"><div class="ch"><div><h2>Kreativlar qisqacha</h2><p>${esc(LBL[S.period])} · sifat va sotuv CRM'dan</p></div><button class="btn s sm" data-go="cre">Hammasi →</button></div>
      <div class="bgs">${Object.entries(BADGE).filter(([k]) => o.badgeAds[k]).map(([k, l]) => { const a = o.badgeAds[k];
        const v = k === "leads" ? `${fmt(a.leads)} lid · CPL ${usd(a.cpl)}` : k === "quality" ? `sifat ${pct(a.qRate * 100)} · CPQL ${usd(a.cpql)}` : k === "sales" ? `${a.won} sotuv · CPA ${usd(a.cpa)}` : k === "cheap" ? `CPA ${usd(a.cpa)} · ROAS ${a.roas.toFixed(1)}×` : `${usd(a.spend)} · ball ${a.score ?? "—"}`;
        return `<button class="bg" data-ad="${esc(a.ad_id)}"><small>${l}</small><b>${esc(a.name)}</b><span>${v}</span></button>`; }).join("") || `<p class="note">Ma'lumot yetarli emas.</p>`}</div></section>
    <section class="card"><div class="ch"><div><h2>Kunlik dinamika</h2><p>ustun — sarf, nuqta — lidlar</p></div></div>
      <div class="chart">${o.series.map(d => `<div title="${d.date}: ${usd(d.spend)}, ${d.leads} lid"><i style="height:${Math.max(2, d.spend / mx * 100)}%"></i><u style="bottom:${d.leads / ml * 92}%"></u></div>`).join("")}</div>
      <div class="legend"><span><i style="background:#0077B6"></i>Sarf</span><span><i style="background:#F59E0B;border-radius:50%"></i>Lidlar</span><span style="margin-left:auto">${o.series[0]?.date.slice(5) || ""} — ${o.series.at(-1)?.date.slice(5) || ""}</span></div></section>
    ${o.forecast.spend ? `<section class="card"><div class="ch"><div><h2>Oy oxirigacha prognoz</h2><p>${o.forecast.left} kun qoldi · joriy sur'at bo'yicha</p></div></div>
      <table><tr><th></th><th class="n">Hozir</th><th class="n">Prognoz</th></tr><tr><td>Sarf</td><td class="n">${usd(o.forecast.spend)}</td><td class="n"><b>${usd(o.forecast.pSpend)}</b></td></tr><tr><td>Lidlar</td><td class="n">${fmt(o.forecast.leads)}</td><td class="n"><b>${fmt(o.forecast.pLeads)}</b></td></tr><tr><td>Sotuvlar</td><td class="n">${fmt(o.forecast.won)}</td><td class="n"><b>${fmt(o.forecast.pWon)}</b></td></tr></table></section>` : ""}
    <section class="card"><div class="ch"><div><h2>Hisobot matni</h2><p>Har kuni ${"09:00"} da guruhga avtomatik keladi</p></div><button class="btn s sm" id="cpRep">⧉ Nusxa</button></div><div class="ai" style="background:#0E1621;color:#E8F1F8;border:0;max-height:260px;overflow:auto">${esc(plain)}</div></section>
    ${ed ? `<button class="btn s wide" id="sync">🔄 Ma'lumotni yangilash · ${ago(o.lastSync)}</button>` : ""}
  </div>`;
}
function bindHome() {
  $("#cpRep")?.addEventListener("click", () => copy($(".main .ai").textContent));
  $("[data-goimp]")?.addEventListener("click", () => { S.view = "more"; S.more = "imp"; render(); });
  $("#push")?.addEventListener("click", async e => { e.target.disabled = true; try { const r = await api(`/api/p/${S.pid}/missing/push`, { method: "POST", body: {} }); haptic("medium"); toast(`✓ ${r.pushed} ta ariza CRM'ga yuklandi`); } catch (err) { toast("Xato: " + err.message); } render(); });
  $("#refDec")?.addEventListener("click", async () => { await api(`/api/p/${S.pid}/refresh-decisions`, { method: "POST", body: {} }); toast("Qoidalar qayta tekshirildi"); render(); });
  $("#sync")?.addEventListener("click", async e => { e.target.disabled = true; e.target.textContent = "🔄 Yangilanmoqda…"; try { await api(`/api/p/${S.pid}/sync`, { method: "POST", body: {} }); toast("✓ Yangilandi"); } catch (err) { toast(err.message); } render(); });
  $$("[data-d]").forEach(b => b.addEventListener("click", async () => { $$(`[data-d="${b.dataset.d}"]`).forEach(x => x.disabled = true);
    try { const r = await api(`/api/p/${S.pid}/decisions/${b.dataset.d}`, { method: "POST", body: { action: b.dataset.a } }); haptic("medium"); toast("✓ " + (r.result || "Bajarildi")); } catch (err) { toast("Xato: " + err.message); } render(); }));
  $$("[data-ad]").forEach(b => b.addEventListener("click", () => openAd(b.dataset.ad)));
}

let CRE = null;
async function vCre() {
  CRE = await api(`/api/p/${S.pid}/creatives?period=${S.period}`);
  const T = CRE.T;
  const sorts = [["score", "Ball"], ["leads", "Ko'p lid"], ["quality", "Sifatli"], ["sales", "Sotuv"], ["cpa", "Arzon sotuv"], ["cpl", "Arzon lid"], ["spend", "Sarf"], ["worst", "Eng yomon"]];
  const f = { score: a => -(a.score ?? -1), leads: a => -a.leads, quality: a => a.qRate == null ? 1 : -a.qRate, sales: a => -a.won, cpa: a => a.cpa || 1e9, cpl: a => a.cpl || 1e9, spend: a => -a.spend, worst: a => (a.score ?? 50) - (a.v.c === "bad" ? 100 : 0) - a.spend / 1000 }[S.sort];
  const list = CRE.ads.filter(a => a.spend > 0 || a.crm).sort((x, y) => f(x) - f(y));
  const badgeOf = id => Object.entries(CRE.badges).filter(([, v]) => v === id).map(([k]) => `<span class="${k === "worst" ? "w" : ""}">${BADGE[k]}</span>`).join("");
  const card = a => `<button class="cr" data-ad="${esc(a.ad_id)}">${thumb(a)}<div><div class="crn"><div><b>${esc(a.name)}</b><div class="crs">${esc(a.adset)}${a.status && a.status !== "ACTIVE" ? " · " + esc(a.status === "PAUSED" ? "pauzada" : a.status) : ""}</div></div><b class="tag t-${a.v.c}">${esc(a.v.tag.replace("P0 · ", "").replace("P1 · ", "").replace("P2 · ", ""))}</b></div>
    <div class="mt mt5"><div><small>Lid</small><b>${fmt(a.leads)}</b></div><div><small>CPL</small><b class="${cls(a.cpl, T.tCPL, 2 * T.tCPL)}">${usd(a.cpl)}</b></div><div><small>Sifat</small><b>${a.qRate == null ? "—" : pct(a.qRate * 100)}</b></div><div><small>Sotuv</small><b>${a.won}</b></div><div><small>CPA</small><b class="${cls(a.cpa, T.tCPA, T.maxCPA)}">${usd(a.cpa)}</b></div></div>
    ${a.qRate != null ? `<div class="qbar" title="Sifatli lid ulushi"><i style="width:${Math.min(100, a.qRate * 100)}%"></i></div>` : ""}${badgeOf(a.ad_id) ? `<div class="bdg">${badgeOf(a.ad_id)}</div>` : ""}</div></button>`;
  const grp = g => `<div class="cr" style="grid-template-columns:1fr"><div class="crn"><b>${esc(g.name)}</b><span class="note">${g.ads} e'lon</span></div><div class="mt mt5"><div><small>Sarf</small><b>${usd(g.spend)}</b></div><div><small>Lid</small><b>${fmt(g.leads)}</b></div><div><small>CPL</small><b>${usd(g.cpl)}</b></div><div><small>Sifat</small><b>${g.qRate == null ? "—" : pct(g.qRate * 100)}</b></div><div><small>CPA</small><b class="${cls(g.cpa, T.tCPA, T.maxCPA)}">${usd(g.cpa)}</b></div></div></div>`;
  return hero(`<h1 style="font-size:24px;margin-top:14px">Kreativlar reytingi</h1><p style="color:rgba(255,255,255,.75);font-size:13px;margin-top:4px">Ball = lid narxi + sifat + sotuv narxi (0–100). Kartani bosing — batafsil.</p>${periods()}`, 8) + demoNote()
    + `<div class="main"><div class="row" style="justify-content:space-between"><div class="seg">${[["ads", "E'lonlar"], ["adsets", "Guruhlar"], ["campaigns", "Kampaniyalar"]].map(([k, l]) => `<button data-lvl="${k}" class="${S.lvl === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
    ${S.lvl === "ads" ? `<div class="lt">${chips(S.sort, sorts, "sort")}</div><div>${list.map(card).join("") || `<p class="note">Bu davrda ma'lumot yo'q.</p>`}</div>` : `<div>${CRE[S.lvl].map(grp).join("")}</div>`}
    <p class="note">Maqsadli CPL ${usd(T.tCPL)} · maqsadli CPA ${usd(T.tCPA)} · maks. CPA ${usd(T.maxCPA)}. Sifat — CRM'dagi «sifatli» holatlar (Sozlamalarda tanlanadi).</p></div>`;
}
function bindCre() {
  $$("[data-sort]").forEach(b => b.addEventListener("click", () => { S.sort = b.dataset.sort; render(false); }));
  $$("[data-lvl]").forEach(b => b.addEventListener("click", () => { S.lvl = b.dataset.lvl; render(false); }));
  $$("[data-ad]").forEach(b => b.addEventListener("click", () => openAd(b.dataset.ad)));
}
async function openAd(id) {
  if (!CRE || !CRE.ads.find(a => a.ad_id === id)) CRE = await api(`/api/p/${S.pid}/creatives?period=${S.period}`);
  const a = CRE.ads.find(x => x.ad_id === id); if (!a) return; const T = CRE.T;
  const m = (l, v, c = "") => `<div><small>${l}</small><b class="${c}">${v}</b></div>`;
  const rs = Object.entries(a.reasons || {}).sort((x, y) => y[1] - x[1]), rmax = Math.max(1, ...rs.map(r => r[1]));
  sheet(`<div class="cr" style="border:0;background:none;padding:0">${thumb(a)}<div><b style="font-size:16px">${esc(a.name)}</b><div class="crs">${esc(a.campaign)} › ${esc(a.adset)}</div><div class="row" style="margin-top:8px"><b class="tag t-${a.v.c}">${esc(a.v.tag)}</b>${a.score != null ? `<span class="tag t-info">Ball ${a.score}/100</span>` : ""}</div></div></div>
    <div class="card" style="margin-top:12px"><p style="font-size:14px">${esc(a.v.why)}</p>${a.v.act ? `<p style="font-size:14px;margin-top:6px"><b>Harakat:</b> ${esc(a.v.act)}</p>` : ""}</div>
    <div class="card" style="margin-top:10px"><h3 style="margin-bottom:8px">Reklama</h3><div class="mt">${m("Sarf", usd(a.spend))}${m("Ko'rsatuv", fmt(a.impressions))}${m("CPM", usd(a.cpm))}${m("Chastota", a.freq.toFixed(2), a.freq >= 4.5 ? "r" : "")}${m("CTR", pct(a.ctr), a.ctr && a.ctr < .5 ? "r" : "")}${m("Kliklar", fmt(a.link_clicks))}${m("Hook (3s)", a.hook == null ? "—" : pct(a.hook))}${m("Lidlar", fmt(a.leads))}</div></div>
    <div class="card" style="margin-top:10px"><h3 style="margin-bottom:8px">CRM va sotuv</h3><div class="mt">${m("CRM'da", fmt(a.crm))}${m("Yetib bormagan", fmt(a.crmGap), a.crmGap ? "r" : "")}${m("Sifatli", `${a.qual} · ${a.qRate == null ? "—" : pct(a.qRate * 100)}`)}${m("CPQL", usd(a.cpql))}${m("Sotuv", fmt(a.won))}${m("CPA", usd(a.cpa), cls(a.cpa, T.tCPA, T.maxCPA))}${m("Tushum", usd(a.revenue))}${m("ROAS", a.roas ? a.roas.toFixed(1) + "×" : "—", a.roas ? (a.roas >= T.be ? "g" : "r") : "")}</div></div>
    ${rs.length ? `<div class="card" style="margin-top:10px"><h3 style="margin-bottom:10px">Rad etish sabablari</h3><div class="fn">${rs.map(([k, n]) => `<div class="fr"><span style="text-align:left;font-family:inherit;font-weight:400;white-space:normal">${esc(k)}</span><div class="b"><i class="r" style="width:${n / rmax * 100}%"></i></div><span>${n}</span></div>`).join("")}</div></div>` : ""}
    <div class="row" style="margin-top:12px"><a class="btn s" style="text-decoration:none;color:inherit" href="https://adsmanager.facebook.com/adsmanager/manage/ads?selected_ad_ids=${encodeURIComponent(a.ad_id)}" target="_blank" rel="noopener">🔗 Ads Manager</a><button class="btn p" data-close>Yopish</button></div>`);
}

async function vLeads() {
  const L = await api(`/api/p/${S.pid}/leads?period=${S.period}`);
  const f0 = L.funnel[0]?.n || 1, rmax = Math.max(1, ...L.reasons.map(r => r[1])), ed = S.role !== "viewer";
  return hero(`<h1 style="font-size:24px;margin-top:14px">Voronka va lidlar</h1><p style="color:rgba(255,255,255,.75);font-size:13px;margin-top:4px">Arizalar qayerda yo'qolyapti: kabinetda, formada yoki qo'ng'iroqda.</p>${periods()}`, 8) + demoNote()
  + `<div class="main"><section class="card"><div class="ch"><div><h2>Sotuv voronkasi</h2><p>AmoCRM holatlari bo'yicha · ${esc(LBL[S.period])}</p></div></div>
     ${L.funnel.length ? `<div class="fn">${L.funnel.map((s, i) => { const prev = i ? L.funnel[i - 1].n : s.n; const drop = prev ? s.n / prev : 0;
       return `<div class="fr"><span style="text-align:left;font-family:inherit;font-weight:500;white-space:normal">${esc(s.name)}</span><div class="b"><i style="width:${s.n / f0 * 100}%"></i></div><span>${fmt(s.n)} ${i ? `<em>${pct(drop * 100)}</em>` : ""}</span></div>`; }).join("")}</div>
     <p class="note" style="margin-top:10px">Foiz — oldingi bosqichdan o'tganlar ulushi. Eng past foiz — asosiy yo'qotish joyi.</p>` : `<p class="note">AmoCRM ulanmagan yoki voronka holatlari hali yuklanmagan.</p>`}</section>
   <section class="card"><div class="ch"><div><h2>CRM'ga yetib bormaganlar</h2><p>Facebook formada bor, AmoCRM'da yo'q</p></div>${ed && L.missing.n ? `<button class="btn p sm" id="push">Hammasini yuklash</button>` : ""}</div>
     ${L.missing.n ? `<div class="ml">${L.missing.list.slice(0, 50).map(l => `<div><span>${esc(l.name || "—")} <small>${esc(l.phone)}</small></span><small>${new Date(l.created_at).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small></div>`).join("")}</div><p class="note" style="margin-top:8px">${L.missing.n} / ${L.missing.fb} lid (${pct(L.missing.n / Math.max(1, L.missing.fb) * 100)}) yo'qolgan.</p>` : `<div class="empty">✓ Barcha arizalar CRM'da.</div>`}</section>
   <section class="card"><div class="ch"><div><h2>Rad etish sabablari</h2><p>«Yo'qotildi» bitimlar</p></div></div>${L.reasons.length ? `<div class="fn">${L.reasons.slice(0, 10).map(([k, n]) => `<div class="fr"><span style="text-align:left;font-family:inherit;font-weight:400;white-space:normal">${esc(k)}</span><div class="b"><i class="r" style="width:${n / rmax * 100}%"></i></div><span>${n} <em>${pct(n / Math.max(1, L.tot.lost) * 100)}</em></span></div>`).join("")}</div>` : `<p class="note">Rad etilgan bitim yo'q.</p>`}</section>
   <section class="card"><div class="ch"><div><h2>Menejerlar</h2><p>Lid → sotuv konversiyasi</p></div></div>${L.managers.length ? `<table><tr><th>Menejer</th><th class="n">Lid</th>${L.hasQ ? `<th class="n">Sifatli</th>` : ""}<th class="n">Sotuv</th><th class="n">Konv.</th></tr>${L.managers.map(m => `<tr><td>${esc(m.name)}</td><td class="n">${m.leads}</td>${L.hasQ ? `<td class="n">${m.qual}</td>` : ""}<td class="n">${m.won}</td><td class="n" style="color:${m.conv >= (L.tot.winRate || 0) ? "#047857" : "#DC2626"}">${pct(m.conv * 100)}</td></tr>`).join("")}</table><p class="note" style="margin-top:8px">O'rtacha konversiya ${pct((L.tot.winRate || 0) * 100)}. Qizil — o'rtachadan past.</p>` : `<p class="note">Ma'lumot yo'q.</p>`}</section></div>`;
}
function bindLeads() { $("#push")?.addEventListener("click", async e => { e.target.disabled = true; try { const r = await api(`/api/p/${S.pid}/missing/push`, { method: "POST", body: {} }); haptic("medium"); toast(`✓ ${r.pushed} ta ariza CRM'ga yuklandi`); } catch (err) { toast("Xato: " + err.message); } render(); }); }

function vAi() {
  const sug = ["Qaysi kreativ eng sifatli lid beryapti va nega?", "Qaysi e'lonni o'chirish kerak?", "Byudjetni qayerga qayta taqsimlash kerak?", "Sotuv bo'limi qayerda lid yo'qotyapti?", "Ertaga qanday hook'ni test qilay?"];
  return hero(`<h1 style="font-size:24px;margin-top:14px">AI-targetolog</h1><p style="color:rgba(255,255,255,.75);font-size:13px;margin-top:4px">Claude kabinet, CRM va qarorlar jurnalini ko'rib javob beradi.</p>${periods()}`, 8) + demoNote()
  + `<div class="main"><section class="card"><div class="ch"><div><h2>Bugungi reja</h2><p>Holat, kreativlar, 3 ta harakat, sotuv bo'limi, test g'oyasi</p></div></div>
     <button class="btn p wide" id="plan" ${S.me.ai ? "" : "disabled"}>🧠 Reja tuzish</button>${S.ai ? `<div class="ai" style="margin-top:12px" id="planOut">${esc(S.ai)}</div><button class="btn s sm" id="cpPlan" style="margin-top:8px">⧉ Nusxa</button>` : `<div class="ai" style="margin-top:12px;display:none" id="planOut"></div>`}
     ${S.me.ai ? "" : `<p class="note" style="margin-top:8px">${S.demo ? "Demo'da AI ilova claude.ai'da ochilganda ishlaydi." : "Serverda ANTHROPIC_API_KEY sozlanmagan."} Qoida asosidagi tahlil (Bosh sahifa) baribir ishlaydi.</p>`}</section>
   <section class="card"><div class="ch"><div><h2>Agentdan so'rang</h2><p>Oddiy tilda, o'zbek yoki rus tilida</p></div>${S.chat.length ? `<button class="btn s sm" id="clr">Tozalash</button>` : ""}</div>
     ${S.chat.length ? "" : `<div class="orb"></div>`}<div class="msgs" id="msgs">${S.chat.map(m => `<div class="msg ${m.role === "user" ? "u" : "a"}">${esc(m.content)}</div>`).join("")}</div>
     ${S.chat.length ? "" : `<div class="sug">${sug.map(s => `<button data-q="${esc(s)}">${esc(s)}</button>`).join("")}</div>`}
     <form class="inp" id="chatF" style="margin-top:10px"><input id="q" placeholder="Savolingiz…" autocomplete="off" ${S.me.ai ? "" : "disabled"}><button class="btn p" ${S.me.ai ? "" : "disabled"}>➤</button></form></section></div>`;
}
function bindAi() {
  $("#plan")?.addEventListener("click", async e => { const b = e.target; b.disabled = true; b.textContent = "🧠 O'ylayapman…"; const out = $("#planOut"); out.style.display = ""; out.textContent = "Kabinet, CRM va jurnal tahlil qilinmoqda…";
    try { const r = await api(`/api/p/${S.pid}/ai/plan`, { method: "POST", body: { period: S.period } }); S.ai = r.text; render(false); } catch (err) { out.textContent = "Xato: " + err.message; b.disabled = false; b.textContent = "🧠 Reja tuzish"; } });
  $("#cpPlan")?.addEventListener("click", () => copy(S.ai));
  $("#clr")?.addEventListener("click", () => { S.chat = []; render(false); });
  const ask = async q => { if (!q.trim()) return; S.chat.push({ role: "user", content: q.trim() }); S.chat.push({ role: "assistant", content: "O'ylayapman…" }); render(false);
    try { const r = await api(`/api/p/${S.pid}/ai/chat`, { method: "POST", body: { period: S.period, messages: S.chat.slice(0, -1) } }); S.chat.at(-1).content = r.text; } catch (err) { S.chat.at(-1).content = "Xato: " + err.message; }
    render(false); setTimeout(() => $("#msgs")?.lastElementChild?.scrollIntoView({ block: "center" }), 50); };
  $$("[data-q]").forEach(b => b.addEventListener("click", () => ask(b.dataset.q)));
  $("#chatF")?.addEventListener("submit", e => { e.preventDefault(); const v = $("#q").value; $("#q").value = ""; ask(v); });
}

/* ---- Ko'proq: jurnal, sozlamalar, asboblar ---- */
async function vMore() {
  const tabs = [["imp", "Import"], ["log", "Jurnal"], ["set", "Sozlamalar"], ["tools", "Asboblar"]];
  let body = "";
  if (S.more === "imp") {
    body = `<section class="card"><div class="ch"><div><h2>Ads Manager'dan CSV import</h2><p>Token va API kerak emas — eksport qilingan faylni yuklang</p></div></div>
      <ol style="margin:0 0 14px;padding-left:20px;font-size:14px;line-height:1.7;color:var(--t2)">
        <li>Ads Manager'da <b>«Объявления»</b> (Ads) tabini oching va sanani tanlang (masalan, oxirgi 30 kun).</li>
        <li><b>«Разбивка» → «По времени» → «День»</b> ni tanlang — kunlar bo'yicha tahlil aniq chiqadi.</li>
        <li>Ustunlarda bo'lsin: sarf, показы, охват, частота, клики по ссылке, <b>лиды</b> (yoki результаты).</li>
        <li><b>«Отчеты» → «Экспорт данных таблицы» → CSV</b> ni bosing va faylni shu yerga yuklang.</li></ol>
      <label class="btn p wide" style="cursor:pointer">📄 CSV faylni tanlash<input type="file" id="csvF" accept=".csv,.tsv,.txt,text/csv" style="display:none"></label>
      <p class="note" style="margin:10px 0 6px">yoki jadvalni Ads Manager'dan nusxalab shu yerga joylang:</p>
      <div class="fld"><textarea id="csvT" rows="5" placeholder="Название объявления, Потраченная сумма (USD), Лиды…"></textarea></div>
      <button class="btn s" id="csvGo" style="margin-top:8px">Import qilish</button>
      <div id="csvOut" class="note" style="margin-top:12px;white-space:pre-wrap"></div></section>
      <section class="card"><h2>Keyin nima?</h2><p class="muted" style="margin-top:6px;font-size:14px">Import tugagach, <b>Sozlamalar</b>da o'rtacha chek, marja va konversiyani kiriting — maqsadli CPL va qoidalar shunga moslashadi. So'ng Bosh va Kreativlar bo'limlarini oching.</p></section>`;
  } else if (S.more === "log") {
    const J = await api(`/api/p/${S.pid}/journal`);
    const K = { ok: ["QABUL", "ok"], skip: ["O'TKAZILDI", "mut"], snz: ["KEYINROQ", "warn"], push: ["CRM", "info"], capi: ["CAPI", "info"], ai: ["AI", "info"], man: ["QO'LDA", "info"], error: ["XATO", "bad"] };
    body = `<section class="card"><div class="ch"><div><h2>Qarorlar jurnali</h2><p>Har bir harakat — sababi va natijasi bilan</p></div></div>${J.events.length ? `<div class="ml" style="max-height:none">${J.events.map(e => `<div style="display:grid;gap:4px;justify-content:stretch"><span class="row" style="justify-content:space-between"><b class="tag t-${(K[e.type] || K.man)[1]}">${(K[e.type] || K.man)[0]}</b><small>${new Date(e.created_at).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small></span><span>${esc(e.text)}</span></div>`).join("")}</div>` : `<p class="note">Hali yozuv yo'q.</p>`}</section>`;
  } else if (S.more === "set") {
    if (S.role !== "admin") body = `<section class="card"><p class="note">Sozlamalarni faqat loyiha admini o'zgartira oladi.</p></section>`;
    else { const G = await api(`/api/p/${S.pid}/settings`); const c = G.cfg; S.G = G;
      const f = (id, l, v, t = "text", x = "") => `<div class="fld"><label for="${id}">${l}</label><input id="${id}" type="${t}" value="${esc(v ?? "")}" ${x}></div>`;
      const pipes = [...new Set(G.statuses.map(s => s.pipeline_id))];
      const tgl = (id, l, v) => `<label class="tg">${l}<input type="checkbox" id="${id}" ${v ? "checked" : ""}></label>`;
      body = `<section class="card"><div class="sect"><h2>Loyiha</h2>${f("sName", "Nomi", G.name)}<div class="fld"><label>Telegram guruhni ulash</label><div class="code">/link ${esc(G.code)}</div><p class="note">Botni jamoa guruhiga qo'shing va guruhda shu buyruqni yozing. Hisobot, ogohlantirish va tugmalar o'sha guruhga keladi.</p></div></div>
        <div class="sect"><h2>Meta Ads</h2><p class="note">Business Settings → System users → token (ads_read, ads_management, leads_retrieval, pages_read_engagement).</p>${f("mAcc", "Reklama kabineti ID (act_…)", c.meta.account_id)}${f("mTok", "Access token", c.meta.token, "password", 'autocomplete="off"')}<div class="fg">${f("mPage", "Facebook sahifa ID (lid-formalar)", c.meta.page_id)}${f("mPTok", "Sahifa tokeni (ixtiyoriy)", c.meta.page_token, "password", 'autocomplete="off"')}</div>${f("mDs", "Dataset / Pixel ID (Conversions API)", c.meta.dataset_id)}</div>
        <div class="sect"><h2>AmoCRM</h2><p class="note">AmoCRM → Sozlamalar → Integratsiyalar → «Uzoq muddatli token».</p><div class="fg">${f("aSub", "Subdomen (masalan: colba)", c.amo.subdomain)}${f("aPipe", "Voronka ID (bo'sh = hammasi)", c.amo.pipeline_id || "", "number")}</div>${f("aTok", "Uzoq muddatli token", c.amo.token, "password", 'autocomplete="off"')}
          <div class="fg">${f("aAd", "E'lon ID / utm_content maydoni", c.amo.ad_field)}${f("aFb", "FB lead ID maydoni", c.amo.fb_lead_field)}</div>
          <div class="fld"><label>«Sifatli lid» holatlari</label>${G.statuses.length ? `<div class="sts">${pipes.map(pl => G.statuses.filter(s => s.pipeline_id === pl && ![142, 143].includes(+s.status_id)).map(s => `<label><input type="checkbox" class="qs" value="${s.status_id}" ${c.amo.qualified_status_ids.map(Number).includes(+s.status_id) ? "checked" : ""}>${esc(s.name)} <span class="note">· ${pl}</span></label>`).join("")).join("")}</div>` : `<p class="note">AmoCRM ulangach va bir marta yangilangach, holatlar shu yerda chiqadi.</p>`}</div>
          <div class="fg"><div class="fld"><label for="aCur">Bitim summasi valyutasi</label><select id="aCur"><option ${c.amo.price_currency === "UZS" ? "selected" : ""}>UZS</option><option ${c.amo.price_currency === "USD" ? "selected" : ""}>USD</option></select></div>${f("eRate", "Kurs (so'm / $)", c.econ.usdRate, "number")}</div></div>
        <div class="sect"><h2>Biznes iqtisodi</h2><div class="fg">${f("eChk", "O'rtacha chek, $", c.econ.chk, "number", 'step="any"')}${f("eMar", "Marja, %", c.econ.mar, "number", 'step="any"')}${f("eCr", "Liddan sotuvga, %", c.econ.cr, "number", 'step="any"')}${f("eRes", "Zaxira, %", c.econ.res, "number", 'step="any"')}${f("eCpl", "Maqsadli CPL (bo'sh = avto)", c.econ.cplOver || "", "number", 'step="any"')}${f("eCap", "Kunlik byudjet limiti, $", c.econ.dailyCap || "", "number", 'step="any"')}</div><p class="note" id="econNote"></p></div>
        <div class="sect"><h2>Avtomatika</h2>${tgl("xStop", "Avtostop: arizasiz pul sarflayotgan e'lonni o'zi pauza qiladi", c.auto.autostop)}${tgl("xPush", "Yo'qolgan arizalarni CRM'ga avtomatik yuklash", c.auto.push_missing)}${tgl("xCapi", "CRM holatlarini Meta'ga qaytarish (Conversions API)", c.auto.capi)}${f("xHour", "Tonggi hisobot soati (0–23)", c.report_hour, "number", 'min="0" max="23"')}</div>
        <div class="sect"><h2>A'zolar</h2><p class="note">Telegram ID'ni @userinfobot dan bilib olasiz. Ko'ruvchi — faqat ko'radi; muharrir — qarorlarni tasdiqlaydi; admin — sozlamalar.</p>
          ${G.members.map(m => `<div class="row" style="justify-content:space-between"><span class="mono">${m.tg_id}</span><span class="tag t-info">${m.role}</span><button class="btn s sm" data-rm="${m.tg_id}">O'chirish</button></div>`).join("")}
          <div class="row"><input class="fld" id="nId" placeholder="Telegram ID" inputmode="numeric" style="flex:1;min-height:44px;border-radius:12px;border:1px solid var(--line);padding:0 12px;font-size:16px"><select id="nRole" style="min-height:44px;border-radius:12px;border:1px solid var(--line);padding:0 8px;background:#fff"><option value="viewer">ko'ruvchi</option><option value="editor">muharrir</option><option value="admin">admin</option></select><button class="btn s" id="addM">+</button></div></div>
        <div class="row" style="margin-top:18px"><button class="btn p" id="save">Saqlash</button><button class="btn s" id="test">Ulanishni tekshirish</button>${S.me.isAdmin ? `<button class="btn s" id="newP">+ Yangi loyiha</button>` : ""}</div><div id="testOut" class="note" style="margin-top:10px;white-space:pre-wrap"></div></section>`; }
  } else {
    body = `<section class="card"><div class="ch"><div><h2>UTM generator (Meta)</h2><p>Dinamik parametrlar — CRM'da har bir lid e'lon bilan bog'lanadi</p></div></div>
      <div class="fld"><label for="uUrl">Sayt manzili</label><input id="uUrl" value="https://example.uz"></div><div class="ai mono" id="uOut" style="margin-top:10px;font-size:12.5px;word-break:break-all"></div><div class="row" style="margin-top:8px"><button class="btn s sm" id="uC1">⧉ To'liq havola</button><button class="btn s sm" id="uC2">⧉ Faqat parametrlar</button></div>
      <p class="note" style="margin-top:8px">utm_content={{ad.id}} — AmoCRM'dagi «E'lon ID» maydoniga tushadi va agent shu orqali kreativ sifatini hisoblaydi.</p></section>
     <section class="card"><div class="ch"><div><h2>Unit-iqtisod</h2><p>Qancha CPL'gacha reklama foydali</p></div></div><div class="fg"><div class="fld"><label for="cChk">Chek, $</label><input id="cChk" type="number" value="120" step="any"></div><div class="fld"><label for="cMar">Marja, %</label><input id="cMar" type="number" value="50" step="any"></div><div class="fld"><label for="cCr">Liddan sotuvga, %</label><input id="cCr" type="number" value="4" step="any"></div><div class="fld"><label for="cRes">Zaxira, %</label><input id="cRes" type="number" value="40" step="any"></div></div><div class="kpis" id="cOut" style="margin-top:12px"></div></section>
     <section class="card"><div class="ch"><div><h2>Byudjet rejasi</h2><p>Sotuv rejasidan kunlik byudjetgacha, +20% qadamlar bilan</p></div></div><div class="fg"><div class="fld"><label for="bPlan">Sotuv rejasi / oy</label><input id="bPlan" type="number" value="60"></div><div class="fld"><label for="bCpl">CPL, $</label><input id="bCpl" type="number" value="1.5" step="any"></div><div class="fld"><label for="bCr">Konversiya, %</label><input id="bCr" type="number" value="4" step="any"></div><div class="fld"><label for="bNow">Hozirgi kunlik, $</label><input id="bNow" type="number" value="50" step="any"></div></div><div class="ai" id="bOut" style="margin-top:12px"></div></section>`;
  }
  return hero(`<h1 style="font-size:24px;margin-top:14px">Ko'proq</h1><div class="chips">${tabs.map(([k, l]) => `<button class="chip ${S.more === k ? "on" : ""}" data-more="${k}">${l}</button>`).join("")}</div>`, 6) + demoNote() + `<div class="main">${body}</div>`;
}
function bindMore() {
  $$("[data-more]").forEach(b => b.addEventListener("click", () => { S.more = b.dataset.more; render(); }));
  if (S.more === "imp") {
    const go = async text => { const out = $("#csvOut"); if (!text.trim()) return toast("Fayl yoki matn kerak"); out.textContent = "O'qilmoqda…";
      try { const r = await api(`/api/p/${S.pid}/import/ads`, { method: "POST", body: { text } }); haptic("medium");
        out.textContent = `✅ ${r.ads} ta e'lon, ${r.rows} qator, ${r.days.length} kun (${r.days[0]} — ${r.days.at(-1)})` + (r.warnings.length ? "\n\n⚠️ " + r.warnings.join("\n⚠️ ") : "") + "\n\nEndi Bosh va Kreativlar bo'limlarini oching.";
        toast("✓ Import tugadi"); if (S.demo) await loadMe(); if (r.days.length) { const span = (Date.parse(r.days.at(-1)) - Date.parse(r.days[0])) / 864e5; S.period = span > 13 ? "30d" : span > 6 ? "14d" : "7d"; } }
      catch (err) { out.textContent = "❌ " + err.message; } };
    $("#csvF").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 14e6) return toast("Fayl juda katta (14 MB dan oshmasin)"); go(await f.text()); });
    $("#csvGo").addEventListener("click", () => go($("#csvT").value));
  }
  if (S.more === "tools") {
    const utm = () => { const base = $("#uUrl").value.trim() || "https://example.uz", q = "utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.id}}"; $("#uOut").textContent = base + (base.includes("?") ? "&" : "?") + q; $("#uOut").dataset.q = q; };
    $("#uUrl").addEventListener("input", utm); utm(); $("#uC1").onclick = () => copy($("#uOut").textContent); $("#uC2").onclick = () => copy($("#uOut").dataset.q);
    const unit = () => { const T = targets({ chk: +$("#cChk").value || 0, mar: +$("#cMar").value || 1, cr: +$("#cCr").value || 0, res: +$("#cRes").value || 0, cplOver: 0 });
      $("#cOut").innerHTML = [["Maqsadli CPL", usd(T.tCPL)], ["Maks. CPL", usd(T.maxCPL)], ["Maqsadli CPA", usd(T.tCPA)], ["Zararsizlik ROAS", T.be.toFixed(2) + "×"]].map(([l, v]) => `<div class="kp" style="background:var(--hero)"><small>${l}</small><b style="color:#fff">${v}</b></div>`).join(""); };
    ["cChk", "cMar", "cCr", "cRes"].forEach(i => $("#" + i).addEventListener("input", unit)); unit();
    const bud = () => { const plan = +$("#bPlan").value || 0, cpl = +$("#bCpl").value || 0, cr = (+$("#bCr").value || 1) / 100, now = +$("#bNow").value || 1;
      const leads = plan / cr, month = leads * cpl, day = month / 30; let s = `Kerakli lidlar: ${fmt(leads)} / oy\nOylik byudjet: ${usd(month)}\nKunlik byudjet: ${usd(day)}\n\n`;
      if (day <= now) s += "Hozirgi byudjet yetarli."; else { const n = Math.ceil(Math.log(day / now) / Math.log(1.2)); let v = now; s += `Masshtab: ${n} kun (kuniga +20%)\n`; for (let i = 1; i <= Math.min(n, 12); i++) { v = Math.min(v * 1.2, day); s += `${i}-kun: ${usd(v)}\n`; } }
      $("#bOut").textContent = s; };
    ["bPlan", "bCpl", "bCr", "bNow"].forEach(i => $("#" + i).addEventListener("input", bud)); bud();
  }
  if (S.more === "set" && $("#save")) {
    const econ = () => { const T = targets({ chk: +$("#eChk").value || 0, mar: +$("#eMar").value || 1, cr: +$("#eCr").value || 0, res: +$("#eRes").value || 0, cplOver: +$("#eCpl").value || 0 }); $("#econNote").textContent = `Maqsadli CPL ${usd(T.tCPL)} · maks. CPL ${usd(T.maxCPL)} · maqsadli CPA ${usd(T.tCPA)} · maks. CPA ${usd(T.maxCPA)}`; };
    ["eChk", "eMar", "eCr", "eRes", "eCpl"].forEach(i => $("#" + i).addEventListener("input", econ)); econ();
    const v = id => $("#" + id).value.trim(), n = id => +$("#" + id).value || 0;
    $("#save").onclick = async () => {
      const cfg = { meta: { account_id: v("mAcc"), token: v("mTok"), page_id: v("mPage"), page_token: v("mPTok"), dataset_id: v("mDs") },
        amo: { subdomain: v("aSub"), token: v("aTok"), pipeline_id: n("aPipe"), ad_field: v("aAd"), fb_lead_field: v("aFb"), price_currency: v("aCur"), qualified_status_ids: S.G.statuses.length ? $$(".qs").filter(x => x.checked).map(x => +x.value) : S.G.cfg.amo.qualified_status_ids },
        econ: { chk: n("eChk"), mar: Math.min(99, Math.max(1, n("eMar"))), cr: Math.max(.1, n("eCr")), res: n("eRes"), cplOver: n("eCpl"), dailyCap: n("eCap"), usdRate: n("eRate") || 12700 },
        auto: { autostop: $("#xStop").checked, push_missing: $("#xPush").checked, capi: $("#xCapi").checked }, report_hour: Math.min(23, Math.max(0, n("xHour"))) };
      try { await api(`/api/p/${S.pid}/settings`, { method: "PUT", body: { name: v("sName"), cfg } }); haptic("medium"); toast("✓ Saqlandi"); await loadMe(); render(); } catch (err) { toast("Xato: " + err.message); } };
    $("#test").onclick = async () => { $("#testOut").textContent = "Tekshirilmoqda…"; try { const r = await api(`/api/p/${S.pid}/test`, { method: "POST", body: {} }); $("#testOut").textContent = `Meta: ${r.meta}\nAmoCRM: ${r.amo}\nAI: ${r.ai}`; } catch (err) { $("#testOut").textContent = err.message; } };
    $("#addM").onclick = async () => { if (!n("nId")) return toast("Telegram ID kiriting"); await api(`/api/p/${S.pid}/members`, { method: "POST", body: { tg_id: n("nId"), role: v("nRole") } }); toast("✓ Qo'shildi"); render(); };
    $$("[data-rm]").forEach(b => b.onclick = async () => { await api(`/api/p/${S.pid}/members/${b.dataset.rm}`, { method: "DELETE" }); render(); });
    $("#newP")?.addEventListener("click", () => { const s = sheet(`<h2>Yangi loyiha</h2><div class="fld" style="margin-top:12px"><label for="npN">Mijoz / loyiha nomi</label><input id="npN" placeholder="Masalan: Stomatologiya klinikasi"></div><div class="row" style="margin-top:14px"><button class="btn p" id="npOk">Yaratish</button><button class="btn s" data-close>Bekor qilish</button></div>`);
      $("#npOk", s).onclick = async () => { try { const r = await api("/api/projects", { method: "POST", body: { name: $("#npN", s).value.trim() || "Yangi loyiha" } }); s.remove(); await loadMe(); S.pid = r.id; S.more = "set"; render(); toast("✓ Loyiha yaratildi — ulanishlarni kiriting"); } catch (err) { toast(err.message); } }; });
  }
}

/* ================= router ================= */
const VIEWS = { home: [vHome, bindHome], cre: [vCre, bindCre], leads: [vLeads, bindLeads], ai: [async () => vAi(), bindAi], more: [vMore, bindMore] };
async function render(top = true) {
  if (!S.pid) { app.innerHTML = hero(`<h1 style="font-size:24px;margin-top:16px">Xush kelibsiz!</h1>`) + `<div class="main"><section class="card"><h2>Sizga hali loyiha biriktirilmagan</h2><p class="muted" style="margin-top:8px">Admin sizni Ko'proq → Sozlamalar → A'zolar bo'limiga qo'shishi kerak. Sizning Telegram ID: <b class="mono">${esc(S.me?.user?.id ?? "—")}</b></p>${S.me?.isAdmin ? `<button class="btn p" id="np0" style="margin-top:12px">+ Birinchi loyihani yaratish</button>` : ""}</section></div>`;
    $("#np0")?.addEventListener("click", async () => { const r = await api("/api/projects", { method: "POST", body: { name: "Birinchi loyiha" } }); await loadMe(); S.pid = r.id; S.view = "more"; S.more = "set"; render(); }); return; }
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === S.view));
  const [view, bind] = VIEWS[S.view];
  const y = scrollY;
  try { app.innerHTML = await view(); bind(); } catch (err) { app.innerHTML = hero("") + `<div class="main"><section class="card"><h2>Xatolik</h2><p class="muted" style="margin-top:6px">${esc(err.message)}</p><button class="btn p" id="retry" style="margin-top:12px">Qayta urinish</button></section></div>`; $("#retry").onclick = () => render(); }
  $("#psel")?.addEventListener("change", e => { S.pid = +e.target.value; S.ai = null; S.chat = []; try { localStorage.setItem("ct-pid", S.pid); } catch {} render(); });
  $$("[data-install]").forEach(b => b.addEventListener("click", async () => { try { await desktop.install.request(); toast("O'rnatish oynasini tasdiqlang"); } catch (err) { toast(err?.message || "O'rnatib bo'lmadi"); } }));
  $$("[data-per]").forEach(b => b.addEventListener("click", () => { S.period = b.dataset.per; render(false); }));
  $$("[data-go]").forEach(b => b.addEventListener("click", () => { S.view = b.dataset.go; render(); }));
  scrollTo(0, top ? 0 : y);
}
$("#nav").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; haptic(); S.view = b.dataset.v; render(); });

async function loadMe() { S.me = await api("/api/me"); }
async function boot() {
  try { sample = window.claude?.use ? await Promise.race([window.claude.use("sample"), new Promise(r => setTimeout(() => r(null), 4000))]) : null; } catch { sample = null; }
  try { desktop = window.claude?.use ? await Promise.race([window.claude.use("desktop"), new Promise(r => setTimeout(() => r(null), 4000))]) : null;
    canInstall = !desktop?.fs && (await desktop?.install?.state?.()) === "available"; } catch { canInstall = false; }
  try { await loadMe(); }
  catch (err) {
    if (initData && err.status === 401) { app.innerHTML = `<div class="main"><section class="card"><h2>Kirish rad etildi</h2><p class="muted">Botni qayta oching yoki admin bilan bog'laning.</p></section></div>`; return; }
    const { generateDemo } = await import("./demo.js");
    DEMO = generateDemo(); DEMO.dec = []; DEMO.decId = 1; DEMO.members = [{ tg_id: 123456789, role: "editor" }]; DEMO.lastSync = Date.now() - 12 * 60000;
    S.demo = true;
    try { const c = JSON.parse(localStorage.getItem("ct-cfg") || "null"); if (c) { DEMO.project.cfg = { ...DEMO.project.cfg, ...c.cfg }; } const t = localStorage.getItem("ct-csv"); if (t) await demoApi("/api/p/1/import/ads", "POST", { text: t, restore: true }); if (c?.name) DEMO.project.name = c.name; } catch {}
    demoDecisions(); await loadMe();
  }
  let saved = 0; try { saved = +localStorage.getItem("ct-pid"); } catch {}
  const qp = +new URLSearchParams(location.search).get("p");
  S.pid = [qp, saved].find(id => id && S.me.projects.some(p => p.id === id)) || S.me.projects[0]?.id || null;
  render();
}
boot();
