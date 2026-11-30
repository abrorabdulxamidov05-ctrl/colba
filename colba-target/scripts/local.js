// Colba Target'ni o'z kompyuteringizda ishga tushirish (server kerak emas).
// Telefon va kompyuterdagi Telegram'dan ochish uchun tekin HTTPS manzil (Cloudflare Tunnel) beradi.
// Ishlatish: start.bat (Windows) yoki start.command (Mac) yoki: node scripts/local.js
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const envPath = path.join(root, ".env");
const say = s => console.log("\x1b[36m▶\x1b[0m " + s);

// 1) Sozlamalar (.env) — birinchi marta so'raladi va faqat shu kompyuterda saqlanadi
if (!fs.existsSync(envPath)) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log("\nColba Target — birinchi sozlash. Javoblar faqat shu kompyuterdagi .env faylga yoziladi.\n");
  const bot = (await rl.question("1) Telegram bot tokeni (@BotFather → /newbot): ")).trim();
  const ids = (await rl.question("2) Sizning Telegram ID (@userinfobot dan): ")).trim();
  const ai = (await rl.question("3) ANTHROPIC_API_KEY (ixtiyoriy, Enter — o'tkazib yuborish): ")).trim();
  rl.close();
  fs.writeFileSync(envPath, `BOT_TOKEN=${bot}\nADMIN_IDS=${ids}\nANTHROPIC_API_KEY=${ai}\nANTHROPIC_MODEL=claude-sonnet-5-5\nPORT=8080\nPUBLIC_URL=\nMETA_API_VERSION=v23.0\nTZ_NAME=Asia/Tashkent\nDB_PATH=./data/colba-target.db\n`, { mode: 0o600 });
}
const env = Object.fromEntries(fs.readFileSync(envPath, "utf8").split(/\r?\n/).map(l => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map(m => [m[1], m[2]]));
const port = env.PORT || "8080";
if (!env.BOT_TOKEN) { console.log("❌ .env faylida BOT_TOKEN yo'q. .env ni o'chirib, qayta ishga tushiring."); process.exit(1); }

// 2) cloudflared (tekin HTTPS tunnel) — bo'lmasa yuklab olinadi
const isWin = os.platform() === "win32", arch = os.arch() === "arm64" ? "arm64" : "amd64";
const binDir = path.join(root, "bin"), bin = path.join(binDir, isWin ? "cloudflared.exe" : "cloudflared");
function inPath() { try { execFileSync(isWin ? "where" : "which", ["cloudflared"], { stdio: "ignore" }); return "cloudflared"; } catch { return null; } }
async function getCloudflared() {
  const sys = inPath(); if (sys) return sys;
  if (fs.existsSync(bin)) return bin;
  fs.mkdirSync(binDir, { recursive: true });
  const base = "https://github.com/cloudflare/cloudflared/releases/latest/download/";
  const file = isWin ? `cloudflared-windows-${arch}.exe` : os.platform() === "darwin" ? `cloudflared-darwin-${arch}.tgz` : `cloudflared-linux-${arch}`;
  say(`cloudflared yuklanmoqda (${file})…`);
  const res = await fetch(base + file); if (!res.ok) throw new Error("cloudflared yuklanmadi: " + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (file.endsWith(".tgz")) { const tgz = path.join(binDir, "cf.tgz"); fs.writeFileSync(tgz, buf); execFileSync("tar", ["-xzf", tgz, "-C", binDir]); fs.rmSync(tgz); }
  else fs.writeFileSync(bin, buf);
  if (!isWin) fs.chmodSync(bin, 0o755);
  return bin;
}

let tunnel = null, app = null;
const stop = () => { app?.kill(); tunnel?.kill(); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);

let url = "";
try {
  const cf = await getCloudflared();
  say("HTTPS tunnel ochilmoqda…");
  tunnel = spawn(cf, ["tunnel", "--no-autoupdate", "--url", `http://localhost:${port}`], { stdio: ["ignore", "pipe", "pipe"] });
  url = await new Promise(resolve => {
    const t = setTimeout(() => resolve(""), 45000);
    const on = d => { const m = String(d).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/); if (m) { clearTimeout(t); resolve(m[0]); } };
    tunnel.stdout.on("data", on); tunnel.stderr.on("data", on);
  });
} catch (e) { console.log("⚠️ Tunnel ochilmadi: " + e.message); }
if (!url) console.log("⚠️ HTTPS manzil olinmadi — bot ishlaydi, lekin Mini App telefonda ochilmaydi. Internetni tekshirib, qayta ishga tushiring.");

// 3) Ilovani ishga tushirish
fs.writeFileSync(envPath, fs.readFileSync(envPath, "utf8").replace(/^PUBLIC_URL=.*$/m, "PUBLIC_URL=" + url));
say("Colba Target ishga tushmoqda…");
app = spawn(process.execPath, ["--no-warnings", "src/index.js"], { stdio: "inherit", env: { ...process.env, PUBLIC_URL: url, NODE_ENV: "production" } });
app.on("exit", code => { tunnel?.kill(); process.exit(code ?? 0); });

setTimeout(() => console.log(`
\x1b[32m✅ Tayyor!\x1b[0m
  Mini App: ${url || "(tunnel yo'q)"}
  1) Telegram'da botingizga /start yozing → «Colba Target'ni ochish» (telefon va kompyuterda ishlaydi)
  2) Ko'proq → Sozlamalar: Meta token va reklama kabineti ID'sini kiriting → Saqlash → «Ulanishni tekshirish»
  3) Bosh sahifada «Ma'lumotni yangilash» ni bosing
  Har bir Ads Manager kabineti uchun «+ Yangi loyiha» oching.

  Bu oyna ochiq va kompyuter yoqiq turganda ishlaydi. To'xtatish: Ctrl+C
  Eslatma: tekin manzil har ishga tushganda o'zgaradi — bot menyu tugmasi avtomatik yangilanadi.
`), 4000);
