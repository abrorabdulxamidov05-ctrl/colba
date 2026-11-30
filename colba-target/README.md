# Colba Target — AI-targetolog (Meta Ads + AmoCRM + Telegram Mini App)

Colba Target reklama kabinetingiz va AmoCRM'ni bog'laydi. Har bir kreativni lid narxi bilan emas, **sifatli lid va sotuv narxi** bilan baholaydi. Har tong Telegram guruhga hisobot yuboradi va nima qilish kerakligini tugmalar bilan taklif qiladi.

## Nimalar bor

| Qism | Imkoniyatlar |
|---|---|
| **Mini App** (Telegram ichida) | KPI'lar (sarf, lid, CPL, CRM, sifatli lid ulushi, CPQL, sotuv, CPA, ROAS), kunlik grafik, oy oxirigacha prognoz |
| **Kreativlar** | 0–100 ballik reyting; «eng ko'p lid», «eng sifatli», «eng ko'p sotuv», «eng arzon sotuv», «eng yomoni» belgilari; hook rate, CTR, chastota, rad sabablari; e'lon / guruh / kampaniya kesimida |
| **Voronka** | AmoCRM holatlari bo'yicha voronka va bosqichlar konversiyasi, rad etish sabablari, menejerlar reytingi, CRM'ga yetib bormagan arizalar va ularni bir tugma bilan qaytarish |
| **AI (Claude)** | Kunlik reja (P0/P1/P2), oddiy tilda savol-javob |
| **Telegram-bot** | 09:00 da tonggi hisobot va prognoz, avtostop, bloklanish va past sarf haqida ogohlantirish, «Qabul / O'tkazish / 24 soat» tugmalari, `/report` `/actions` `/creatives` `/missing` `/sync` buyruqlari |
| **Avtomatika** | Har 20 daqiqada Meta va AmoCRM sinxronlanadi; arizasiz pul sarflayotgan e'lon avtomatik pauza qilinadi (guruhdagi oxirgi faol e'longa tegmaydi); byudjet kuniga ±20% dan oshirilmaydi; Conversions API orqali sifatli lid va sotuvlar Meta'ga qaytariladi |
| **Ko'p mijoz** | Har bir mijoz alohida loyiha: o'z kabineti, CRM, guruh va a'zolari (ko'ruvchi / muharrir / admin) |

Qo'llanadigan qoidalar `public/core.js` faylida. Server ham, Mini App ham shu faylni ishlatadi.

---

## 0. O'z kompyuteringizda ishlatish (telefon + kompyuter, tekin)

1. https://nodejs.org dan **Node.js LTS** ni o'rnating.
2. Kodni yuklab oling: https://github.com/abrorabdulxamidov05-ctrl/colba/archive/refs/heads/claude/target-kabinet.zip va arxivdan chiqaring.
3. `colba-target` papkasini oching:
   - **Windows:** `start.bat` ni ikki marta bosing.
   - **Mac:** Terminal'da `bash start.command` buyrug'ini ishga tushiring.
4. Birinchi marta bot tokeni va Telegram ID'ingiz so'raladi.
5. Oynada `https://….trycloudflare.com` manzili chiqadi. Telegram'da botga /start yozing va «Colba Target'ni ochish» tugmasini bosing. Mini App telefonda ham, kompyuterdagi Telegram'da ham ochiladi.

Oyna ochiq va kompyuter yoqiq turganda ishlaydi. 24/7 ishlashi uchun keyinroq serverga o'tkazasiz.

## 1. Tekin sinov (server kerak emas)

```bash
cd colba-target
npm install
cp .env.example .env          # ADMIN_IDS=111, DEV_AUTH_USER=111 deb yozing
npm run demo                  # namuna loyiha yaratadi
npm run dev                   # http://localhost:8080
```
Brauzerda `http://localhost:8080` ni oching. Ochilganda namuna ma'lumotlar ko'rinadi. `public/` papkasini istalgan statik hostingga qo'ysangiz ham demo rejimda ochiladi.

## 2. Serverga o'rnatish — bitta buyruq

Ubuntu yoki Debian serverda shu buyruqni ishga tushiring:
```bash
curl -fsSL https://raw.githubusercontent.com/abrorabdulxamidov05-ctrl/colba/claude/target-kabinet/colba-target/install.sh -o install.sh && sudo bash install.sh
```
Skript Docker'ni o'rnatadi, kodni yuklaydi va bot tokeni hamda ID'ingizni so'raydi (ular faqat serverdagi `.env` faylga yoziladi). Keyin HTTPS'ni sozlaydi: domen bo'lsa Caddy orqali, bo'lmasa tekin Cloudflare tunnel orqali. Oxirida Mini App manzilini chiqaradi.

## 2b. Qo'lda o'rnatish (Docker)

Talablar: Linux server, Docker va HTTPS domen (masalan `target.sizningdomen.uz`). Telegram Mini App faqat HTTPS bilan ishlaydi.

```bash
git clone https://github.com/abrorabdulxamidov05-ctrl/colba.git
cd colba/colba-target
cp .env.example .env && nano .env     # tokenlarni kiriting
docker compose up -d --build
docker compose logs -f                # "Bot ishga tushdi" chiqishi kerak
```
HTTPS uchun Caddy eng oddiy yo'l. `/etc/caddy/Caddyfile` fayli:
```
target.sizningdomen.uz {
  reverse_proxy localhost:8080
}
```
`.env` fayl va `data/` papka (baza) serverda qoladi. Ularni GitHub'ga yuklamang.

## 3. Ulanishlar

**Telegram-bot**
1. @BotFather → `/newbot` → olingan tokenni `.env` dagi `BOT_TOKEN` ga yozing.
2. @BotFather → `/setmenubutton` → manzil: `PUBLIC_URL`.
3. O'z ID'ingizni @userinfobot dan oling va `ADMIN_IDS` ga yozing.

**Meta Ads — tez yo'l (sinov uchun, 60 kun amal qiladi)**
1. developers.facebook.com → My Apps → Create App → turi «Business».
2. Tools → Graph API Explorer → ilovangizni tanlang → ruxsatlarni qo'shing: `ads_read`, `ads_management`, `leads_retrieval`, `pages_show_list`, `pages_read_engagement` → Generate Access Token.
3. Tokenni Access Token Debugger'ga qo'ying → «Extend Access Token» → 60 kunlik token hosil bo'ladi.
4. Reklama kabineti ID'si Ads Manager manzilida turadi: `act=123456789`.

**Meta Ads — doimiy token** (Mini App → Ko'proq → Sozlamalar)
1. business.facebook.com → Business Settings → System users → Add → Admin.
2. Assign assets: reklama kabineti va Facebook sahifasi.
3. Generate token. Kerakli ruxsatlar: `ads_read`, `ads_management`, `leads_retrieval`, `pages_read_engagement`, `pages_show_list`.
4. Sozlamalarga reklama kabineti ID (`act_…`), tokenni, sahifa ID'ni (lid-formalar uchun) va Pixel/Dataset ID'ni (Conversions API uchun) kiriting.

**AmoCRM**
1. AmoCRM → Sozlamalar → Integratsiyalar → «Создать интеграцию» → «Долгосрочный токен».
2. Subdomen (`colba.amocrm.ru` uchun `colba`) va tokenni kiriting.
3. Bitimda e'lon ID saqlanadigan maydonni ko'rsating (odatda `utm_content`) va FB lead ID maydonini ko'rsating.
4. «Ma'lumotni yangilash» tugmasini bosing, keyin «Sifatli lid» holatlarini belgilang.

**Kreativni CRM bilan bog'lash.** Har bir e'lon URL parametrlariga quyidagini yozing (Mini App → Asboblar → UTM):
```
utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.id}}
```
Lid-formalar uchun integratsiya (masalan, AmoCRM'ning Facebook integratsiyasi) `ad_id` yoki `leadgen_id` ni bitim maydoniga yozishi kerak. Bunday maydon bo'lmasa, Colba Target lidlarni telefon raqami bo'yicha solishtiradi.

**Claude AI**: console.anthropic.com → API key → `ANTHROPIC_API_KEY`. AI ixtiyoriy: kalitsiz ham qoida asosidagi tahlil va hisobotlar to'liq ishlaydi.

**Guruhga ulash.** Botni jamoa guruhiga qo'shing va guruhda `/link KOD` deb yozing. KOD Sozlamalar sahifasida ko'rsatilgan.

## 4. Fayllar tuzilmasi
```
src/config.js    .env va standart sozlamalar
src/db.js        SQLite (Node 22 ichidagi node:sqlite), sxema
src/meta.js      Meta Graph API: statistika, e'lonlar, lid-formalar, pauza/byudjet, CAPI
src/amocrm.js    AmoCRM API v4
src/sync.js      sinxronlash va lidni e'longa bog'lash (fb lead id → utm_content → telefon)
src/analyze.js   bazadan o'qib, public/core.js bilan tahlil
src/actions.js   qarorlarni bajarish, avtostop
src/bot.js       Telegram-bot (grammY)
src/jobs.js      jadval: 20 daqiqa — sync, 30 daqiqa — holat, 09:00 — hisobot
src/ai.js        Claude
src/server.js    API va Mini App, initData imzosini tekshirish
public/          Mini App (index.html, app.js, core.js, demo.js)
```

## Xavfsizlik
- Tokenlar faqat serverdagi bazada saqlanadi. Mini App ularni yashiringan holda (`••••1234`) ko'rsatadi.
- Mini App'dagi har bir so'rov Telegram imzosi bilan tekshiriladi.
- `DEV_AUTH_USER` faqat lokal sinov uchun. Production'da bo'sh qoldiring va `NODE_ENV=production` qo'ying.
- Byudjet va pauza o'zgarishlari tasdiq tugmasi bilan bajariladi. Avtomatik faqat avtostop ishlaydi va uni o'chirib qo'yish mumkin.
