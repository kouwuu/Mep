const fs = require("fs/promises");
const { RAPIDAPI_HOST, RAPIDAPI_DETECT_PATH, AUDIO_MAX_BYTES } = require("../constants");
const { cleanup } = require("./audio");

/**
 * Sends a raw PCM clip to the recognition API and normalizes the response.
 * Returns null on no-match (not an error — callers should treat this as
 * a valid, expected outcome, not a failure).
 */
async function recognize(clipPath) {
  try {
    const buffer = await fs.readFile(clipPath);
    if (buffer.byteLength > AUDIO_MAX_BYTES) {
      throw new Error(`Clip exceeds ${AUDIO_MAX_BYTES} byte API limit`);
    }

    const res = await fetch(`https://${RAPIDAPI_HOST}${RAPIDAPI_DETECT_PATH}`, {
      method: "POST",
      headers: {
        "content-type": "text/plain",
        "X-RapidAPI-Host": RAPIDAPI_HOST,
        "X-RapidAPI-Key": process.env.SHAZAM_RAPIDAPI_KEY,
      },
      body: buffer.toString("base64"),
    });

    if (!res.ok) {
      throw new Error(`Recognition API returned ${res.status}`);
    }

    const data = await res.json();
    if (!data?.track) return null;

    return {
      id: data.track.key,
      title: data.track.title,
      artist: data.track.subtitle,
      coverArtUrl: data.track.images?.coverart,
    };
  } finally {
    await cleanup(clipPath);
  }
}

module.exports = { recognize };
