/*
 * HELP
 */

const {
  SlashCommandBuilder,
  ContainerBuilder,
  MessageFlags,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionsBitField,
} = require(`discord.js`);
const { helpContent, help, wwRoles } = require(`data/help`);
const { Unlock, PlayerEasterEggs } = require(`inc/database`);
const { urls } = require(`data/config`);

const logger = require(`inc/logger`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { emojiImg, ucWords, dSort } = require(`inc/commonFunctions`);
const { giveCoin } = require(`inc/larryCoin`);
const secretUnlocked = require(`inc/secretUnlocked`);

const marksGallery = async (interaction) => {
  await interaction.deferReply();
  const allMarks = await Unlock.findAll();

  const organisedMarks = {
    gg: [],
    quote: [],
    flair: [],
    join: [],
  };

  // Not sure if will use this, or will use .map()
  // flair is in specialRoles
  for (const mark of allMarks) {
    const actualType = mark.type === `display` ? `flair` : mark.type;
    if (!mark.event || mark.event !== `custom`) {
      organisedMarks[actualType].push([
        mark.id,
        mark.value,
        !mark.event ? null : mark.event,
      ]);
    }
  }

  let displayPage = 0;
  const perPage = 8;
  let displayType = `gg`; // Default show gg

  const showMarksGallery = (includeActions = true) => {
    const marksContainer = new ContainerBuilder().setAccentColor(
      LarryColours.default,
    );
    marksContainer.addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(`# Larry Gallery`),
    );
    if (includeActions) {
      marksContainer.addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`change_type`)
            .setPlaceholder(`Change type`)
            .addOptions(
              new StringSelectMenuOptionBuilder()
                .setLabel(`GG`)
                .setDescription(`Emotes displayed when you click "click me"`)
                .setDefault(displayType === `gg` ? true : false)
                .setValue(`gg`),
              new StringSelectMenuOptionBuilder()
                .setLabel(`Quotes`)
                .setDefault(displayType === `quote` ? true : false)
                .setDescription(`Messages when you win`)
                .setValue(`quote`),
              new StringSelectMenuOptionBuilder()
                .setLabel(`Join Message`)
                .setDescription(`Messages when you join a game`)
                .setDefault(displayType === `join` ? true : false)
                .setValue(`join`),
              new StringSelectMenuOptionBuilder()
                .setLabel(`Flair`)
                .setDescription(`Emotes next to your name`)
                .setDefault(displayType === `flair` ? true : false)
                .setValue(`flair`),
            ),
        ),
      );
    }
    marksContainer
      .addSeparatorComponents((separator) => separator)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          organisedMarks[displayType].length < 1
            ? `None to display`
            : `Displaying **${displayPage * perPage + 1}**-**${
                displayPage * perPage +
                organisedMarks[displayType].slice(
                  displayPage * perPage,
                  displayPage * perPage + perPage,
                ).length
              }** of **${organisedMarks[displayType].length}**`,
        ),
      );
    if (displayType !== `quote` && displayType !== `join`) {
      // Add a media gallery
      // We need to use the ID to get the URL for each emote
      // Just checking as text for now. might be easier.

      for (const quote of organisedMarks[displayType].slice(
        displayPage * perPage,
        displayPage * perPage + perPage,
      )) {
        if (quote[1].split(`:`).length > 1) {
          marksContainer.addSectionComponents((section) =>
            section
              .setThumbnailAccessory((thumbnail) =>
                thumbnail.setURL(emojiImg(quote[1])),
              )
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `> **${quote[1].split(`:`).length > 1 ? ucWords(quote[1].split(`:`)[1].replace(`_`, ` `)) : quote[1]}**${
                    !quote[2]
                      ? ``
                      : `\n> -# _(` +
                        quote[2].charAt(0).toUpperCase() +
                        quote[2].slice(1).replace(`_`, ` `) +
                        `)_`
                  }`,
                ),
              ),
          );
        } else {
          // default emoji
          marksContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `> # ${quote[1].split(`:`).length > 1 ? ucWords(quote[1].split(`:`)[1].replace(`_`, ` `)) : quote[1]}${
                !quote[2]
                  ? ``
                  : `\n> -# _(` +
                    quote[2].charAt(0).toUpperCase() +
                    quote[2].slice(1).replace(`_`, ` `) +
                    `)_`
              }`,
            ),
          );
        }
      }
    } else if (
      organisedMarks[displayType] &&
      organisedMarks[displayType].length > 0
    ) {
      for (const quote of organisedMarks[displayType].slice(
        displayPage * perPage,
        displayPage * perPage + perPage,
      )) {
        marksContainer.addTextDisplayComponents({
          content: `> ${quote[1]}${
            !quote[2]
              ? ``
              : `\n -# _(` +
                quote[2].charAt(0).toUpperCase() +
                quote[2].slice(1) +
                `)_`
          }`,
        });
      }
    }

    if (includeActions && organisedMarks[displayType].length > perPage) {
      marksContainer
        .addSeparatorComponents((separator) => separator)

        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(
            /*  new ButtonBuilder()
              .setCustomId("first")
              .setStyle(ButtonStyle.Primary)
              .setEmoji("⏮️")
              .setDisabled(displayPage === 0 ? true : false),*/
            new ButtonBuilder()
              .setCustomId(`back`)
              .setStyle(ButtonStyle.Primary)
              .setEmoji(`◀️`)
              .setDisabled(displayPage === 0 ? true : false),
            new ButtonBuilder()
              .setCustomId(`next`)
              .setStyle(ButtonStyle.Primary)
              .setEmoji(`▶️`)
              .setDisabled(
                displayPage >=
                  Math.floor(organisedMarks[displayType].length / perPage)
                  ? true
                  : false,
              ),
            /* new ButtonBuilder()
              .setCustomId("last")
              .setStyle(ButtonStyle.Primary)
              .setEmoji("⏭️")
              .setDisabled(
                displayPage >=
                  Math.floor(organisedMarks[displayType].length / perPage)
                  ? true
                  : false,
              ),*/
          ),
        );
    }

    return marksContainer;
  };
  // Send response with container
  const response = await interaction.followUp({
    components: [await showMarksGallery()],
    flags: MessageFlags.IsComponentsV2,
    withResponse: true,
  });

  // start collector
  const collectorFilter = (i) => i.user.id === interaction.user.id;
  const collector = response.createMessageComponentCollector({
    collectorFilter,
    time: 1000 * 60 * 2,
  });

  collector.on(`collect`, async (i) => {
    // stuff
    await i.deferUpdate();

    if (i.customId === `change_type`) {
      displayType = i.values[0];
      displayPage = 0;
      await response.edit({
        components: [await showMarksGallery()],
      });
    } else {
      switch (i.customId) {
        case `first`:
          displayPage = 0;
          break;
        case `back`:
          displayPage = displayPage - 1;
          break;
        case `next`:
          displayPage = displayPage + 1;
          break;
        case `last`:
          displayPage = Math.floor(
            organisedMarks[displayType].length / perPage,
          );
          break;
      }

      await response.edit({
        components: [await showMarksGallery()],
      });
    }
  });

  collector.on(`end`, async () => {
    await response.edit({
      components: [await showMarksGallery(false)],
    });
  });

  // on change, change the displayPage / displayType
  // on end, delete the dropdown/buttons
};

const gamelist = async (interaction) => {
  let currentPage = 0;
  const pages = [new ContainerBuilder().setAccentColor(LarryColours.default)];
  const menus = [
    new StringSelectMenuBuilder()
      .setCustomId(`select_game`)
      .setPlaceholder(`More game information`),
  ];
  pages[currentPage].addTextDisplayComponents({
    content: `# Larry's Game List`,
  });

  pages[currentPage].addSeparatorComponents((separator) => separator);

  const getPageContent = async () => {
    const games = Object.keys(help).filter(
      (g) => !help[g].active || help[g].active !== false,
    );
    const aCommands = await interaction.client.application.commands.fetch();

    const cmds = aCommands.filter(
      (c) => games.includes(c.name) && help[c.name].active !== false,
    );

    const sortable = [];
    for (const cmd of cmds) {
      sortable.push([cmd[1].name, cmd]);
    }
    sortable.sort((a, b) => {
      return dSort(a[0], b[0]);
    });
    let first = 1;
    let last = 0;

    for (const item of sortable) {
      // only push as 1 so we can paginate easily

      if (pages[currentPage].components.length >= 12) {
        // Add the buttons
        pages[currentPage].addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# Displaying **${first}**-**${last}** of **${sortable.length}**`,
          ),
        );
        pages.push(new ContainerBuilder().setAccentColor(LarryColours.default));
        menus.push(
          new StringSelectMenuBuilder()
            .setCustomId(`select_game`)
            .setPlaceholder(`More game information`),
        );

        first = last + 1;
        currentPage++;

        pages[currentPage].addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`# Gamelist`),
        );

        pages[currentPage].addSeparatorComponents((separator) => separator);
      }
      last++;

      const cmd = item[1];

      if (
        help[cmd[1].name] &&
        (!help[cmd[1].name].active || help[cmd[1].name].active !== false)
      ) {
        const option = new StringSelectMenuOptionBuilder()
          .setValue(cmd[1].name)
          .setLabel(help[cmd[1].name].nicename);
        if (LarryEmoji[`game_${cmd[1].name}`]) {
          option.setEmoji(LarryEmoji[`game_${cmd[1].name}`]);
        }
        menus[currentPage].addOptions(option);

        pages[currentPage].addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `**${help[cmd[1].name].nicename}**\n-# </${cmd[1].name}:${
                  cmd[1].id
                }>\n> ${
                  help[cmd[1].name].description
                    ? help[cmd[1].name].description
                    : ``
                }`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(
                  !cmd[1].nicename ? cmd[1].name : cmd[1].nicename,
                )
                .setURL(
                  `${urls.web}/img/games/new/${cmd[1].name}${
                    !help[cmd[1].name].gif ? `.png` : `.gif`
                  }`,
                ),
            ),
        );
        pages[currentPage].addSeparatorComponents((separator) => separator);
      }
    }
    pages[currentPage].addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `-# Displaying **${first}**-**${last}** of **${sortable.length}**`,
      ),
    );
  };

  const getPageButtons = () => {
    return new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`back_page`)
        .setStyle(ButtonStyle.Primary)
        .setEmoji(`◀`)
        .setLabel(`Previous Page`)
        .setDisabled(currentPage == 0 ? true : false),
      new ButtonBuilder()
        .setCustomId(`next_page`)
        .setStyle(ButtonStyle.Primary)
        .setEmoji(`▶`)
        .setLabel(`Next Page`)
        .setDisabled(currentPage == pages.length - 1 ? true : false),
    );
  };

  await getPageContent();

  try {
    currentPage = 0;
    const thisPage = pages[currentPage];
    thisPage.addActionRowComponents(await getPageButtons());
    if (menus[currentPage].options && menus[currentPage].options.length > 0) {
      thisPage.addActionRowComponents((actionRow) =>
        actionRow.setComponents(menus[currentPage]),
      );
    }

    const response = await interaction.reply({
      flags: [MessageFlags.IsComponentsV2],
      components: [thisPage],
      withResponse: true,
    });

    const collector = response.resource.message.createMessageComponentCollector(
      {
        // componentType: ComponentType.Button,
        time: 120000,
      },
    );

    collector.on(`collect`, async (i) => {
      if (i.customId == `select_game`) {
        await i.reply({
          content: `
            ### ${help[i.values[0]].nicename}\n>>> ${help[
              i.values[0]
            ].text.join(`\n`)}`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (i.user.id !== interaction.user.id) {
        await i.reply({
          content: `❌ This is not for you.`,
          flags: MessageFlags.Ephemeral,
        });

        return;
      }

      await i.deferUpdate();

      switch (i.customId) {
        case `next_page`:
          currentPage = currentPage + 1;

          if (
            !pages[currentPage].components[
              pages[currentPage].components.length - 2
            ].components ||
            !pages[currentPage].components[
              pages[currentPage].components.length - 2
            ].components.find((d) => d.data.custom_id == `next_page`)
          ) {
            pages[currentPage].addActionRowComponents(await getPageButtons());
            pages[currentPage].addActionRowComponents((actionRow) =>
              actionRow.setComponents(menus[currentPage]),
            );
          }

          await interaction.editReply({
            components: [pages[currentPage]],
          });
          break;
        case `back_page`:
          currentPage = currentPage - 1;
          await interaction.editReply({
            components: [pages[currentPage]],
          });
          break;
        case `random_game`:
          // startRandomGame(i);
          break;
      }
      return;
    });

    collector.on(`end`, async () => {
      pages[currentPage].components.pop(); // page
      pages[currentPage].components.pop(); // dropdown
      await interaction.editReply({
        components: [pages[currentPage]],
      });
      return;
    });
  } catch (e) {
    logger.error(e, `help command error`);
    await interaction.reply({
      content: `There was an error processing this command.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
};

const viewHelpContent = async (interaction) => {
  let helpTopic = `general`;

  const raiseIssueButtons = [
    // new ButtonBuilder()
    //  .setLabel(`Vote`)
    //  .setStyle(ButtonStyle.Link)
    //  .setEmoji(`1413445573821862028`)
    //  .setURL(urls.vote),
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel(`Patreon`)
      .setEmoji(`1414165267482935348`)
      .setURL(urls.patreon),
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel(`Invite`)
      .setEmoji(`1413445361846194267`)
      .setURL(urls.botInvite),
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel(`Support`)
      .setEmoji(`1413446188107042858`)
      .setURL(urls.guildInvite),
  ];

  const getHelpMenu = async () => {
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`more_topics`)
      .setPlaceholder(`Help topics`);
    const staffOnly = [`hosting`, `permissions`];

    const menuOptions = [
      [
        `gamelist`,
        new StringSelectMenuOptionBuilder()
          .setLabel(`Game list`)
          .setEmoji(`🎮`)
          .setDefault(helpTopic == `gamelist` ? true : false)
          .setValue(`gamelist`),
      ],
      [
        `unlock_gallery`,
        new StringSelectMenuOptionBuilder()
          .setLabel(`Unlock Gallery`)
          .setEmoji(`🔓`)
          .setDefault(helpTopic == `unlock_gallery` ? true : false)
          .setValue(`unlock_gallery`),
      ],
    ];

    for (const key of Object.keys(helpContent)) {
      const item = helpContent[key];

      if (
        (staffOnly.includes(item) &&
          interaction.member.permissions.has(
            PermissionsBitField.Flags.ManageMessages,
          )) ||
        !staffOnly.includes(item)
      ) {
        menuOptions.push([
          key,
          new StringSelectMenuOptionBuilder()
            .setLabel(item.nicename)
            .setEmoji(item.emote)
            .setDefault(helpTopic == key ? true : false)
            .setValue(key),
        ]);
      }
    }

    menuOptions.sort((a, b) => a[0].localeCompare(b[0]));

    menu.addOptions(menuOptions.map((o) => o[1]));

    if (helpTopic == `larry_coin`) {
      const easterEgg = await PlayerEasterEggs.findOne({
        where: { user_id: interaction.user.id, ee_name: `help-coins` },
      });
      if (!easterEgg) {
        menu.addOptions(
          new StringSelectMenuOptionBuilder()
            .setLabel(`Free Coins!`)
            .setEmoji(LarryEmoji.larry_gold)
            .setValue(`freecoin`),
        );
      }
    }

    return menu;
  };

  const getHelpContainer = async () => {
    if (helpTopic === `ww_roles`) {
      const role = interaction.options.getString(`role`);

      const helpContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.default)
        .addSectionComponents((section) =>
          section

            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### ${wwRoles[role].label}\n${wwRoles[role].description}`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(
                `${urls.web}/img/werewolf/${role.replace(` `, ``)}.png`,
              ),
            ),
        );

      return helpContainer;
    } else {
      const item = helpContent[helpTopic];

      const helpMenu = await getHelpMenu();
      const helpContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.default)
        .addSectionComponents((section) =>
          section

            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### ${!item.nicename ? helpTopic : item.nicename}\n${item.text.join(`\n`)}`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(`Larry Games`)
                .setURL(interaction.client.user.displayAvatarURL()),
            ),
        )

        .addSeparatorComponents((separator) => separator)

        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(helpMenu),
        )

        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(raiseIssueButtons),
        );
      return helpContainer;
    }
  };

  let helpContainer = await getHelpContainer();

  await interaction.reply({
    components: [helpContainer],
    flags: MessageFlags.IsComponentsV2,
  });

  if (helpTopic !== `ww_roles`) {
    const collector = interaction.channel.createMessageComponentCollector({
      time: 1000 * 60 * 2,
      // componentType: [ComponentType.StringSelect, ComponentType.Button],
    });

    collector.on(`collect`, async (i) => {
      // do stuff
      if (i.user.id !== interaction.user.id) return;

      if (i.values[0] === `gamelist`) {
        gamelist(i);
        collector.stop();
        return;
      } else if (i.values[0] === `unlock_gallery`) {
        marksGallery(i);
        collector.stop();
        return;
      } else {
        await i.deferUpdate();

        if (i.values[0] === `freecoin`) {
          // eslint-disable-next-line no-unused-vars
          const [easterEgg, created] = await PlayerEasterEggs.findOrCreate({
            where: { user_id: i.user.id, ee_name: `help-coins` },
          });
          if (created) {
            // Add the coins
            const amount = await secretUnlocked(`help-coins`, interaction);

            const result = await giveCoin(
              [interaction.user.id],
              amount,
              interaction.guild.id,
            );

            i.followUp({
              content: !result[0]
                ? `I'm not sure what this does`
                : `Well what do you know, you've just found ${LarryEmoji.larry_gold}.`,
            });
          }
        } else {
          helpTopic = i.values[0];
          helpContainer = await getHelpContainer();
          await interaction.editReply({
            components: [helpContainer],
            flags: MessageFlags.IsComponentsV2,
          });
        }
      }
    });

    collector.on(`end`, async () => {
      // remove buttons
      helpContainer.components.pop();
      helpContainer.components.pop();
      await interaction.editReply({ components: [helpContainer] });
    });
  }
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`help`)
    .setDescription(`Larry Games help`),
  async execute(interaction) {
    viewHelpContent(interaction);
  },
};
