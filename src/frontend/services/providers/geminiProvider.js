import { cleanJson, fetchWithTimeout } from "../apiClient";
import { localIntent } from "../../data/mockData";

const key = () => import.meta.env.VITE_GEMINI_API_KEY;
async function ask(prompt) {
  if (!key()) throw new Error("Gemini key is not configured");
  const response = await fetchWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key()}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ generationConfig: { responseMimeType: "application/json", temperature: 0.2 }, contents: [{ parts: [{ text: prompt }] }] }) });
  const data = await response.json();
  return cleanJson(data.candidates?.[0]?.content?.parts?.[0]?.text);
}
export async function extractIntent(query) {
  try {
    const data = await ask(`Return JSON only with intent, category, constraints, and preferences for this discovery query: ${query}`);
    const fallback = localIntent(query);
    return { ...fallback, ...data, constraints: { ...fallback.constraints, ...(data.constraints || {}) }, preferences: Array.isArray(data.preferences) ? data.preferences.map(String) : fallback.preferences, source: "Gemini live intent" };
  } catch (_) { return localIntent(query); }
}
export async function generateWhyThis(item, intent) {
  try { const data = await ask(`Return JSON only: {"why":string}. Explain in under 24 words why this option fits: ${JSON.stringify({ item, intent })}`); return data.why || item.description; } catch (_) { return item.description; }
}
