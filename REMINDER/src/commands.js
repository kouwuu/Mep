const {
  SlashCommandBuilder,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

module.exports = [
  new SlashCommandBuilder()
    .setName("reminder")
    .setDescription("⏰ Set a message for the future")
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild

    // /reminder set
    .addSubcommand((sub) =>
      sub
        .setName("set")
        .setDescription("Set a new reminder")
        .addStringOption((opt) =>
          opt
            .setName("title")
            .setDescription("Title — used to edit/delete later (unique to you)")
            .setRequired(true)
            .setMaxLength(80)
        )
        .addStringOption((opt) =>
          opt
            .setName("content")
            .setDescription("Reminder content")
            .setRequired(true)
            .setMaxLength(1000)
        )
        .addStringOption((opt) =>
          opt
            .setName("date")
            .setDescription("Date: DD/MM/YY or DD/MM/YYYY — example: 25/12/25")
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName("time")
            .setDescription("Time: HH:MM — example: 08:30")
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName("timezone")
            .setDescription("Timezone (default UTC+7)")
            .addChoices(
              { name: "UTC+7  — Việt Nam (Asia/Ho_Chi_Minh)", value: "Asia/Ho_Chi_Minh"    },
              { name: "UTC+8  — Singapore (Asia/Singapore)",  value: "Asia/Singapore"       },
              { name: "UTC+9  — Japan / Korea (Asia/Tokyo)",  value: "Asia/Tokyo"            },
              { name: "UTC+0  — London (Europe/London)",      value: "Europe/London"         },
              { name: "UTC-5  — New York (America/New_York)", value: "America/New_York"      },
              { name: "UTC-8  — LA (America/Los_Angeles)",    value: "America/Los_Angeles"   },
            )
        )
        .addUserOption((opt) =>
          opt
            .setName("user")
            .setDescription("Who to remind? (default: yourself)")
        )
        .addBooleanOption((opt) =>
          opt
            .setName("dm")
            .setDescription("Send via DM instead of channel? (default: false)")
        )
        .addChannelOption((opt) =>
          opt
            .setName("channel")
            .setDescription("Channel for bot to send reminder (default: current channel)")
        )
        .addBooleanOption((opt) =>
          opt
            .setName("yearly")
            .setDescription("Repeat every year? (e.g. birthdays) — default: false")
        )
    )

    // /reminder remove
    .addSubcommand((sub) =>
      sub
        .setName("remove")
        .setDescription("Delete a reminder")
        .addStringOption((opt) =>
          opt
            .setName("title")
            .setDescription("Title of reminder to delete")
            .setRequired(true)
        )
    )

    // /reminder list
    .addSubcommand((sub) =>
      sub
        .setName("list")
        .setDescription("View your pending reminders")
    )

    .toJSON(),
];
