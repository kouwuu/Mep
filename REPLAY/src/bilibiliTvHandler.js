"use strict";

const { spawn } = require("child_process");
const os = require("os");
const path = require("path");
const fs = require("fs/promises");

// Keep downloads under Discord's default 25MB non-boosted attachment cap.
// Raise this if your server has the boosted upload limit.
const MAX_FILESIZE = "25M";

/**
 * Strip Bstar's tracking query params (bstar_from, ip, etc.) before
 * handing the URL to yt-dlp. yt-dlp's bilibili.tv extractor is confirmed
 * to fail specifically because of `bstar_from` — the plain
 * /en|vi|.../play|video/{id} URL works fine on its own.
 *
 * @param {string} url
 * @returns {string}
 */
function stripBstarParams(url) {
  try {
    const parsed = new URL(url);
    parsed.search = "";
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * Attempt to download a bilibili.tv video via yt-dlp and return it as a
 * Discord-ready attachment.
 *
 * Returns null — never throws — whenever the video can't be fetched.
 * The most common reason is that the episode is gated behind a
 * Premium/logged-in Bstar account, which yt-dlp has no way around
 * anonymously; the caller should treat null as "leave the original
 * message alone."
 *
 * @param {string} url
 * @returns {Promise<{ buffer: Buffer, filename: string, title: string } | null>}
 */
async function getBilibiliTvDownload(url) {
  const cleanUrl = stripBstarParams(url);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "replay-bstar-"));
  const outputTemplate = path.join(tmpDir, "video.%(ext)s");

  try {
    let meta;
    try {
      const infoJson = await runYtDlp(["--dump-json", "--no-warnings", cleanUrl]);
      meta = JSON.parse(infoJson);
    } catch {
      // Extraction failure here almost always means the episode is
      // premium-gated, region-locked, or otherwise inaccessible without
      // a logged-in session.
      return null;
    }

    await runYtDlp([
      "-f",
      `bv*[filesize<${MAX_FILESIZE}]+ba/b[filesize<${MAX_FILESIZE}]`,
      "-o",
      outputTemplate,
      "--no-warnings",
      cleanUrl,
    ]);

    const files = await fs.readdir(tmpDir);
    const videoFile = files.find((f) => f.startsWith("video."));
    if (!videoFile) return null; // Too large for the filesize cap, or download failed silently

    const buffer = await fs.readFile(path.join(tmpDir, videoFile));
    return {
      buffer,
      filename: videoFile,
      title: meta.title || "Bilibili video",
    };
  } catch (err) {
    console.warn(`[REPLAY] Could not download bilibili.tv video: ${err.message}`);
    return null;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Run yt-dlp with the given args and resolve with stdout.
 *
 * @param {string[]} args
 * @returns {Promise<string>}
 */
function runYtDlp(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn("yt-dlp", args);
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (chunk) => (stdout += chunk));
    proc.stderr.on("data", (chunk) => (stderr += chunk));
    proc.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
    });
    proc.on("error", reject);
  });
}

module.exports = { getBilibiliTvDownload };
