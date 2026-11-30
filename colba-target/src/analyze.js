// Ma'lumotlar bazasidan o'qib, umumiy tahlil yadrosiga (public/core.js) beradi
import { all, get, run } from "./db.js";
import { range, PERIOD_LABEL, ymd } from "./util.js";
import { analyze as core, forecast, reportText, aiPayload } from "../public/core.js";

export function loadData(p, r) {
  const histFrom = Math.min(r.fromMs, Date.parse(ymd().slice(0, 8) + "01T00:00:00Z") - 6 * 3600e3);
  return {
    rows: all("SELECT * FROM ad_daily WHERE project_id=? AND date BETWEEN ? AND ?", p.id, r.since < ymd().slice(0, 8) + "01" ? r.since : ymd().slice(0, 8) + "01", r.until),
    ads: all("SELECT * FROM ads WHERE project_id=?", p.id),
    crm: all("SELECT * FROM crm_leads WHERE project_id=? AND created_at >= ?", p.id, histFrom),
    fb: all("SELECT id, created_at, ad_id, phone, name, crm_lead_id, pushed FROM fb_leads WHERE project_id=? AND created_at >= ?", p.id, histFrom),
    statuses: all("SELECT * FROM crm_statuses WHERE project_id=?", p.id),
    users: all("SELECT * FROM crm_users WHERE project_id=?", p.id),
  };
}

export function analyzeProject(p, period = "7d") {
  const r = range(period);
  const data = loadData(p, r);
  const A = core(data, p.cfg, r);
  // prognoz uchun oy boshidan kunlik qator
  const m = range("month");
  const M = core(data, p.cfg, m);
  A.forecast = forecast(M.series, ymd());
  A.period = { key: period, label: PERIOD_LABEL[period] || period, ...r };
  return A;
}

export function report(p, period = "yesterday") {
  const A = analyzeProject(p, period);
  return { text: reportText(p, A, A.period.label), A };
}

export function journal(p, n = 30) {
  return all("SELECT created_at, type, text FROM events WHERE project_id=? ORDER BY id DESC LIMIT ?", p.id, n);
}
export function aiData(p, period = "7d") {
  const A = analyzeProject(p, period);
  return aiPayload(p, A, A.period.label, journal(p, 10).map(j => j.text));
}

/** Qoidalardan yangi qarorlar yaratish (bir e'lon uchun bir xil turdagi ochiq qaror takrorlanmaydi) */
export function makeDecisions(p, period = "3d") {
  const A = analyzeProject(p, period);
  const created = [];
  for (const a of A.actions.filter(x => x.v.pr <= 1)) {
    const open = get("SELECT id FROM decisions WHERE project_id=? AND ad_id=? AND kind=? AND (status='new' OR (status IN ('skip','snz') AND resolved_at > ?))", p.id, a.ad_id, a.v.k, Date.now() - (a.v.k === "stop" ? 864e5 : 3 * 864e5));
    if (open) continue;
    const r = run("INSERT INTO decisions(project_id,created_at,ad_id,ad_name,kind,pr,tag,why,act) VALUES(?,?,?,?,?,?,?,?,?)", p.id, Date.now(), a.ad_id, a.name, a.v.k, a.v.pr, a.v.tag, a.v.why, a.v.act);
    created.push({ id: Number(r.lastInsertRowid), ...a.v, ad_id: a.ad_id, ad_name: a.name, adset_id: a.adset_id });
  }
  return created;
}
export function openDecisions(p) {
  return all("SELECT * FROM decisions WHERE project_id=? AND status='new' ORDER BY pr, id DESC LIMIT 20", p.id);
}
