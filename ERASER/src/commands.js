const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  InteractionContextType,
  ApplicationIntegrationType,
} = require('discord.js');
const { saveConfig, deleteConfig, clearGuildConfigs, getGuildConfigs, getPendingCount, getTotalPendingCount } = require('./handler');
const { formatTime } = require('./utils');
const { t } = require('../../core/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('eraser')
        .setDescription('Eraser: Imma clean old messages')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .setContexts(InteractionContextType.Guild) // only usable inside a real guild
        .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild
        .addSubcommand(sub => 
            sub.setName('setup')
               .setDescription('lets setup message-auto-cleaning :>')
               .addChannelOption(opt => 
                   opt.setName('channel')
                      .setRequired(true)
                      .addChannelTypes(ChannelType.GuildText)
                      .setDescription('Channel to auto-clean'))
               .addIntegerOption(opt => 
                   opt.setName('seconds')
                      .setDescription('delete after (sec, default: 86400 = 1 day)')
                      .setMinValue(60))
               .addBooleanOption(opt => 
                   opt.setName('ignore_pinned')
                      .setDescription('skip pinned messages? (default: yes)')))
        .addSubcommand(sub => 
            sub.setName('remove')
               .setDescription('stop auto-cleaning a specific channel')
               .addChannelOption(opt => 
                   opt.setName('channel')
                      .setRequired(true)
                      .addChannelTypes(ChannelType.GuildText)
                      .setDescription('Channel to stop cleaning')))
        .addSubcommand(sub => 
            sub.setName('list')
               .setDescription('show all configured auto-clean channels'))
        .addSubcommand(sub => 
            sub.setName('clear')
               .setDescription('remove ALL auto-clean configs (requires confirmation)')),


    async execute(interaction) {
        const sub = interaction.options.getSubcommand();
        
        if (sub === 'setup') {
            const channel = interaction.options.getChannel('channel');
            const seconds = interaction.options.getInteger('seconds') ?? 86400;
            const ignorePinned = interaction.options.getBoolean('ignore_pinned') ?? true;

            saveConfig(interaction.guildId, channel.id, seconds, ignorePinned);

            const timeFormatted = formatTime(seconds);
            const ignorePinnedText = ignorePinned ? 'on' : 'off';

            return interaction.reply({ 
                content: t(interaction.guildId, 'traceEraser.commands.setup.reply', {
                    channelId: channel.id,
                    timeFormatted,
                    ignorePinned: ignorePinnedText,
                }),
                ephemeral: true 
            });
        }
        
        if (sub === 'remove') {
            const channel = interaction.options.getChannel('channel');
            const count = getPendingCount(interaction.guildId, channel.id);
            
            deleteConfig(interaction.guildId, channel.id);
            
            return interaction.reply({ 
                content: t(interaction.guildId, 'traceEraser.commands.remove.reply', {
                    channelId: channel.id,
                    count,
                }),
                ephemeral: true 
            });
        }

        if (sub === 'list') {
            const configs = getGuildConfigs(interaction.guildId);
            
            if (configs.length === 0) {
                return interaction.reply({
                    content: t(interaction.guildId, 'traceEraser.commands.list.empty'),
                    ephemeral: true
                });
            }

            const embed = new EmbedBuilder()
                .setTitle(t(interaction.guildId, 'traceEraser.commands.list.title'))
                .setColor(0x5865F2);

            let description = '';
            for (const config of configs) {
                const timeFormatted = formatTime(config.seconds);
                const ignorePinned = config.ignore_pinned === 1 ? 'on' : 'off';
                const count = getPendingCount(interaction.guildId, config.channel_id);
                
                description += t(interaction.guildId, 'traceEraser.commands.list.item', {
                    channelId: config.channel_id,
                    timeFormatted,
                    ignorePinned,
                    count,
                }) + '\n';
            }

            embed.setDescription(description.trim());

            return interaction.reply({
                embeds: [embed],
                ephemeral: true
            });
        }

        if (sub === 'clear') {
            const configs = getGuildConfigs(interaction.guildId);
            
            if (configs.length === 0) {
                return interaction.reply({
                    content: t(interaction.guildId, 'traceEraser.commands.clear.empty'),
                    ephemeral: true
                });
            }

            const channelCount = configs.length;
            const messageCount = getTotalPendingCount(interaction.guildId);

            const confirmButton = new ButtonBuilder()
                .setCustomId('eraser_clear_confirm')
                .setLabel('✅ Confirm')
                .setStyle(ButtonStyle.Danger);

            const cancelButton = new ButtonBuilder()
                .setCustomId('eraser_clear_cancel')
                .setLabel('❌ Cancel')
                .setStyle(ButtonStyle.Secondary);

            const row = new ActionRowBuilder()
                .addComponents(confirmButton, cancelButton);

            const response = await interaction.reply({
                content: t(interaction.guildId, 'traceEraser.commands.clear.confirm', {
                    channelCount,
                    messageCount,
                }),
                components: [row],
                ephemeral: true
            });

            // Wait for button interaction (60 seconds timeout)
            try {
                const confirmation = await response.awaitMessageComponent({
                    filter: i => i.user.id === interaction.user.id,
                    time: 60_000
                });

                if (confirmation.customId === 'eraser_clear_confirm') {
                    clearGuildConfigs(interaction.guildId);
                    
                    await confirmation.update({
                        content: t(interaction.guildId, 'traceEraser.commands.clear.success', {
                            channelCount,
                            messageCount,
                        }),
                        components: []
                    });
                } else {
                    await confirmation.update({
                        content: t(interaction.guildId, 'traceEraser.commands.clear.cancelled'),
                        components: []
                    });
                }
            } catch (e) {
                // Timeout - remove buttons
                await interaction.editReply({
                    content: t(interaction.guildId, 'traceEraser.commands.clear.cancelled'),
                    components: []
                });
            }
        }
    }
};

