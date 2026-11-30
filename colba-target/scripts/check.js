// Tezkor tekshiruv: npm run check — demo ma'lumot ustida tahlil ishlashini sinaydi
import { generateDemo } from "../public/demo.js";
import { analyze } from "../public/core.js";
const d = generateDemo(), now = Date.now();
const A = analyze(d.data, d.project.cfg, { since: "2000-01-01", until: "2100-01-01", fromMs: 0, toMs: now + 1 });
console.log(`✓ ${A.ads.length} e'lon, ${A.tot.leads} lid, ${A.tot.won} sotuv, ${A.actions.length} signal`);
