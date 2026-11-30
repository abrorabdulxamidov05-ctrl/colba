// Telegram-bot: hisobotlar, ogohlantirishlar, qaror tugmalari, Mini App tugmasi
import { Bot, InlineKeyboard } from "grammy";
import { config } from "./config.js";
import { all, get, getProject, listProjects, projectsFor, roleFor, saveProjectCfg, logEvent } from "./db.js";
import { report, makeDecisions, openDecisions, analyzeProject, aiData } from "./analyze.js";
import { resolveDecision } from "./actions.js";
import { syncAll, pushMissing, missingLeads } from "./sync.js";
import { aiEnabled, aiPlan } from "./ai.js";
import { escHtml as e, usd, fmt, pct, PERIOD_LABEL } from "./util.js";

export let bot = null;
const appUrl = () => config.publicUrl.startsWith("https://") ? config.publicUrl : null;

export function decisionKb(d) {
  return new InlineKeyboard().text("✅ Qabul qilish", `d:${d.id}:ok`).text("✗ O'tkazish", `d:${d.id}:skip`).text("💤 24 soat", `d:${d.id}:snz`)
    .row().url("🔗 Ads Manager", `https://adsmanager.facebook.com/adsmanager/manage/ads?selected_ad_ids=${encodeURIComponent(d.ad_id)}`);
}
export const decisionText = d => `<b>${e(d.tag)}</b> · ${e(d.ad_name)}\n<i>${e(d.why)}</i>\n<b>Harakat:</b> ${e(d.act)}`;

/** Loyiha chatiga xabar */
export async function notify(p, text, extra = {}) {
  if (!bot || !p.cfg.tg.chat_id) return null;
  try { return await bot.api.sendMessage(p.cfg.tg.chat_id, text, { parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...extra }); }
  catch (err) { logEvent(p.id, "error", "Telegram: " + err.message); return null; }
}
export async function sendLong(chatId, text, extra = {}) {
  for (let i = 0; i < text.length; i += 3900) await bot.api.sendMessage(chatId, text.slice(i, i + 3900), extra);
}

/** Chat yoki foydalanuvchi uchun loyihani aniqlash */
function projectsForCtx(ctx) {
  const chatId = ctx.chat?.id, uid = ctx.from?.id;
  const bound = listProjects().filter(p => +p.cfg.tg.chat_id === chatId);
  if (bound.length) return bound.filter(p => roleFor(uid, p.id) || ctx.chat.type !== "private");
  return projectsFor(uid);
}
async function withProject(ctx, cmd, fn) {
  const ps = projectsForCtx(ctx);
  if (!ps.length) return ctx.reply("Sizga biriktirilgan loyiha yo'q. Admin sizni Mini App → Sozlamalar → A'zolar bo'limida qo'shishi kerak.\nSizning ID: " + ctx.from.id);
  if (ps.length === 1) return fn(ps[0]);
  const kb = new InlineKeyboard(); ps.forEach((p, i) => { kb.text(p.name, `p:${p.id}:${cmd}`); if (i % 2) kb.row(); });
  return ctx.reply("Qaysi loyiha?", { reply_markup: kb });
}

const COMMANDS = {
  async report(ctx, p, arg) {
    const period = PERIOD_LABEL[arg] ? arg : "yesterday";
    const { text } = report(p, period);
    await ctx.reply(text, { parse_mode: "HTML", reply_markup: appUrl() && ctx.chat.type === "private" ? new InlineKeyboard().webApp("📊 Dashboard", appUrl() + "?p=" + p.id) : undefined });
  },
  async actions(ctx, p) {
    const wait = await ctx.reply("🧠 Kabinetni tahlil qilyapman…");
    makeDecisions(p);
    const ds = openDecisions(p).slice(0, 3);
    if (aiEnabled()) { try { const plan = await aiPlan(aiData(p, "7d")); await sendLong(ctx.chat.id, "🎯 Reja (Claude):\n\n" + plan); } catch (err) { await ctx.reply("AI: " + err.message); } }
    await ctx.api.deleteMessage(ctx.chat.id, wait.message_id).catch(() => {});
    if (!ds.length) return ctx.reply("✅ Shoshilinch harakat yo'q — ko'rsatkichlar me'yorda.");
    for (const d of ds) await ctx.reply(decisionText(d), { parse_mode: "HTML", reply_markup: decisionKb(d) });
  },
  async missing(ctx, p) {
    const list = missingLeads(p);
    if (!list.length) return ctx.reply("✅ 7 kunda barcha Facebook arizalari CRM'da.");
    await ctx.reply(`🔍 <b>FB ↔ CRM solishtiruvi (7 kun)</b>\n\n❗ CRM'ga yetib bormagan: <b>${list.length}</b>\n` + list.slice(0, 10).map(l => `• ${e(l.name || "—")} ${e(l.phone)} · ${e(l.ad_name || "")}`).join("\n"),
      { parse_mode: "HTML", reply_markup: new InlineKeyboard().text(`🔄 ${list.length} tasini CRM'ga yuklash`, `m:${p.id}:push`) });
  },
  async creatives(ctx, p, arg) {
    const A = analyzeProject(p, PERIOD_LABEL[arg] ? arg : "7d");
    const n = id => e(A.ads.find(a => a.ad_id === id)?.name || "—");
    const top = A.ads.filter(a => a.spend > 0).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 8);
    await ctx.reply(`🎬 <b>Kreativlar · ${e(A.period.label)}</b>\n\n📈 Eng ko'p lid: ${n(A.badges.leads)}\n💎 Eng sifatli: ${n(A.badges.quality)}\n🏆 Eng ko'p sotuv: ${n(A.badges.sales)}\n💰 Eng arzon sotuv: ${n(A.badges.cheap)}\n⚠️ Eng yomoni: ${n(A.badges.worst)}\n\n`
      + top.map((a, i) => `${i + 1}. ${e(a.name)} — ${a.score ?? "—"} ball\n    ${fmt(a.leads)} lid · CPL ${usd(a.cpl)} · sifat ${pct(a.qRate == null ? null : a.qRate * 100)} · ${a.won} sotuv`).join("\n"), { parse_mode: "HTML" });
  },
  async sync(ctx, p) { const m = await ctx.reply("🔄 Sinxronlanmoqda…"); const r = await syncAll(p); await ctx.api.editMessageText(ctx.chat.id, m.message_id, "✅ Tayyor\n" + summarizeSync(r)); },
};
export const summarizeSync = r => [r.meta?.skipped ? "Meta: ulanmagan" : r.metaError ? "Meta ❌ " + r.metaError : `Meta: ${r.meta.rows} qator, ${r.meta.ads} e'lon, ${r.meta.leads} yangi lid`,
  r.amo?.skipped ? "AmoCRM: ulanmagan" : r.amoError ? "AmoCRM ❌ " + r.amoError : `AmoCRM: ${r.amo.leads} bitim, ${r.amo.linked} tasi e'longa bog'landi`, r.capi ? `CAPI: ${r.capi} hodisa` : ""].filter(Boolean).join("\n");

export function startBot() {
  if (!config.botToken) { console.log("BOT_TOKEN yo'q — bot ishga tushmadi"); return null; }
  bot = new Bot(config.botToken);
  bot.command("start", async ctx => {
    const kb = appUrl() ? new InlineKeyboard().webApp("📊 Colba Target'ni ochish", appUrl()) : undefined;
    await ctx.reply(`Salom! Men <b>Colba Target</b> — AI-targetologman.\n\n/report — hisobot (kecha)\n/report 7d — 7 kunlik\n/actions — hozir nima qilish kerak\n/creatives — kreativlar reytingi\n/missing — CRM'ga yetib bormagan arizalar\n/sync — ma'lumotni yangilash\n/link KOD — guruhni loyihaga ulash\n\nSizning Telegram ID: <code>${ctx.from.id}</code>`, { parse_mode: "HTML", reply_markup: kb });
    if (appUrl()) await ctx.api.setChatMenuButton({ chat_id: ctx.chat.id, menu_button: { type: "web_app", text: "Dashboard", web_app: { url: appUrl() } } }).catch(() => {});
  });
  bot.command("link", async ctx => {
    const code = (ctx.match || "").trim().toUpperCase();
    const p = listProjects().find(x => x.code === code);
    if (!p) return ctx.reply("Kod topilmadi. Kodni Mini App → Sozlamalar'dan oling: /link ABC123");
    if (roleFor(ctx.from.id, p.id) !== "admin") return ctx.reply("Faqat loyiha admini ulay oladi.");
    p.cfg.tg.chat_id = ctx.chat.id; saveProjectCfg(p.id, p.cfg); logEvent(p.id, "man", `Telegram chat ulandi: ${ctx.chat.title || ctx.chat.id}`);
    await ctx.reply(`✅ «${p.name}» shu chatga ulandi. Har kuni ${p.cfg.report_hour}:00 da hisobot keladi.`);
  });
  for (const [cmd, fn] of Object.entries(COMMANDS)) bot.command(cmd, ctx => withProject(ctx, cmd, p => fn(ctx, p, (ctx.match || "").trim())));
  bot.callbackQuery(/^p:(\d+):(\w+)$/, async ctx => {
    const p = getProject(+ctx.match[1]); if (!p || !roleFor(ctx.from.id, p.id)) return ctx.answerCallbackQuery("Ruxsat yo'q");
    await ctx.answerCallbackQuery(); await COMMANDS[ctx.match[2]]?.(ctx, p, "");
  });
  bot.callbackQuery(/^d:(\d+):(ok|skip|snz)$/, async ctx => {
    const d = get("SELECT project_id FROM decisions WHERE id=?", +ctx.match[1]); const p = d && getProject(d.project_id);
    const role = p && roleFor(ctx.from.id, p.id);
    if (!role || role === "viewer") return ctx.answerCallbackQuery({ text: "Faqat admin yoki muharrir tasdiqlay oladi", show_alert: true });
    try {
      const r = await resolveDecision(p, +ctx.match[1], ctx.match[2], ctx.from.id);
      await ctx.answerCallbackQuery(r.already ? "Avval hal qilingan" : "✓");
      const label = { ok: "✓ Qabul qilindi", skip: "✗ O'tkazib yuborildi", snz: "💤 24 soatga qoldirildi" }[ctx.match[2]];
      await ctx.editMessageText(decisionText(r.d) + `\n\n<i>${label}${r.result ? " — " + e(r.result) : ""} · ${e(ctx.from.first_name)}</i>`, { parse_mode: "HTML" });
    } catch (err) { await ctx.answerCallbackQuery({ text: "Xato: " + err.message.slice(0, 180), show_alert: true }); }
  });
  bot.callbackQuery(/^m:(\d+):push$/, async ctx => {
    const p = getProject(+ctx.match[1]); const role = p && roleFor(ctx.from.id, p.id);
    if (!role || role === "viewer") return ctx.answerCallbackQuery({ text: "Ruxsat yo'q", show_alert: true });
    await ctx.answerCallbackQuery("Yuklanmoqda…");
    try { const n = await pushMissing(p); await ctx.editMessageText(`✅ Yuklash tugadi: ${n} ta ariza CRM'ga qaytarildi.`); }
    catch (err) { await ctx.reply("Xato: " + err.message); }
  });
  bot.catch(err => console.error("Bot xatosi:", err.message));
  bot.api.setMyCommands([
    { command: "report", description: "Hisobot (kecha / 7d / month)" }, { command: "actions", description: "Hozir nima qilish kerak" },
    { command: "creatives", description: "Kreativlar reytingi" }, { command: "missing", description: "CRM'ga yetib bormagan arizalar" },
    { command: "sync", description: "Ma'lumotni yangilash" }, { command: "start", description: "Yordam va Mini App" },
  ]).catch(() => {});
  // Barcha chatlar uchun menyu tugmasi — Mini App (manzil o'zgarsa ham avtomatik yangilanadi)
  if (appUrl()) bot.api.setChatMenuButton({ menu_button: { type: "web_app", text: "Colba Target", web_app: { url: appUrl() } } }).catch(() => {});
  bot.start({ drop_pending_updates: true, onStart: me => console.log(`Bot ishga tushdi: @${me.username}`) });
  return bot;
}
