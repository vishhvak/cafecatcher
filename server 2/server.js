import cors from "cors";
import 'dotenv/config';
import express from "express";
import fetch from "node-fetch";

const app = express();
app.use(cors());
app.use(express.json());

const PORT = 5001;
const API_KEY = "AIzaSyCfxQRtCTwCQcRIHK6-ZOH29zsRsZyIKSo";
const { INSTASCRAPER_URL, INSTASCRAPER_KEY } = process.env; // optional third-party scraper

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

// Parse Instagram caption from a public post URL using OpenGraph tags
app.post("/parse", async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!url) {
      return res.status(400).json({ error: "Missing url in body" });
    }

    // Normalize URL: trim, drop leading '@', ensure protocol, remove query/hash
    const trimmed = String(url).trim();
    const withoutAt = trimmed.replace(/^@+/, "");
    const ensuredProtocol = withoutAt.match(/^https?:\/\//)
      ? withoutAt
      : `https://${withoutAt}`;
    const normalizedUrl = ensuredProtocol.replace(/[?#].*$/, "");

    // -1) Optional scraper API fallback (supports GET or POST). Example free proxy: https://r.jina.ai/http://
    if (INSTASCRAPER_URL) {
      try {
        // Try GET with placeholder or query param first
        let getUrl = INSTASCRAPER_URL.includes("{url}")
          ? INSTASCRAPER_URL.replace("{url}", encodeURIComponent(normalizedUrl))
          : `${INSTASCRAPER_URL}${INSTASCRAPER_URL.endsWith("/") ? "" : ""}${INSTASCRAPER_URL.includes("?") ? "&" : INSTASCRAPER_URL.endsWith("/") ? "" : "?"}url=${encodeURIComponent(normalizedUrl)}`;

        // Special case for r.jina.ai which expects the target URL appended after http://
        if (INSTASCRAPER_URL.includes("r.jina.ai/http")) {
          getUrl = INSTASCRAPER_URL.endsWith("/")
            ? `${INSTASCRAPER_URL}${normalizedUrl}`
            : `${INSTASCRAPER_URL}/${normalizedUrl}`;
        }

        let scraperRes = await fetch(getUrl, {
          method: "GET",
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            Accept: "application/json,text/plain,*/*",
            "Accept-Language": "en-US,en;q=0.9",
            Authorization: INSTASCRAPER_KEY ? `Bearer ${INSTASCRAPER_KEY}` : undefined,
            "X-API-Key": INSTASCRAPER_KEY || undefined,
          },
        });

        if (!scraperRes.ok) {
          // Fallback to POST { url }
          scraperRes = await fetch(INSTASCRAPER_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
              Accept: "application/json,text/plain,*/*",
              "Accept-Language": "en-US,en;q=0.9",
              Authorization: INSTASCRAPER_KEY ? `Bearer ${INSTASCRAPER_KEY}` : undefined,
              "X-API-Key": INSTASCRAPER_KEY || undefined,
            },
            body: JSON.stringify({ url: normalizedUrl }),
          });
        }

        if (scraperRes.ok) {
          const contentType = scraperRes.headers.get("content-type") || "";
          if (contentType.includes("application/json")) {
            const sjson = await scraperRes.json();
            const candidate =
              (typeof sjson.caption === "string" && sjson.caption) ||
              (typeof sjson.title === "string" && sjson.title) ||
              (typeof sjson.text === "string" && sjson.text) ||
              (typeof sjson.description === "string" && sjson.description) ||
              "";
            if (candidate && candidate.trim()) {
              return res.json({ caption: candidate.trim() });
            }
          } else {
            const text = await scraperRes.text();
            // Heuristic: pick a long line that looks like a caption
            const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
            const candidate = lines.find((l) => l.length > 40) || lines[0] || "";
            if (candidate) {
              return res.json({ caption: candidate });
            }
          }
        }
      } catch (e) {
        console.warn("Scraper fallback failed:", e.message);
        // continue to oEmbed/HTML paths
      }
    }

    // 0) Try Instagram oEmbed first (often returns the caption in `title`)
    try {
      const oembedRes = await fetch(
        `https://www.instagram.com/oembed/?url=${encodeURIComponent(normalizedUrl)}`,
        {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            Accept: "application/json,text/plain,*/*",
            "Accept-Language": "en-US,en;q=0.9",
          },
        }
      );
      if (oembedRes.ok) {
        const ojson = await oembedRes.json();
        if (ojson && ojson.title) {
          return res.json({ caption: ojson.title });
        }
      }
    } catch (_) {
      // Ignore and fall back to HTML parsing
    }

    const response = await fetch(normalizedUrl, {
      // Pretend to be a browser; some servers gate by UA
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (!response.ok) {
      return res.status(502).json({ error: "Failed to fetch Instagram URL" });
    }

    const html = await response.text();

    // Try multiple extraction strategies
    let caption = "";

    // 1) OpenGraph title
    if (!caption) {
      const m = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["'][^>]*>/i);
      caption = m ? m[1] : "";
    }

    // 2) OpenGraph description
    if (!caption) {
      const m = html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["'][^>]*>/i);
      caption = m ? m[1] : "";
    }

    // 3) Meta description
    if (!caption) {
      const m = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["'][^>]*>/i);
      caption = m ? m[1] : "";
    }

    // 4) Embedded JSON patterns used by Instagram
    if (!caption) {
      // edge_media_to_caption -> edges[0].node.text
      const m = html.match(/\"edge_media_to_caption\"\s*:\s*\{[\s\S]*?\"text\"\s*:\s*\"([\s\S]*?)\"/i);
      if (m && m[1]) {
        caption = m[1]
          .replace(/\\n/g, " ")
          .replace(/\\\"/g, '"')
          .trim();
      }
    }

    if (!caption) {
      // Generic caption:"..." in JSON blobs
      const m = html.match(/\"caption\"\s*:\s*\"([\s\S]*?)\"/i);
      if (m && m[1]) {
        caption = m[1]
          .replace(/\\n/g, " ")
          .replace(/\\\"/g, '"')
          .trim();
      }
    }

    // Final fallback: try scraper again to return some readable text
    if (!caption && INSTASCRAPER_URL) {
      try {
        const fallbackUrl = INSTASCRAPER_URL.includes("r.jina.ai/http")
          ? (INSTASCRAPER_URL.endsWith("/") ? `${INSTASCRAPER_URL}${normalizedUrl}` : `${INSTASCRAPER_URL}/${normalizedUrl}`)
          : (INSTASCRAPER_URL.includes("{url}")
              ? INSTASCRAPER_URL.replace("{url}", encodeURIComponent(normalizedUrl))
              : `${INSTASCRAPER_URL}${INSTASCRAPER_URL.includes("?") ? "&" : INSTASCRAPER_URL.endsWith("/") ? "" : "?"}url=${encodeURIComponent(normalizedUrl)}`);

        const fbRes = await fetch(fallbackUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            Accept: "text/plain,application/json,*/*",
          },
        });
        if (fbRes.ok) {
          const ct = fbRes.headers.get("content-type") || "";
          if (ct.includes("application/json")) {
            const j = await fbRes.json();
            const candidate = (j.caption || j.title || j.text || j.description || "").toString();
            if (candidate.trim()) caption = candidate.trim();
          } else {
            const t = await fbRes.text();
            const lines = t.split(/\n+/).map(l => l.trim()).filter(Boolean);
            // Choose the longest line as a proxy for caption-like text
            const longest = lines.sort((a,b) => b.length - a.length)[0] || "";
            if (longest) caption = longest;
          }
        }
      } catch (_) {}
    }

    // Additional patterns and unicode decode
    if (!caption) {
      let m = html.match(/\"caption\"\s*:\s*\{[\s\S]*?\"text\"\s*:\s*\"([\s\S]*?)\"/i);
      if (!m) m = html.match(/\"captionText\"\s*:\s*\"([\s\S]*?)\"/i);
      if (!m) m = html.match(/\"title\"\s*:\s*\"([\s\S]*?)\"/i);
      if (m && m[1]) {
        caption = m[1]
          .replace(/\\n/g, " ")
          .replace(/\\\"/g, '"')
          .trim();
      }
    }

    if (caption) {
      try {
        caption = caption.replace(/\\u([0-9a-fA-F]{4})/g, (_, g1) => String.fromCharCode(parseInt(g1, 16)));
      } catch (_) {}
    }

    return res.json({ caption: caption || null });
  } catch (err) {
    console.error("Error parsing Instagram caption:", err);
    return res.status(500).json({ error: "Failed to parse caption" });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
});
