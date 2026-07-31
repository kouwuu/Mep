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
 * @returns {Promise<string>}
 */
async function callAI(opts = {}) {
  const { messages, max_tokens = 1000, temperature = 0.8 } = opts;

  // 1. Mistral (primary)
  if (process.env.MISTRAL_API_KEY) {
    try {
      const result = await _request(
        MISTRAL_URL,
        process.env.MISTRAL_API_KEY,
        "mistral-large-latest",
        messages,
        max_tokens,
        temperature,
        10_000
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
  if (process.env.OPENROUTER_API_KEY) {
    const models = [
      "deepseek/deepseek-chat-v3:free",
      "qwen/qwen2.5-7b-instruct:free",
      "google/gemma-2-9b-it:free",
      "meta-llama/llama-3.2-3b-instruct:free",
      "microsoft/phi-3-mini-128k-instruct:free",
    ];

    for (const model of models) {
      try {
        const result = await _request(
          OPENROUTER_URL,
          process.env.OPENROUTER_API_KEY,
          model,
          messages,
          max_tokens,
          temperature,
          8_000
        );
        if (result) {
          monitoring.debug(`[AI] Provider: OpenRouter/${model}`);
          return result.trim();
        }
      } catch (err) {
        monitoring.warn(`[AI] OpenRouter/${model} failed`, { error: err.message });
      }
    }
  }

  // 3. Groq (last resort)
  if (process.env.GROQ_API_KEY) {
    try {
      const result = await _request(
        GROQ_URL,
        process.env.GROQ_API_KEY,
        "llama-3.3-70b-versatile",
        messages,
        max_tokens,
        temperature,
        10_000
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