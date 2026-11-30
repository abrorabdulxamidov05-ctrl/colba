// Qarorlarni bajarish — faqat tasdiqdan keyin (yoki avtostop yoqilgan bo'lsa)
import { Meta } from "./meta.js";
import { get, all, run, logEvent } from "./db.js";
import { usd } from "./util.js";

const PAUSE_KINDS = ["stop", "pause", "cre", "nosale"];

export async function resolveDecision(p, id, action, userId = 0) {
  const d = get("SELECT * FROM decisions WHERE id=? AND project_id=?", id, p.id);
  if (!d) throw new Error("Qaror topilmadi");
  if (d.status !== "new") return { already: true, d };
  let result = "";
  if (action === "ok") result = await execute(p, d);
  else if (action === "skip") result = "O'tkazib yuborildi";
  else if (action === "snz") result = "24 soatga qoldirildi";
  run("UPDATE decisions SET status=?, resolved_at=?, resolved_by=?, result=? WHERE id=?", action, Date.now(), userId, result, id);
  logEvent(p.id, action === "ok" ? "ok" : action, `${d.tag}: ${d.ad_name} — ${result}${action === "ok" ? ". Sabab: " + d.why : ""}`);
  return { d, result };
}

export async function execute(p, d) {
  const m = new Meta(p.cfg.meta);
  if (!m.ok) return "Qabul qilindi (Meta ulanmagan — qo'lda bajaring)";
  if (PAUSE_KINDS.includes(d.kind)) { await m.pauseAd(d.ad_id); run("UPDATE ads SET status='PAUSED' WHERE project_id=? AND ad_id=?", p.id, d.ad_id); return "E'lon pauza qilindi"; }
  if (d.kind === "scale" || d.kind === "loss") {
    const ad = get("SELECT adset_id FROM ads WHERE project_id=? AND ad_id=?", p.id, d.ad_id);
    if (!ad?.adset_id) return "Guruh topilmadi — qo'lda bajaring";
    const cur = await m.adsetBudget(ad.adset_id);
    if (!cur) return "Guruhda kunlik byudjet yo'q (CBO) — kampaniya byudjetini qo'lda o'zgartiring";
    let next = Math.round(cur * (d.kind === "scale" ? 1.2 : 0.8));
    if (d.kind === "scale" && p.cfg.econ.dailyCap > 0) {
      const total = all("SELECT DISTINCT adset_id, adset_budget FROM ads WHERE project_id=? AND status='ACTIVE'", p.id).reduce((s, x) => s + (x.adset_budget || 0), 0);
      const room = p.cfg.econ.dailyCap * 100 - total;
      if (room <= 0) return `Kunlik limit ${usd(p.cfg.econ.dailyCap)} to'lgan — byudjet oshirilmadi`;
      next = Math.min(next, cur + room);
    }
    await m.setAdsetBudget(ad.adset_id, next);
    run("UPDATE ads SET adset_budget=? WHERE project_id=? AND adset_id=?", next, p.id, ad.adset_id);
    return `Guruh byudjeti ${usd(cur / 100)} → ${usd(next / 100)}`;
  }
  return "Qabul qilindi — bajarish jamoaga topshirildi";
}

/** Avtostop: arizasiz pul sarflayotgan e'lonni darhol pauza qilish (guruhdagi oxirgi faol e'longa tegmaydi) */
export async function autostop(p, decisions) {
  if (!p.cfg.auto.autostop) return [];
  const done = [];
  for (const d of decisions.filter(x => x.k === "stop" || x.kind === "stop")) {
    const ad = get("SELECT adset_id FROM ads WHERE project_id=? AND ad_id=?", p.id, d.ad_id);
    const alive = ad ? get("SELECT COUNT(*) n FROM ads WHERE project_id=? AND adset_id=? AND status='ACTIVE' AND ad_id<>?", p.id, ad.adset_id, d.ad_id).n : 1;
    if (!alive) continue;
    try { const r = await resolveDecision(p, d.id, "ok", 0); done.push({ ...d, result: r.result }); } catch (e) { logEvent(p.id, "error", "Avtostop: " + e.message); }
  }
  return done;
}
