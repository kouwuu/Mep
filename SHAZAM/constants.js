module.exports = {
  // Kept isolated so swapping providers later (AudD, ACRCloud) only touches
  // src/recognize.js, not handlers.js.
  RAPIDAPI_HOST: "shazam.p.rapidapi.com",
  RAPIDAPI_DETECT_PATH: "/songs/v2/detect",

  // Required input spec for the detect endpoint.
  AUDIO_SAMPLE_RATE: 44100,
  AUDIO_CHANNELS: 1,
  AUDIO_CLIP_SECONDS: 5,
  AUDIO_MAX_BYTES: 500 * 1024, // 500KB cap enforced by the API

  // Supported source attachment types this plugin will attempt to process.
  SUPPORTED_MIME_PREFIXES: ["audio/", "video/"],

  EMBED_COLOR: 0x1db954,
};
