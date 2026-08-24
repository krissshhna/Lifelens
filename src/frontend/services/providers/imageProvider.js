import { fetchWithTimeout } from "../apiClient";
export async function fetchContextualImage(query, fallbackImage) {
  const key = import.meta.env.VITE_UNSPLASH_ACCESS_KEY;
  if (!key) return fallbackImage;
  try { const response = await fetchWithTimeout(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=1&orientation=landscape`, { headers: { Authorization: `Client-ID ${key}` } }); const data = await response.json(); return data.results?.[0]?.urls?.regular || fallbackImage; } catch (_) { return fallbackImage; }
}
export function enrichWithImages(items) { return Promise.all(items.map(async (item) => ({ ...item, image: await fetchContextualImage(`${item.title} ${item.category}`, item.image) }))); }
