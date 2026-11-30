// HTTP server: Mini App fayllari va API (Telegram initData orqali himoyalangan)
import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config, mergeCfg } from "./config.js";
import { all, get, run, tx, getProject, projectsFor, roleFor, createProject, saveProjectCfg, kvGet, logEvent } from "./db.js";
import { analyzeProject, openDecisions, journal, aiData, makeDecisions } from "./analyze.js";
import { resolveDecision } from "./actions.js";
import { syncAll, pushMissing } from "./sync.js";
import { aiEnabled, aiPlan, aiChat } from "./ai.js";
import { reportText, parseAdsCsv } from "../public/core.js";
import { Meta } from "./meta.js";
import { Amo } from "./amocrm.js";

const __dir = path.dirname(fileURLToPath(import.meta.url));

/** Telegram WebApp initData imzosini tekshirish */
export function verifyInitData(raw) {
  if (!raw || !config.botToken) return null;
  const params = new URLSearchParams(raw);
  const hash = params.get("hash"); if (!hash) return null;
  params.delete("hash");
  const dcs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(config.botToken).digest();
  const calc = crypto.createHmac("sha256", secret).update(dcs).digest("hex");
  if (calc.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash))) return null;
  if (Date.now() / 1000 - +params.get("auth_date") > 86400 * 7) return null;
  try { return JSON.parse(params.get("user")); } catch { return null; }
}

const SECRET_KEYS = [["meta", "token"], ["meta", "page_token"], ["amo", "token"]];
const mask = v => v ? "••••" + String(v).slice(-4) : "";
function publicCfg(cfg) { const c = structuredClone(cfg); for (const [a, b] of SECRET_KEYS) c[a][b] = mask(c[a][b]); return c; }

export function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));
  app.use(express.static(path.join(__dir, "../public"), { extensions: ["html"], maxAge: "5m" }));

  // --- auth ---
  app.use("/api", (req, res, next) => {
    let user = verifyInitData(req.get("X-Tg-Init-Data"));
    if (!user && config.devAuthUser) user = { id: config.devAuthUser, first_name: "Dev" };
    if (!user) return res.status(401).json({ error: "Telegram orqali oching" });
    req.user = user; next();
  });
  const proj = (minRole = "viewer") => (req, res, next) => {
    const p = getProject(+req.params.id); const role = p && roleFor(req.user.id, p.id);
    const rank = { viewer: 0, editor: 1, admin: 2 };
    if (!role || rank[role] < rank[minRole]) return res.status(403).json({ error: "Ruxsat yo'q" });
    req.p = p; req.role = role; next();
  };
  const wrap = fn => (req, res) => Promise.resolve(fn(req, res)).catch(err => { console.error(err); res.status(500).json({ error: err.message }); });

  app.get("/api/me", (req, res) => res.json({
    user: req.user, isAdmin: config.adminIds.includes(req.user.id), ai: aiEnabled(),
    projects: projectsFor(req.user.id).map(p => ({ id: p.id, name: p.name, role: p.role })),
  }));
  app.post("/api/projects", wrap((req, res) => {
    if (!config.adminIds.includes(req.user.id)) return res.status(403).json({ error: "Faqat bosh admin" });
    const p = createProject(String(req.body.name || "Yangi loyiha").slice(0, 80), req.body.cfg || {});
    logEvent(p.id, "man", "Loyiha yaratildi"); res.json({ id: p.id });
  }));

  app.get("/api/p/:id/overview", proj(), (req, res) => {
    makeDecisions(req.p);
    const A = analyzeProject(req.p, req.query.period || "7d");
    res.json({ project: { id: req.p.id, name: req.p.name, code: req.p.code, role: req.role, connected: { meta: !!req.p.cfg.meta.token, amo: !!req.p.cfg.amo.token, tg: !!req.p.cfg.tg.chat_id } },
      period: A.period, T: A.T, tot: A.tot, forecast: A.forecast, funnel: A.funnel, series: A.series, badges: A.badges, hasQ: A.hasQ,
      badgeAds: Object.fromEntries(Object.entries(A.badges).map(([k, id]) => [k, id && pickAd(A.ads.find(a => a.ad_id === id))])),
      missing: { n: A.missing.n, fb: A.missing.fb }, decisions: openDecisions(req.p), lastSync: +kvGet(`sync:${req.p.id}`) || 0,
      report: reportText(req.p, A, A.period.label) });
  });
  const pickAd = a => a && ({ ...a, days: undefined });
  app.get("/api/p/:id/creatives", proj(), (req, res) => {
    const A = analyzeProject(req.p, req.query.period || "7d");
    res.json({ ads: A.ads.map(pickAd), adsets: A.adsets, campaigns: A.campaigns, badges: A.badges, T: A.T, hasQ: A.hasQ });
  });
  app.get("/api/p/:id/leads", proj(), (req, res) => {
    const A = analyzeProject(req.p, req.query.period || "7d");
    res.json({ missing: A.missing, reasons: A.reasons, managers: A.managers, funnel: A.funnel, tot: A.tot, hasQ: A.hasQ });
  });
  app.get("/api/p/:id/journal", proj(), (req, res) => res.json({ events: journal(req.p, 100), decisions: all("SELECT * FROM decisions WHERE project_id=? ORDER BY id DESC LIMIT 50", req.p.id) }));
  app.post("/api/p/:id/decisions/:did", proj("editor"), wrap(async (req, res) => res.json(await resolveDecision(req.p, +req.params.did, req.body.action, req.user.id))));
  app.post("/api/p/:id/refresh-decisions", proj("editor"), (req, res) => { makeDecisions(req.p); res.json({ decisions: openDecisions(req.p) }); });
  app.post("/api/p/:id/sync", proj("editor"), wrap(async (req, res) => res.json(await syncAll(req.p, { full: !!req.body.full, days: req.body.full ? 30 : 3 }))));
  app.post("/api/p/:id/missing/push", proj("editor"), wrap(async (req, res) => res.json({ pushed: await pushMissing(req.p, req.body.ids || null) })));
  app.post("/api/p/:id/ai/plan", proj(), wrap(async (req, res) => {
    const text = await aiPlan(aiData(req.p, req.body.period || "7d")); logEvent(req.p.id, "ai", "AI-reja tuzildi"); res.json({ text });
  }));
  app.post("/api/p/:id/ai/chat", proj(), wrap(async (req, res) => res.json({ text: await aiChat(aiData(req.p, req.body.period || "7d"), req.body.messages || []) })));

  // --- Ads Manager CSV import (API tokensiz ishlash uchun) ---
  app.post("/api/p/:id/import/ads", proj("editor"), (req, res) => {
    const r = parseAdsCsv(String(req.body.text || ""));
    if (!r.rows.length) return res.status(400).json({ error: r.warnings.join(" ") || "Fayl o'qilmadi" });
    tx(() => {
      const ids = [...new Set(r.rows.map(x => x.ad_id))];
      for (const d of r.days) for (const id of ids) run("DELETE FROM ad_daily WHERE project_id=? AND date=? AND ad_id=?", req.p.id, d, id);
      const ins = `INSERT INTO ad_daily(project_id,date,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,spend,impressions,reach,clicks,link_clicks,leads,video3s,thruplay,frequency) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
      for (const x of r.rows) run(ins, req.p.id, x.date, x.ad_id, x.ad_name, x.adset_id, x.adset_name, x.campaign_id, x.campaign_name, x.spend, x.impressions, x.reach, x.clicks, x.link_clicks, x.leads, x.video3s, x.thruplay, x.frequency);
      for (const a of r.ads) run(`INSERT INTO ads(project_id,ad_id,name,status,adset_id,adset_name,campaign_id,campaign_name,thumb,body,adset_budget,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(project_id,ad_id) DO UPDATE SET name=excluded.name,status=excluded.status,adset_name=excluded.adset_name,campaign_name=excluded.campaign_name,updated_at=excluded.updated_at`,
        req.p.id, a.ad_id, a.name, a.status, a.adset_id, a.adset_name, a.campaign_id, a.campaign_name, "", "", 0, Date.now());
    });
    logEvent(req.p.id, "man", `CSV import: ${r.ads.length} e'lon, ${r.days.length} kun (${r.days[0]} — ${r.days.at(-1)})`);
    res.json({ ads: r.ads.length, rows: r.rows.length, days: r.days, warnings: r.warnings });
  });

  // --- sozlamalar ---
  app.get("/api/p/:id/settings", proj("admin"), (req, res) => res.json({
    name: req.p.name, code: req.p.code, cfg: publicCfg(req.p.cfg), statuses: all("SELECT * FROM crm_statuses WHERE project_id=? ORDER BY pipeline_id, sort", req.p.id),
    members: all("SELECT tg_id, role FROM members WHERE project_id=?", req.p.id), bot: !!config.botToken,
  }));
  app.put("/api/p/:id/settings", proj("admin"), (req, res) => {
    const next = mergeCfg({ ...req.p.cfg, ...(req.body.cfg || {}) });
    for (const k of ["meta", "amo", "econ", "tg", "auto"]) next[k] = { ...req.p.cfg[k], ...(req.body.cfg?.[k] || {}) };
    for (const [a, b] of SECRET_KEYS) if (String(next[a][b] || "").startsWith("••••")) next[a][b] = req.p.cfg[a][b];
    saveProjectCfg(req.p.id, next);
    if (req.body.name) run("UPDATE projects SET name=? WHERE id=?", String(req.body.name).slice(0, 80), req.p.id);
    logEvent(req.p.id, "man", "Sozlamalar yangilandi"); res.json({ ok: true });
  });
  app.post("/api/p/:id/members", proj("admin"), (req, res) => {
    const id = +req.body.tg_id, role = ["viewer", "editor", "admin"].includes(req.body.role) ? req.body.role : "viewer";
    if (!id) return res.status(400).json({ error: "Telegram ID kerak" });
    run("INSERT INTO members(project_id,tg_id,role) VALUES(?,?,?) ON CONFLICT DO UPDATE SET role=excluded.role", req.p.id, id, role); res.json({ ok: true });
  });
  app.delete("/api/p/:id/members/:tg", proj("admin"), (req, res) => { run("DELETE FROM members WHERE project_id=? AND tg_id=?", req.p.id, +req.params.tg); res.json({ ok: true }); });
  app.post("/api/p/:id/test", proj("admin"), wrap(async (req, res) => {
    const out = {};
    try { const m = new Meta(req.p.cfg.meta); out.meta = m.ok ? `✓ ${(await m.account_info()).name}` : "ulanmagan"; } catch (e) { out.meta = "❌ " + e.message; }
    try { const a = new Amo(req.p.cfg.amo); out.amo = a.ok ? `✓ ${(await a.pipelines()).length} ta voronka` : "ulanmagan"; } catch (e) { out.amo = "❌ " + e.message; }
    out.ai = aiEnabled() ? "✓ yoqilgan" : "ANTHROPIC_API_KEY yo'q"; res.json(out);
  }));
  app.delete("/api/p/:id", proj("admin"), (req, res) => {
    if (!config.adminIds.includes(req.user.id)) return res.status(403).json({ error: "Faqat bosh admin" });
    for (const t of ["ad_daily", "ads", "fb_leads", "crm_leads", "crm_statuses", "crm_users", "decisions", "events"]) run(`DELETE FROM ${t} WHERE project_id=?`, req.p.id);
    run("DELETE FROM projects WHERE id=?", req.p.id); res.json({ ok: true });
  });

  app.get("/health", (req, res) => res.json({ ok: true }));
  app.listen(config.port, () => console.log(`Server: http://localhost:${config.port}`));
  return app;
}
