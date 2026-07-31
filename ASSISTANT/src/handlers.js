const { MessageFlags } = require("discord.js");
const {
  getLanguage, setLanguage,
  getTimezone, setTimezone,
} = require("../../core/guildSettings");
const { t } = require("../../core/i18n");

async function handleConfig(interaction) {
  const guildId = interaction.guildId;

  const language  = interaction.options.getString("language");
  const timezone  = interaction.options.getString("timezone");

  // Persist language
  if (language) setLanguage(guildId, language);

  // Persist timezone (dropdown values are all valid IANA strings)
  if (timezone) setTimezone(guildId, timezone);

  // Build status reply
  const currentLang = getLanguage(guildId);
  const currentTz   = getTimezone(guildId);

  const langLabels = { en: "🇬🇧 English", vi: "🇻🇳 Vietnamese", de: "🇩🇪 German" };

  const lines = [
    t(guildId, "assistant.configUpdated"),
    ``,
    `💬 **Trigger:** Mention @Mep or reply to messages`,
    `${langLabels[currentLang] ?? currentLang}  ·  ${currentTz}`,
  ];

  await interaction.reply({
    content: lines.join("\n"),
    flags: MessageFlags.Ephemeral,
  });
}

module.exports = { handleConfig };
