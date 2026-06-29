const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ContainerBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  LabelBuilder,
  TextInputStyle,
  ModalBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  AttachmentBuilder,
} = require(`discord.js`);
const { LarryEmoji, LarryColours } = require("data/LarryImports");
const {
  HangmanThemes,
  LastStandActions,
  LastStandThemes,
  ImageLibrary,
} = require(`inc/database`);
const logger = require("inc/logger");
const Canvas = require(`@napi-rs/canvas`);
const { testMode } = require("data/config");

const hangmanCustomiser = async (interaction) => {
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

      const response = await interaction.followUp({
        components: [mergeContainer],
        flags: MessageFlags.IsComponentsV2,
        withResponse: true,
      });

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
      `> ${theme.type !== `trivia` ? JSON.parse(theme.words).join(`,`) : JSON.parse(theme.words).join(`\n`)}`,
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
            .setStyle(!theme.enabled ? ButtonStyle.Success : ButtonStyle.Danger)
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

    const response = await interaction.followUp({
      components: [mergeContainer],
      flags: MessageFlags.IsComponentsV2,
      withResponse: true,
    });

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
};

const laststandCustomiser = async (interaction) => {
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
      if (!action.killed && !action.resurrection && action.num_victims === 0) {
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
                    .setDefault(currentPage === `kill_multiple` ? true : false)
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

    const response = await interaction.reply({
      components: [getListContainer()],
      flags: MessageFlags.IsComponentsV2,
      withResponse: true,
    });

    const collector = response.resource.message.createMessageComponentCollector(
      {
        time: 60000,
      },
    );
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
        interaction.editReply({
          components: [getListContainer()],
        });
      } else {
        i.reply({
          content: `${LarryEmoji.skull} Only the command user can interact with this.`,
          flags: MessageFlags.Ephemeral,
        });
      }
    });
    collector.on("end", () => {
      interaction.editReply({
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

      const response = await interaction.reply({
        components: [confirmContainer],
        flags: [MessageFlags.Ephemeral, MessageFlags.IsComponentsV2],
        withResponse: true,
      });

      const filter = (i) =>
        i.user.id === interaction.user.id &&
        (i.customId === `confirm` || i.customId === `cancel`);
      try {
        const i = await response.resource.message.awaitMessageComponent({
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
          await interaction.deleteReply();
        }
      } catch {
        await interaction.deleteReply();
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
          user_action: i.fields.getTextInputValue(`user_action_input`) || null,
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
      .catch(() => {
        // console.log(`No modal submit interaction was collected`),
      });

    // if no theme, set default
    // if victim is killed, replace {v} with ~~{v}~~
  }
};

const doodleGallery = async (interaction) => {
  await interaction.deferReply();
  const allDoodles = await ImageLibrary.findAll();

  let currentDoodleNum = !interaction.options.getInteger(`doodle`)
    ? 0
    : Object.keys(allDoodles).find(
        (d) => allDoodles[d].id === interaction.options.getInteger(`doodle`),
      );

  const displayImage = () => {
    const data = allDoodles[currentDoodleNum];

    const canvas = Canvas.createCanvas(276, 276);
    const ctx = canvas.getContext(`2d`);

    ctx.fillStyle = `white`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = `black`;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const imgData = !testMode ? JSON.parse(data.image) : data.image;

    imgData.forEach((stroke) => {
      const xCoords = stroke[0];
      const yCoords = stroke[1];

      ctx.beginPath();
      ctx.moveTo(xCoords[0] + 20, yCoords[0] + 20);

      for (let i = 1; i < xCoords.length; i++) {
        ctx.lineTo(xCoords[i] + 20, yCoords[i] + 20);
      }

      ctx.stroke();
    });

    return new AttachmentBuilder(canvas.toBuffer(`image/png`), {
      name: `guess.png`,
    });
  };

  const getDoodleContainer = async (enableButtons = true) => {
    const activeDoodle = allDoodles[currentDoodleNum];
    const doodleContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.admin)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `### Doodle\n-# ID: **${activeDoodle.id}**\n-# Name: **${activeDoodle.name}**`,
        ),
      )
      .addMediaGalleryComponents((mediaGallery) =>
        mediaGallery.addItems((mediaItem) =>
          mediaItem.setURL(`attachment://guess.png`),
        ),
      );
    if (enableButtons) {
      doodleContainer.addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`back`)
            .setLabel(`Back`)
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId(`toggle`)
            .setLabel(!activeDoodle.enabled ? `Enable` : `Disable`)
            .setStyle(
              !activeDoodle.enabled ? ButtonStyle.Success : ButtonStyle.Danger,
            ),
          new ButtonBuilder()
            .setCustomId(`delete`)
            .setLabel(`Delete`)
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId(`next`)
            .setLabel(`Next`)
            .setStyle(ButtonStyle.Secondary),
        ),
      );
    }

    return {
      components: [doodleContainer],
      flags: MessageFlags.IsComponentsV2,
      files: [await displayImage()],
      withResponse: true,
    };
  };

  const doodleOutput = await getDoodleContainer();
  const response = await interaction.followUp(doodleOutput);

  const collectorFilter = async (i) => {
    await i.deferUpdate();
    return i.user.id === interaction.user.id;
  };

  const collector = response.createMessageComponentCollector({
    filter: collectorFilter,
    time: 60000,
  });

  collector.on(`collect`, async (i) => {
    if (i.customId === `next`) {
      currentDoodleNum =
        currentDoodleNum + 1 >= allDoodles.length ? 0 : currentDoodleNum + 1;
      const output = await getDoodleContainer();
      await interaction.editReply(output);
    } else if (i.customId === `back`) {
      currentDoodleNum =
        currentDoodleNum - 1 < 0 ? allDoodles.length - 1 : currentDoodleNum - 1;
      const output = await getDoodleContainer();
      await interaction.editReply(output);
    } else if (i.customId === `toggle`) {
      // toggle
      await ImageLibrary.update(
        { enabled: false },
        { where: { id: allDoodles[currentDoodleNum].id } },
      );
      const output = await getDoodleContainer();
      await interaction.editReply(output);
    } else if (i.customId === `delete`) {
      // delete
    }
    // what about rename?
    // what about add?
  });

  collector.on(`end`, async () => {
    const output = await getDoodleContainer(false);
    await interaction.editReply(output);
  });
};

module.exports = {
  data: new SlashCommandBuilder()
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setName(`customiser`)
    .setContexts(0)
    .setDescription(`Game customiser`)
    .addSubcommandGroup((subcommandGroup) =>
      subcommandGroup
        .setName(`hangman_trivia`)
        .setDescription(`Hangman or Trivia`)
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
    )
    .addSubcommandGroup((subcommandGroup) =>
      subcommandGroup
        .setName(`laststand_actions`)
        .setDescription(`Larry's Last Stand`)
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
        ),
    )
    .addSubcommandGroup((subcommandGroup) =>
      subcommandGroup
        .setName(`laststand_themes`)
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
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`doodles`)
        .setDescription(`View Doodles`)
        .addIntegerOption((option) =>
          option
            .setName(`doodle`)
            .setDescription(`Display a specific doodle`)
            .setRequired(false),
        ),
    ),
  async autocomplete(interaction) {
    const focusedValue = interaction.options.getFocused();
    const focusedOption = interaction.options.getFocused(true);

    if (focusedOption.name === `doodle`) {
      const choices = await ImageLibrary.findAll({
        order: [["name", `ASC`]],
      });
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
    } else if (
      interaction.options.getSubcommandGroup().includes(`laststand`) &&
      focusedOption.name === `theme`
    ) {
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
    } else if (
      interaction.options.getSubcommandGroup().includes(`laststand`) &&
      focusedOption.name === `action`
    ) {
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
    } else if (
      interaction.options.getSubcommandGroup().includes(`laststand`) &&
      focusedOption.name === `server`
    ) {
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
    } else if (
      interaction.options.getSubcommandGroup() === `hangman_trivia` &&
      focusedOption.name === `theme`
    ) {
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
    }
  },
  async execute(interaction) {
    if (interaction.options.getSubcommand() === `doodles`) {
      doodleGallery(interaction);
    } else if (interaction.options.getSubcommandGroup() === `hangman_trivia`) {
      hangmanCustomiser(interaction);
    } else if (interaction.options.getSubcommandGroup().includes(`laststand`)) {
      laststandCustomiser(interaction);
    }
  },
};
