const {
  SlashCommandBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ActionRowBuilder,
  PermissionFlagsBits,
  channelMention,
  time,
  ContainerBuilder,
  ComponentType,
} = require(`discord.js`);
const { displayUser, updateStatus, cancelGame } = require(
  `inc/commonFunctions.js`,
);
const { botAdmins, channels, testMode } = require(`data/config`);
const { Games, PremiumGuilds } = require(`inc/database.js`);
const logger = require(`inc/logger.js`);
const { LarryColours, LarryEmoji } = require("data/LarryImports");

const getGuildPage = async (pageContent, currentPage) => {
  const totalGuilds = pageContent
    .map((p) => p.length)
    .reduce((partialSum, a) => partialSum + a, 0);

  const guildListContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.admin)
    .addTextDisplayComponents({
      content: `# Server List\n-# Displaying **${currentPage * 10 + 1}**-**${
        currentPage * 10 + pageContent.length + 1
      }** of **${totalGuilds}**`,
    });

  for (const g of pageContent[currentPage]) {
    const ownerDisplay = await displayUser(g[1], false);
    guildListContainer.addSeparatorComponents((separator) => separator);
    guildListContainer.addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **${
              !g[5] || g[5] == ``
                ? g[0]
                : `[${g[0]}](https://discord.gg/${g[5]})`
            }**\n>>> \`Joined: \` ${time(new Date(g[3]), `f`)}\n\`Members:\` ${
              g[2]
            }\n\`Owner:  \` ${ownerDisplay}`,
          ),
        )
        .setThumbnailAccessory((thumbnail) =>
          thumbnail.setDescription(g[0]).setURL(g[4]),
        ),
    );
  }
  // Add buttons if needed
  if (pageContent.length > 1) {
    guildListContainer.addSeparatorComponents((separator) => separator);
    guildListContainer.addActionRowComponents((actionRow) =>
      actionRow.setComponents(
        new ButtonBuilder()
          .setCustomId(`first`)
          .setEmoji(`⏮`)
          .setStyle(ButtonStyle.Danger)
          .setLabel(`First`),
        new ButtonBuilder()
          .setCustomId(`back`)
          .setEmoji(`⏪`)
          .setStyle(ButtonStyle.Danger)
          .setLabel(`Back`),
        new ButtonBuilder()
          .setCustomId(`next`)
          .setEmoji(`⏩`)
          .setStyle(ButtonStyle.Success)
          .setLabel(`Next`),
        new ButtonBuilder()
          .setCustomId(`last`)
          .setEmoji(`⏭`)
          .setStyle(ButtonStyle.Success)
          .setLabel(`Last`),
      ),
    );
  }

  return guildListContainer;
};

module.exports = {
  adminCommand: true,
  data: new SlashCommandBuilder()
    .setName(`larry`)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(0)
    .setDescription(`Bot admin functions`)
    .addSubcommandGroup((subcommandgroup) =>
      subcommandgroup
        .setName(`guilds`)
        .setDescription(`Guild information`)
        .addSubcommand((subcommand) =>
          subcommand
            .setName(`view`)
            .setDescription(`View guild`)
            .addStringOption((option) =>
              option
                .setName(`guild`)
                .setDescription(`The guild to check`)
                .setRequired(true)
                .setAutocomplete(true),
            ),
        )
        .addSubcommand((subcommand) =>
          subcommand
            .setName(`leave`)
            .setDescription(`Leave a guild (ADMIN)`)
            .addStringOption((option) =>
              option
                .setName(`guild`)
                .setDescription(`The guild to leave`)
                .setRequired(true)
                .setAutocomplete(true),
            ),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`active_games`)
        .setDescription(`Get a list of currently active games.`),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`toggle_maintenance`)
        .setDescription(`Toggle maintenance mode (ADMIN)`),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`schedule_restart`)
        .setDescription(`Schedule a restart`)
        .addIntegerOption((option) =>
          option
            .setName(`minutes`)
            .setDescription(`How many minutes to restart in?`)
            .setRequired(true),
        ),
    ),
  async autocomplete(interaction) {
    const focusedOption = interaction.options.getFocused(true);
    const focusedValue = interaction.options.getFocused();
    if (focusedOption.name == `guild_id`) {
      const partners = await PremiumGuilds.findAll();
      const choices = [];
      for (const p of partners) {
        if (interaction.client.guilds.cache.has(p.guild_id)) {
          choices.push(interaction.client.guilds.cache.get(p.guild_id));
        }
      }

      const filtered = choices.filter((c) =>
        c.name.toLowerCase().includes(focusedValue.toLowerCase()),
      );
      const options = filtered.length > 20 ? filtered.slice(0, 20) : filtered;
      await interaction.respond(
        options.map((choice) => ({
          name: choice.name,
          value: choice.id,
        })),
      );
    } else if (focusedOption.name == `guild`) {
      const filtered = interaction.client.guilds.cache.filter((c) =>
        c.name.toLowerCase().includes(focusedValue.toLowerCase()),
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
    if (interaction.options.getSubcommand() === `schedule_restart`) {
      try {
        const cooldown = new Date();
        cooldown.setMinutes(
          cooldown.getMinutes() + interaction.options.getInteger(`minutes`),
        );

        interaction.client.maintenance = true;

        const theChannel = interaction.client.channels.cache.get(
          channels.updates,
        );

        const msgContent = [
          `### Restart Scheduled`,
          `No new games can start until after restart is completed.`,
          `Restart will commence in ${time(cooldown, `R`)}`,
          `Once restart has commenced, the bot will be offline for up to **5 minutes**`,
        ];

        const msg = await theChannel.send(msgContent.join(`\n`));

        if (!testMode) {
          msg.crosspost();
        }

        setTimeout(
          process.exit,
          1000 * 60 * interaction.options.getInteger(`minutes`),
        );
        interaction.reply(`Restart scheduled.`);
      } catch (e) {
        interaction.reply(`An error occurred.`);
        logger.error(e, `Could not schedule restart`);
      }

      // Toggle maintenance
      // Send Message
      // timer to exit process
      // Bot _should_ start up with normal 5m check
    } else if (interaction.options.getSubcommandGroup() === `guilds`) {
      const response = await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
        withResponse: true,
      });
      await interaction.followUp(`${LarryEmoji.loading} Processing...`);
      if (interaction.options.getSubcommand() == `view`) {
        if (!interaction.options.getString(`guild`)) {
          // Create a list of guilds.
          // It must be paginated
          // Display guild name, member count and owner
          // Sort alphabetically?

          let nameLength = 6;
          let memberLength = 7;
          let ownerLength = 6;
          // We can't get the owner name without fetching them
          const guildList = [];
          for (const g of interaction.client.guilds.cache) {
            // Get the size of the strings so we can make sure it all lines up nicely
            const owner = await interaction.client.users.cache.get(g.ownerId);
            nameLength =
              g.name.length > nameLength ? g.name.length : nameLength;
            memberLength =
              g.memberCount.toString().length > memberLength
                ? g.memberCount.toString().length
                : memberLength;
            ownerLength =
              owner && owner.id && owner.id.length + 3 > ownerLength + 3
                ? owner.id.length + 3
                : ownerLength;
            const joined = new Date(g.joinedAt);
            guildList.push([
              g.name,
              g.ownerId,
              g.memberCount,
              joined.getTime(),
              g.iconURL(),
              g.vanityURLCode ? `https://discord.gg/${g.vanityURLCode}` : ``,
            ]);
          }

          guildList.sort((a, b) => {
            return a[3] - b[3];
          });

          let currentPage = 0;
          const pageContent = [[]];

          for (const g of guildList) {
            if (pageContent[currentPage].length >= 10) {
              currentPage++;
              pageContent.push([]);
            }
            pageContent[currentPage].push(g);
          }

          currentPage = 0; // reset back to 0

          let guildContainer = await getGuildPage(pageContent, currentPage);

          await interaction.editReply({
            content: null,
            components: [guildContainer],
            flags: MessageFlags.IsComponentsV2,
          }); // Displays the first page
          if (pageContent.length > 1) {
            const collector =
              await interaction.channel.createMessageComponentCollector({
                time: 60000,
              });

            collector.on(`collect`, async (i) => {
              await i.deferUpdate();
              if (i.customId === `first`) {
                currentPage = 0;
              } else if (i.customId === `back`) {
                currentPage = currentPage == 0 ? 0 : currentPage - 1;
              } else if (i.customId === `next`) {
                currentPage =
                  currentPage == pageContent.length - 1
                    ? pageContent.length - 1
                    : currentPage + 1;
              } else {
                // Last
                currentPage = pageContent.length - 1;
              }

              guildContainer = await getGuildPage(pageContent, currentPage);
              interaction.editReply({ components: [guildContainer] }); // Displays the first page
            });

            collector.on(`end`, async () => {
              guildContainer.components.pop();
              guildContainer.components.pop();
              interaction.editReply({ components: [guildContainer] }); // Displays the first page
            });
          }
        } else {
          // Get info about the guild

          const theGuild = await interaction.client.guilds.cache.get(
            interaction.options.getString(`guild`),
          );
          const thePartner = await PremiumGuilds.findOne({
            where: {
              guild_id: interaction.options.getString(`guild`),
              end_datetime: null,
            },
          });

          const allGames = await Games.findAll({
            where: { guild_id: interaction.options.getString(`guild`) },
            order: [
              // Will escape title and validate DESC against a list of valid direction parameters
              [`createdAt`, `DESC`],
            ],
          });
          // assume last game is the first one

          const guildInfo = [
            `### ${
              !theGuild.vanityURLCode
                ? theGuild.name
                : `### [` +
                  theGuild.name +
                  `](https://discord.gg/` +
                  theGuild.vanityURLCode +
                  `)`
            }`,
            `_${theGuild.description}_`,
            `\`Owner:       \` ${await displayUser(theGuild.ownerId)}`,
            `\`Created:     \` ${time(theGuild.createdAt, `D`)}`,
            `\`Larry Joined:\` ${time(theGuild.joinedAt, `D`)}`,
            `\`Members:     \` ${theGuild.memberCount}`,
            `\`Partner?     \` ${!thePartner ? LarryEmoji.cross : `Since ` + time(thePartner.createdAt, `D`)}`,
            `\`Join Link?   \` ${
              !theGuild.vanityURLCode
                ? `NONE`
                : `https://discord.gg/` + theGuild.vanityURLCode
            }`,
          ];

          guildInfo.push(
            allGames && allGames[0]
              ? `\`Last Played: \` ${allGames[0].game.toUpperCase()} on ${time(
                  allGames[0].createdAt,
                  `D`,
                )}`
              : `\`Last Played: \` Never`,
          );

          const giContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.admin)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(guildInfo.join(`\n`)),
                )
                .setButtonAccessory((button) =>
                  button
                    .setStyle(ButtonStyle.Danger)
                    .setDisabled(
                      !botAdmins.includes(interaction.user.id) ? true : false,
                    )
                    .setCustomId(`leave_${theGuild.id}`)
                    .setLabel(`Leave`),
                ),
            )

            .addMediaGalleryComponents((mediaGallery) =>
              mediaGallery.addItems((mediaGalleryItem) =>
                mediaGalleryItem
                  .setDescription(theGuild.name)
                  .setURL(theGuild.iconURL()),
              ),
            );

          await interaction.editReply({
            content: null,
            components: [giContainer],
            flags: MessageFlags.IsComponentsV2,
          });

          // collector for leave

          const collectorFilter = (i) => i.user.id === interaction.user.id;
          const collector = interaction.channel.createMessageCollector({
            filter: collectorFilter,
            time: 30_000,
          });
          collector.on(`collect`, async (i) => {
            if (!botAdmins.includes(i.user.id)) return;
            if (i.customId.includes(`leave_`)) {
              // if customid == leave_,  send confirm, don't stop collector
              await i.reply({
                content: `Are you sure?`,
                flags: MessageFlags.Ephemeral,
                components: [
                  new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                      .setCustomId(`confirm_${theGuild.id}`)
                      .setLabel(`Confirm`)
                      .setStyle(ButtonStyle.Danger),
                    new ButtonBuilder()
                      .setCustomId(`cancel`)
                      .setLabel(`Cancel`)
                      .setStyle(ButtonStyle.Secondary),
                  ),
                ],
              });
            } else if (i.customId.includes(`confirm_`)) {
              // if customid == confirm_,  process, stop collector
              await i.deferUpdate();
              await theGuild.leave();
              collector.stop();
            } else if (i.customId.includes(`cancel`)) {
              await i.deferUpdate();
              // if customid == cancel, just end collector
              collector.stop();
            }
          });
          collector.on(`end`, async () => {
            interaction.editReply({ components: [] });
          });
          return;
        }
      } else if (interaction.options.getSubcommand() == `leave`) {
        if (!botAdmins.includes(interaction.user.id)) {
          interaction.reply({
            content: `${LarryEmoji.skull} Only bot admins can do this.`,
          });
          return;
        } else {
          // Leave the guild
          const theGuildId = interaction.options.getString(`guild`)
            ? interaction.options.getString(`guild`)
            : interaction.guild.id;
          const theGuild = interaction.client.guilds.cache.get(theGuildId);

          const confirm = new ButtonBuilder()
            .setCustomId(`confirm`)
            .setLabel(`Confirm Leave`)
            .setStyle(ButtonStyle.Danger);

          const cancel = new ButtonBuilder()
            .setCustomId(`cancel`)
            .setLabel(`Cancel`)
            .setStyle(ButtonStyle.Secondary);

          const row = new ActionRowBuilder().addComponents(cancel, confirm);

          const response = await interaction.followUp({
            content: `Are you sure you want me to leave __${theGuild.name}__?`,
            components: [row],
          });

          const collectorFilter = (i) => i.user.id === interaction.user.id;
          try {
            const confirmation = await response.awaitMessageComponent({
              filter: collectorFilter,
              time: 30000,
            });

            if (confirmation.customId === `confirm`) {
              await theGuild.leave();
              await confirmation.update({
                content: `I have left __${theGuild.name}__`,
                components: [],
              });
            } else if (confirmation.customId === `cancel`) {
              await confirmation.update({
                content: `Action cancelled`,
                components: [],
              });
            }
          } catch {
            await interaction.editReply({
              content: `Confirmation not received within 30 seconds, cancelling`,
              components: [],
            });
            return;
          }
        }
      }
    } else if (interaction.options.getSubcommand() === `active_games`) {
      // Display active games

      const response = await interaction.deferReply({ withResponse: true });
      await interaction.followUp({
        content: `${LarryEmoji.loading} Processing...`,
      });

      const getActiveGames = async () => {
        const gameList = [];
        let playerCount = 0;

        for (const [channel_id, game] of interaction.client.activeGames.filter(
          (g) => g.game !== `infinity`,
        )) {
          if (channel_id) {
            const channel =
              await interaction.client.channels.cache.get(channel_id);

            playerCount = !game.players
              ? playerCount
              : playerCount + game.players.length;

            const startIn = new Date(game.start);
            startIn.setMinutes(startIn.getMinutes() + game.startIn / 60);

            const addLine = [
              `# ${
                !LarryEmoji[`game_${game.game}`]
                  ? ``
                  : LarryEmoji[`game_${game.game}`]
              } **${game.game.toUpperCase()}**`,

              `-# ${LarryEmoji.line_down} \`Channel:     \` ${channelMention(channel_id)}`,
              `-# ${LarryEmoji.line_down} \`Server:      \` **${
                !channel || !channel.guild
                  ? `UNKNOWN`
                  : channel.guild.vanityURLCode
                    ? `[` +
                      channel.guild.name +
                      `](<https://discord.gg/` +
                      channel.guild.vanityURLCode +
                      `>)`
                    : channel.guild.name
              }**`,
              `-# ${LarryEmoji.line_down} \`Host:        \` ${
                !game.host ? `UNKNOWN` : await displayUser(game.host, true)
              }`,
              `-# ${LarryEmoji.line_down} \`Player Count:\` ${!game.players ? 0 : game.players.length}`,
              `-# ${LarryEmoji.line_down} \`Created:     \` ${time(game.start, `R`)}`,
              `-# ${LarryEmoji.line_down} \`Starts:      \` ${time(startIn, `R`)}`,
            ];

            gameList.push([addLine.join(`\n`), channel_id]);
          } else {
            interaction.client.activeGames.sweep((c, g) => g == null);
          }
        }

        const activeContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.admin)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `# Current Active Games\n-# Total **${
                interaction.client.activeGames.filter(
                  (g) => g.game !== `infinity`,
                ).size
              }** game${
                interaction.client.activeGames.size == 1 ? `` : `s`
              }, **${playerCount}** player${playerCount == 1 ? `` : `s`}`,
            ),
          );

        if (gameList.length > 0) {
          for (const line of gameList) {
            if (activeContainer.components.length < 20) {
              activeContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(line[0]),
                  )
                  .setButtonAccessory((button) =>
                    button
                      .setCustomId(`admincancel_${line[1]}`)
                      .setStyle(ButtonStyle.Secondary)
                      .setDisabled(
                        !botAdmins.includes(interaction.user.id) ? true : false,
                      )
                      .setLabel(`Cancel`),
                  ),
              );
            } else {
              activeContainer.addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(`Some games are not displayed.`),
              );
            }
          }
        } else {
          activeContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(`No active games.`),
          );
        }

        await interaction.editReply({
          content: null,
          flags: MessageFlags.IsComponentsV2,
          components: [activeContainer],
        });
      };

      await getActiveGames();
      const { message } = response.resource;
      const collector = await message.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 60000,
      });

      collector.on(`collect`, async (i) => {
        // collect
        if (!i.customId.includes(`admincancel_`)) return;
        if (i.user.id !== interaction.user.id) return;
        if (!botAdmins.includes(i.user.id)) return;
        // if its cancel all, cancel all games
        // else get channel_id

        const channel_id = i.customId.replace(`admincancel_`, ``);
        let count = 0;
        if (channel_id == `all`) {
          for (const [game_channel] of interaction.client.activeGames) {
            const reply = cancelGame(interaction, game_channel);
            count = !reply ? count : count + 1;
          }
          await i.reply({
            content: `Cancelled **${count}** game${count == 1 ? `` : `s`}.`,
            flags: MessageFlags.Ephemeral,
          });
        } else if (interaction.client.activeGames.has(channel_id)) {
          const reply = await cancelGame(interaction, channel_id);

          if (reply) {
            await i.reply({
              content: `${LarryEmoji.skull} Game cancelled.`,
              flags: MessageFlags.Ephemeral,
            });

            try {
              const theChannel =
                interaction.client.channels.cache.get(channel_id);
              await theChannel.send({
                content: `${
                  LarryEmoji.skull
                } Game cancelled by BOT ADMIN (${interaction.user.username}).`,
              });
            } catch (e) {
              logger.warn(e);
            }
            await getActiveGames();
          } else {
            await i.reply({
              content: `${
                LarryEmoji.skull
              } There was an error while cancelling the game`,
              flags: MessageFlags.Ephemeral,
            });
          }
        } else {
          i.reply({
            content: `${LarryEmoji.skull} There is no game to cancel.`,
            flags: MessageFlags.Ephemeral,
          });
        }
      });

      collector.on(`end`, async () => {
        await interaction.deleteReply();
      });

      // }
    } else if (interaction.options.getSubcommand() === `toggle_maintenance`) {
      // Enable maintenance and disable new games
      if (!botAdmins.includes(interaction.user.id)) {
        interaction.reply({
          content: `${LarryEmoji.skull} Only bot admins can do this.`,
        });
        return;
      } else {
        interaction.client.maintenance = !interaction.client.maintenance
          ? true
          : false;
        await interaction.reply({
          content: `Maintenance mode is **${
            !interaction.client.maintenance ? `DISABLED` : `ENABLED`
          }**.`,
          flags: MessageFlags.Ephemeral,
        });
        updateStatus(interaction.client);
      }
    }
  },
};
