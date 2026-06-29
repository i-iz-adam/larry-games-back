const {
  SlashCommandBuilder,
  ContainerBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  MessageFlags,
  PermissionFlagsBits,
  ModalBuilder,
  LabelBuilder,
  TextInputStyle,
  StringSelectMenuOptionBuilder,
  StringSelectMenuBuilder,
} = require(`discord.js`);

const { LastStandActions, LastStandThemes } = require(`inc/database`);
const logger = require(`inc/logger`);
const { LarryColours, LarryEmoji } = require("data/LarryImports");

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`ls_customiser`)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(0)
    .setDescription(`Customise Last Stand actions`)
    .addSubcommand((subcommand) =>
      subcommand.setName(`add`).setDescription(`Add a new action`),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`edit`)
        .setDescription(`Edit an existing action`)
        .addIntegerOption((option) =>
          option
            .setName(`action`)
            .setDescription(`The action to edit or delete`)
            .setAutocomplete(true)
            .setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`list`)
        .setDescription(`List all existing actions for a theme`)
        .addStringOption((option) =>
          option
            .setName(`theme`)
            .setDescription(`The theme for which to list actions`)
            .setAutocomplete(true)
            .setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`delete`)
        .setDescription(`Delete an existing action`)
        .addIntegerOption((option) =>
          option
            .setName(`action`)
            .setDescription(`The action to edit or delete`)
            .setAutocomplete(true)
            .setRequired(true),
        ),
    )
    .addSubcommandGroup((subcommandGroup) =>
      subcommandGroup
        .setName(`themes`)
        .setDescription(`Theme management`)
        .addSubcommand((subcommand) =>
          subcommand
            .setName(`toggle`)
            .setDescription(`Toggle a theme on or off`)
            .addStringOption((option) =>
              option
                .setName(`theme`)
                .setDescription(`The theme to toggle`)
                .setAutocomplete(true)
                .setRequired(true),
            ),
        )
        .addSubcommand((subcommand) =>
          subcommand
            .setName(`whitelist`)
            .setDescription(`Whitelist a theme`)
            .addStringOption((option) =>
              option
                .setName(`theme`)
                .setDescription(`The theme to whitelist`)
                .setAutocomplete(true)
                .setRequired(true),
            )
            .addStringOption((option) =>
              option
                .setName(`server`)
                .setDescription(
                  `The server to whitelist the theme for (will remove from whitelist if already whitelisted)`,
                )
                .setAutocomplete(true)
                .setRequired(true),
            ),
        )
        .addSubcommand((subcommand) =>
          subcommand
            .setName(`blacklist`)
            .setDescription(`Blacklist a theme`)
            .addStringOption((option) =>
              option
                .setName(`theme`)
                .setDescription(`The theme to blacklist`)
                .setAutocomplete(true)
                .setRequired(true),
            )
            .addStringOption((option) =>
              option
                .setName(`server`)
                .setDescription(
                  `The server to blacklist the theme for (will remove from blacklist if already blacklisted)`,
                )
                .setAutocomplete(true)
                .setRequired(true),
            ),
        ),
    ),
  async autocomplete(interaction) {
    const focusedOption = interaction.options.getFocused(true);
    const focusedValue = interaction.options.getFocused();

    if (focusedOption.name === `theme`) {
      const choices = await LastStandThemes.findAll({
        order: [["theme", `ASC`]],
      });
      const filtered = choices.filter((choice) =>
        choice.theme.toLowerCase().includes(focusedValue.toLowerCase()),
      );
      const options = filtered.length > 25 ? filtered.slice(0, 25) : filtered;
      await interaction.respond(
        options.map((choice) => ({
          name: choice.theme,
          value: choice.theme,
        })),
      );
    } else if (focusedOption.name === `action`) {
      const choices = await LastStandActions.findAll();
      const filtered = choices.filter(
        (choice) =>
          choice.action.toLowerCase().includes(focusedValue.toLowerCase()) ||
          choice.theme.toLowerCase().includes(focusedValue.toLowerCase()) ||
          choice.id === focusedValue,
      );
      const options = filtered.length > 25 ? filtered.slice(0, 25) : filtered;
      await interaction.respond(
        options.map((choice) => ({
          name: choice.action,
          value: choice.id,
        })),
      );
    } else if (focusedOption.name === `server`) {
      const choices = await interaction.client.guilds.fetch();
      const filtered = choices.filter(
        (choice) =>
          choice.name.toLowerCase().includes(focusedValue.toLowerCase()) ||
          choice.id === focusedValue,
      );
      const options = filtered.length > 25 ? filtered.slice(0, 25) : filtered;
      await interaction.respond(
        options.map((choice) => ({
          name: choice.name,
          value: choice.id,
        })),
      );
    }
  },
  async execute(interaction) {
    if (interaction.options.getSubcommandGroup() === `themes`) {
      const selectedTheme = await LastStandThemes.findOne({
        where: {
          theme: interaction.options.getString(`theme`),
        },
      });
      if (!selectedTheme) {
        await interaction.reply({
          content: `Theme not found.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      } else if (interaction.options.getSubcommand() === `toggle`) {
        await selectedTheme.update({
          enabled: !selectedTheme.enabled,
        });
        await interaction.reply({
          content: `Theme **${selectedTheme.theme}** has been **${selectedTheme.enabled ? `enabled` : `disabled`}**.`,
          flags: MessageFlags.Ephemeral,
        });
      } else if (interaction.options.getSubcommand() === `whitelist`) {
        const themeWhitelist = !testMode
          ? JSON.parse(selectedTheme.whitelist)
          : selectedTheme.whitelist;

        if (themeWhitelist.includes(interaction.options.getString(`server`))) {
          // remove from whitelist
          const newWhitelist = themeWhitelist.filter(
            (server) => server !== interaction.options.getString(`server`),
          );
          await selectedTheme.update({
            whitelist: !testMode ? JSON.stringify(newWhitelist) : newWhitelist,
          });
          await interaction.reply({
            content: `Server **${interaction.options.getString(
              `server`,
            )}** has been removed from the whitelist for theme **${selectedTheme.theme}**.`,
            flags: MessageFlags.Ephemeral,
          });
        } else {
          // add to whitelist
          const newWhitelist = [
            ...themeWhitelist,
            interaction.options.getString(`server`),
          ];
          await selectedTheme.update({
            whitelist: !testMode ? JSON.stringify(newWhitelist) : newWhitelist,
          });
          await interaction.reply({
            content: `Server **${interaction.options.getString(
              `server`,
            )}** has been added to the whitelist for theme **${selectedTheme.theme}**.`,
            flags: MessageFlags.Ephemeral,
          });
        }
      } else if (interaction.options.getSubcommand() === `blacklist`) {
        const themeBlacklist = !testMode
          ? JSON.parse(selectedTheme.blacklist)
          : selectedTheme.blacklist;

        if (themeBlacklist.includes(interaction.options.getString(`server`))) {
          // remove from blacklist
          const newBlacklist = themeBlacklist.filter(
            (server) => server !== interaction.options.getString(`server`),
          );
          await selectedTheme.update({
            blacklist: !testMode ? JSON.stringify(newBlacklist) : newBlacklist,
          });
          await interaction.reply({
            content: `Server **${interaction.options.getString(
              `server`,
            )}** has been removed from the blacklist for theme **${selectedTheme.theme}**.`,
            flags: MessageFlags.Ephemeral,
          });
        } else {
          // add to blacklist
          const newBlacklist = [
            ...themeBlacklist,
            interaction.options.getString(`server`),
          ];
          await selectedTheme.update({
            blacklist: !testMode ? JSON.stringify(newBlacklist) : newBlacklist,
          });
          await interaction.reply({
            content: `Server **${interaction.options.getString(
              `server`,
            )}** has been added to the blacklist for theme **${selectedTheme.theme}**.`,
            flags: MessageFlags.Ephemeral,
          });
        }
      }
    } else if (interaction.options.getSubcommand() === `list`) {
      let currentPage = `none`;
      const perPage = 20;
      let currentPageNum = 0;
      const pageContent = {
        none: [],
        kill_0: [],
        kill_1: [],
        kill_multiple: [],
        revive_0: [],
        revive_multiple: [],
      };
      const allActions = await LastStandActions.findAll({
        where: {
          theme: interaction.options.getString(`theme`),
        },
      });
      for (const action of allActions) {
        if (
          !action.killed &&
          !action.resurrection &&
          action.num_victims === 0
        ) {
          pageContent.none.push(`${action.emoji} ${action.action}`);
        } else if (
          action.killed &&
          !action.resurrection &&
          action.num_victims === 0
        ) {
          pageContent.kill_0.push(`${action.emoji} ${action.action}`);
        } else if (
          action.killed &&
          !action.resurrection &&
          action.num_victims === 1
        ) {
          pageContent.kill_1.push(`${action.emoji} ${action.action}`);
        } else if (
          action.killed &&
          !action.resurrection &&
          action.num_victims > 1
        ) {
          pageContent.kill_multiple.push(`${action.emoji} ${action.action}`);
        } else if (
          !action.killed &&
          action.resurrection &&
          action.num_victims === 0
        ) {
          pageContent.revive_0.push(`${action.emoji} ${action.action}`);
        } else if (
          !action.killed &&
          action.resurrection &&
          action.num_victims > 1
        ) {
          pageContent.revive_multiple.push(`${action.emoji} ${action.action}`);
        }
      }

      const getListContainer = (showOptions = true) => {
        const listContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.admin)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `-# **Larry's Last Stand Actions (Theme: ${interaction.options.getString(`theme`)})**\n> ${
                pageContent[currentPage].length > 0
                  ? pageContent[currentPage]
                      .slice(
                        currentPageNum * perPage,
                        currentPageNum * perPage + perPage,
                      )
                      .join(`\n > `) +
                    `\n\n-# _Showing **${currentPageNum * perPage + 1}**-**${Math.min(
                      (currentPageNum + 1) * perPage,
                      pageContent[currentPage].length,
                    )}** of **${pageContent[currentPage].length}**_`
                  : `No actions for this theme.`
              }`,
            ),
          );
        if (showOptions) {
          listContainer
            .addActionRowComponents((actionRow) =>
              actionRow.setComponents(
                new ButtonBuilder()
                  .setCustomId(`first_page`)
                  .setLabel(`⏮️`)
                  .setStyle(ButtonStyle.Secondary)
                  .setDisabled(currentPageNum === 0 ? true : false),
                new ButtonBuilder()
                  .setCustomId(`prev_page`)
                  .setLabel(`⏪`)
                  .setStyle(ButtonStyle.Secondary)
                  .setDisabled(currentPageNum === 0 ? true : false),
                new ButtonBuilder()
                  .setCustomId(`next_page`)
                  .setLabel(`⏩`)
                  .setStyle(ButtonStyle.Secondary)
                  .setDisabled(
                    pageContent[currentPage].length <= perPage ||
                      currentPageNum >=
                        Math.floor(pageContent[currentPage].length / perPage)
                      ? true
                      : false,
                  ),
                new ButtonBuilder()
                  .setCustomId(`last_page`)
                  .setLabel(`⏭️`)
                  .setStyle(ButtonStyle.Secondary)
                  .setDisabled(
                    pageContent[currentPage].length <= perPage ||
                      currentPageNum >=
                        Math.floor(pageContent[currentPage].length / perPage)
                      ? true
                      : false,
                  ),
              ),
            )
            .addActionRowComponents((actionRow) =>
              actionRow.setComponents(
                new StringSelectMenuBuilder()
                  .setCustomId(`victim_action_select`)
                  .setRequired(true)
                  .setMaxValues(1)
                  .addOptions(
                    new StringSelectMenuOptionBuilder()
                      .setLabel(`Do nothing`) // Do something by themselves
                      .setValue(`none`)
                      .setDefault(currentPage === `none` ? true : false)
                      .setDescription(
                        `The victim(s) will not be killed, just a basic action.`,
                      ),
                    new StringSelectMenuOptionBuilder()
                      .setLabel(`Player dies`) // Do something by themselves
                      .setValue(`kill_0`)
                      .setDefault(currentPage === `kill_0` ? true : false)
                      .setDescription(
                        `The victim(s) will not be killed, just a basic action.`,
                      ),
                    new StringSelectMenuOptionBuilder()
                      .setLabel(`Kill 1 victim`)
                      .setValue(`kill_1`)
                      .setDefault(currentPage === `kill_1` ? true : false)
                      .setDescription(
                        `Only one victim will be killed, even if {v} is used multiple times in the action.`,
                      ),
                    new StringSelectMenuOptionBuilder()
                      .setLabel(`Kill multiple victims`)
                      .setValue(`kill_multiple`)
                      .setDefault(
                        currentPage === `kill_multiple` ? true : false,
                      )
                      .setDescription(
                        `Multiple victims will be killed if {v} is used multiple times in the action.`,
                      ),
                    new StringSelectMenuOptionBuilder()
                      .setLabel(`Revive 1 player`)
                      .setValue(`revive_0`)
                      .setDefault(currentPage === `revive_0` ? true : false)
                      .setDescription(
                        `Only one player will be revived, even if {v} is used multiple times in the action.`,
                      ),
                    new StringSelectMenuOptionBuilder()
                      .setLabel(`Revive multiple players`)
                      .setValue(`revive_multiple`)
                      .setDefault(
                        currentPage === `revive_multiple` ? true : false,
                      )
                      .setDescription(
                        `Multiple players will be revived if {v} is used multiple times in the action.`,
                      ),
                  ),
              ),
            );
        }
        return listContainer;
      };

      await interaction.reply({
        components: [getListContainer()],
        flags: MessageFlags.IsComponentsV2,
      });

      const response = await interaction.fetchReply();
      const collector = response.createMessageComponentCollector({
        time: 60000,
      });
      collector.on("collect", async (i) => {
        if (i.user.id === interaction.user.id) {
          await i.deferUpdate();
          if (i.customId === `first_page`) {
            currentPageNum = 0;
          } else if (i.customId === `prev_page`) {
            currentPageNum = Math.max(0, currentPageNum - 1);
          } else if (i.customId === `next_page`) {
            currentPageNum = Math.min(
              Math.floor(pageContent[currentPage].length / perPage),
              currentPageNum + 1,
            );
          } else if (i.customId === `last_page`) {
            currentPageNum = Math.floor(
              pageContent[currentPage].length / perPage,
            );
          } else {
            currentPage = i.values[0];
          }
          response.edit({
            components: [getListContainer()],
          });
        } else {
          i.reply({
            content: `${LarryEmoji.skull} Only the command user can interact with this.`,
            flags: MessageFlags.Ephemeral,
          });
        }
      });
      collector.on("end", (collected) => {
        response.edit({
          components: [getListContainer(false)],
        });
      });
    } else if (interaction.options.getSubcommand() === `delete`) {
      // Send confirmation message with buttons to confirm or cancel deletion

      const actionToDelete = await LastStandActions.findByPk(
        interaction.options.getInteger(`action`),
      );
      if (!actionToDelete) {
        await interaction.reply({
          content: `Action not found.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      } else {
        const confirmContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.admin)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `-# **Are you sure you want to delete the following action?**\n> ${actionToDelete.action}`,
            ),
          )
          .addActionRowComponents((actionRow) =>
            actionRow.setComponents(
              new ButtonBuilder()
                .setCustomId(`confirm`)
                .setLabel(`Confirm`)
                .setStyle(ButtonStyle.Danger),
              new ButtonBuilder()
                .setCustomId(`cancel`)
                .setLabel(`Cancel`)
                .setStyle(ButtonStyle.Secondary),
            ),
          );

        await interaction.reply({
          components: [confirmContainer],
          flags: [MessageFlags.Ephemeral, MessageFlags.IsComponentsV2],
        });

        const response = await interaction.fetchReply();
        const filter = (i) =>
          i.user.id === interaction.user.id &&
          (i.customId === `confirm` || i.customId === `cancel`);
        try {
          const i = await response.awaitMessageComponent({
            filter: filter,
            componentType: ComponentType.Button,
            time: 30000,
          });

          if (i.customId === `confirm`) {
            await actionToDelete.destroy();
            confirmContainer.components.pop();
            confirmContainer.setAccentColor(LarryColours.success);
            confirmContainer.components[0].setContent(`Action deleted.`);
            await i.update({
              components: [confirmContainer],
            });
          } else if (i.customId === `cancel`) {
            await response.delete();
          }
        } catch {
          await response.delete();
        }
      }
    } else {
      const existingAction = !interaction.options.getInteger(`action`)
        ? null
        : await LastStandActions.findByPk(
            interaction.options.getInteger(`action`),
          );
      const themeLabel = new LabelBuilder()
        .setLabel(`Theme`)
        .setDescription(
          `The theme of the action, e.g. "christmas", "valentines". Leave blank for none.`,
        )
        .setTextInputComponent((textInput) =>
          textInput
            .setCustomId(`theme_input`)
            .setStyle(TextInputStyle.Short)
            .setValue(!existingAction ? `` : existingAction.theme)
            .setRequired(false)
            .setPlaceholder(`e.g. christmas, valentines`),
        );

      const actionLabel = new LabelBuilder()
        .setLabel(`Action`)
        .setDescription(
          `Use {v} to insert the of victim name, and {k} to insert the killer name (the active player)`,
        )
        .setTextInputComponent((textInput) =>
          textInput
            .setCustomId(`action_input`)
            .setStyle(TextInputStyle.Short)
            .setValue(!existingAction ? `` : existingAction.action)
            .setRequired(true)
            .setPlaceholder(`{k} kills {v}`),
        );

      const victimActionLabel = new LabelBuilder()
        .setLabel(`Victim Action`)
        .setDescription(
          `The action(s) to perform on the victim(s) when using {v} in the action.`,
        )

        .setStringSelectMenuComponent((selectMenu) =>
          selectMenu
            .setCustomId(`victim_action_select`)
            .setRequired(true)
            .setMaxValues(1)
            .addOptions(
              new StringSelectMenuOptionBuilder()
                .setLabel(`Do nothing`) // Do something by themselves
                .setValue(`none`)
                .setDefault(
                  existingAction &&
                    !existingAction.killed &&
                    !existingAction.resurrection &&
                    existingAction.num_victims === 0
                    ? true
                    : false,
                )
                .setDescription(
                  `The victim(s) will not be killed, just a basic action.`,
                ),
              new StringSelectMenuOptionBuilder()
                .setLabel(`Player dies`) // Do something by themselves
                .setValue(`kill_0`)
                .setDefault(
                  existingAction &&
                    existingAction.killed &&
                    !existingAction.resurrection &&
                    existingAction.num_victims === 0
                    ? true
                    : false,
                )
                .setDescription(
                  `The victim(s) will not be killed, just a basic action.`,
                ),
              new StringSelectMenuOptionBuilder()
                .setLabel(`Kill 1 victim`)
                .setValue(`kill_1`)
                .setDefault(
                  existingAction &&
                    existingAction.killed &&
                    !existingAction.resurrection &&
                    existingAction.num_victims === 1
                    ? true
                    : false,
                )
                .setDescription(
                  `Only one victim will be killed, even if {v} is used multiple times in the action.`,
                ),
              new StringSelectMenuOptionBuilder()
                .setLabel(`Kill multiple victims`)
                .setValue(`kill_multiple`)
                .setDefault(
                  existingAction &&
                    existingAction.killed &&
                    !existingAction.resurrection &&
                    existingAction.num_victims > 1
                    ? true
                    : false,
                )
                .setDescription(
                  `Multiple victims will be killed if {v} is used multiple times in the action.`,
                ),
              new StringSelectMenuOptionBuilder()
                .setLabel(`Revive 1 player`)
                .setValue(`revive_0`)
                .setDefault(
                  existingAction &&
                    !existingAction.killed &&
                    existingAction.resurrection &&
                    existingAction.num_victims === 0
                    ? true
                    : false,
                )
                .setDescription(
                  `Only one victim will be revived, even if {v} is used multiple times in the action.`,
                ),
              new StringSelectMenuOptionBuilder()
                .setLabel(`Revive multiple players`)
                .setValue(`revive_multiple`)
                .setDefault(
                  existingAction &&
                    !existingAction.killed &&
                    existingAction.resurrection &&
                    existingAction.num_victims > 1
                    ? true
                    : false,
                )
                .setDescription(
                  `Multiple victims will be revived if {v} is used multiple times in the action.`,
                ),
            ),
        );

      const userActionLabel = new LabelBuilder()
        .setLabel(`User Action`)
        .setDescription(
          `The dropdown text the user sees when they select the action. Leave blank if not a user action.`,
        )
        .setTextInputComponent((textInput) =>
          textInput
            .setCustomId(`user_action_input`)
            .setStyle(TextInputStyle.Short)
            .setValue(
              existingAction && existingAction.user_action
                ? existingAction.user_action
                : ``,
            )
            .setRequired(false)
            .setPlaceholder(`Kill {v}`),
        );

      const emojiLabel = new LabelBuilder()
        .setLabel(`Emoji`)
        .setDescription(
          `The emoji to display for the action. Must be a default emoji or a custom emoji from this server. `,
        )
        .setTextInputComponent((textInput) =>
          textInput
            .setCustomId(`emoji_input`)
            .setStyle(TextInputStyle.Short)
            .setValue(existingAction ? existingAction.emoji : ``)
            .setRequired(false)
            .setPlaceholder(`🔪`),
        );

      const modal = new ModalBuilder()
        .setTitle(
          interaction.options.getSubcommand() === `add`
            ? `Add Last Stand Action`
            : `Edit Last Stand Action`,
        )
        .setCustomId(
          `ls_action_${interaction.options.getSubcommand() === `add` ? `add` : new Date().getTime()}`,
        ) // Unique ID for the modal
        .addLabelComponents(
          actionLabel,
          themeLabel,
          emojiLabel,
          victimActionLabel,
          userActionLabel,
        );

      await interaction.showModal(modal);

      interaction
        .awaitModalSubmit({ time: 120000 })
        .then(async (i) => {
          const victim_action =
            i.fields.getStringSelectValues(`victim_action_select`)[0];
          const responses = {
            action: i.fields.getTextInputValue(`action_input`),
            theme: i.fields.getTextInputValue(`theme_input`) || `default`,
            emoji: i.fields.getTextInputValue(`emoji_input`) || "🔵",
            resurrection: victim_action.includes(`revive`) ? true : false,
            killed: victim_action.includes(`kill`) ? true : false,
            num_victims: victim_action.includes(`multiple`)
              ? 2
              : victim_action.includes(`1`)
                ? 1
                : 0,
            user_action:
              i.fields.getTextInputValue(`user_action_input`) || null,
          };

          if (!existingAction) {
            await LastStandActions.create(responses);
          } else {
            await existingAction.update(responses);
          }
          const [theme, created] = await LastStandThemes.findOrCreate({
            where: {
              theme: responses.theme,
            },
            defaults: {
              created_by: interaction.user.id,
              enabled: false,
              whitelist: [],
              blacklist: [],
            },
          });

          const replyContent = [
            `-# **Action ${existingAction ? `updated` : `created`}:**`,
            `> \`Action:       \` ${responses.action}`,
            `> \`Theme:        \` ${theme.theme || `None`}${created ? ` (new)` : ``}`,
            `> \`Emoji:        \` ${responses.emoji || `None`}`,
            `> \`Victim Action:\` ${
              responses.killed
                ? `Kill`
                : responses.resurrection
                  ? `Revive`
                  : `None`
            } ${responses.num_victims === 2 ? `(multiple)` : ``}`,
            `> \`User Action:  \` ${responses.user_action || `None`}`,
          ];
          i.reply({
            content: replyContent.join(`\n`),
            flags: MessageFlags.Ephemeral,
          });
        })
        .catch((err) => {
          // console.log(`No modal submit interaction was collected`),
        });

      // if no theme, set default
      // if victim is killed, replace {v} with ~~{v}~~
    }
  },
};
