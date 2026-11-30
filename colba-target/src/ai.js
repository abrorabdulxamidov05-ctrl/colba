// Claude (Anthropic Messages API) — reja va chat
import { config } from "./config.js";
import { AI_SYSTEM, AI_PLAN } from "../public/core.js";

export const aiEnabled = () => !!config.anthropicKey;

export async function claude(messages, { system = AI_SYSTEM, max_tokens = 1500 } = {}) {
  if (!config.anthropicKey) throw new Error("ANTHROPIC_API_KEY sozlanmagan");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": config.anthropicKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: config.anthropicModel, max_tokens, system, messages }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error("Claude: " + (json?.error?.message || res.statusText));
  return (json.content || []).filter(c => c.type === "text").map(c => c.text).join("\n").trim();
}

export function aiPlan(data) {
  return claude([{ role: "user", content: `${AI_PLAN}\n\nMA'LUMOTLAR (JSON):\n${JSON.stringify(data)}` }]);
}

export function aiChat(data, history) {
  const msgs = history.slice(-10).map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 4000) }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs.at(-1).role !== "user") throw new Error("Savol yo'q");
  msgs[0] = { role: "user", content: `Loyiha ma'lumotlari (JSON):\n${JSON.stringify(data)}\n\nSavol: ${msgs[0].content}` };
  return claude(msgs, { max_tokens: 1000 });
}
