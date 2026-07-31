const { execFile } = require("child_process");
const { promisify } = require("util");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { randomUUID } = require("crypto");
const execFileAsync = promisify(execFile);
const { AUDIO_SAMPLE_RATE, AUDIO_CHANNELS, AUDIO_CLIP_SECONDS } = require("../constants");

/**
 * Downloads a remote media URL and extracts a short raw-PCM audio clip
 * matching the recognition API's required spec (44.1kHz, mono, s16le).
 * Returns the path to the resulting .raw file. Caller is responsible for
 * cleanup (or wire this into a scheduled temp-dir sweep).
 */
async function extractClip(sourceUrl) {
  const outPath = path.join(os.tmpdir(), `trackid-${randomUUID()}.raw`);

  await execFileAsync("ffmpeg", [
    "-y",
    "-i", sourceUrl,
    "-t", String(AUDIO_CLIP_SECONDS),
    "-ac", String(AUDIO_CHANNELS),
    "-ar", String(AUDIO_SAMPLE_RATE),
    "-f", "s16le",
    outPath,
  ]);

  return outPath;
}

async function cleanup(clipPath) {
  await fs.unlink(clipPath).catch(() => {});
}

module.exports = { extractClip, cleanup };
