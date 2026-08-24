export function localIntent(query = "") {
  const text = query.toLowerCase();
  const match = text.match(/(?:under|below|less than|\$)\s*\$?(\d+(?:\.\d+)?k?)/);
  const amount = match?.[1];
  const budget = amount ? Number(amount.replace("k", "")) * (amount.includes("k") ? 1000 : 1) : null;
  const category = /trip|travel|vacation|holiday|hotel/.test(text) ? "travel" : /headphone|coffee|espresso|gift|tech|laptop|product/.test(text) ? "product" : /wellbeing|therapy|coach|service|cafe|restaurant/.test(text) ? "service" : "all";
  const preferences = ["quiet", "food", "nature", "culture", "focus", "coffee", "gift", "value", "premium", "wellbeing", "adventure", "wireless"].filter((tag) => text.includes(tag));
  return { intent: "discover", category, constraints: { budget, distanceMaxKm: null, duration: null, location: null }, preferences, source: "Local fallback" };
}
