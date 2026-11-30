import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { config, mergeCfg } from "./config.js";

fs.mkdirSync(path.dirname(path.resolve(config.dbPath)), { recursive: true });
export const db = new DatabaseSync(config.dbPath);
db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");

db.exec(`
CREATE TABLE IF NOT EXISTS projects(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, code TEXT UNIQUE NOT NULL,
  cfg TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS members(
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, tg_id INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer', PRIMARY KEY(project_id, tg_id)
);
CREATE TABLE IF NOT EXISTS ad_daily(
  project_id INTEGER NOT NULL, date TEXT NOT NULL, ad_id TEXT NOT NULL,
  ad_name TEXT, adset_id TEXT, adset_name TEXT, campaign_id TEXT, campaign_name TEXT,
  spend REAL DEFAULT 0, impressions INTEGER DEFAULT 0, reach INTEGER DEFAULT 0, clicks INTEGER DEFAULT 0,
  link_clicks INTEGER DEFAULT 0, leads INTEGER DEFAULT 0, video3s INTEGER DEFAULT 0, thruplay INTEGER DEFAULT 0,
  frequency REAL DEFAULT 0, PRIMARY KEY(project_id, date, ad_id)
);
CREATE TABLE IF NOT EXISTS ads(
  project_id INTEGER NOT NULL, ad_id TEXT NOT NULL, name TEXT, status TEXT, adset_id TEXT, adset_name TEXT,
  campaign_id TEXT, campaign_name TEXT, thumb TEXT, body TEXT, adset_budget INTEGER, updated_at INTEGER,
  PRIMARY KEY(project_id, ad_id)
);
CREATE TABLE IF NOT EXISTS fb_leads(
  project_id INTEGER NOT NULL, id TEXT NOT NULL, created_at INTEGER, ad_id TEXT, form_id TEXT,
  phone TEXT, name TEXT, raw TEXT, crm_lead_id INTEGER, pushed INTEGER DEFAULT 0,
  PRIMARY KEY(project_id, id)
);
CREATE TABLE IF NOT EXISTS crm_leads(
  project_id INTEGER NOT NULL, id INTEGER NOT NULL, name TEXT, created_at INTEGER, updated_at INTEGER,
  closed_at INTEGER, status_id INTEGER, pipeline_id INTEGER, price REAL DEFAULT 0, responsible_id INTEGER,
  ad_id TEXT, fb_lead_id TEXT, utm_source TEXT, utm_campaign TEXT, utm_content TEXT, phone TEXT,
  loss_reason TEXT, capi_sent TEXT DEFAULT '', PRIMARY KEY(project_id, id)
);
CREATE TABLE IF NOT EXISTS crm_statuses(
  project_id INTEGER NOT NULL, pipeline_id INTEGER NOT NULL, status_id INTEGER NOT NULL, name TEXT, sort INTEGER,
  PRIMARY KEY(project_id, pipeline_id, status_id)
);
CREATE TABLE IF NOT EXISTS crm_users(project_id INTEGER NOT NULL, id INTEGER NOT NULL, name TEXT, PRIMARY KEY(project_id, id));
CREATE TABLE IF NOT EXISTS decisions(
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, created_at INTEGER NOT NULL,
  ad_id TEXT, ad_name TEXT, kind TEXT, pr INTEGER, tag TEXT, why TEXT, act TEXT,
  status TEXT NOT NULL DEFAULT 'new', resolved_at INTEGER, resolved_by INTEGER, result TEXT
);
CREATE TABLE IF NOT EXISTS events(
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, created_at INTEGER NOT NULL,
  type TEXT, text TEXT
);
CREATE TABLE IF NOT EXISTS kv(key TEXT PRIMARY KEY, value TEXT);
CREATE INDEX IF NOT EXISTS ix_crm_ad ON crm_leads(project_id, ad_id, created_at);
CREATE INDEX IF NOT EXISTS ix_fb_ad ON fb_leads(project_id, created_at);
CREATE INDEX IF NOT EXISTS ix_dec ON decisions(project_id, status);
`);

export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const get = (sql, ...p) => db.prepare(sql).get(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);
export function tx(fn) { db.exec("BEGIN"); try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } }

export function getProject(id) {
  const p = get("SELECT * FROM projects WHERE id=?", id);
  if (!p) return null;
  p.cfg = mergeCfg(JSON.parse(p.cfg || "{}"));
  return p;
}
export function listProjects() { return all("SELECT id FROM projects ORDER BY id").map(r => getProject(r.id)); }
export function saveProjectCfg(id, cfg) { run("UPDATE projects SET cfg=? WHERE id=?", JSON.stringify(cfg), id); }
export function createProject(name, cfg = {}) {
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  const r = run("INSERT INTO projects(name, code, cfg, created_at) VALUES(?,?,?,?)", name, code, JSON.stringify(mergeCfg(cfg)), Date.now());
  return getProject(Number(r.lastInsertRowid));
}
export function logEvent(projectId, type, text) { run("INSERT INTO events(project_id, created_at, type, text) VALUES(?,?,?,?)", projectId, Date.now(), type, text); }
export function kvGet(k) { return get("SELECT value FROM kv WHERE key=?", k)?.value; }
export function kvSet(k, v) { run("INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", k, String(v)); }

/** Foydalanuvchi ko'ra oladigan loyihalar */
export function projectsFor(tgId) {
  if (config.adminIds.includes(tgId)) return listProjects().map(p => ({ ...p, role: "admin" }));
  return all("SELECT project_id, role FROM members WHERE tg_id=?", tgId).map(m => ({ ...getProject(m.project_id), role: m.role }));
}
export function roleFor(tgId, projectId) {
  if (config.adminIds.includes(tgId)) return "admin";
  return get("SELECT role FROM members WHERE tg_id=? AND project_id=?", tgId, projectId)?.role || null;
}
