// Meta va AmoCRM'dan ma'lumot tortish hamda ularni bir-biriga bog'lash
import { Meta } from "./meta.js";
import { Amo, fieldValue, contactPhone } from "./amocrm.js";
import { all, get, run, tx, kvGet, kvSet, logEvent } from "./db.js";
import { ymd, addDays, normPhone } from "./util.js";

export async function syncMeta(p, days = 3) {
  const m = new Meta(p.cfg.meta); if (!m.ok) return { skipped: true };
  const until = ymd(), since = addDays(until, -(days - 1));
  const rows = await m.insights(since, until);
  const ads = await m.ads();
  tx(() => {
    run("DELETE FROM ad_daily WHERE project_id=? AND date BETWEEN ? AND ?", p.id, since, until);
    const ins = `INSERT INTO ad_daily(project_id,date,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,spend,impressions,reach,clicks,link_clicks,leads,video3s,thruplay,frequency) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
    for (const r of rows) run(ins, p.id, r.date, r.ad_id, r.ad_name, r.adset_id, r.adset_name, r.campaign_id, r.campaign_name, r.spend, r.impressions, r.reach, r.clicks, r.link_clicks, r.leads, r.video3s, r.thruplay, r.frequency);
    for (const a of ads) run(`INSERT INTO ads(project_id,ad_id,name,status,adset_id,adset_name,campaign_id,campaign_name,thumb,body,adset_budget,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(project_id,ad_id) DO UPDATE SET name=excluded.name,status=excluded.status,adset_id=excluded.adset_id,adset_name=excluded.adset_name,campaign_id=excluded.campaign_id,campaign_name=excluded.campaign_name,thumb=excluded.thumb,body=excluded.body,adset_budget=excluded.adset_budget,updated_at=excluded.updated_at`,
      p.id, a.id, a.name, a.effective_status, a.adset_id, a.adset?.name || "", a.campaign_id, a.campaign?.name || "", a.creative?.thumbnail_url || a.creative?.image_url || "", a.creative?.body || a.creative?.title || "", +a.adset?.daily_budget || 0, Date.now());
  });
  let leads = 0;
  if (p.cfg.meta.page_id) {
    const key = `fbl:${p.id}`, sinceSec = +(kvGet(key) || Math.floor(Date.now() / 1000) - 3 * 86400);
    const forms = await m.leadForms();
    for (const f of forms) {
      for (const l of await m.formLeads(f.id, sinceSec - 600)) {
        const fd = Object.fromEntries((l.field_data || []).map(x => [x.name, x.values?.[0] || ""]));
        const phone = fd.phone_number || fd.phone || Object.entries(fd).find(([k]) => /phone|telefon|tel/i.test(k))?.[1] || "";
        const name = fd.full_name || fd.first_name || Object.entries(fd).find(([k]) => /name|ism/i.test(k))?.[1] || "";
        const r = run(`INSERT OR IGNORE INTO fb_leads(project_id,id,created_at,ad_id,form_id,phone,name,raw) VALUES(?,?,?,?,?,?,?,?)`,
          p.id, l.id, Date.parse(l.created_time), l.ad_id || "", l.form_id || f.id, phone, name, JSON.stringify(fd));
        leads += Number(r.changes);
      }
    }
    kvSet(key, Math.floor(Date.now() / 1000));
  }
  return { rows: rows.length, ads: ads.length, leads };
}

export async function syncAmo(p, { full = false } = {}) {
  const a = new Amo(p.cfg.amo); if (!a.ok) return { skipped: true };
  const key = `amo:${p.id}`;
  // Holatlar va foydalanuvchilar — kuniga bir marta yoki birinchi ishga tushishda
  const metaKey = `amometa:${p.id}`;
  if (full || !kvGet(metaKey) || Date.now() - +kvGet(metaKey) > 864e5) {
    const pipes = await a.pipelines(), users = await a.users();
    tx(() => {
      run("DELETE FROM crm_statuses WHERE project_id=?", p.id);
      for (const pl of pipes) for (const s of pl._embedded?.statuses || []) run("INSERT INTO crm_statuses VALUES(?,?,?,?,?)", p.id, pl.id, s.id, s.name, s.sort);
      for (const u of users) run("INSERT INTO crm_users VALUES(?,?,?) ON CONFLICT DO UPDATE SET name=excluded.name", p.id, u.id, u.name);
    });
    kvSet(metaKey, Date.now());
  }
  const sinceSec = full || !kvGet(key) ? Math.floor(Date.now() / 1000) - 45 * 86400 : +kvGet(key) - 300;
  let leads = await a.leadsUpdatedSince(sinceSec);
  if (p.cfg.amo.pipeline_id) leads = leads.filter(l => l.pipeline_id === +p.cfg.amo.pipeline_id);
  // Kontakt telefonlari
  const cids = [...new Set(leads.map(l => l._embedded?.contacts?.[0]?.id).filter(Boolean))];
  const phones = Object.fromEntries((await a.contactsByIds(cids)).map(c => [c.id, contactPhone(c)]));
  const adNames = Object.fromEntries(all("SELECT ad_id, lower(name) n FROM ads WHERE project_id=?", p.id).map(r => [r.n, r.ad_id]));
  const adIds = new Set(Object.values(adNames));
  let linked = 0;
  tx(() => {
    for (const l of leads) {
      const phone = phones[l._embedded?.contacts?.[0]?.id] || "";
      const fbId = fieldValue(l, p.cfg.amo.fb_lead_field) ? String(fieldValue(l, p.cfg.amo.fb_lead_field)) : null;
      const utmContent = fieldValue(l, p.cfg.amo.ad_field) ?? fieldValue(l, "utm_content");
      let adId = null;
      if (fbId) adId = get("SELECT ad_id FROM fb_leads WHERE project_id=? AND id=?", p.id, fbId)?.ad_id || null;
      if (!adId && utmContent) {
        const v = String(utmContent).trim();
        adId = adIds.has(v) || /^\d{9,}$/.test(v) ? v : adNames[v.toLowerCase()] || null;
      }
      if (!adId && phone) {
        const np = normPhone(phone);
        const fb = np && all("SELECT id, ad_id, phone FROM fb_leads WHERE project_id=? AND created_at BETWEEN ? AND ?", p.id, l.created_at * 1000 - 3 * 864e5, l.created_at * 1000 + 864e5).find(f => normPhone(f.phone) === np);
        if (fb) { adId = fb.ad_id; run("UPDATE fb_leads SET crm_lead_id=? WHERE project_id=? AND id=?", l.id, p.id, fb.id); }
      }
      if (fbId) run("UPDATE fb_leads SET crm_lead_id=? WHERE project_id=? AND id=?", l.id, p.id, fbId);
      if (adId) linked++;
      run(`INSERT INTO crm_leads(project_id,id,name,created_at,updated_at,closed_at,status_id,pipeline_id,price,responsible_id,ad_id,fb_lead_id,utm_source,utm_campaign,utm_content,phone,loss_reason)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(project_id,id) DO UPDATE SET name=excluded.name,updated_at=excluded.updated_at,closed_at=excluded.closed_at,
        status_id=excluded.status_id,pipeline_id=excluded.pipeline_id,price=excluded.price,responsible_id=excluded.responsible_id,ad_id=COALESCE(excluded.ad_id,crm_leads.ad_id),
        fb_lead_id=COALESCE(excluded.fb_lead_id,crm_leads.fb_lead_id),utm_source=excluded.utm_source,utm_campaign=excluded.utm_campaign,utm_content=excluded.utm_content,phone=excluded.phone,loss_reason=excluded.loss_reason`,
        p.id, l.id, l.name || "", l.created_at * 1000, l.updated_at * 1000, l.closed_at ? l.closed_at * 1000 : null, l.status_id, l.pipeline_id, +l.price || 0,
        l.responsible_user_id || 0, adId, fbId, fieldValue(l, "utm_source"), fieldValue(l, "utm_campaign"), utmContent ? String(utmContent) : null, phone,
        l._embedded?.loss_reason?.[0]?.name || null);
    }
    // Telefon bo'yicha qolgan FB lidlarni CRM bilan solishtirish
    const open = all("SELECT id, phone, created_at FROM fb_leads WHERE project_id=? AND crm_lead_id IS NULL AND created_at > ?", p.id, Date.now() - 30 * 864e5);
    if (open.length) {
      const byPhone = new Map(all("SELECT id, phone FROM crm_leads WHERE project_id=? AND created_at > ?", p.id, Date.now() - 35 * 864e5).map(c => [normPhone(c.phone), c.id]));
      for (const f of open) { const id = byPhone.get(normPhone(f.phone)); if (id && normPhone(f.phone)) run("UPDATE fb_leads SET crm_lead_id=? WHERE project_id=? AND id=?", id, p.id, f.id); }
    }
  });
  kvSet(key, Math.floor(Date.now() / 1000));
  return { leads: leads.length, linked };
}

/** CRM'ga yetib bormagan FB lidlar */
export function missingLeads(p, fromMs = Date.now() - 7 * 864e5, toMs = Date.now()) {
  // Yaqinda kelgan lid CRM'ga hali tushmagan bo'lishi mumkin — 15 daqiqa kutamiz
  return all(`SELECT f.*, a.name ad_name FROM fb_leads f LEFT JOIN ads a ON a.project_id=f.project_id AND a.ad_id=f.ad_id
    WHERE f.project_id=? AND f.crm_lead_id IS NULL AND f.pushed=0 AND f.created_at BETWEEN ? AND ? AND f.created_at < ? ORDER BY f.created_at DESC`,
    p.id, fromMs, toMs, Date.now() - 15 * 60000);
}

export async function pushMissing(p, ids = null) {
  const a = new Amo(p.cfg.amo); if (!a.ok) throw new Error("AmoCRM ulanmagan");
  let list = missingLeads(p, Date.now() - 30 * 864e5);
  if (ids) list = list.filter(l => ids.includes(l.id));
  let n = 0;
  for (const l of list) {
    const fields = [];
    const fid = await fieldId(a, p, p.cfg.amo.fb_lead_field); if (fid) fields.push({ field_id: fid, values: [{ value: l.id }] });
    const aid = await fieldId(a, p, p.cfg.amo.ad_field); if (aid && l.ad_id) fields.push({ field_id: aid, values: [{ value: l.ad_id }] });
    const r = await a.createLead({ name: l.name || `FB lid ${l.phone}`, phone: l.phone, pipeline_id: p.cfg.amo.pipeline_id, status_id: p.cfg.amo.push_status_id, fields, tags: ["Facebook", "Colba Target"] });
    const crmId = r?.[0]?.id;
    run("UPDATE fb_leads SET pushed=1, crm_lead_id=? WHERE project_id=? AND id=?", crmId || null, p.id, l.id);
    n++;
  }
  if (n) logEvent(p.id, "push", `${n} ta yo'qolgan ariza CRM'ga qaytarildi`);
  return n;
}
const fieldCache = new Map();
async function fieldId(a, p, name) {
  if (!name) return null;
  const k = p.id + ":" + name;
  if (!fieldCache.has(k)) {
    const fs = await a.leadFields().catch(() => []);
    for (const f of fs) { fieldCache.set(p.id + ":" + (f.code || "").toLowerCase(), f.id); fieldCache.set(p.id + ":" + (f.name || "").toLowerCase(), f.id); }
    if (!fieldCache.has(k)) fieldCache.set(k, null);
  }
  return fieldCache.get(p.id + ":" + String(name).toLowerCase()) ?? fieldCache.get(k);
}

/** Conversions API: sifatli lid va sotuvlarni Meta'ga qaytarish */
export async function sendCapi(p) {
  if (!p.cfg.auto.capi || !p.cfg.meta.dataset_id) return 0;
  const m = new Meta(p.cfg.meta);
  const q = new Set(p.cfg.amo.qualified_status_ids.map(Number)), w = new Set(p.cfg.amo.won_status_ids.map(Number));
  const rows = all("SELECT * FROM crm_leads WHERE project_id=? AND fb_lead_id IS NOT NULL AND updated_at > ?", p.id, Date.now() - 7 * 864e5);
  const events = [], marks = [];
  for (const l of rows) {
    const sent = new Set((l.capi_sent || "").split(",").filter(Boolean));
    const add = (name, extra = {}) => { if (sent.has(name)) return; sent.add(name);
      events.push({ event_name: name, event_time: Math.floor(Date.now() / 1000), action_source: "system_generated", user_data: { lead_id: l.fb_lead_id }, custom_data: { lead_event_source: "AmoCRM", event_source: "crm", ...extra } }); };
    if (q.has(l.status_id) || w.has(l.status_id)) add("QualifiedLead");
    if (w.has(l.status_id)) add("Purchase", { value: priceUsd(p, l.price), currency: "USD" });
    marks.push([ [...sent].join(","), l.id ]);
  }
  for (let i = 0; i < events.length; i += 500) await m.sendCrmEvents(events.slice(i, i + 500));
  for (const [s, id] of marks) run("UPDATE crm_leads SET capi_sent=? WHERE project_id=? AND id=?", s, p.id, id);
  if (events.length) logEvent(p.id, "capi", `${events.length} ta CRM hodisasi Meta'ga yuborildi`);
  return events.length;
}
export const priceUsd = (p, price) => p.cfg.amo.price_currency === "UZS" ? (price || 0) / (p.cfg.econ.usdRate || 12700) : (price || 0);

export async function syncAll(p, opts = {}) {
  const out = {};
  try { out.meta = await syncMeta(p, opts.days || 3); } catch (e) { out.metaError = e.message; }
  try { out.amo = await syncAmo(p, opts); } catch (e) { out.amoError = e.message; }
  try { out.capi = await sendCapi(p); } catch (e) { out.capiError = e.message; }
  kvSet(`sync:${p.id}`, Date.now());
  return out;
}
