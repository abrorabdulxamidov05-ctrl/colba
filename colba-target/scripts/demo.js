// Namuna loyiha yaratish: npm run demo
import { createProject, run, tx, logEvent } from "../src/db.js";
import { generateDemo } from "../public/demo.js";

const { project, data, events } = generateDemo();
const p = createProject(project.name, project.cfg);
tx(() => {
  for (const r of data.rows) run(`INSERT INTO ad_daily(project_id,date,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,spend,impressions,reach,clicks,link_clicks,leads,video3s,thruplay,frequency) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    p.id, r.date, r.ad_id, r.ad_name, r.adset_id, r.adset_name, r.campaign_id, r.campaign_name, r.spend, r.impressions, r.reach, r.clicks, r.link_clicks, r.leads, r.video3s, r.thruplay, r.frequency);
  for (const a of data.ads) run("INSERT INTO ads(project_id,ad_id,name,status,adset_id,adset_name,campaign_id,campaign_name,thumb,body,adset_budget,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
    p.id, a.ad_id, a.name, a.status, a.adset_id, a.adset_name, a.campaign_id, a.campaign_name, a.thumb, a.body, a.adset_budget, Date.now());
  for (const f of data.fb) run("INSERT INTO fb_leads(project_id,id,created_at,ad_id,form_id,phone,name,raw,crm_lead_id,pushed) VALUES(?,?,?,?,?,?,?,?,?,?)", p.id, f.id, f.created_at, f.ad_id, "form1", f.phone, f.name, "{}", f.crm_lead_id, f.pushed);
  for (const c of data.crm) run(`INSERT INTO crm_leads(project_id,id,name,created_at,updated_at,closed_at,status_id,pipeline_id,price,responsible_id,ad_id,fb_lead_id,utm_source,utm_campaign,utm_content,phone,loss_reason) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    p.id, c.id, c.name, c.created_at, c.updated_at, c.closed_at, c.status_id, c.pipeline_id, c.price, c.responsible_id, c.ad_id, c.fb_lead_id, c.utm_source, c.utm_campaign, c.utm_content, c.phone, c.loss_reason);
  for (const s of data.statuses) run("INSERT INTO crm_statuses VALUES(?,?,?,?,?)", p.id, s.pipeline_id, s.status_id, s.name, s.sort);
  for (const u of data.users) run("INSERT INTO crm_users VALUES(?,?,?)", p.id, u.id, u.name);
});
for (const e of events) run("INSERT INTO events(project_id,created_at,type,text) VALUES(?,?,?,?)", p.id, e.created_at, e.type, e.text);
logEvent(p.id, "man", "Demo loyiha yaratildi");
console.log(`✅ Demo loyiha yaratildi: id=${p.id}, kod=${p.code}. ${data.rows.length} statistika qatori, ${data.crm.length} CRM bitim.`);
