import { config } from "./config.js";
import { listProjects } from "./db.js";
import { startServer } from "./server.js";
import { startBot } from "./bot.js";
import { startJobs } from "./jobs.js";

console.log("Colba Target ishga tushmoqda…");
if (!config.adminIds.length) console.warn("⚠️ ADMIN_IDS bo'sh — hech kim loyiha yarata olmaydi");
if (config.devAuthUser) console.warn("⚠️ DEV_AUTH_USER yoqilgan — faqat lokal sinov uchun!");
startServer();
startBot();
startJobs();
console.log(`Loyihalar: ${listProjects().length}`);
