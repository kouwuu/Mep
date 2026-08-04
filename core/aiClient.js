"use strict";

const axios = require("axios");
const { monitoring } = require("./monitoring");

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

/**
 * Generic request helper for OpenAI-compatible endpoints.
 * Returns the assistant message string, or null on failure.
 */
async function _request(url, key, model, messages, max_tokens, temperature, timeoutMs) {
  if (!key) return null;
  const res = await axios.post(
    url,
    { model, messages, max_tokens, temperature },
    {
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://discord.com",
        "X-Title": "Discord Bot",
      },
      timeout: timeoutMs,
    }
  );
  return res.data?.choices?.[0]?.message?.content ?? null;
}

/**
 * Rewrite the last user message to include image(s) as OpenAI-style
 * multimodal content blocks. No-op if imageUrls is empty.
 *
 * NOTE: only send this to models with vision support (see VISION_MODELS
 * below) — non-vision models will either error or silently ignore the
 * image block depending on provider.
 *
 * @param {Array<{role:string, content:string}>} messages
 * @param {string[]} imageUrls
 */
function attachImages(messages, imageUrls = []) {
  if (!imageUrls.length) return messages;

  const cloned = messages.map((m) => ({ ...m }));
  const lastUserIdx = [...cloned].reverse().findIndex((m) => m.role === "user");
  if (lastUserIdx === -1) return cloned;
  const idx = cloned.length - 1 - lastUserIdx;

  const textContent = cloned[idx].content;
  cloned[idx] = {
    role: "user",
    content: [
      { type: "text", text: textContent },
      ...imageUrls.map((url) => ({ type: "image_url", image_url: { url } })),
    ],
  };
  return cloned;
}

// Free-tier OpenRouter models confirmed to accept image input as of the last
// check (July 2026). OpenRouter's free catalog rotates without notice —
// verify against https://openrouter.ai/models?fmt=cards&supported_parameters=... /
// the "free" filter before relying on this list long-term.
const VISION_MODELS_FREE = [
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "openrouter/free", // auto-router fallback — picks whatever free model fits the request
];

/**
 * Call the best available AI provider, falling back through the priority list.
 *
 * Provider priority:
 *   1. Mistral (direct) — most stable
 *   2. OpenRouter (free-tier models) — broad fallback pool
 *   3. Groq — fast last-resort
 *
 * All keys are read from environment variables. Configure at least one.
 *
 * @param {Object} opts
 * @param {Array<{role: string, content: string}>} opts.messages
 * @param {number} [opts.max_tokens=1000]
 * @param {number} [opts.temperature=0.8]
 * @param {string[]} [opts.images] - Optional image URLs to attach to the last
 *   user message. When present, only vision-capable models are tried
 *   (Mistral's default model here has no vision support, so it's skipped).
 * @returns {Promise<string>}
 */
async function callAI(opts = {}) {
  const { messages, max_tokens = 1000, temperature = 0.8, images = [] } = opts;
  const hasImages = images.length > 0;
  const finalMessages = hasImages ? attachImages(messages, images) : messages;

  // 1. Mistral (primary) — skipped for image requests; mistral-large-latest
  //    has no vision support (would need pixtral-large-latest instead).
  if (process.env.MISTRAL_API_KEY && !hasImages) {
    try {
      const result = await _request(
        MISTRAL_URL,
        process.env.MISTRAL_API_KEY,
        "mistral-large-latest",
        finalMessages,
        max_tokens,
        temperature,
        30_000  // Increased timeout to 30 seconds
      );
      if (result) {
        monitoring.debug("[AI] Provider: Mistral (primary)");
        return result.trim();
      }
    } catch (err) {
      monitoring.warn("[AI] Mistral failed, trying OpenRouter", { error: err.message });
    }
  }

  // 2. OpenRouter (fallback pool)
  // NOTE: OpenRouter's free-tier catalog rotates often, sometimes with no
  // notice — models hardcoded here can silently stop working. Re-check
  // https://openrouter.ai/models (free filter) periodically. "openrouter/free"
  // is kept last as an auto-router safety net.
  if (process.env.OPENROUTER_API_KEY) {
    const models = hasImages
      ? VISION_MODELS_FREE
      : [
          "google/gemma-4-31b-it:free",
          "nvidia/nemotron-3-super-120b-a12b:free",
          "openai/gpt-oss-20b:free",
          "openrouter/free",
        ];

    for (const model of models) {
      try {
        const result = await _request(
          OPENROUTER_URL,
          process.env.OPENROUTER_API_KEY,
          model,
          finalMessages,
          max_tokens,
          temperature,
          20_000  // Increased timeout to 20 seconds
        );
        if (result) {
          monitoring.debug(`[AI] Provider: OpenRouter/${model}`);
          return result.trim();
        }
      } catch (err) {
        monitoring.warn(`[AI] OpenRouter/${model} failed`, { error: err.message });
        // Add small delay between retries to avoid rapid rate limiting
        if (err.response?.status === 429) {
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }
    }
  }

  // 3. Groq (last resort) — skipped for image requests; llama-3.3-70b-versatile
  //    is text-only. Groq does host vision models (e.g. Llama 4 Scout) if you
  //    want to add a vision branch here later.
  if (process.env.GROQ_API_KEY && !hasImages) {
    try {
      const result = await _request(
        GROQ_URL,
        process.env.GROQ_API_KEY,
        "llama-3.3-70b-versatile",
        finalMessages,
        max_tokens,
        temperature,
        30_000  // Increased timeout to 30 seconds
      );
      if (result) {
        monitoring.debug("[AI] Provider: Groq (last resort)");
        return result.trim();
      }
    } catch (err) {
      monitoring.error("[AI] All providers failed", { error: err.message });
    }
  }

  monitoring.warn("[AI] No providers available or all failed");
  return "I'm currently overloaded — please try again in a moment!";
}

module.exports = { callAI };

// ---------------------------------------------------------------------------
// Context-aware AI call
// ---------------------------------------------------------------------------

/**
 * Call the AI with an automatically enriched system prompt.
 *
 * This is the preferred entry point for all in-guild AI calls. It ensures that
 * Assistant and plugins always speak in a consistent voice.
 *
 * @param {string} guildId
 * @param {string} userId
 * @param {string} userPrompt      - The feature-specific prompt
 * @param {Object} [opts]
 * @param {string} [opts.role]     - Extra role instruction appended to the system prompt
 * @param {number} [opts.max_tokens=1000]
 * @param {number} [opts.temperature=0.8]
 * @returns {Promise<string>}
 */
async function callWithContext(guildId, userId, userPrompt, opts = {}) {
  const systemParts = [];

  // Caller-supplied role instruction
  if (opts.role) systemParts.push(opts.role);

  const systemPrompt = systemParts.join("\n\n");

  return callAI({
    messages: [
      { role: "system",  content: systemPrompt },
      { role: "user",    content: userPrompt },
    ],
    max_tokens:  opts.max_tokens  ?? 1000,
    temperature: opts.temperature ?? 0.8,
  });
}

module.exports = { callAI, callWithContext };