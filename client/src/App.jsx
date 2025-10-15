import { Autocomplete, GoogleMap, LoadScript, Marker } from "@react-google-maps/api";
import { useState } from "react";

// ✅ This helps later if we want autocomplete or Places service


const API_KEY = "AIzaSyCfxQRtCTwCQcRIHK6-ZOH29zsRsZyIKSo";

export default function App() {
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [loading, setLoading] = useState(false);

  const [placeQuery, setPlaceQuery] = useState("");
  const [selectedCafe, setSelectedCafe] = useState(null);
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");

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
      const r = await fetch("http://localhost:5001/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const j = await r.json();
      const captionText = j.caption || "No caption found";
      setCaption(captionText);

      // Use caption to find a place and add to library
      if (captionText && captionText !== "No caption found") {
        const searchRes = await fetch(
          "http://localhost:5001/api/search?query=" + encodeURIComponent(captionText)
        );
        const searchJson = await searchRes.json();

        if (searchJson && Array.isArray(searchJson.results) && searchJson.results.length > 0) {
          const top = searchJson.results[0];
          const name = top.name;
          const address = top.formatted_address;
          const { lat, lng } = top.geometry.location;

          const newCafe = {
            name,
            address,
            lat,
            lng,
            note: captionText,
          };

          const updated = [...cafes, newCafe];
          setCafes(updated);
          localStorage.setItem("cafes", JSON.stringify(updated));
        }
      }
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
      "http://localhost:5001/api/search?query=" + encodeURIComponent(placeQuery)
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

  // Handle café click to open rating modal
  const handleCafeClick = (cafe) => {
    setSelectedCafe(cafe);
    setRating(cafe.rating || 0);
    setReview(cafe.review || "");
  };

  // Save rating and review
  const handleSaveReview = () => {
    if (!selectedCafe || rating === 0) return;
    
    const updatedCafes = cafes.map(cafe => 
      cafe.name === selectedCafe.name && cafe.address === selectedCafe.address
        ? { ...cafe, rating, review, reviewDate: new Date().toISOString() }
        : cafe
    );
    
    setCafes(updatedCafes);
    localStorage.setItem("cafes", JSON.stringify(updatedCafes));
    setSelectedCafe(null);
    setRating(0);
    setReview("");
  };

  // Close modal
  const handleCloseModal = () => {
    setSelectedCafe(null);
    setRating(0);
    setReview("");
  };

  return (
    <div style={{ 
      padding: "2rem", 
      fontFamily: "system-ui, sans-serif",
      background: "#E8F5E8",
      minHeight: "100vh",
      textAlign: "center"
    }}>
      <h1 style={{ marginBottom: "2rem" }}>☕ Café Catcher</h1>


      {/* Instagram -> caption */}
      <div style={{ marginBottom: "2rem", textAlign: "center" }}>
        <h2 style={{ marginTop: "2rem" }}>📸 Instagram URL</h2>
        <input
          style={{ width: "400px", padding: "0.5rem" }}
          type="text"
          placeholder="Paste Instagram link here (optional)"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button
          style={{ 
            marginTop: "0.75rem", 
            padding: "0.5rem 1rem", 
            display: "block", 
            margin: "0.75rem auto 0",
            backgroundColor: "#007bff",
            color: "white",
            border: "none",
            borderRadius: "4px",
            cursor: "pointer"
          }}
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
      </div>

      {/* Direct place entry */}
      <div style={{ marginBottom: "2rem", textAlign: "center" }}>
        <h2 style={{ marginTop: "2rem" }}>➕ Add a café</h2>
        <LoadScript googleMapsApiKey={API_KEY} libraries={["places"]}>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem", justifyContent: "center" }}>
            <Autocomplete
              onLoad={(auto) => (window.autocomplete = auto)}
              onPlaceChanged={() => {
                const place = window.autocomplete.getPlace();
                if (!place || !place.geometry) return alert("No details found for that place.");

                const { name, formatted_address, geometry } = place;
                const newCafe = {
                  name,
                  address: formatted_address,
                  lat: geometry.location.lat(),
                  lng: geometry.location.lng(),
                };

                const updated = [...cafes, newCafe];
                setCafes(updated);
                localStorage.setItem("cafes", JSON.stringify(updated));
              }}
            >
              <input
                style={{ width: "400px", padding: "0.5rem" }}
                type="text"
                placeholder="Search for a café..."
              />
            </Autocomplete>
            <button
              style={{
                padding: "0.5rem 1rem",
                backgroundColor: "#007bff",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
              }}
              onClick={() => {
                if (!window.autocomplete) return;
                const place = window.autocomplete.getPlace();
                if (!place || !place.geometry)
                  return alert("Please select a place from suggestions!");
              }}
            >
              Save
            </button>
          </div>
          <GoogleMap
            mapContainerStyle={{ width: "100%", height: "500px", margin: "0 auto" }}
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
      </div>

      <div style={{ margin: "0 auto", textAlign: "center" }}>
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
        <ul style={{ listStyle: "none", padding: 0 }}>
          {cafes.map((c, i) => (
            <li key={i} style={{ 
              marginBottom: "0.5rem", 
              cursor: "pointer", 
              padding: "0.5rem", 
              border: "1px solid #ddd", 
              borderRadius: "4px",
              backgroundColor: "white",
              maxWidth: "600px",
              margin: "0 auto 0.5rem"
            }} onClick={() => handleCafeClick(c)}>
              <strong>{c.name}</strong>  
              {c.address ? ` — ${c.address}` : ""}
              {c.rating && (
                <div style={{ marginTop: "0.25rem" }}>
                  <span>Rating: </span>
                  {[...Array(5)].map((_, idx) => (
                    <span key={idx} style={{ color: idx < c.rating ? "#ffc107" : "#ddd" }}>★</span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

       {/* Rating Modal */}
       {selectedCafe && (
         <div style={{
           position: "fixed",
           top: 0,
           left: 0,
           right: 0,
           bottom: 0,
           background: "rgba(0,0,0,0.5)",
           display: "flex",
           alignItems: "center",
           justifyContent: "center",
           zIndex: 1000
         }}>
           <div style={{
             background: "white",
             padding: "2rem",
             borderRadius: "8px",
             maxWidth: "500px",
             width: "90%",
             maxHeight: "80vh",
             overflow: "auto"
           }}>
             <h3>Rate & Review: {selectedCafe.name}</h3>
             
             <div style={{ marginBottom: "1rem" }}>
               <label>Rating:</label>
               <div style={{ marginTop: "0.5rem" }}>
                 {[1, 2, 3, 4, 5].map((star) => (
                   <span
                     key={star}
                     style={{
                       fontSize: "2rem",
                       color: star <= rating ? "#ffc107" : "#ddd",
                       cursor: "pointer",
                       marginRight: "0.5rem"
                     }}
                     onClick={() => setRating(star)}
                   >
                     ★
                   </span>
                 ))}
               </div>
             </div>

             <div style={{ marginBottom: "1rem" }}>
               <label>Review:</label>
               <textarea
                 style={{
                   width: "100%",
                   height: "100px",
                   padding: "0.5rem",
                   marginTop: "0.5rem",
                   border: "1px solid #ddd",
                   borderRadius: "4px"
                 }}
                 placeholder="Write your review here..."
                 value={review}
                 onChange={(e) => setReview(e.target.value)}
               />
             </div>

             <div style={{ display: "flex", gap: "1rem" }}>
               <button
                 style={{
                   padding: "0.5rem 1rem",
                   backgroundColor: "#28a745",
                   color: "white",
                   border: "none",
                   borderRadius: "4px",
                   cursor: "pointer"
                 }}
                 onClick={handleSaveReview}
                 disabled={rating === 0}
               >
                 Save Review
               </button>
               <button
                 style={{
                   padding: "0.5rem 1rem",
                   backgroundColor: "#6c757d",
                   color: "white",
                   border: "none",
                   borderRadius: "4px",
                   cursor: "pointer"
                 }}
                 onClick={handleCloseModal}
               >
                 Cancel
               </button>
             </div>
           </div>
         </div>
       )}
    </div>
  );
}
