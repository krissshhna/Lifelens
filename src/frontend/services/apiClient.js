export const API_TIMEOUT_MS = 10000;

export async function fetchWithTimeout(url, options = {}, timeout = API_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) throw new Error(`API request failed (${response.status})`);
    return response;
  } finally {
    window.clearTimeout(timer);
  }
}

export function cleanJson(value) {
  return JSON.parse(String(value || "{}").replace(/```json|```/g, "").trim());
}
