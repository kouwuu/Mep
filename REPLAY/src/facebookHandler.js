"use strict";

const https = require("https");
const zlib = require("zlib");
const { spawn } = require("child_process");

/**
 * ============================================================================
 * WHY THIS WASN'T WORKING
 * ============================================================================
 * facebed.com itself is fine — it's a live proxy that swaps in for
 * facebook.com and makes videos/reels embed in Discord. The problem is what
 * URLs actually reach it.
 *
 * A plain domain-swap (facebook.com -> facebed.com) only works if the link
 * you're given IS a facebook.com link. But most Facebook shares people
 * paste are NOT:
 *
 *   - fb.watch/xxxxx        <- Facebook's own short link for videos/reels.
 *                               Totally different domain — the old regex in
 *                               constants.js never matched it, so REPLAY
 *                               silently did nothing.
 *   - m.facebook.com/...     <- mobile share links
 *   - web.facebook.com/...   <- desktop-web share links
 *
 * The old regex (`(?:www\.)?facebook\.com`) only accepts a bare or "www."
 * host, so all three of the above slipped through untouched.
 *
 * Fix: widen the match to include fb.watch + the m./web. subdomains, and
 * for fb.watch specifically, follow its redirect first to get the real
 * facebook.com/... URL before swapping the domain (fb.watch is a short
 * link, not something facebed can rewrite directly).
 *
 * One caveat straight from facebed's own docs: it officially lists support
 * for /:user/posts/:id, /share/p/:hash, /permalink.php, /story.php, and
 * /groups/:id/posts/:id, and says reels work but "shared videos and reels
 * are not perfectly supported." So an occasional reel/video link still
 * failing after this fix is a facebed-side limitation, not a bug here.
 * ============================================================================
 */

/**
 * /share/?v=<id>&_rdr and /watch/?v=<id> point at the exact same video —
 * the "copy link" share sheet just puts it under /share/ instead of /watch/.
 * That means for this shape we don't need to resolve anything over the
 * network at all: swap the path segment and keep the video id.
 * Returns the rewritten URL, or the original if it doesn't match this shape.
 */
function rewriteShareQueryLink(url) {
  try {
    const parsed = new URL(url);
    if (/^\/share\/?$/i.test(parsed.pathname) && parsed.searchParams.has("v")) {
      parsed.pathname = "/watch/";
      console.log("[REPLAY/Facebook] Rewrote /share/?v= link -> /watch/?v=", parsed.toString());
      return parsed.toString();
    }
  } catch {
    // not a valid URL somehow — fall through untouched
  }
  return url;
}

/**
 * Follow HTTP redirects (used for fb.watch short links) to get the final
 * canonical facebook.com URL. Tries multiple strategies including mobile
 * endpoints which are less likely to show login walls.
 */
function resolveRedirect(url, redirectsLeft = 5, triedMobile = false) {
  return new Promise((resolve) => {
    if (redirectsLeft <= 0) return resolve(url);

    // For /share/r/ and /share/v/ links, try m.facebook.com first since
    // the mobile site is more likely to provide a direct redirect
    let requestUrl = url;
    if (!triedMobile && /facebook\.com\/share\/(r|v)\//i.test(url)) {
      requestUrl = url.replace(/(?:www\.|web\.)?facebook\.com/i, "m.facebook.com");
      console.log("[REPLAY/Facebook] Trying mobile endpoint:", requestUrl);
    }

    https.get(requestUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
    }, (res) => {
      const { statusCode, headers } = res;

      // Real HTTP redirect - the easy case.
      if ((statusCode === 301 || statusCode === 302 || statusCode === 303 || statusCode === 307 || statusCode === 308) && headers.location) {
        res.resume();
        let nextUrl = headers.location;
        
        // Handle relative redirects
        try {
          nextUrl = new URL(nextUrl, requestUrl).toString();
        } catch {
          // If URL parsing fails, use as-is
        }
        
        console.log("[REPLAY/Facebook] HTTP redirect ->", nextUrl);
        return resolve(resolveRedirect(nextUrl, redirectsLeft - 1, triedMobile));
      }

      // Facebook share links (/share/r/, /share/v/, /share/p/) sometimes
      // answer with HTTP 200 and do the actual redirect client-side (JS or
      // <meta http-equiv="refresh">) instead of a real 30x — read the body
      // and look for the canonical URL there before giving up.
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        // Try multiple patterns for finding the redirect URL in Facebook's HTML:
        // 1. <link rel="canonical" href="...">
        // 2. <meta property="og:url" content="...">
        // 3. <meta http-equiv="refresh" content="0;url=...">
        // 4. window.location.href="..." or window.location.replace("...")
        // 5. Direct /watch/?v= or /reel/ URLs embedded in the page
        const patterns = [
          /<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i,
          /<meta\s+property=["']og:url["']\s+content=["']([^"']+)["']/i,
          /<meta\s+http-equiv=["']refresh["']\s+content=["'][^;]*;\s*url=([^"']+)["']/i,
          /window\.location\.(?:href|replace)\s*=\s*["']([^"']+)["']/i,
          /location\.href\s*=\s*["']([^"']+)["']/i,
          /"url"\s*:\s*"(https?:\/\/[^"]*facebook\.com\/(?:watch\/\?v=|reel\/)[^"]+)"/i,
          /(https?:\/\/(?:www\.|m\.)?facebook\.com\/(?:watch\/\?v=|reel\/)[^\s<>"'\\]+)/i,
        ];

        for (const pattern of patterns) {
          const match = body.match(pattern);
          if (match && match[1]) {
            let nextUrl = match[1]
              .replace(/&amp;/g, "&")
              .replace(/\\u0025/g, "%")
              .replace(/\\\//g, "/")
              .replace(/\\u002F/g, "/")
              .replace(/\\"/g, '"');
            
            try {
              nextUrl = new URL(nextUrl, requestUrl).toString();
            } catch {
              // If URL parsing fails, try using it as-is if it looks like a full URL
              if (!/^https?:\/\//i.test(nextUrl)) {
                continue;
              }
            }
            
            if (nextUrl !== url && nextUrl !== requestUrl) {
              console.log("[REPLAY/Facebook] Resolved via page content ->", nextUrl);
              return resolve(resolveRedirect(nextUrl, redirectsLeft - 1, true));
            }
          }
        }
        
        // If mobile site didn't work and we haven't tried desktop yet, try desktop
        if (requestUrl !== url && !triedMobile) {
          console.log("[REPLAY/Facebook] Mobile site didn't resolve, trying desktop...");
          return resolve(resolveRedirect(url, redirectsLeft - 1, true));
        }
        
        // If we still haven't found a redirect, log the issue for debugging
        console.warn("[REPLAY/Facebook] Could not find redirect in page body");
        console.log("[REPLAY/Facebook][DEBUG] Status:", statusCode);
        console.log("[REPLAY/Facebook][DEBUG] Page preview:", body.substring(0, 800).replace(/\s+/g, " "));
        resolve(url);
      });
    }).on("error", (err) => {
      console.error("[REPLAY/Facebook] Request error:", err.message);
      resolve(url);
    });
  });
}

/**
 * Convert a Facebook URL (facebook.com, m./web.facebook.com, or an
 * fb.watch short link) to its facebed.com equivalent for Discord embeds.
 *
 * @param {string} fbUrl - Facebook URL (any format: share, reel, videos, watch, fb.watch)
 * @returns {Promise<string|null>} Facebed URL, or null if it couldn't be resolved
 */
async function getFacebookWatchUrl(fbUrl) {
  console.log("[REPLAY/Facebook] Processing URL:", fbUrl);

  try {
    let resolvedUrl = rewriteShareQueryLink(fbUrl);

    // fb.watch links are short redirects — resolve to the real facebook.com URL first.
    // /share/r/:hash (reel) and /share/v/:hash (video) are also short-link-style
    // redirects. facebed only officially supports /share/p/:hash (posts) directly —
    // reel/video share links need to be resolved to their canonical /reel/:id or
    // /videos/:id form first, which facebed handles much better.
    const needsResolve =
      resolvedUrl === fbUrl && ( // only if the fast-path rewrite above didn't already handle it
        /^https?:\/\/fb\.watch\//i.test(fbUrl) ||
        /facebook\.com\/share\/(r|v)\//i.test(fbUrl)
      );

    if (needsResolve) {
      resolvedUrl = await resolveRedirect(fbUrl);
      console.log("[REPLAY/Facebook] Resolved short link ->", resolvedUrl);

      if (!/facebook\.com/i.test(resolvedUrl)) {
        console.warn("[REPLAY/Facebook] Short link did not resolve to a facebook.com URL");
        return null;
      }
    }

    // Swap any facebook.com host variant (bare, www., m., web., l.) for facebed.com
    const facebedUrl = resolvedUrl.replace(
      /(?:www\.|m\.|web\.|l\.)?facebook\.com/i,
      "facebed.com"
    );

    console.log("[REPLAY/Facebook] ✓ Converted to facebed:", facebedUrl);
    return facebedUrl;
  } catch (err) {
    console.error("[REPLAY/Facebook] Error:", err.message);
    return null;
  }
}

/**
 * ============================================================================
 * DIRECT VIDEO EXTRACTION (preferred over the facebed proxy)
 * ============================================================================
 * Three-tier strategy for maximum reliability:
 *
 * 1. yt-dlp (BEST) — actively maintained extractor that handles Facebook's
 *    changing markup, login walls, all URL formats (/share/r/, fb.watch, etc).
 *    Requires yt-dlp installed on host (pip install yt-dlp or standalone binary).
 *
 * 2. Cookie-based scraping (GOOD) — pass a real Facebook session cookie via
 *    REPLAY_FB_COOKIE env var to bypass login walls. Works when yt-dlp isn't
 *    available but you have a valid cookie. See FACEBOOK_COOKIE_SETUP.md.
 *
 * 3. Hand-rolled regex scraping (LAST RESORT) — parse HTML/redirects directly.
 *    Fragile, breaks when Facebook changes markup, blocked by login walls.
 *    Only use when options 1 & 2 aren't available.
 * ============================================================================
 */

// Stay safely under Discord's default 25MB non-Nitro attachment cap.
const MAX_ATTACHMENT_BYTES = Number(process.env.REPLAY_FB_MAX_BYTES) || 24 * 1024 * 1024;
const YTDLP_TIMEOUT_MS = Number(process.env.REPLAY_FB_YTDLP_TIMEOUT_MS) || 15000;

const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
  "Accept-Encoding": "gzip, deflate, br",
};

/**
 * GET a URL, follow redirects, and transparently decompress gzip/br/deflate.
 * Returns { statusCode, headers, buffer }.
 */
function fetchRaw(url, extraHeaders = {}, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { ...BROWSER_HEADERS, ...extraHeaders } }, (res) => {
      const { statusCode, headers } = res;

      if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location && redirectsLeft > 0) {
        res.resume();
        const nextUrl = new URL(headers.location, url).toString();
        return resolve(fetchRaw(nextUrl, extraHeaders, redirectsLeft - 1));
      }

      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        let buf = Buffer.concat(chunks);
        const encoding = (headers["content-encoding"] || "").toLowerCase();
        try {
          if (encoding === "gzip") buf = zlib.gunzipSync(buf);
          else if (encoding === "br") buf = zlib.brotliDecompressSync(buf);
          else if (encoding === "deflate") buf = zlib.inflateSync(buf);
        } catch {
          // If decompression fails, fall back to the raw buffer.
        }
        resolve({ statusCode, headers, buffer: buf });
      });
    }).on("error", reject);
  });
}

/**
 * Run `yt-dlp -j <url>` and parse the resulting JSON metadata.
 * Resolves null (never rejects) on any failure — missing binary, timeout,
 * non-zero exit, unparsable output, etc. — so callers can just fall through.
 */
function ytdlpProbe(url) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    let proc;
    try {
      proc = spawn("yt-dlp", [
        "-j", // dump single-line JSON metadata, no download
        "--no-warnings",
        "--no-playlist",
        "--socket-timeout", "10",
        url,
      ]);
    } catch (err) {
      console.warn("[REPLAY/Facebook] yt-dlp spawn failed:", err.message);
      return finish(null);
    }

    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      console.warn("[REPLAY/Facebook] yt-dlp timed out");
      proc.kill("SIGKILL");
      finish(null);
    }, YTDLP_TIMEOUT_MS);

    proc.stdout.on("data", (chunk) => (out += chunk));
    proc.stderr.on("data", (chunk) => (err += chunk));

    proc.on("error", (spawnErr) => {
      // ENOENT here almost always means yt-dlp isn't installed / not on PATH
      clearTimeout(timer);
      console.warn("[REPLAY/Facebook] yt-dlp not available:", spawnErr.message);
      finish(null);
    });

    proc.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 || !out.trim()) {
        console.warn(`[REPLAY/Facebook] yt-dlp exited ${code}:`, err.split("\n")[0] || "(no stderr)");
        return finish(null);
      }
      try {
        // -j prints one JSON object per line; a share link should only ever
        // resolve to a single video, so just take the first line.
        finish(JSON.parse(out.trim().split("\n")[0]));
      } catch (parseErr) {
        console.warn("[REPLAY/Facebook] yt-dlp JSON parse error:", parseErr.message);
        finish(null);
      }
    });
  });
}

/**
 * TIER 1: Resolve + download a Facebook video via yt-dlp, entirely in memory.
 * @param {string} fbUrl
 * @returns {Promise<{buffer: Buffer, filename: string}|null>}
 */
async function tryYtDlp(fbUrl) {
  console.log("[REPLAY/Facebook] TIER 1: Trying yt-dlp...");
  const info = await ytdlpProbe(fbUrl);
  if (!info) return null;

  // Prefer a pre-merged progressive URL (has both audio+video) if yt-dlp
  // exposes one directly on the top-level object; some extractors only
  // populate `requested_downloads[0].url` instead.
  const directUrl =
    info.url ||
    info.requested_downloads?.[0]?.url ||
    // last resort: pick the highest-bitrate format that has both audio and video
    info.formats
      ?.filter((f) => f.vcodec !== "none" && f.acodec !== "none" && f.url)
      ?.sort((a, b) => (b.tbr || 0) - (a.tbr || 0))?.[0]?.url;

  if (!directUrl) {
    console.warn("[REPLAY/Facebook] yt-dlp resolved metadata but no usable direct URL");
    return null;
  }

  try {
    const { statusCode, buffer } = await fetchRaw(directUrl);
    if (statusCode !== 200) {
      console.warn(`[REPLAY/Facebook] yt-dlp direct URL fetch failed: HTTP ${statusCode}`);
      return null;
    }
    if (buffer.length > MAX_ATTACHMENT_BYTES) {
      console.warn(`[REPLAY/Facebook] yt-dlp video too large to attach (${buffer.length} bytes)`);
      return null;
    }
    console.log(`[REPLAY/Facebook] ✓ Downloaded via yt-dlp (${buffer.length} bytes)`);
    const filename = `${(info.title || "facebook-video").replace(/[^a-z0-9]/gi, "_").substring(0, 50)}.mp4`;
    return { buffer, filename };
  } catch (err) {
    console.warn("[REPLAY/Facebook] yt-dlp direct URL fetch error:", err.message);
    return null;
  }
}

/**
 * Pull a direct CDN video URL out of a Facebook page's HTML/JSON payload.
 * Tries HD before SD, and both the modern and legacy field names Facebook
 * has used over the years.
 */
function extractVideoUrlFromHtml(html) {
  const patterns = [
    /"browser_native_hd_url":"([^"]+)"/,
    /"browser_native_sd_url":"([^"]+)"/,
    /"playable_url_quality_hd":"([^"]+)"/,
    /"playable_url":"([^"]+)"/,
    /hd_src:"([^"]+)"/,
    /sd_src:"([^"]+)"/,
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (!match || !match[1]) continue;

    let url = match[1];
    try {
      url = JSON.parse(`"${url}"`); // cleanly unescapes \/ and \uXXXX
    } catch {
      url = url.replace(/\\\//g, "/");
    }

    if (/\.mp4|fbcdn\.net/i.test(url)) return url;
  }
  return null;
}

/**
 * TIER 2: Try to extract video URL using cookie-based scraping.
 * Requires REPLAY_FB_COOKIE env var with a valid Facebook session cookie.
 * @param {string} fbUrl - Facebook URL
 * @returns {Promise<string|null>} Direct video CDN URL
 */
async function tryCookieBasedExtraction(fbUrl) {
  const cookieHeader = process.env.REPLAY_FB_COOKIE;
  
  if (!cookieHeader) {
    console.log("[REPLAY/Facebook] TIER 2: REPLAY_FB_COOKIE not set, skipping cookie-based extraction");
    return null;
  }

  console.log("[REPLAY/Facebook] TIER 2: Trying cookie-based extraction...");

  try {
    const quickRewrite = rewriteShareQueryLink(fbUrl);
    const resolvedUrl = quickRewrite !== fbUrl ? quickRewrite : await resolveRedirect(fbUrl);

    // Fetch the page with cookies - bypasses login walls
    const { buffer } = await fetchRaw(resolvedUrl, { Cookie: cookieHeader });
    const html = buffer.toString("utf-8");
    const videoUrl = extractVideoUrlFromHtml(html);

    if (!videoUrl) {
      console.warn("[REPLAY/Facebook] Cookie-based extraction found no video URL");
      return null;
    }

    console.log("[REPLAY/Facebook] ✓ Cookie-based extraction succeeded");
    return videoUrl;
  } catch (err) {
    console.error("[REPLAY/Facebook] Cookie-based extraction error:", err.message);
    return null;
  }
}

/**
 * TIER 3: Try hand-rolled regex scraping (last resort fallback).
 * @param {string} fbUrl - Facebook URL
 * @returns {Promise<string|null>} Direct video CDN URL
 */
async function tryRegexScraping(fbUrl) {
  console.log("[REPLAY/Facebook] TIER 3: Trying hand-rolled regex scraping (last resort)...");

  try {
    const quickRewrite = rewriteShareQueryLink(fbUrl);
    const resolvedUrl = quickRewrite !== fbUrl ? quickRewrite : await resolveRedirect(fbUrl);

    // Try the standard (desktop) page first
    let { buffer } = await fetchRaw(resolvedUrl);
    let videoUrl = extractVideoUrlFromHtml(buffer.toString("utf-8"));

    // Fall back to mbasic.facebook.com, which serves plain HTML
    if (!videoUrl) {
      const mbasicUrl = resolvedUrl.replace(/(?:www\.|m\.|web\.)?facebook\.com/i, "mbasic.facebook.com");
      ({ buffer } = await fetchRaw(mbasicUrl));
      videoUrl = extractVideoUrlFromHtml(buffer.toString("utf-8"));
    }

    if (!videoUrl) {
      console.warn("[REPLAY/Facebook] Regex scraping found no video URL");
      return null;
    }

    console.log("[REPLAY/Facebook] ✓ Regex scraping succeeded");
    return videoUrl;
  } catch (err) {
    console.error("[REPLAY/Facebook] Regex scraping error:", err.message);
    return null;
  }
}

/**
 * Extract the direct video and download it using a three-tier strategy:
 * 1. yt-dlp (best) - requires yt-dlp installed
 * 2. Cookie-based scraping (good) - requires REPLAY_FB_COOKIE env var
 * 3. Hand-rolled regex scraping (last resort) - often blocked by login walls
 * 
 * @param {string} fbUrl - Facebook URL (any format)
 * @returns {Promise<{buffer: Buffer, filename: string}|null>}
 */
async function getFacebookVideoDownload(fbUrl) {
  // TIER 1: Try yt-dlp first (most reliable for all URL types)
  const ytdlpResult = await tryYtDlp(fbUrl);
  if (ytdlpResult) return ytdlpResult;

  // TIER 2: Try cookie-based extraction
  let videoUrl = await tryCookieBasedExtraction(fbUrl);
  
  // TIER 3: Fall back to hand-rolled regex scraping
  if (!videoUrl) {
    videoUrl = await tryRegexScraping(fbUrl);
  }

  // If all three tiers failed, give up
  if (!videoUrl) {
    console.warn("[REPLAY/Facebook] All extraction methods failed — will fall back to facebed link");
    return null;
  }

  // Download the video from the CDN URL we extracted (tier 2 or 3)
  try {
    console.log("[REPLAY/Facebook] Downloading video from CDN...");
    const videoRes = await fetchRaw(videoUrl);

    if (videoRes.statusCode !== 200) {
      console.warn(`[REPLAY/Facebook] Video download failed: HTTP ${videoRes.statusCode}`);
      return null;
    }
    if (videoRes.buffer.length > MAX_ATTACHMENT_BYTES) {
      console.warn(`[REPLAY/Facebook] Video too large to attach (${videoRes.buffer.length} bytes) — falling back to link`);
      return null;
    }

    console.log(`[REPLAY/Facebook] ✓ Downloaded video (${videoRes.buffer.length} bytes)`);
    return { buffer: videoRes.buffer, filename: "facebook-video.mp4" };
  } catch (err) {
    console.error("[REPLAY/Facebook] Direct extraction error:", err.message);
    return null;
  }
}

module.exports = { getFacebookWatchUrl, getFacebookVideoDownload };
