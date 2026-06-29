const {
  ContainerBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ActionRowBuilder,
  time,
} = require(`discord.js`);
const { AutoGames, Players, PlayerUnlock, Unlock, PremiumGuilds } = require(
  `inc/database`,
);
const logger = require(`inc/logger`);
const { help } = require(`data/help`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { displayUser } = require(`inc/commonFunctions`);
const { channels, urls, bannedUsers, testMode } = require(`data/config`);

const getScheduledGame = async (channelId) => {
  return await AutoGames.findOne({
    where: { channel_id: channelId },
  });
};

const scheduleGame = async (interaction) => {
  let nextStart = null;
  if (interaction.options.getString(`time_schedule`)) {
    // decode the time
    const cleanedString = interaction.options
      .getString(`time_schedule`)
      .toLowerCase()
      .replace(` `, ``);
    const timeAdjustment = cleanedString.at(-1);
    const timeAmount = parseInt(cleanedString.slice(0, -1));

    nextStart = new Date();
    if (timeAdjustment === `h`) {
      nextStart.setHours(nextStart.getHours() + timeAmount);
    } else if (timeAdjustment === `m`) {
      nextStart.setMinutes(nextStart.getMinutes() + timeAdjustment);
    } else if (timeAdjustment === `d`) {
      nextStart.setDate(nextStart.getDate() + timeAdjustment);
    }
  }

  const notifyRole = !interaction.options.getRole(`notify_role`)
    ? null
    : interaction.options.getRole(`notify_role`);

  const activeGame = await AutoGames.create({
    channel_id: interaction.channel.id,
    game: interaction.options.getString(`game`),
    host_user_id: interaction.user.id,
    join_schedule: !interaction.options.getInteger(`time_schedule`)
      ? null
      : interaction.options.getString(`time_schedule`),
    join_players: !interaction.options.getInteger(`players`)
      ? null
      : interaction.options.getInteger(`players`),
    next_players: null, // saves it on start
    next_start_at: nextStart,
    notify_role_id: !notifyRole ? null : notifyRole.id,
  });
  startAutoGame(interaction.channel.id, interaction.client);
  return activeGame;
};

/* Start Auto Game
 * Send Lobby
 * If players, start once player count is added
 */

const startAutoGame = async (channelId, client) => {
  if (client.activeGames.get(channelId)) {
    logger.warn(
      `Cannot start auto game in ${channelId} as the game already exists.`,
    );
    return;
  }
  const theChannel = client.channels.cache.get(channelId);
  const scheduledGame = await getScheduledGame(channelId);

  if (scheduledGame) {
    const [theHost] = await Players.findOrCreate({
      where: { user_id: scheduledGame.host_user_id },
    });

    const headerContent = [
      `### A new game of **${help[scheduledGame.game].nicename}** is scheduled!`,
    ];
    if (scheduledGame.notify_role_id) {
      headerContent.unshift(`<@&${scheduledGame.notify_role_id}>`);
    }

    if (scheduledGame.join_players && scheduledGame.join_players > 0) {
      headerContent.push(
        `-# ${LarryEmoji.line_down} **Players Required:** ${scheduledGame.join_players}`,
      );
    }

    if (scheduledGame.next_start_at) {
      const start_at = new Date(scheduledGame.next_start_at);
      headerContent.push(
        `-# ${LarryEmoji.line_down} **Starts:** ${time(start_at, `R`)}`,
      );
    }

    const activeBotEvent = client.activeEvents.has(scheduledGame.game)
      ? client.activeEvents.get(scheduledGame.game)
      : false;
    if (activeBotEvent) {
      headerContent.push(
        `### **It is ${activeBotEvent.label}**! ${LarryEmoji.larry_gold} for playing, hosting and winning are increased.`,
      );
    }

    let maxPlayers = !scheduledGame.join_players
      ? 0
      : scheduledGame.join_players;
    maxPlayers =
      maxPlayers === 0 && help[scheduledGame.game].maxPlayers
        ? help[scheduledGame.game].maxPlayers
        : maxPlayers;

    const lobbyContainer = new ContainerBuilder()
      .setAccentColor(
        !theHost || !theHost.hex_colour || theHost.hex_colour == ``
          ? LarryColours.default
          : parseInt(`0x` + theHost.hex_colour.slice(1), 16),
      )
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(headerContent.join(`\n`)),
          )
          .setThumbnailAccessory((tn) =>
            tn.setURL(
              `${urls.web}/img/games/new/${scheduledGame.game}${!help[scheduledGame.game].gif ? `.png` : `.gif`}`,
            ),
          ),
      )
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `-# **Overview:**\n>>> ${help[scheduledGame.game].text.join(`\n`)}`,
        ),
      )
      .addSeparatorComponents((separator) => separator)
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`auto_join`)
            .setLabel(`Join`)
            .setEmoji(`👍`)
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(`auto_status`)
            .setLabel(`1/${maxPlayers && maxPlayers > 0 ? maxPlayers : `∞`}`)
            .setEmoji(`👥`)
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId(`auto_leave`)
            .setLabel(`Leave`)
            .setEmoji(`👎`)
            .setStyle(ButtonStyle.Danger),
        ),
      );

    const welcomeMsg = await theChannel.send({
      components: [lobbyContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    // it is actually a message
    welcomeMsg.commandName = scheduledGame.game;
    await scheduledGame.update({
      message_id: welcomeMsg.id,
      next_players: [scheduledGame.host_user_id],
    });

    if (!testMode) {
      try {
        const partner = await PremiumGuilds.findOne({
          where: {
            guild_id: welcomeMsg.channel.guild.id,
            end_datetime: null,
          },
        });

        const hostDisplay = await displayUser(scheduledGame.host_user_id, true);

        const actionRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Link)
            .setURL(welcomeMsg.url)
            .setLabel(`View Game`)
            .setEmoji(`👀`),
        );
        if (partner && partner.invite_link) {
          actionRow.addComponents(
            new ButtonBuilder()
              .setStyle(ButtonStyle.Link)
              .setURL(partner.invite_link)
              .setLabel(`Join Server`)
              .setEmoji(`🌐`),
          );
        } else if (welcomeMsg.channel.guild.vanityURLCode) {
          actionRow.addComponents(
            new ButtonBuilder()
              .setStyle(ButtonStyle.Link)
              .setURL(
                `https://discord.gg/${welcomeMsg.channel.guild.vanityURLCode}`,
              )
              .setLabel(`Join Server`)
              .setEmoji(`🌐`),
          );
        }
        // incase the guild is missing an icon?
        let guildThumbnail = welcomeMsg.channel.guild.iconURL({
          dynamic: true,
        });
        guildThumbnail = !guildThumbnail
          ? client.user.displayAvatarURL()
          : guildThumbnail;
        const pContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.default)
          .addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `-# A new AUTO game of...\n# ${
                    help[welcomeMsg.commandName].nicename
                      ? help[welcomeMsg.commandName].nicename.toUpperCase()
                      : welcomeMsg.commandName.toUpperCase()
                  }\n> -# Hosted by ${hostDisplay}`,
                ),
              )
              .setThumbnailAccessory((tn) =>
                tn.setURL(
                  `${urls.web}/img/games/new/${scheduledGame.game}${!help[scheduledGame.game].gif ? `.png` : `.gif`}`,
                ),
              ),
          )
          .addSeparatorComponents((separator) => separator)
          .addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `-# **${welcomeMsg.channel.guild.name}**\n> -# **Members:** ${
                    welcomeMsg.channel.guild.memberCount
                  }\n> -# **Created:** ${time(
                    welcomeMsg.channel.guild.createdAt,
                    `D`,
                  )}\n> -# **Larry Joined:** ${time(
                    new Date(welcomeMsg.channel.guild.joinedTimestamp),
                    `D`,
                  )}\n> -# **Partner:** ${
                    !partner || !partner.createdAt
                      ? LarryEmoji.cross
                      : `since ${time(partner.createdAt, `D`)}`
                  }`,
                ),
              )
              .setThumbnailAccessory((thumbnail) =>
                thumbnail.setURL(guildThumbnail),
              ),
          )

          .addSeparatorComponents((separator) => separator)
          .addActionRowComponents(actionRow);

        if (partner && partner.channel_id) {
          const partnerChannel = await client.channels.cache.get(
            channels.premiumLog,
          );

          if (partnerChannel) {
            if (partnerChannel.name !== welcomeMsg.channel.guild.name) {
              await partnerChannel.setName(welcomeMsg.channel.guild.name);
            }
            await partnerChannel.send({
              components: [pContainer],
              flags: MessageFlags.IsComponentsV2,
              allowedMentions: {},
            });
          }
        } else if (!testMode) {
          const partnerChannel = await client.channels.cache.get(
            channels.gameLogs,
          );
          if (partnerChannel) {
            await partnerChannel.send({
              components: [pContainer],
              flags: MessageFlags.IsComponentsV2,
              allowedMentions: {},
            });
          }
        } else {
          await welcomeMsg.channel.send({
            components: [pContainer],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: {},
          });
        }
      } catch (e) {
        logger.error(e, `Partner message error`);
      }
    }
  }
};

const onAutoButtonClick = async (interaction) => {
  const scheduledGame = await AutoGames.findOne({
    where: { channel_id: interaction.channel.id },
  });

  if (!scheduledGame) {
    await interaction.reply({
      content: `${LarryEmoji.skull} There is no game here.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const players = !testMode
    ? JSON.parse(scheduledGame.next_players)
    : [...scheduledGame.next_players];

  const gameMsg = await interaction.channel.messages.fetch(
    scheduledGame.message_id,
  );
  if (interaction.customId === `auto_join`) {
    // add player

    if (bannedUsers.includes(interaction.user.id)) {
      await interaction.reply({
        content: `You are blocked from using this app. You will need to [join the support server](${urls.guildInvite}) to request it be fixed.`,
        flags: MessageFlags.Ephemeral,
      });
      logger.warn(
        `Banned user ${interaction.user.id} attempted to join ${scheduledGame.game} in ${scheduledGame.channel_id}`,
      );
    } else if (players && !players.includes(interaction.user.id)) {
      // add them

      players.push(interaction.user.id);

      await scheduledGame.update({ next_players: players });

      const allPlayerUnlocks = await PlayerUnlock.findAll({
        where: {
          enabled: true,
          user_id: interaction.user.id,
        },
        include: [Unlock],
      });

      const defaultJoinMsg = `{user} has joined in the fun!`;
      const joinUnlock = allPlayerUnlocks.find(
        (u) => u.Unlock.dataValues.type === `join`,
      );

      const joinMsg =
        !allPlayerUnlocks || !joinUnlock
          ? defaultJoinMsg
          : joinUnlock.Unlock.dataValues.value;

      let maxPlayers = !scheduledGame.join_players
        ? 0
        : scheduledGame.join_players;
      maxPlayers =
        maxPlayers === 0 && help[scheduledGame.game].maxPlayers
          ? help[scheduledGame.game].maxPlayers
          : maxPlayers;

      const msg = await interaction.reply({
        content: `${LarryEmoji.check} ${joinMsg.replace(
          `{user}`,
          await displayUser(interaction.user.id),
        )}`,
      });

      gameMsg.components[0].components[3].components[1].data.label = `${players.length}/${
        maxPlayers && maxPlayers > 0 ? maxPlayers : `∞`
      }`;

      try {
        await gameMsg.edit({ components: gameMsg.components });
      } catch {
        // do nothing
      }
      setTimeout(() => {
        if (msg)
          msg.delete().catch(() => {
            logger.warn(`No message to delete.`);
          });
      }, 7000);
    } else {
      await interaction.reply({
        content: `${LarryEmoji.skull} You're already in this game.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    if (scheduledGame.join_players && scheduledGame.join_players > 0) {
      const nextPlayers = scheduledGame.next_players;

      if (nextPlayers.length >= scheduledGame.join_players) {
        // start game

        gameMsg.components[0].components.pop();
        gameMsg.components[0].components.pop();

        await gameMsg.edit({ components: gameMsg.components });
        const { startGame } = require(
          `commands/games/${scheduledGame.game}.js`,
        );

        interaction.commandName = scheduledGame.game;
        interaction.client.activeGames.set(interaction.channel.id, {
          host: scheduledGame.host_user_id,
          game: scheduledGame.game,
          players: nextPlayers,
          started: false,
          startTime: new Date(),
        });

        startGame(interaction);
      }
    }
  } else if (interaction.customId === `auto_leave`) {
    // remove player

    if (!players.includes(interaction.user.id)) {
      await interaction.reply({
        content: `${LarryEmoji.skull} You're already in this game.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    } else {
      players.splice(players.indexOf(interaction.user.id), 1);

      await scheduledGame.update({ next_players: players });

      let maxPlayers = !scheduledGame.join_players
        ? 0
        : scheduledGame.join_players;
      maxPlayers =
        maxPlayers === 0 && help[scheduledGame.game].maxPlayers
          ? help[scheduledGame.game].maxPlayers
          : maxPlayers;

      const msg = await interaction.reply({
        content: `${LarryEmoji.retreat} ${await displayUser(
          interaction.user.id,
        )} was too scared and retreated early.`,
      });

      const gameMsg = await interaction.channel.messages.fetch(
        scheduledGame.message_id,
      );

      gameMsg.components[0].components[3].components[1].data.label = `${players.length}/${
        maxPlayers && maxPlayers > 0 ? maxPlayers : `∞`
      }`;

      try {
        await gameMsg.edit({ components: gameMsg.components });
      } catch {
        // do nothing
      }
      setTimeout(() => {
        if (msg)
          msg.delete().catch(() => {
            logger.warn(`No message to delete.`);
          });
      }, 7000);
    }
  } else {
    // status

    const inGamePlayers = [];
    for (const p of players) {
      inGamePlayers.push(await displayUser(p));
    }
    await interaction.reply({
      content: `-# **Currently in Game**:\n> ${inGamePlayers.join(`, `)}`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
};

/* Check auto games
 * Part of cron or restart
 * scan times and start if needed
 * if players > needed, start
 */

const checkAutoGames = async (client) => {
  const scheduledGames = await AutoGames.findAll();

  const timedGamesToStart = scheduledGames.filter(
    (g) => g.join_schedule && g.next_start_at <= new Date(),
  );

  const playerGamesToStart = scheduledGames.filter(
    (g) =>
      g.join_players &&
      g.join_players > 0 &&
      ((!testMode && JSON.parse(g.next_players).length >= g.join_players) ||
        (testMode && [...g.next_players].length >= g.join_players)),
  );

  if (timedGamesToStart) {
    for (const scheduledGame of timedGamesToStart) {
      if (!client.activeGames.has(scheduledGame.channel_id)) {
        const theChannel = client.channels.cache.get(scheduledGame.channel_id);
        const gameMsg = await theChannel.messages.fetch(
          scheduledGame.message_id,
        );
        const hostUser = client.users.cache.get(scheduledGame.host_user_id);
        if (!gameMsg || gameMsg.components[0].components.length < 3) {
          startAutoGame(scheduledGame.channel_id, client);
        } else {
          gameMsg.components[0].components.pop();
          gameMsg.components[0].components.pop();

          await gameMsg.edit({ components: gameMsg.components });
          const { startGame } = require(
            `commands/games/${scheduledGame.game}.js`,
          );
          gameMsg.user = hostUser;
          gameMsg.commandName = scheduledGame.game;
          client.activeGames.set(scheduledGame.channel_id, {
            host: scheduledGame.host_user_id,
            game: scheduledGame.game,
            players: !testMode
              ? JSON.parse(scheduledGame.next_players)
              : [...scheduledGame.next_players],
            started: false,
            startTime: new Date(),
          });

          startGame(gameMsg);
        }
      }
    }
  }
  if (playerGamesToStart) {
    for (const scheduledGame of playerGamesToStart) {
      if (!client.activeGames.has(scheduledGame.channel_id)) {
        const theChannel = client.channels.cache.get(scheduledGame.channel_id);
        const hostUser = client.users.cache.get(scheduledGame.host_user_id);
        const gameMsg = await theChannel.messages.fetch(
          scheduledGame.message_id,
        );
        if (!gameMsg || gameMsg.components[0].components.length < 3) {
          startAutoGame(scheduledGame.channel_id, client);
        } else {
          gameMsg.components[0].components.pop();
          gameMsg.components[0].components.pop();

          await gameMsg.edit({ components: gameMsg.components });
          const { startGame } = require(
            `commands/games/${scheduledGame.game}.js`,
          );

          gameMsg.commandName = scheduledGame.game;
          gameMsg.user = hostUser;
          client.activeGames.set(scheduledGame.channel_id, {
            host: scheduledGame.host_user_id,
            game: scheduledGame.game,
            players: !testMode
              ? JSON.parse(scheduledGame.next_players)
              : [...scheduledGame.next_players],
            started: false,
            startTime: new Date(),
          });

          startGame(gameMsg);
        }
      }
    }
  }

  // look for active games
  // check if it meets requirements
  // check if a game is in the channel
  // if needed to start, start
};

module.exports = {
  scheduleGame: scheduleGame,
  getScheduledGame: getScheduledGame,
  startAutoGame: startAutoGame,
  onAutoButtonClick: onAutoButtonClick,
  checkAutoGames: checkAutoGames,
};
