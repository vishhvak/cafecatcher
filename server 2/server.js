import cors from "cors";
import express from "express";
import fetch from "node-fetch";

const app = express();
app.use(cors());

const PORT = 5000;
const API_KEY = "AIzaSyCfxQRtCTwCQcRIHK6-ZOH29zsRsZyIKSo";

// Proxy route to Google Places
app.get("/api/search", async (req, res) => {
  const query = req.query.query;
  if (!query) {
    return res.status(400).json({ error: "Missing query parameter" });
  }

  try {
    const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(
      query
    )}&key=${API_KEY}`;

    const response = await fetch(url);
    const data = await response.json();

    console.log("Google API response:", data); // 👀 debug

    res.json(data);
  } catch (err) {
    console.error("Error calling Google Places API:", err);
    res.status(500).json({ error: "Failed to fetch from Google Places" });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
});
