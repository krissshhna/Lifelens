import { fetchWithTimeout } from "../apiClient";

function priceRange(price) {
  if (!price) return null;
  if (price.includes("₹")) return `${price} typical spend`;
  const tiers = { "$": [250, 500], "$$": [500, 1200], "$$$": [1200, 2500], "$$$$": [2500, 5000] };
  const exact = price.match(/\$(\d+)[–-](\d+)/);
  const range = tiers[price] || (exact ? exact.slice(1).map(Number) : null);
  return range ? `₹${range[0].toLocaleString("en-IN")}–₹${range[1].toLocaleString("en-IN")} typical spend` : null;
}

async function serpApi(query, intent, coordinates) {
  const key = import.meta.env.VITE_SERPAPI_KEY;
  if (!key) return [];
  const params = new URLSearchParams({ engine:"google_maps", q:query, type:"search", api_key:key, hl:"en" });
  if (coordinates) params.set("ll", `@${coordinates.lat},${coordinates.lng},14z`);
  const endpoint = import.meta.env.DEV ? "/serpapi/search.json" : "https://serpapi.com/search.json";
  const response = await fetchWithTimeout(`${endpoint}?${params}`);
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return (data.local_results || []).slice(0, 6).map((place, index) => ({
    id:`serp-${place.place_id || place.data_id || index}`,
    type:intent.category === "all" ? "travel" : intent.category,
    category:"Live place",
    title:place.title || "Place",
    location:place.address || "Location unavailable",
    coordinates:place.gps_coordinates || null,
    priceRange:priceRange(place.price),
    rating:place.rating || null,
    reviews:place.reviews ? Number(place.reviews).toLocaleString() : "Live",
    image:place.thumbnail || "",
    tags:intent.preferences || [],
    match:96-index,
    accent:"green",
    description:place.description || "A live place matched to your request.",
    facts:[`★ ${place.rating || "New"}`, "SerpAPI Google Maps", "Live result"],
    crowdLevel:"Live status unavailable",
    source:"SerpAPI"
  }));
}

const makeFacts = (rating, crowd) => [`★ ${rating || "New"}`, crowd || "Live place data", "OpenStreetMap"];

function normalizeOverpass(elements, intent) {
  return elements.slice(0, 6).map((place, index) => {
    const tags = place.tags || {};
    const name = tags.name || tags.brand || "Local discovery";
    const lat = place.lat ?? place.center?.lat;
    const lng = place.lon ?? place.center?.lon;
    return { id:`osm-${place.type}-${place.id}`, type:intent.category === "all" ? "travel" : intent.category, category:"Live place", title:name, location:[tags["addr:city"], tags["addr:country"]].filter(Boolean).join(", ") || "Nearby result", coordinates:lat && lng ? {lat,lng} : null, price:intent.constraints?.budget || null, rating:tags.rating ? Number(tags.rating) : null, reviews:"Live", image:"", tags:intent.preferences || [], match:90 - index, accent:"green", description:tags.description || `A real-world ${tags.amenity || tags.tourism || tags.shop || "place"} discovered from OpenStreetMap.`, facts:makeFacts(tags.rating, tags.opening_hours ? "Hours listed" : "Check availability"), crowdLevel:"Live status unavailable", source:"OpenStreetMap" };
  });
}

async function googlePlaces(query, intent, coordinates) {
  const key = import.meta.env.VITE_GOOGLE_PLACES_KEY;
  if (!key) return [];
  const locationBias = coordinates ? { circle:{ center:{ latitude:coordinates.lat, longitude:coordinates.lng }, radius:20000 } } : undefined;
  const response = await fetchWithTimeout("https://places.googleapis.com/v1/places:searchText", { method:"POST", headers:{ "Content-Type":"application/json", "X-Goog-Api-Key":key, "X-Goog-FieldMask":"places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.priceLevel,places.primaryType" }, body:JSON.stringify({ textQuery:query, maxResultCount:6, locationBias }) });
  const data = await response.json();
  return (data.places || []).map((place, index) => ({ id:`gplace-${place.id}`, type:intent.category === "all" ? "travel" : intent.category, category:"Live place", title:place.displayName?.text || "Place", location:place.formattedAddress || "Location unavailable", coordinates:place.location, price:place.priceLevel ? ({PRICE_LEVEL_INEXPENSIVE:25,PRICE_LEVEL_MODERATE:60,PRICE_LEVEL_EXPENSIVE:140,PRICE_LEVEL_VERY_EXPENSIVE:300}[place.priceLevel] || null) : null, rating:place.rating || null, reviews:place.userRatingCount?.toLocaleString() || "Live", image:"", tags:intent.preferences || [], match:96-index, accent:"green", description:`A live ${place.primaryType || "place"} matched to your request.`, facts:makeFacts(place.rating, "Google Places"), crowdLevel:"Live status unavailable", source:"Google Places" }));
}

async function geocode(query, intent) {
  const location = intent.constraints?.location || query;
  const response = await fetchWithTimeout(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(location)}`, { headers:{ Accept:"application/json" } });
  const places = await response.json();
  const place = places[0];
  return place ? { lat:Number(place.lat), lng:Number(place.lon), label:place.display_name } : null;
}

function overpassQuery(category, point) {
  const around = `(around:20000,${point.lat},${point.lng})`;
  if (category === "travel") return `(nwr["tourism"~"hotel|guest_house|hostel|apartment"]${around};nwr["amenity"="restaurant"]${around};nwr["tourism"="attraction"]${around};);`;
  if (category === "service") return `(nwr["amenity"~"spa|clinic|community_centre|restaurant|cafe"]${around};);`;
  return `(nwr["shop"]${around};nwr["amenity"~"cafe|restaurant"]${around};);`;
}

async function overpass(query, intent, coordinates) {
  const point = coordinates ? { ...coordinates, label:"Near your location" } : await geocode(query, intent);
  if (!point) return [];
  const body = `[out:json][timeout:2];${overpassQuery(intent.category, point)}out center 10;`;
  const response = await fetchWithTimeout("https://overpass-api.de/api/interpreter", { method:"POST", headers:{ "Content-Type":"text/plain;charset=UTF-8" }, body });
  const data = await response.json();
  return normalizeOverpass(data.elements || [], intent).map((item) => ({ ...item, location:item.location === "Nearby result" ? point.label : item.location }));
}

export async function discoverEntities(query, intent, filter = "all", coordinates = null) {
  const failures = [];
  try {
    const serp = await serpApi(query, intent, coordinates);
    if (serp.length) return { items:serp, source:"SerpAPI live data" };
    failures.push("SerpAPI returned no matching places");
  } catch (error) { failures.push(`SerpAPI: ${error.message || "request failed"}`); }
  try {
    const osm = await overpass(query, intent, coordinates);
    if (osm.length) return { items:osm, source:"OpenStreetMap live data" };
    failures.push("OpenStreetMap returned no matching places");
  } catch (error) { failures.push(`OpenStreetMap: ${error.message || "request failed"}`); }
  try {
    const google = await googlePlaces(query, intent, coordinates);
    if (google.length) return { items:google, source:"Google Places" };
    failures.push("Google Places returned no matching places");
  } catch (error) { failures.push(`Google Places: ${error.message || "request failed"}`); }
  return { items:[], source:"Live providers unavailable", error:failures.join(" · ") };
}
