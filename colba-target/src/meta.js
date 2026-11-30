// Meta Marketing / Graph API mijozi
import { config } from "./config.js";
import { sleep } from "./util.js";

const LEAD_TYPES = ["lead", "onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead", "leadgen_grouped"];

export class Meta {
  constructor(cfg) {
    this.token = cfg.token; this.account = String(cfg.account_id || "").replace(/^act_/, "");
    this.pageId = cfg.page_id; this.pageToken = cfg.page_token || cfg.token; this.dataset = cfg.dataset_id;
    this.base = `https://graph.facebook.com/${config.metaVersion}`;
  }
  get ok() { return !!(this.token && this.account); }

  async call(pathOrUrl, params = {}, method = "GET", token = this.token) {
    const url = new URL(pathOrUrl.startsWith("http") ? pathOrUrl : this.base + pathOrUrl);
    const body = new URLSearchParams();
    const target = method === "GET" ? url.searchParams : body;
    for (const [k, v] of Object.entries(params)) target.set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
    if (!url.searchParams.has("access_token")) target.set("access_token", token);
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(url, method === "GET" ? {} : { method, body });
      const json = await res.json().catch(() => ({}));
      if (json.error) {
        const code = json.error.code;
        if ([4, 17, 32, 613, 80004].includes(code) && attempt < 2) { await sleep(5000 * (attempt + 1)); continue; }
        const e = new Error(`Meta: ${json.error.message}`); e.code = code; throw e;
      }
      return json;
    }
  }
  async paged(path, params, token = this.token) {
    const out = []; let page = await this.call(path, params, "GET", token);
    while (page) { out.push(...(page.data || [])); page = page.paging?.next ? await this.call(page.paging.next, {}, "GET", token) : null; }
    return out;
  }

  /** Kabinet holati: 1 = faol, 2 = bloklangan, 3 = to'lanmagan qarz */
  account_info() { return this.call(`/act_${this.account}`, { fields: "name,account_status,disable_reason,currency,amount_spent,balance,spend_cap,timezone_name" }); }

  /** E'lonlar darajasidagi kunlik statistika */
  async insights(since, until) {
    const rows = await this.paged(`/act_${this.account}/insights`, {
      level: "ad", time_increment: 1, time_range: { since, until }, limit: 500,
      fields: "ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,spend,impressions,reach,frequency,clicks,inline_link_clicks,actions,video_thruplay_watched_actions,date_start",
    });
    return rows.map(r => {
      const act = Object.fromEntries((r.actions || []).map(a => [a.action_type, +a.value]));
      const leads = Math.max(0, ...LEAD_TYPES.map(t => act[t] || 0));
      return {
        date: r.date_start, ad_id: r.ad_id, ad_name: r.ad_name, adset_id: r.adset_id, adset_name: r.adset_name,
        campaign_id: r.campaign_id, campaign_name: r.campaign_name, spend: +r.spend || 0, impressions: +r.impressions || 0,
        reach: +r.reach || 0, clicks: +r.clicks || 0, link_clicks: +r.inline_link_clicks || 0, leads,
        video3s: act.video_view || 0, thruplay: +(r.video_thruplay_watched_actions?.[0]?.value || 0), frequency: +r.frequency || 0,
      };
    });
  }

  /** E'lonlar ro'yxati, kreativ rasmi va guruh byudjeti bilan */
  ads() {
    return this.paged(`/act_${this.account}/ads`, {
      limit: 200, fields: "id,name,effective_status,adset_id,campaign_id,adset{name,daily_budget},campaign{name},creative{thumbnail_url,image_url,body,title}",
    });
  }

  /** Sahifadagi lid-formalar va ulardan tushgan arizalar (leads_retrieval ruxsati kerak) */
  async leadForms() { return this.pageId ? this.paged(`/${this.pageId}/leadgen_forms`, { fields: "id,name,status", limit: 100 }, this.pageToken) : []; }
  formLeads(formId, sinceSec) {
    return this.paged(`/${formId}/leads`, {
      fields: "id,created_time,ad_id,ad_name,form_id,field_data", limit: 200,
      filtering: [{ field: "time_created", operator: "GREATER_THAN", value: sinceSec }],
    }, this.pageToken);
  }

  /** Harakatlar — faqat tasdiqdan keyin chaqiriladi */
  pauseAd(adId) { return this.call(`/${adId}`, { status: "PAUSED" }, "POST"); }
  activateAd(adId) { return this.call(`/${adId}`, { status: "ACTIVE" }, "POST"); }
  async adsetBudget(adsetId) { const r = await this.call(`/${adsetId}`, { fields: "daily_budget,name" }); return +r.daily_budget || 0; }
  setAdsetBudget(adsetId, cents) { return this.call(`/${adsetId}`, { daily_budget: Math.round(cents) }, "POST"); }

  /** Conversions API: CRM holatini Meta'ga qaytarish (algoritm sifatli lid va sotuvdan o'rganadi) */
  sendCrmEvents(events) {
    if (!this.dataset || !events.length) return null;
    return this.call(`/${this.dataset}/events`, { data: events }, "POST");
  }
}
