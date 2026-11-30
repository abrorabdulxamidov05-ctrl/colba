// Jadval: sinxronlash, avtostop, ogohlantirishlar, tonggi hisobot
import { listProjects, kvGet, kvSet, logEvent } from "./db.js";
import { syncAll, missingLeads, pushMissing } from "./sync.js";
import { report, makeDecisions, aiData } from "./analyze.js";
import { autostop } from "./actions.js";
import { notify, decisionKb, decisionText } from "./bot.js";
import { aiEnabled, aiPlan } from "./ai.js";
import { Meta } from "./meta.js";
import { ymd, hourNow, usd, escHtml as e } from "./util.js";
import { all } from "./db.js";

const once = (key, fn) => { if (kvGet(key)) return; kvSet(key, Date.now()); return fn(); };
let busy = false;

export function startJobs() {
  const tick = async () => {
    if (busy) return; busy = true;
    try {
      const min = new Date().getUTCMinutes(), h = hourNow(), today = ymd();
      for (const p of listProjects()) {
        try {
          // 1) Har 20 daqiqada: sinxronlash + qarorlar + avtostop
          if (min % 20 === 2) await cycle(p);
          // 2) Har 30 daqiqada: kabinet holati va sarf sur'ati
          if (min % 30 === 7) await health(p, h, today);
          // 3) Tonggi hisobot
          if (h === +p.cfg.report_hour && min < 15) await once(`rep:${p.id}:${today}`, () => morning(p));
        } catch (err) { logEvent(p.id, "error", err.message); console.error(p.name, err.message); }
      }
    } finally { busy = false; }
  };
  setInterval(tick, 60_000); setTimeout(tick, 5_000);
  console.log("Jadval ishga tushdi");
}

export async function cycle(p) {
  const r = await syncAll(p);
  if (r.metaError) await once(`err:meta:${p.id}:${ymd()}:${hourNow()}`, () => notify(p, `⚠️ Meta bilan aloqa xatosi:\n<code>${e(r.metaError)}</code>`));
  if (r.amoError) await once(`err:amo:${p.id}:${ymd()}:${hourNow()}`, () => notify(p, `⚠️ AmoCRM bilan aloqa xatosi:\n<code>${e(r.amoError)}</code>`));
  if (p.cfg.auto.push_missing) { const n = await pushMissing(p).catch(() => 0); if (n) await notify(p, `🔄 ${n} ta yo'qolgan ariza avtomatik CRM'ga qaytarildi.`); }
  const created = makeDecisions(p);
  const stopped = await autostop(p, created);
  for (const d of stopped) await notify(p, `⛔️ <b>Avtostop: e'lon pauza qilindi</b>\n\n🎬 ${e(d.ad_name)}\n💸 ${e(d.why)}\n\nUnga endi pul sarflanmaydi. Qaytarish — Ads Manager'da yoki Mini App'da.`);
  // Yangi P0 qarorlar (avtostopdan tashqari) — darhol tugmalar bilan
  for (const d of created.filter(x => x.pr === 0 && !stopped.find(s => s.id === x.id)).slice(0, 3)) await notify(p, decisionText({ ...d, tag: d.tag, ad_name: d.ad_name }), { reply_markup: decisionKb(d) });
}

async function health(p, h, today) {
  const m = new Meta(p.cfg.meta); if (!m.ok) return;
  const acc = await m.account_info();
  const prev = kvGet(`accst:${p.id}`);
  if (String(acc.account_status) !== prev) {
    kvSet(`accst:${p.id}`, acc.account_status);
    if (+acc.account_status !== 1) await notify(p, `🚨 <b>KRITIK — kabinetda muammo!</b>\n\n${e(acc.name)}\nHolat: <b>${{ 2: "DISABLED (bloklangan)", 3: "UNSETTLED (to'lanmagan)", 7: "Tekshiruvda", 9: "Grace period", 101: "Yopilgan" }[acc.account_status] || acc.account_status}</b>\nReklama ko'rsatilmasligi mumkin!\n\n👉 business.facebook.com/billing`);
    else if (prev) await notify(p, `✅ Kabinet yana faol: ${e(acc.name)}`);
  }
  // Sarf sur'ati: soat 12–21 orasida, kecha sarfining kutilgan ulushidan 10% kam bo'lsa
  if (h >= 12 && h <= 21) {
    const y = all("SELECT SUM(spend) s FROM ad_daily WHERE project_id=? AND date=?", p.id, new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10))[0]?.s || 0;
    const t = all("SELECT SUM(spend) s FROM ad_daily WHERE project_id=? AND date=?", p.id, today)[0]?.s || 0;
    const expected = y * (h / 24);
    if (y > 10 && t < expected * 0.1) await once(`pace:${p.id}:${today}`, () => notify(p, `⚠️ <b>Byudjet sarfi past!</b>\n\nVaqt: ${h}:00\nSarflandi: <b>${usd(t)}</b>\nKutilgan: ~${usd(expected)} (kecha ${usd(y)})\n\nBilling yoki e'lonlar holatini tekshiring.`));
  }
}

export async function morning(p) {
  const { text, A } = report(p, "yesterday");
  await notify(p, text);
  const f = A.forecast;
  if (f.spend) await notify(p, `📊 <b>Oy oxirigacha prognoz</b>\n\nSarf: ${usd(f.spend)} → <b>${usd(f.pSpend)}</b>\nLidlar: ${Math.round(f.leads)} → <b>${Math.round(f.pLeads)}</b>\nSotuvlar: ${Math.round(f.won)} → <b>${Math.round(f.pWon)}</b>\n${f.left} kun qoldi`);
  const miss = missingLeads(p, Date.now() - 864e5 * 2);
  if (miss.length) await notify(p, `❗ CRM'ga yetib bormagan arizalar: <b>${miss.length}</b>. /missing — ko'rish va yuklash.`);
  if (aiEnabled()) { try { const plan = await aiPlan(aiData(p, "7d")); await notify(p, "🧠 <b>Bugungi reja (Claude)</b>\n\n" + e(plan).slice(0, 3800)); } catch (err) { logEvent(p.id, "error", "AI: " + err.message); } }
}
