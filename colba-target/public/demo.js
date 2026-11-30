// Namuna ma'lumotlar generatori — sinov (demo) rejimi uchun. Haqiqiy mijoz ma'lumoti emas.
export function generateDemo(now = Date.now()) {
  let seed = 20261130; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const pois = l => { let L = Math.exp(-l), k = 0, p = 1; do { k++; p *= rnd(); } while (p > L && k < 500); return k - 1; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const TZ = 5 * 3600e3, day = d => new Date(now + TZ - d * 864e5).toISOString().slice(0, 10);
  const dayStart = d => Date.parse(day(d) + "T00:00:00Z") - TZ;

  const cfg = {
    meta: { account_id: "demo", token: "", page_id: "", page_token: "", dataset_id: "" },
    amo: { subdomain: "", token: "", pipeline_id: 1001, qualified_status_ids: [14, 15, 16], won_status_ids: [142], lost_status_ids: [143], ad_field: "utm_content", fb_lead_field: "fb_lead_id", match_by: "auto", price_currency: "UZS", push_status_id: 0 },
    econ: { chk: 120, mar: 60, cr: 4, res: 40, cplOver: 0, dailyCap: 400, usdRate: 12700 },
    tg: { chat_id: 0 }, auto: { autostop: true, autoscale: false, capi: true, push_missing: false }, report_hour: 9,
  };
  const statuses = [[11, "Yangi lid", 10], [12, "Qo'ng'iroq qilindi", 20], [13, "Bog'lanildi", 30], [14, "Sifatli lid", 40], [15, "Sinov darsiga keldi", 50], [16, "To'lov kutilmoqda", 60], [142, "Sotildi", 10000], [143, "Yo'qotildi", 11000]]
    .map(([status_id, name, sort]) => ({ pipeline_id: 1001, status_id, name, sort }));
  const users = [[1, "Dilnoza"], [2, "Jasur"], [3, "Madina"], [4, "Sardor"], [5, "Nilufar"]].map(([id, name]) => ({ id, name }));
  const mgrK = { 1: 1.35, 2: 1.0, 3: 1.15, 4: 0.6, 5: 0.9 };
  const reasons = ["Qimmat", "Javob bermadi", "Boshqa kursni tanladi", "Noto'g'ri raqam", "Ariza qoldirmagan", "Vaqti yo'q", "Keyinroq"];
  const grad = ["#1689BF,#0D3B51", "#00B4D8,#0B3A52", "#48CAE4,#145A7A", "#7f2b3a,#2a1218", "#0077B6,#03263b", "#2c8f8a,#0d3b36", "#5b6bd6,#1e2457", "#c98a2c,#3b2a0d", "#8a3fd1,#2a1342", "#1f9e6e,#0c3a2a"];
  const P = [
    ["Video · Klinika keysi", "Keng · 25-45", 1.25, .55, .24, 2.1, 26, 1.0],
    ["Video · Narx hook'i", "Keng · 25-45", 3.9, .18, .05, 1.6, 9, .25],
    ["Reels · O'quvchi fikri", "Qiziqishlar · ta'lim", .95, .33, .12, 2.3, 22, .95],
    ["Karusel · Dastur va narx", "Qiziqishlar · ta'lim", 1.6, .46, .19, 2.0, 16, .7],
    ["Statik · Chegirma 30%", "Keng · 18-35", .68, .11, .03, 2.6, 24, 1.0],
    ["Video · Ustoz bilan intervyu", "Lookalike 1%", 1.95, .62, .27, 3.4, 18, .9],
    ["Retarget · 30 kun", "Retarget", 1.45, .41, .2, 4.9, 12, 1.0],
    ["Reels · Lookalike 3%", "Lookalike 3%", 1.02, .38, .15, 2.0, 30, .85],
    ["Video · Natija 3 oyda", "Keng · 25-45", 99, 0, 0, 1.3, 7, .12],
    ["Statik · Bepul sinov darsi", "Keng · 18-35", 1.3, .29, .1, 2.2, 14, .8],
  ];
  const ads = P.map((x, i) => ({ ad_id: String(23850000000000 + i * 7919), name: x[0], status: "ACTIVE", adset_id: "as" + x[1], adset_name: x[1], campaign_id: x[1] === "Retarget" ? "c2" : "c1", campaign_name: x[1] === "Retarget" ? "Retarget · Lid-forma" : "Lidlar · Lid-forma", thumb: "", body: "", grad: grad[i], adset_budget: Math.round(x[6] * 100) }));
  ads[8].status = "ACTIVE"; ads[1].status = "ACTIVE";
  const rows = [], crm = [], fb = [];
  let lid = 900000, fbid = 7700000000;
  for (let d = 29; d >= 0; d--) {
    const date = day(d), frac = d === 0 ? Math.min(1, ((now + TZ) % 864e5) / 864e5) : 1;
    P.forEach((x, i) => {
      const [name, adset, cpl, q, w, freq, bud, act] = x;
      if (i === 8 && d > 2) return; // yangi e'lon — 3 kun oldin ishga tushgan
      if (i === 1 && d > 6) return;
      const spend = +(bud * (0.8 + rnd() * .4) * frac * (d < 10 ? 1 : 0.85)).toFixed(2);
      const leads = i === 8 ? 0 : pois(spend / (cpl * (0.9 + rnd() * .25) * (d < 6 && i === 6 ? 1.3 : 1)));
      const imp = Math.round(spend / (2.4 + rnd()) * 1000);
      rows.push({ date, ad_id: ads[i].ad_id, ad_name: name, adset_id: ads[i].adset_id, adset_name: adset, campaign_id: ads[i].campaign_id, campaign_name: ads[i].campaign_name, spend, impressions: imp, reach: Math.round(imp / freq), clicks: Math.round(imp * .018), link_clicks: Math.round(imp * (i === 1 ? .004 : .011 + rnd() * .006)), leads, video3s: name.startsWith("Statik") || name.startsWith("Karusel") ? 0 : Math.round(imp * (.22 + rnd() * .15)), thruplay: Math.round(imp * .06), frequency: +(freq * (d < 7 ? 1 : .8)).toFixed(2) });
      for (let k = 0; k < leads; k++) {
        const t = dayStart(d) + Math.floor(rnd() * 864e5 * frac);
        const phone = "+99890" + String(1000000 + Math.floor(rnd() * 8999999));
        const id = String(fbid++);
        const lost = rnd() < (d < 7 ? .14 : .05);
        const f = { id, created_at: t, ad_id: ads[i].ad_id, phone, name: pick(["Aziza", "Bekzod", "Kamola", "Otabek", "Shahnoza", "Rustam", "Gulnora", "Jamshid", "Malika", "Ulug'bek"]), crm_lead_id: null, pushed: 0 };
        fb.push(f);
        if (lost) continue;
        const resp = 1 + Math.floor(rnd() * 5), age = d;
        const isQ = rnd() < q * Math.min(1.3, mgrK[resp]), isW = isQ && age >= 2 && rnd() < (w / Math.max(q, .01)) * mgrK[resp] * Math.min(1, age / 6);
        let status;
        if (isW) status = 142;
        else if (isQ) status = age < 2 ? 14 : pick([14, 15, 16, 143]);
        else status = age < 1 ? pick([11, 12]) : age < 3 ? pick([12, 13, 143]) : pick([143, 143, 13]);
        const c = { id: lid++, name: "Lid #" + lid, created_at: t + 60000, updated_at: t + 3600e3, closed_at: [142, 143].includes(status) ? t + 2 * 864e5 : null, status_id: status, pipeline_id: 1001,
          price: status === 142 ? 120 * 12700 * (0.9 + rnd() * .3) : 0, responsible_id: resp, ad_id: ads[i].ad_id, fb_lead_id: id, utm_source: "facebook", utm_campaign: ads[i].campaign_name, utm_content: ads[i].ad_id, phone,
          loss_reason: status === 143 ? (name.includes("Chegirma") ? pick(["Ariza qoldirmagan", "Noto'g'ri raqam", "Qimmat", "Javob bermadi"]) : pick(reasons)) : null };
        crm.push(c); f.crm_lead_id = c.id;
      }
    });
  }
  // eski yo'qolganlar avval qaytarilgan deb belgilanadi
  for (const f of fb) if (!f.crm_lead_id && f.created_at < now - 7 * 864e5) f.pushed = 1;
  const events = [
    [3, "ok", "P0 · PAUZA: Video · Eski oferta — E'lon pauza qilindi. Sabab: CPL $4.10 — maqsaddan 2,4× yuqori"],
    [2, "ok", "P1 · MASSHTAB: Reels · Lookalike 3% — Guruh byudjeti $25.00 → $30.00"],
    [1, "push", "14 ta yo'qolgan ariza CRM'ga qaytarildi"], [1, "capi", "37 ta CRM hodisasi Meta'ga yuborildi"],
    [0, "skip", "O'tkazib yuborildi — P2 · DIQQAT: Video · Ustoz bilan intervyu"],
  ].map(([d, type, text], i) => ({ created_at: now - d * 864e5 - i * 3600e3, type, text }));
  return { project: { id: 1, name: "Demo: Onlayn maktab", code: "DEMO01", cfg }, data: { rows, ads, crm, fb, statuses, users }, events };
}
