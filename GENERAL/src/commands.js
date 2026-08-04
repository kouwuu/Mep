"use strict";

const {
  SlashCommandBuilder,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

module.exports = [
  new SlashCommandBuilder()
    .setName("mep")
    .setDescription("Mep — settings & help")
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild
    .addSubcommand((sub) =>
      sub
        .setName("config")
        .setDescription("Configure Mep for this server (admin only)")
        .addStringOption((opt) =>
          opt
            .setName("language")
            .setDescription("Bot response language — applies to all features")
            .addChoices(
              { name: "🇬🇧 English",    value: "en" },
              { name: "🇻🇳 Vietnamese", value: "vi" },
              { name: "🇩🇪 German",     value: "de" },
              { name: "🇪🇸 Spanish",    value: "es" }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName("timezone")
            .setDescription("Guild timezone")
            .addChoices(
              { name: "UTC+7 — Vietnam (Asia/Ho_Chi_Minh)",   value: "Asia/Ho_Chi_Minh"    },
              { name: "UTC+8 — Singapore (Asia/Singapore)",   value: "Asia/Singapore"      },
              { name: "UTC+9 — Japan / Korea (Asia/Tokyo)",   value: "Asia/Tokyo"          },
              { name: "UTC+0 — London (Europe/London)",       value: "Europe/London"       },
              { name: "UTC+1 — Berlin (Europe/Berlin)",       value: "Europe/Berlin"       },
              { name: "UTC-5 — New York (America/New_York)",  value: "America/New_York"    },
              { name: "UTC-8 — LA (America/Los_Angeles)",     value: "America/Los_Angeles" }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("help")
        .setDescription("Get help for a specific Mep plugin")
    )
    .toJSON(),
];
