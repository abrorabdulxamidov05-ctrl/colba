import fs from "node:fs";
import path from "node:path";

// .env faylini o'qish (tashqi kutubxonasiz)
const envFile = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const env = process.env;
export const config = {
  botToken: env.BOT_TOKEN || "",
  publicUrl: (env.PUBLIC_URL || "").replace(/\/$/, ""),
  port: +(env.PORT || 8080),
  adminIds: (env.ADMIN_IDS || "").split(",").map(s => s.trim()).filter(Boolean).map(Number),
  anthropicKey: env.ANTHROPIC_API_KEY || "",
  anthropicModel: env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
  metaVersion: env.META_API_VERSION || "v23.0",
  tz: env.TZ_NAME || "Asia/Tashkent",
  dbPath: env.DB_PATH || "./data/colba-target.db",
  devAuthUser: env.NODE_ENV !== "production" && env.DEV_AUTH_USER ? Number(env.DEV_AUTH_USER) : 0,
  isProd: env.NODE_ENV === "production",
};

/** Loyiha sozlamalarining standart qiymatlari */
export const DEFAULT_CFG = {
  meta: { account_id: "", token: "", page_id: "", page_token: "", dataset_id: "" },
  amo: {
    subdomain: "", token: "", pipeline_id: 0,
    qualified_status_ids: [], won_status_ids: [142], lost_status_ids: [143],
    ad_field: "utm_content", fb_lead_field: "fb_lead_id", match_by: "auto",
    price_currency: "UZS", push_status_id: 0,
  },
  econ: { chk: 100, mar: 50, cr: 5, res: 40, cplOver: 0, dailyCap: 0, usdRate: 12700 },
  tg: { chat_id: 0 },
  auto: { autostop: true, autoscale: false, capi: false, push_missing: false },
  report_hour: 9,
};

export function mergeCfg(cfg = {}) {
  const out = structuredClone(DEFAULT_CFG);
  for (const k of Object.keys(out)) {
    if (cfg[k] && typeof out[k] === "object") Object.assign(out[k], cfg[k]);
    else if (cfg[k] !== undefined) out[k] = cfg[k];
  }
  return out;
}
