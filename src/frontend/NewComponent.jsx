import React, { useEffect, useState } from "react";
import { extractIntent, generateWhyThis } from "./services/providers/geminiProvider";
import { discoverEntities } from "./services/providers/placeProvider";
import { enrichWithImages } from "./services/providers/imageProvider";
import { getBrowserLocation } from "./services/locationProvider";
import { localIntent } from "./data/mockData";
import "./lifelens.css";

function Card({ item, onWhy }) {
  return <article className="result-card"><img src={item.image || "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=900&q=80"} alt={item.title} /><div><small>{item.category} · {item.location}</small><h3>{item.title}</h3><p>{item.description}</p><strong>{item.rating ? `★ ${item.rating}` : "New"} {item.reviews ? `(${item.reviews})` : ""}</strong>{item.priceRange && <div className="price-range">{item.priceRange}</div>}<button onClick={() => onWhy(item)}>Why this?</button></div></article>;
}
export default function NewComponent(props) {
  const [query, setQuery] = useState(""); const [intent, setIntent] = useState(localIntent()); const [results, setResults] = useState([]); const [source, setSource] = useState(""); const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  useEffect(() => props?.messageHandlers?.componentLoaded?.(), []);
  async function search(next = query, coordinates = null) { if (!next.trim()) return; setQuery(next); setLoading(true); setError(""); try { const liveIntent = await extractIntent(next); setIntent(liveIntent); const found = await discoverEntities(next, liveIntent, "all", coordinates); setResults(await enrichWithImages(found.items)); setSource(found.source); setError(found.error || ""); } catch (failure) { setError(failure.message || "Search failed"); } finally { setLoading(false); } }
  async function nearby() { try { await search(query || "popular places near me", await getBrowserLocation()); } catch (_) { setError("Location access was unavailable. Search for a city instead."); } }
  async function why(item) { setResults((items) => items.map((entry) => entry.id === item.id ? { ...entry, description: "Loading explanation..." } : entry)); const text = await generateWhyThis(item, intent); setResults((items) => items.map((entry) => entry.id === item.id ? { ...entry, description: text } : entry)); }
  return <main className="lifelens-app"><header><b>◉ LifeLens</b><span>Live place discovery</span></header><section className="hero"><div><small>DECISION & DISCOVERY ENGINE</small><h1>Search less.<br /><em>Decide better.</em></h1><p>Discover real places around you, or describe exactly what you need.</p><form onSubmit={(event) => { event.preventDefault(); search(); }}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try quiet cafes in Bengaluru" /><button>{loading ? "Finding..." : "Find my fit"}</button></form><button className="nearby" onClick={nearby}>Use my location</button></div></section><section className="discovery"><small>CURATED FOR YOU</small><h2>{results.length ? "Your best next moves" : "Find what's nearby"}</h2>{source && <p>{source} · {intent.preferences.join(" · ")}</p>}{error && <p className="error">{error}</p>}<div className="results-grid">{results.length ? results.map((item) => <Card key={item.id} item={item} onWhy={why} />) : <div className="empty">{loading ? "Finding real places..." : "Search for a city or use your location to begin."}</div>}</div></section></main>;
}
