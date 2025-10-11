import { GoogleMap, LoadScript, Marker } from "@react-google-maps/api";
import { useState } from "react";

// ✅ This helps later if we want autocomplete or Places service


const API_KEY = "AIzaSyCfxQRtCTwCQcRIHK6-ZOH29zsRsZyIKSo";

export default function App() {
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [loading, setLoading] = useState(false);

  const [placeQuery, setPlaceQuery] = useState("");

  const [cafes, setCafes] = useState(() => {
    const saved = localStorage.getItem("cafes");
    return saved ? JSON.parse(saved) : [];
  });

  const mapCenter = cafes.length
    ? { lat: cafes[cafes.length - 1].lat, lng: cafes[cafes.length - 1].lng }
    : { lat: 19.07, lng: 72.87 }; // Mumbai default

  // Fetch caption from backend
  const handleGetCaption = async () => {
    try {
      setLoading(true);
      const r = await fetch("http://localhost:4000/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const j = await r.json();
      setCaption(j.caption || "No caption found");
    } catch (e) {
      setCaption("Error fetching caption");
    } finally {
      setLoading(false);
    }
  };

  // Google Places Text Search API (via backend proxy)
const handleFindAndSave = async () => {
  if (!placeQuery.trim()) return;
  try {
    const r = await fetch(
      "http://localhost:5000/api/search?query=" + encodeURIComponent(placeQuery)
    );
    const j = await r.json();   // ✅ THIS LINE WAS MISSING

    if (!j.results || j.results.length === 0) {
      alert("Couldn’t find that place. Try adding area/city.");
      return;
    }

    const top = j.results[0];
    const name = top.name;
    const address = top.formatted_address;
    const { lat, lng } = top.geometry.location;

    const newCafe = {
      name,
      address,
      lat,
      lng,
      note: caption && caption !== "No caption found" ? caption : undefined,
    };

    const updated = [...cafes, newCafe];
    setCafes(updated);
    localStorage.setItem("cafes", JSON.stringify(updated));

    setPlaceQuery("");
  } catch (e) {
    alert("Error searching: " + e.message);
  }
};


  // Clear all saved cafés
  const handleClearAll = () => {
    if (window.confirm("Are you sure you want to clear all saved cafés?")) {
      localStorage.removeItem("cafes");
      setCafes([]);
    }
  };

  return (
    <div style={{ padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
      <h1>☕ Café Catcher</h1>

      {/* Instagram -> caption */}
      <input
        style={{ width: "100%", padding: "0.5rem" }}
        type="text"
        placeholder="Paste Instagram link here (optional)"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <button
        style={{ marginTop: "0.75rem", padding: "0.5rem 1rem" }}
        onClick={handleGetCaption}
        disabled={!url || loading}
      >
        {loading ? "Fetching..." : "Get Caption"}
      </button>
      {caption && (
        <p style={{ marginTop: "0.75rem" }}>
          <strong>Caption:</strong> {caption}
        </p>
      )}

      {/* Direct place entry */}
      <h2 style={{ marginTop: "2rem" }}>➕ Add a café by name</h2>
      <input
        style={{ width: "100%", padding: "0.5rem" }}
        type="text"
        placeholder="e.g., Blue Tokai Andheri, Mumbai"
        value={placeQuery}
        onChange={(e) => setPlaceQuery(e.target.value)}
      />
      <button
        style={{ marginTop: "0.75rem", padding: "0.5rem 1rem" }}
        onClick={handleFindAndSave}
        disabled={!placeQuery.trim()}
      >
        Find & Save
      </button>

      <h2 style={{ marginTop: "2rem" }}>📍 My Café Map</h2>
      <LoadScript googleMapsApiKey={API_KEY}>
        <GoogleMap
          mapContainerStyle={{ width: "100%", height: "500px" }}
          center={mapCenter}
          zoom={cafes.length ? 13 : 12}
        >
          {cafes.map((cafe, idx) => (
            <Marker
              key={idx}
              position={{ lat: cafe.lat, lng: cafe.lng }}
              title={cafe.name}
            />
          ))}
        </GoogleMap>
      </LoadScript>

      <h3 style={{ marginTop: "1rem" }}>Saved cafés</h3>
      <button
        style={{
          marginBottom: "1rem",
          padding: "0.5rem 1rem",
          backgroundColor: "#d9534f",
          color: "white",
          border: "none",
          borderRadius: "4px",
          cursor: "pointer",
        }}
        onClick={handleClearAll}
        disabled={cafes.length === 0}
      >
        🗑 Clear All Saved Cafés
      </button>
      <ul>
        {cafes.map((c, i) => (
          <li key={i} style={{ marginBottom: "0.5rem" }}>
            <strong>{c.name}</strong>  
            {c.address ? ` — ${c.address}` : ""}
            <br />
            <small>
              {c.lat.toFixed(5)}, {c.lng.toFixed(5)}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}
