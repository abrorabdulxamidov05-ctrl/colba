// AmoCRM API v4 mijozi (uzoq muddatli token bilan)
import { sleep } from "./util.js";

export class Amo {
  constructor(cfg) {
    this.sub = String(cfg.subdomain || "").replace(/^https?:\/\//, "").replace(/\.amocrm\.(ru|com).*$/, "");
    this.domain = /\.kommo\.com/.test(cfg.subdomain || "") ? cfg.subdomain.replace(/^https?:\/\//, "").replace(/\/.*$/, "") : `${this.sub}.amocrm.ru`;
    this.token = cfg.token;
  }
  get ok() { return !!(this.sub && this.token); }

  async call(path, { method = "GET", query, body } = {}) {
    const url = new URL(`https://${this.domain}${path}`);
    if (query) for (const [k, v] of Object.entries(query)) {
      if (Array.isArray(v)) v.forEach(x => url.searchParams.append(k, x)); else if (v !== undefined) url.searchParams.set(k, v);
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(url, { method, headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      if (res.status === 204) return null;
      if (res.status === 429) { await sleep(1500 * (attempt + 1)); continue; }
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(`AmoCRM ${res.status}: ${json?.title || json?.detail || res.statusText}`);
      return json;
    }
    throw new Error("AmoCRM: juda ko'p so'rov");
  }

  async paged(path, query, key) {
    const out = [];
    for (let page = 1; page < 200; page++) {
      const r = await this.call(path, { query: { ...query, page, limit: 250 } });
      const items = r?._embedded?.[key] || [];
      out.push(...items);
      if (!r?._links?.next || !items.length) break;
      await sleep(150); // AmoCRM: soniyasiga 7 so'rovdan oshmasin
    }
    return out;
  }

  pipelines() { return this.call("/api/v4/leads/pipelines").then(r => r?._embedded?.pipelines || []); }
  users() { return this.paged("/api/v4/users", {}, "users"); }
  /** Berilgan vaqtdan keyin yangilangan bitimlar (kontakt va rad etish sababi bilan) */
  leadsUpdatedSince(sec) { return this.paged("/api/v4/leads", { "filter[updated_at][from]": sec, with: "contacts,loss_reason", "order[updated_at]": "asc" }, "leads"); }
  async contactsByIds(ids) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) {
      const r = await this.call("/api/v4/contacts", { query: { "filter[id][]": ids.slice(i, i + 50), limit: 250 } });
      out.push(...(r?._embedded?.contacts || []));
      await sleep(150);
    }
    return out;
  }
  /** Yo'qolgan arizani bitim + kontakt sifatida yaratish */
  createLead({ name, phone, pipeline_id, status_id, fields = [], tags = [] }) {
    const lead = { name, _embedded: { tags: tags.map(t => ({ name: t })), contacts: [{ first_name: name || "Facebook lid", custom_fields_values: phone ? [{ field_code: "PHONE", values: [{ value: phone, enum_code: "WORK" }] }] : [] }] } };
    if (pipeline_id) lead.pipeline_id = +pipeline_id;
    if (status_id) lead.status_id = +status_id;
    if (fields.length) lead.custom_fields_values = fields;
    return this.call("/api/v4/leads/complex", { method: "POST", body: [lead] });
  }
  leadFields() { return this.paged("/api/v4/leads/custom_fields", {}, "custom_fields"); }
}

/** Bitimning maxsus maydonidan qiymat olish (field_code yoki nom bo'yicha, katta-kichik harfsiz) */
export function fieldValue(lead, key) {
  if (!key) return null;
  const k = String(key).toLowerCase();
  for (const f of lead.custom_fields_values || []) {
    if ((f.field_code || "").toLowerCase() === k || (f.field_name || "").toLowerCase() === k) return f.values?.[0]?.value ?? null;
  }
  return null;
}
export function contactPhone(c) {
  for (const f of c?.custom_fields_values || []) if (f.field_code === "PHONE") return f.values?.[0]?.value || "";
  return "";
}
