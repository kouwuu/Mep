"use strict";

const https = require("https");

// OAuth token cache
let cachedToken = null;
let tokenExpiry = 0;

/**
 * Get Reddit OAuth token (app-only, no user login needed)
 * Token is cached and reused until it expires
 */
async function getRedditOAuthToken() {
  // Return cached token if still valid
  if (cachedToken && Date.now() < tokenExpiry) {
    return cachedToken;
  }

  const clientId = process.env.REDDIT_CLIENT_ID;
  const clientSecret = process.env.REDDIT_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    console.error("[REPLAY/Reddit] Missing REDDIT_CLIENT_ID or REDDIT_CLIENT_SECRET in .env");
    console.error("[REPLAY/Reddit] Create a script app at: https://www.reddit.com/prefs/apps");
    return null;
  }

  return new Promise((resolve) => {
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const userAgent = process.env.REDDIT_USER_AGENT || "discord:koffy-mep-replay:v1.0 (by /u/reddit_user)";

    const postData = "grant_type=client_credentials";

    const options = {
      hostname: "www.reddit.com",
      path: "/api/v1/access_token",
      method: "POST",
      headers: {
        "Authorization": `Basic ${auth}`,
        "User-Agent": userAgent,
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": Buffer.byteLength(postData),
      },
    };

    const req = https.request(options, (res) => {
      let data = "";

      res.on("data", (chunk) => {
        data += chunk;
      });

      res.on("end", () => {
        try {
          if (res.statusCode !== 200) {
            console.error(`[REPLAY/Reddit] OAuth failed: HTTP ${res.statusCode}`);
            console.error(`[REPLAY/Reddit] Response: ${data}`);
            return resolve(null);
          }

          const json = JSON.parse(data);
          cachedToken = json.access_token;
          // Set expiry to 5 minutes before actual expiry for safety
          tokenExpiry = Date.now() + (json.expires_in - 300) * 1000;
          
          console.log("[REPLAY/Reddit] ✓ OAuth token obtained");
          resolve(cachedToken);
        } catch (err) {
          console.error("[REPLAY/Reddit] OAuth parse error:", err.message);
          resolve(null);
        }
      });
    });

    req.on("error", (err) => {
      console.error("[REPLAY/Reddit] OAuth request error:", err.message);
      resolve(null);
    });

    req.write(postData);
    req.end();
  });
}

/**
 * Resolve Reddit share/short links by following redirects
 */
async function resolveRedditUrl(url) {
  // If it's a share link (/s/xxx), follow the redirect
  if (url.includes("/s/")) {
    return new Promise((resolve) => {
      https.get(url, { headers: { "User-Agent": "curl/7.64.1" } }, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          const redirectUrl = res.headers.location;
          if (redirectUrl) {
            console.log("[REPLAY/Reddit] Share link resolved to:", redirectUrl);
            return resolve(redirectUrl);
          }
        }
        resolve(url);
      }).on("error", () => resolve(url));
    });
  }
  return url;
}

/**
 * Fetch Reddit post JSON and extract direct video URL (with OAuth)
 * @param {string} redditUrl - Full Reddit post URL
 * @returns {Promise<string|null>} Direct video URL or null if not found
 */
async function getRedditVideoUrl(redditUrl) {
  try {
    // Step 1: Resolve share links first
    const resolvedUrl = await resolveRedditUrl(redditUrl);
    
    // Step 2: Get OAuth token
    const token = await getRedditOAuthToken();
    if (!token) {
      console.warn("[REPLAY/Reddit] Cannot proceed without OAuth token");
      return null;
    }

    // Step 3: Build API URL
    let cleanUrl = resolvedUrl.split("?")[0].split("#")[0];
    if (!cleanUrl.endsWith("/")) cleanUrl += "/";
    const jsonUrl = cleanUrl + ".json";
    
    // Use oauth.reddit.com with Bearer token
    const apiUrl = jsonUrl.replace("www.reddit.com", "oauth.reddit.com");
    
    console.log("[REPLAY/Reddit] Fetching:", apiUrl);

    return new Promise((resolve) => {
      const userAgent = process.env.REDDIT_USER_AGENT || "discord:koffy-mep-replay:v1.0 (by /u/reddit_user)";

      const options = {
        headers: {
          "Authorization": `Bearer ${token}`,
          "User-Agent": userAgent,
        },
      };

      https.get(apiUrl, options, (res) => {
        let data = "";

        if (res.statusCode !== 200) {
          console.warn(`[REPLAY/Reddit] HTTP ${res.statusCode}`);
          // Clear token on 401 to force refresh
          if (res.statusCode === 401) {
            cachedToken = null;
            tokenExpiry = 0;
          }
          return resolve(null);
        }

        res.on("data", (chunk) => {
          data += chunk;
        });

        res.on("end", () => {
          try {
            const json = JSON.parse(data);

            // Navigate Reddit's nested JSON structure
            const post = json[0]?.data?.children?.[0]?.data;
            if (!post) {
              console.warn("[REPLAY/Reddit] Could not parse post data");
              return resolve(null);
            }

            console.log("[REPLAY/Reddit] Post type:", post.post_hint, "is_video:", post.is_video);

            // Check if it's a video post
            if (post.is_video && post.media?.reddit_video?.fallback_url) {
              const videoUrl = post.media.reddit_video.fallback_url;
              const cleanVideoUrl = videoUrl.split("?")[0];
              console.log("[REPLAY/Reddit] ✓ Extracted video URL (video only, no audio)");
              resolve(cleanVideoUrl);
            } else if (post.secure_media?.reddit_video?.fallback_url) {
              const videoUrl = post.secure_media.reddit_video.fallback_url;
              const cleanVideoUrl = videoUrl.split("?")[0];
              console.log("[REPLAY/Reddit] ✓ Extracted video URL (secure_media, video only, no audio)");
              resolve(cleanVideoUrl);
            } else {
              console.warn("[REPLAY/Reddit] No video found in post (might be image/text/link post)");
              resolve(null);
            }
          } catch (parseErr) {
            console.error("[REPLAY/Reddit] JSON parse error:", parseErr.message);
            resolve(null);
          }
        });
      }).on("error", (err) => {
        console.error("[REPLAY/Reddit] HTTP error:", err.message);
        resolve(null);
      });
    });
  } catch (err) {
    console.error("[REPLAY/Reddit] Unexpected error:", err.message);
    return null;
  }
}

module.exports = { getRedditVideoUrl };
