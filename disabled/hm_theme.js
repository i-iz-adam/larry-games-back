const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ContainerBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require(`discord.js`);
const { LarryEmoji, LarryColours } = require("data/LarryImports");
const { HangmanThemes, LarryCoin } = require(`inc/database`);
const logger = require("inc/logger");

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`hm_theme`)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(0)
    .setDescription(`Hangman Theme Admin`)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`view`)
        .setDescription(`View a theme`)
        .addIntegerOption((option) =>
          option
            .setName(`theme`)
            .setDescription(`Theme to view`)
            .setRequired(true)
            .setAutocomplete(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`merge`)
        .setDescription(`Merge 2 themes. Duplicate words will be removed`)
        .addIntegerOption((option) =>
          option
            .setName(`theme_primary`)
            .setDescription(`Primary Theme to merge (will keep name)`)
            .setRequired(true)
            .setAutocomplete(true),
        )
        .addIntegerOption((option) =>
          option
            .setName(`theme_secondary`)
            .setDescription(`Secondary Theme to merge (will be deleted)`)
            .setRequired(true)
            .setAutocomplete(true),
        ),
    ),
  async autocomplete(interaction) {
    const focusedValue = interaction.options.getFocused();
    const allThemes = await HangmanThemes.findAll();

    const filtered = allThemes.filter(
      (t) =>
        t.name.toLowerCase().includes(focusedValue.toLowerCase()) ||
        t.id.toString().includes(focusedValue),
    );
    const options = filtered.length > 20 ? filtered.slice(0, 20) : filtered;

    await interaction.respond(
      options.map((choice) => ({
        name: choice.name, // Only return first 20 characters
        value: choice.id, // Value will always be a number so should be small enough
      })),
    );
  },
  async execute(interaction) {
    await interaction.deferReply();

    if (interaction.options.getSubcommand() === `merge`) {
      if (
        interaction.options.getInteger(`theme_primary`) ===
        interaction.options.getInteger(`theme_secondary`)
      ) {
        await interaction.followUp(
          `${LarryEmoji.skull} You cannot merge the same theme with itself!`,
        );
        return;
      } else {
        const primary = await HangmanThemes.findOne({
          where: { id: interaction.options.getInteger(`theme_primary`) },
        });
        const secondary = await HangmanThemes.findOne({
          where: { id: interaction.options.getInteger(`theme_secondary`) },
        });

        const mergeContent = [
          `### Merge Themes`,
          `-# **Primary Theme**`,
          `**${primary.name}**`,
          `> ${JSON.parse(primary.words).join(`,`)}`,
          `-# **Secondary Theme**`,
          `**${secondary.name}**`,
          `> ${JSON.parse(secondary.words).join(`,`)}`,
          `-# Duplicate words will be deleted.`,
          `Are you sure?`,
        ];

        const mergeContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.admin)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(mergeContent.join(`\n`)),
          )
          .addActionRowComponents((actionRow) =>
            actionRow.setComponents(
              new ButtonBuilder()
                .setStyle(ButtonStyle.Success)
                .setLabel(`Merge`)
                .setEmoji(LarryEmoji.check)
                .setCustomId(`confirm`),
              new ButtonBuilder()
                .setStyle(ButtonStyle.Danger)
                .setEmoji(LarryEmoji.cross)
                .setLabel(`Cancel`)
                .setCustomId(`cancel`),
            ),
          );

        await interaction.followUp({
          components: [mergeContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        const response = await interaction.fetchReply();

        const collectorFilter = (i) => {
          i.deferUpdate();
          return i.user.id === interaction.user.id;
        };
        try {
          const confirmation = await response.awaitMessageComponent({
            filter: collectorFilter,
            componentType: ComponentType.Button,
            time: 60_000,
          });

          if (confirmation.customId === `confirm`) {
            mergeContainer.components.pop();
            response.edit({ components: [mergeContainer] });
            const primaryWords = JSON.parse(primary.words);
            const secondaryWords = JSON.parse(secondary.words);
            const allWords = primaryWords.concat(secondaryWords);

            await primary.update({ words: allWords });
            await secondary.destroy();
            mergeContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(`Merged successfully.`),
            );
            response.edit({ components: [mergeContainer] });
          }
        } catch (err) {
          logger.error(err`Hangman merge theme error`);

          mergeContainer.components.pop();
          mergeContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(`Themes not merged.`),
          );
          response.edit({ components: [mergeContainer] });
        }
      }
    } else {
      // view with options to toggle or delete
      const theme = await HangmanThemes.findOne({
        where: { id: interaction.options.getInteger(`theme`) },
      });

      const mergeContent = [
        `### Hangman Theme Admin`,
        `-# **${theme.name}**`,
        `> ${JSON.parse(theme.words).join(`,`)}`,
        `Using buttons below you can toggle or delete.`,
      ];

      const mergeContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.admin)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(mergeContent.join(`\n`)),
        )
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(
            new ButtonBuilder()
              .setStyle(
                !theme.enabled ? ButtonStyle.Success : ButtonStyle.Danger,
              )
              .setLabel(!theme.enabled ? `Enable` : `Disable`)
              .setEmoji(!theme.enabled ? LarryEmoji.check : LarryEmoji.cross)
              .setCustomId(`toggle`),
            new ButtonBuilder()
              .setStyle(ButtonStyle.Danger)
              .setEmoji(`🗑️`)
              .setLabel(`Delete`)
              .setCustomId(`delete`),
          ),
        );

      await interaction.followUp({
        components: [mergeContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      const response = await interaction.fetchReply();

      const collectorFilter = (i) => {
        i.deferUpdate();
        return i.user.id === interaction.user.id;
      };
      try {
        const confirmation = await response.awaitMessageComponent({
          filter: collectorFilter,
          componentType: ComponentType.Button,
          time: 60_000,
        });

        if (confirmation.customId === `toggle`) {
          mergeContainer.components.pop();
          response.edit({ components: [mergeContainer] });
          await theme.update({ enabled: !theme.enabled });
          await theme.reload();
          mergeContainer.components[1].components[0]
            .setStyle(!theme.enabled ? ButtonStyle.Success : ButtonStyle.Danger)
            .setLabel(!theme.enabled ? `Enable` : `Disable`)
            .setEmoji(!theme.enabled ? LarryEmoji.check : LarryEmoji.cross);
          response.edit({ components: [mergeContainer] });
        } else if (confirmation.customId === `delete`) {
          mergeContainer.components.pop();
          response.edit({ components: [mergeContainer] });
          await theme.destroy();
          mergeContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(`Theme deleted.`),
          );
          response.edit({ components: [mergeContainer] });
        }
      } catch {
        mergeContainer.components.pop();
        response.edit({ components: [mergeContainer] });
      }
    }
  },
};
