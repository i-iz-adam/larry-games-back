/*
 * GENERAL commonFunctions
 * Used across everything
 */

/* Logging */
const {
  userMention,
  roleMention,
  EmbedBuilder,
  ComponentType,
  MessageFlags,
  ActivityType,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  time,
  PermissionsBitField,
  channelMention,
  ContainerBuilder,
} = require(`discord.js`);
const { Op } = require(`sequelize`);
const { urls, channels, bannedUsers, testMode } = require(`data/config`);
const { help } = require(`data/help`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const logger = require(`inc/logger.js`);

const {
  Games,
  Players,
  PremiumGuilds,
  PlayerUnlock,
  AlertChannels,
  Unlock,
  Specials,
  PlayerEasterEggs,
} = require(`inc/database.js`);
const xmasGames = [`ww`, `lg`, `codebreaker`, `rlgl`, `guess`];

const dayjs = require(`dayjs`);
const weekOfYear = require(`dayjs/plugin/weekOfYear`);

dayjs.extend(weekOfYear);

const cancelGame = async (interaction, channel_id = null) => {
  const theGame = interaction.client.activeGames.get(
    !channel_id ? interaction.channel.id : channel_id,
  );

  if (!theGame) {
    return false;
  }

  const theChannel = !channel_id
    ? interaction.channel
    : interaction.client.channels.cache.get(channel_id);

  if (channel_id && !theChannel) {
    // Just clear, no message
    interaction.client.activeGames.set(channel_id, {});
    interaction.client.activeGames.delete(channel_id);
    logger.info(`ADMIN ${interaction.user.username} CANCELLED GAME`);
    return true;
  }

  if (!theChannel) {
    return false;
  }

  if (theGame.collector) {
    theGame.collector.stop();
  }
  if (theGame.joinCollector) {
    theGame.joinCollector.stop();
  }
  if (theGame.roundCollector) {
    theGame.roundCollector.stop();
  }
  clearTimeout(theGame.remindTimer); // If there is a reminder
  clearInterval(theGame.joinTimer);
  clearTimeout(theGame.joinTimer); // If there is a join timer
  clearTimeout(theGame.timeout); // If there is a MR timer
  clearInterval(theGame.timer); // If there is a MR timer
  if (
    ((interaction.user && theGame.host !== interaction.user.id) ||
      (interaction.author && theGame.host !== interaction.author.id)) &&
    channel_id !== null &&
    interaction.channel.id !== channel_id
  ) {
    logger.info(`ADMIN ${interaction.user.username} CANCELLED GAME`);
  }
  logger.info(
    `[${theGame.game.toUpperCase()}] CANCELLED. Hosted by ${theGame.host === interaction.user.id ? theGame.host : `${interaction.user.username}(${interaction.user.id})`} IN ${theChannel.name}(${
      theChannel.id
    }) OF ${theChannel.guild.name}(${theChannel.guild.id})`,
  );
  theGame.host = false;
  interaction.client.activeGames.set(theChannel.id, {});
  interaction.client.activeGames.delete(theChannel.id);
  updateStatus(interaction.client);
  return true;
};

const setBotEvents = async (client, sendMsg = false) => {
  logger.info(`** Checking BIRTHDAYS`);
  client.activeBirthdays = []; // clear birthdays
  const today = new Date(); // Start date is today
  today.setMilliseconds(0);
  today.setMinutes(0);
  today.setSeconds(0);
  today.setHours(0);
  const allBirthdays = await Players.findAll({
    where: {
      birthday: {
        [Op.not]: null,
      },
    },
  });
  const activeBirthdays = allBirthdays.filter(
    (b) =>
      new Date(
        today.getFullYear(),
        parseInt(b.birthday.split(`-`)[1]) - 1,
        parseInt(b.birthday.split(`-`)[0]),
        0,
        0,
        0,
        0,
      ).getTime() === today.getTime(),
  );
  if (activeBirthdays && activeBirthdays.length > 0) {
    client.activeBirthdays = activeBirthdays.map((u) => u.user_id);
    if (sendMsg) {
      const displayNames = [];
      for (const user of client.activeBirthdays) {
        displayNames.push(await displayUser(user, true));
      }

      const birthdayContent = [
        `### 🎂 Happy Birthday 🎂`,
        `Today we celebrate the special day for:`,
        `- ${displayNames.join(`\n- `)}`,
        `You get **5%** more ${LarryEmoji.larry_gold} gains today.`,
      ];
      const channel = client.channels.cache.get(channels.botSpam);
      const announceContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.default)
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(birthdayContent.join(`\n`)),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(
                emojiImg(`<:Larry_excited:1413095289954369547>`),
              ),
            ),
        );
      try {
        await channel.send({
          components: [announceContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        logger.info(`Birthday announcement sent.`);
      } catch (e) {
        logger.error(e, `Send birthday message error`);
      }
    }
  }
  logger.info(`- There are ${activeBirthdays.length} birthdays today.`);
};

const gameOverContainer = (interaction, contentText = `Game Over!`) => {
  const goContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(contentText),
        )
        .setThumbnailAccessory((thumbnail) =>
          thumbnail.setURL(
            `${urls.web}/img/games/new/${interaction.commandName}${
              !help[interaction.commandName].gif ? `.png` : `.gif`
            }`,
          ),
        ),
    )
    .addSeparatorComponents((separator) => separator)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `-# **Thanks for playing!** Like this game? [Subscribe and keep the games available to everyone](<${urls.patreon}>).`,
      ),
    );

  return goContainer;
};

const gameOverEmbed = (interaction, useEvent = true) => {
  return new EmbedBuilder()
    .setTitle(`Game Over!`)
    .setThumbnail(`${urls.web}/img/gameover.gif`)
    .setColor(`Gold`)
    .setAuthor({
      name: help[interaction.commandName].nicename,
      iconURL: `${urls.web}/img/games/${
        useEvent &&
        interaction.client.activeEvents.has(`christmas`) &&
        xmasGames.includes(interaction.commandName)
          ? `xmas_`
          : `new/`
      }${interaction.commandName}${
        !help[interaction.commandName].gif ? `.png` : `.gif`
      }`,
    })
    .setFooter({
      text: `${interaction.client.user.username} • ${urls.patreon.replace(
        `https://`,
        ``,
      )}`,
      iconURL: interaction.client.user.displayAvatarURL(),
      url: urls.patreon,
    });
};

const updateBio = async (client) => {
  const playerCount = await Players.count();
  const bioContent = [
    `**${playerCount}** player${playerCount === 1 ? `` : `s`} in **${client.guilds.cache.size}** server${client.guilds.cache.size === 1 ? `` : `s`}`,
    `**Server games with types for everyone, including:**`,
    `> 🎲 Dice (3)`,
    // `> Dice Dare, Dice Attack, Hi/Lo Dice`,
    `> 🔤 Words (4)`,
    // `> Word Chain, Hangman, Acronyms Anonymous, Guessing Game`,
    `> 🔢 Numbers (2)`,
    // `> Math Race, Higher Lower`,
    `> 🥸 Mystery (2)`,
    // `> Whodunnit, Werewolf`,
    `> 🧠 Memory (3)`,
    // `> Codebreaker, Sequence, Memory`,
    `> 🤼 Combat (3)`,
    // `> Boats, Shootout, Tag, LarryGames, Rock Paper Scissors Lizard Spock`,
    `> 🍀 Push your luck (3)`,
    // `> Adventurers, Lobster Pots, Two Up`,
    `> 🏁 Speed (3)`,
    // `> Red Light Green Light, Larry Says`,
    `> ♾️ Infinity modes (8)`,
    // `> Math, Words, Higher Lower, Counting`,
    `⭐ Ideas and suggestions welcome: ${urls.guildInvite}`,
    `⭐ Keep Larry online: ${urls.patreon}`,
  ];
  try {
    await client.application.edit({ description: bioContent.join(`\n`) });
  } catch (e) {
    logger.error(e);
  }
};

const updateStatus = async (client) => {
  const trackableGames = client.activeGames.filter(
    (g) => g.game !== `infinity`,
  );
  client.user.setPresence({
    activities: [
      {
        type: ActivityType.Custom,
        name: !client.maintenance
          ? `${!trackableGames ? `0` : trackableGames.size} active game${
              trackableGames && trackableGames.size == 1 ? `` : `s`
            }・${client.guilds.cache.size} server${client.guilds.cache.size === 1 ? `` : `s`}・Become a Larry VIP! ${urls.patreon.replace(`https://`, ``)}`
          : `⚠️ PENDING RESTART ⚠️ (${!trackableGames ? `0` : trackableGames.size} active game${
              trackableGames && trackableGames.size == 1 ? `` : `s`
            })`,
      },
    ],
  });
};

const displayUser = async (
  user_id,
  ping = false,
  showTitle = true,
  showFlair = true,
) => {
  try {
    const { client } = require(`../index.js`);
    const user = !user_id ? false : await client.users.fetch(user_id);
    if (!user) {
      return !ping ? `\`<UNKNOWN USER ${user_id}>\`` : userMention(user_id);
    }

    const allFlair = await PlayerUnlock.findAll({
      where: {
        enabled: true,
        user_id: user_id,
      },
      include: [Unlock],
    });

    const activeFlair = allFlair.find(
      (q) => q.Unlock.type === `flair` || q.Unlock.type === `display`,
    );

    const playerFlair =
      !activeFlair || !activeFlair.Unlock ? null : activeFlair.Unlock.value;

    const playerSpecial = await Specials.findOne({
      where: { user_id: user_id },
    });
    return `${!playerFlair || !showFlair ? `` : playerFlair}${!ping ? `\`${user.username}\`` : userMention(user_id)}${
      !showTitle || !playerSpecial || !playerSpecial.title
        ? ``
        : ` [${playerSpecial.title}](<${urls.patreon}>)`
    }`;
  } catch {
    return user_id;
  }
};

const sendHostMsg = async (
  interaction,
  startGame,
  options = {},
  allowJoin = true,
  useEvent = true,
) => {
  if (interaction.user.bot) return;

  const partner = await PremiumGuilds.findOne({
    where: {
      guild_id: interaction.channel.guild.id,
      end_datetime: null,
    },
  });

  const gameTimer = async (length = 0) => {
    const fullLength = 15;
    let iconString = `### `;
    for (let c = 0; c < fullLength; c++) {
      if (c !== length) {
        iconString += LarryEmoji.line;
      } else if (length === fullLength) {
        iconString += `<a:Larry_drink:1413099876807344148>`;
      } else {
        iconString +=
          length % 2 === 0
            ? `<:Larry_excited:1413095289954369547>`
            : `<:Larry_cartwheel:1413098626607218708>`;
      }
    }
    return iconString;
  };

  try {
    const theGame = interaction.client.activeGames.get(interaction.channel.id);
    const [theHost] = await Players.findOrCreate({
      where: { user_id: interaction.user.id },
    });
    if (theGame && theGame !== undefined && theGame.players.length > 0) {
      const content = `${LarryEmoji.warn} There is already an active game here. Either wait for it to end or use the </cancel:1219554407717404743> command.`;

      await interaction.reply({
        content: content,
        flags: MessageFlags.Ephemeral,
      });

      return;
    } else if (
      !interaction.guild.members.me
        .permissionsIn(interaction.channel)
        .has([
          PermissionsBitField.Flags.ViewChannel,
          PermissionsBitField.Flags.SendMessages,
          PermissionsBitField.Flags.EmbedLinks,
          PermissionsBitField.Flags.AddReactions,
          PermissionsBitField.Flags.UseExternalEmojis,
          PermissionsBitField.Flags.AttachFiles,
        ])
    ) {
      await interaction.client.users.send(
        interaction.user.id,
        `${
          LarryEmoji.warn
        } I do not have sufficient permissions to start a game in ${channelMention(
          interaction.channel.id,
        )}. Minimum permissions needed to run all games properly: \`VIEW_CHANNEL\`, \`SEND_MESSAGES\`, \`EMBED_LINKS\`, \`ADD_REACTIONS\`, \`USE_EXTERNAL_EMOJIS\`, \`ATTACH_FILES\``,
      );
      return;
    } else {
      if (!interaction.client.activeGames.has(interaction.channel.id)) {
        // Incase it's already set
        interaction.client.activeGames.set(interaction.channel.id, {});
      }

      const theGame = interaction.client.activeGames.get(
        interaction.channel.id,
      );

      theGame.start = new Date();

      theGame.players =
        testMode || channels.test.includes(interaction.channel.id)
          ? [interaction.user.id, `1018152340672479322`, `1052123878752792587`]
          : [interaction.user.id];
      theGame.host = interaction.user.id;
      theGame.game = interaction.commandName;
      theGame.started = false;

      updateStatus(interaction.client);

      const maxPlayers =
        !interaction ||
        !interaction.options ||
        !interaction.options.getInteger(`max_players`) ||
        interaction.options.getInteger(`max_players`) >
          help[interaction.commandName].maxPlayers
          ? help[interaction.commandName].maxPlayers
          : interaction.options.getInteger(`max_players`);

      theGame.startIn =
        interaction.options && interaction.options.getInteger(`start_in`)
          ? interaction.options.getInteger(`start_in`)
          : 1; // Default start time
      theGame.startIn = options.startsIn
        ? parseFloat(options.startsIn)
        : theGame.startIn;
      theGame.startIn = theGame.startIn * 60; // Convert to seconds

      const gameCount = await Games.count({
        where: { game: interaction.commandName },
      });

      const imgIsGif =
        help[interaction.commandName] && help[interaction.commandName].gif
          ? help[interaction.commandName].gif
          : false;

      const thumbnail = `${urls.web}/img/games/${
        useEvent &&
        interaction.client.activeEvents.has(`christmas`) &&
        xmasGames.includes(interaction.commandName)
          ? `xmas_` + interaction.commandName
          : `new/` + interaction.commandName
      }${!imgIsGif ? `.png` : `.gif`}`;

      const wavePlayers = {};
      const gameButtons = {
        join: new ButtonBuilder()
          .setCustomId(`join`)
          .setLabel(`Join`)
          .setEmoji(`👍`)
          .setStyle(ButtonStyle.Success),
        status: new ButtonBuilder()
          .setCustomId(`status`)
          .setLabel(
            `${theGame.players.length}/${
              maxPlayers && maxPlayers > 0 ? maxPlayers : `∞`
            }`,
          )
          .setEmoji(`👥`)
          .setStyle(ButtonStyle.Secondary),
        leave: new ButtonBuilder()
          .setCustomId(`leave`)
          .setLabel(`Leave`)
          .setEmoji(`👎`)
          .setStyle(ButtonStyle.Danger),
        rules: new ButtonBuilder()
          .setCustomId(`help`)
          .setLabel(`Help`)
          .setEmoji(`📚`)
          .setStyle(ButtonStyle.Secondary),
        wave: new ButtonBuilder()
          .setCustomId(`wave`)
          .setLabel(`I'm here`)
          .setEmoji(`👋`)
          .setStyle(ButtonStyle.Secondary),
        start: new ButtonBuilder()
          .setCustomId(`start`)
          .setLabel(`Host start`)
          .setEmoji(`⏱️`)
          .setStyle(ButtonStyle.Primary),
      };
      const now = new Date();
      now.setSeconds(now.getSeconds() + theGame.startIn); // For countdown reminder
      const test = new ContainerBuilder().setAccentColor(
        !theHost || !theHost.hex_colour || theHost.hex_colour == ``
          ? LarryColours.default
          : parseInt(`0x` + theHost.hex_colour.slice(1), 16),
      );

      const channelAlerts = await AlertChannels.findOne({
        where: { guild_id: interaction.channel.guild.id },
      });

      const headerContent = [
        `-# ${
          channelAlerts &&
          channelAlerts.alert_role &&
          channelAlerts.alert_role !== ``
            ? roleMention(channelAlerts.alert_role) + `, `
            : ``
        }**A new game of:**`,
        `### ${
          useEvent &&
          interaction.client.activeEvents.has(`christmas`) &&
          xmasGames.includes(interaction.commandName)
            ? `[FESTIVE](https://google.com/?s=christmas) `
            : ``
        }${help[interaction.commandName].nicename}`,
        `-# ${LarryEmoji.line_down} **Game number:** ${(gameCount + 1).toLocaleString(`en-US`)}`,
        `-# ${LarryEmoji.line_down} **Hosted by:** ${await displayUser(interaction.user.id, true)}`,
        `-# ${LarryEmoji.line_down} **Starts:** ${time(now, `R`)}`,
      ];
      if (partner) {
        headerContent.push(`-# ${LarryEmoji.line_down} **Premium:** Enabled`);
      }

      if (
        help[interaction.commandName].minPlayers &&
        help[interaction.commandName].minPlayers > 0
      ) {
        headerContent.push(
          `-# ${LarryEmoji.line_down} **Players Required:** ${
            help[interaction.commandName].minPlayers
          }${maxPlayers && maxPlayers > 0 ? `-` + maxPlayers + `` : `+`}`,
        );
      }

      if (interaction.options) {
        for (const o of interaction.options._hoistedOptions) {
          headerContent.push(
            `-# ${LarryEmoji.line_down} **${ucWords(o.name)}**: ${o.value}`,
          );
        }
      }

      const activeBotEvent = interaction.client.activeEvents.has(
        interaction.commandName,
      )
        ? interaction.client.activeEvents.get(interaction.commandName)
        : false;
      if (activeBotEvent) {
        headerContent.push(
          `### **It is ${activeBotEvent.label}**! ${LarryEmoji.larry_gold} for playing, hosting and winning are increased.`,
        );
      }

      const footText = [await gameTimer(0)];

      const command = interaction.client.commands.get(interaction.commandName);
      if (command && command.inTesting && command.inTesting === true) {
        footText.push(
          ``,
          `_NOTE: This game is still in testing and may not work correctly. Any issues, please report them in the [Larry Games Support Server](<${urls.guildInvite}>)_`,
        );
      }

      test
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(headerContent.join(`\n`)),
            )
            .setThumbnailAccessory((tn) => tn.setURL(thumbnail)),
        )
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **Overview:**\n${LarryEmoji.line_down} ${help[interaction.commandName].text.join(`\n${LarryEmoji.line_down} `)}${allowJoin ? `` : `\n-# _Click 'I'm here' to say you're ready and to be alerted when the game is about to start. Click again to remove the alert._`}`,
          ),
        );

      if (allowJoin) {
        test.addActionRowComponents((actionRow) =>
          actionRow.setComponents(
            gameButtons.join,
            gameButtons.status,
            gameButtons.leave,
            gameButtons.start,
          ),
        );
      } else {
        test.addActionRowComponents((actionRow) =>
          actionRow.setComponents(gameButtons.start, gameButtons.wave),
        );
      }

      test.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(footText.join(`\n`)),
      );

      if (interaction && !interaction.replied) {
        await interaction.reply({
          components: [test],
          flags: MessageFlags.IsComponentsV2,
          withResponse: true,
        });
      } else if (interaction && interaction.replied) {
        // await interaction.fetchReply();
        try {
          await interaction.editReply({
            components: [test],
          });
          return;
        } catch (e) {
          logger.warn(e);
        }
      }

      const welcomeMsg = await interaction.fetchReply();

      if (!testMode) {
        try {
          const hostDisplay = await displayUser(interaction.user.id, true);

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
          } else if (interaction.channel.guild.vanityURLCode) {
            actionRow.addComponents(
              new ButtonBuilder()
                .setStyle(ButtonStyle.Link)
                .setURL(
                  `https://discord.gg/${interaction.channel.guild.vanityURLCode}`,
                )
                .setLabel(`Join Server`)
                .setEmoji(`🌐`),
            );
          }
          // incase the guild is missing an icon?
          let guildThumbnail = interaction.channel.guild.iconURL({
            dynamic: true,
          });
          guildThumbnail = !guildThumbnail
            ? interaction.client.user.displayAvatarURL()
            : guildThumbnail;
          const pContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.default)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `-# A new game of...\n# ${
                      useEvent &&
                      interaction.client.activeEvents.has(`christmas`) &&
                      xmasGames.includes(interaction.commandName)
                        ? `[FESTIVE](https://google.com/?s=christmas) `
                        : ``
                    }${
                      help[interaction.commandName].nicename
                        ? help[interaction.commandName].nicename.toUpperCase()
                        : interaction.commandName.toUpperCase()
                    }\n> -# Hosted by ${hostDisplay}\n> -# Starts ${time(now, `R`)}`,
                  ),
                )
                .setThumbnailAccessory((tn) => tn.setURL(thumbnail)),
            )
            .addSeparatorComponents((separator) => separator)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `-# **${
                      interaction.channel.guild.name
                    }**\n> -# **Members:** ${
                      interaction.channel.guild.memberCount
                    }\n> -# **Created:** ${time(
                      interaction.channel.guild.createdAt,
                      `D`,
                    )}\n> -# **Larry Joined:** ${time(
                      new Date(interaction.channel.guild.joinedTimestamp),
                      `D`,
                    )}${
                      !partner || !partner.createdAt
                        ? ``
                        : `\n> -# **Partner:** since ` +
                          time(partner.createdAt, `D`)
                    }`,
                  ),
                )
                .setThumbnailAccessory((thumbnail) =>
                  thumbnail.setURL(guildThumbnail),
                ),
            )

            .addSeparatorComponents((separator) => separator)
            .addActionRowComponents(actionRow);

          if (partner) {
            const partnerChannel = await interaction.client.channels.cache.get(
              channels.premiumLog,
            );

            await partnerChannel.send({
              components: [pContainer],
              flags: MessageFlags.IsComponentsV2,
              allowedMentions: {},
            });
          } else {
            const partnerChannel = await interaction.client.channels.cache.get(
              channels.gameLogs,
            );
            if (partnerChannel) {
              await partnerChannel.send({
                components: [pContainer],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: {},
              });
            }
          }
        } catch (e) {
          logger.error(e, `Partner message error`);
        }
      }
      theGame.reminderSent = false;

      const sendReminder = async () => {
        const pingPlayers = [];
        if (Object.keys(wavePlayers).length > 0) {
          for (const player of Object.keys(wavePlayers)) {
            pingPlayers.push(await displayUser(player, true));
          }
        }

        const remindContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.default)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `# ${
                useEvent &&
                interaction.client.activeEvents.has(`christmas`) &&
                xmasGames.includes(interaction.commandName)
                  ? `[FESTIVE](https://google.com/?s=christmas) `
                  : ``
              }${
                help[interaction.commandName].nicename
                  ? help[interaction.commandName].nicename
                  : interaction.commandName.toUpperCase()
              }\n${
                !theGame.reminderSent ||
                !channelAlerts ||
                !channelAlerts.alert_role
                  ? ``
                  : roleMention(channelAlerts.alert_role)
              }${
                !theGame.reminderSent || pingPlayers.length < 1
                  ? ``
                  : `, ` + pingPlayers.join(`, `)
              }\n> Starting ${time(now, `R`)}`,
            ),
          )
          .addActionRowComponents((actionRow) =>
            actionRow.setComponents(
              new ButtonBuilder()
                .setStyle(ButtonStyle.Link)
                .setLabel(`View Lobby`)
                .setURL(welcomeMsg.url),
            ),
          );

        await interaction.channel.send({
          components: [remindContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        if (theGame && !theGame.reminderSent) {
          theGame.reminderSent = true;
          theGame.remindTimer = setTimeout(
            sendReminder,
            (theGame.startIn * 1000) / 2 - 10000,
          );
        }
      };

      theGame.remindTimer = setTimeout(
        sendReminder,
        (theGame.startIn * 1000) / 2,
      );

      const timeoutInterval = (theGame.startIn * 1000) / 15;
      let timeoutLength = 14;
      const updateTimer = async () => {
        const iconString = await gameTimer(15 - timeoutLength);
        if (iconString.length > 0) {
          test.components[test.components.length - 1].setContent(iconString);
          timeoutLength--;
          try {
            await welcomeMsg.edit({ components: [test] });
            theGame.joinTimer = setTimeout(updateTimer, timeoutInterval);
          } catch (err) {
            // couldn't edit
            logger.warn(err);
          }
        }
      };
      theGame.joinTimer = setTimeout(updateTimer, timeoutInterval);

      // Do stuff before returning players

      theGame.joinCollector =
        interaction.channel.createMessageComponentCollector({
          componentType: ComponentType.Button,
          time: theGame.startIn * 1000,
        });

      theGame.joinCollector.on(`collect`, async (i) => {
        // Do stuff

        if (!theGame) return;
        if (i.customId === `wave`) {
          if (bannedUsers.includes(i.user.id)) {
            await i.reply({
              content: `You are blocked from using this app. You will need to [join the support server](${urls.guildInvite}) to request it be fixed.`,
              flags: MessageFlags.Ephemeral,
            });
            logger.warn(
              `Banned user ${i.user.id} attempted to join ${interaction.commandName}`,
            );
          } else {
            if (!Object.keys(wavePlayers).includes(i.user.id)) {
              await i.reply({
                content: `👋 ${await displayUser(i.user.id)} waves.`,
              });
            }
            wavePlayers[i.user.id] = !wavePlayers[i.user.id] ? true : false;
          }
        } else if (i.customId === `start`) {
          // check if host and end collector
          if (i.user.id !== theGame.host) {
            await i.reply({
              content: `${LarryEmoji.skull} Only the host can do this.`,
              flags: MessageFlags.Ephemeral,
            });
          } else {
            if (!i) return;
            await i.reply({
              content: `${LarryEmoji.check} Starting game early...`,
              flags: MessageFlags.Ephemeral,
            });
            theGame.joinCollector.stop();
          }
        } else if (i.customId == `status`) {
          // List the players
          const inGamePlayers = [];
          for (const p of theGame.players) {
            inGamePlayers.push(await displayUser(p));
          }
          await i.reply({
            content: `-# **Currently in Game**:\n> ${inGamePlayers.join(`, `)}`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        } else if (i.customId == `join`) {
          // Attempting to join
          try {
            if (bannedUsers.includes(i.user.id)) {
              await i.reply({
                content: `You are blocked from using this app. You will need to [join the support server](${urls.guildInvite}) to request it be fixed.`,
                flags: MessageFlags.Ephemeral,
              });
              logger.warn(
                `Banned user ${i.user.id} attempted to join ${interaction.commandName}`,
              );
            } else if (!theGame.players.includes(i.user.id)) {
              if (
                maxPlayers &&
                maxPlayers > 0 &&
                theGame.players.length >= maxPlayers
              ) {
                await i.reply({
                  content: `${LarryEmoji.warn} Sorry, this game is full.`,
                  flags: MessageFlags.Ephemeral,
                });
                return;
              } else {
                theGame.players.push(i.user.id);

                const allPlayerUnlocks = await PlayerUnlock.findAll({
                  where: {
                    enabled: true,
                    user_id: i.user.id,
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
                if (i) {
                  await i.reply({
                    content: `${LarryEmoji.check} ${joinMsg.replace(
                      `{user}`,
                      await displayUser(i.user.id),
                    )}`,
                  });

                  gameButtons.status.setLabel(
                    `${theGame.players.length}/${
                      maxPlayers && maxPlayers > 0 ? maxPlayers : `∞`
                    }`,
                  );
                  test.components[2].setComponents(
                    gameButtons.join,
                    gameButtons.status,
                    gameButtons.leave,
                    gameButtons.start,
                  );
                  try {
                    await welcomeMsg.edit({ components: [test] });
                  } catch {
                    // do nothing
                  }
                  setTimeout(() => {
                    if (i) i.deleteReply();
                  }, 7000);
                }
              }
            } else {
              await i.reply({
                content: `${LarryEmoji.skull} You're already in the game.`,
                flags: MessageFlags.Ephemeral,
              });

              return;
            }
          } catch (e) {
            logger.warn(e);
          }
        } else if (i.customId == `leave`) {
          // Attempting to leave
          if (!theGame.players.includes(i.user.id)) {
            await i.reply({
              content: `${LarryEmoji.skull} You are not in the game`,
              flags: MessageFlags.Ephemeral,
            });
            return;
          } else {
            theGame.players.splice(theGame.players.indexOf(i.user.id), 1);

            await i.reply({
              content: `${LarryEmoji.retreat} ${await displayUser(
                i.user.id,
              )} was too scared and retreated early.`,
            });
            gameButtons.status.setLabel(
              `${theGame.players.length}/${
                maxPlayers && maxPlayers > 0 ? maxPlayers : `∞`
              }`,
            );
            test.components[2].setComponents(
              gameButtons.join,
              gameButtons.status,
              gameButtons.leave,
              gameButtons.start,
            );
            try {
              await welcomeMsg.edit({ components: [test] });
            } catch {
              // do nothing
            }
            setTimeout(() => {
              if (i) i.deleteReply();
            }, 8000);
          }
        }
      });

      theGame.joinCollector.on(`end`, async () => {
        // At the end, just send a list of the players
        clearInterval(theGame.joinTimer);
        clearTimeout(theGame.joinTimer);
        clearTimeout(theGame.remindTimer);
        if (
          theGame.players &&
          theGame.players > 0 &&
          theGame.players.length < help[interaction.commandName].minPlayers
        ) {
          // Min players not met

          const endHeaderContent = [
            `**${
              useEvent &&
              interaction.client.activeEvents.has(`christmas`) &&
              xmasGames.includes(interaction.commandName)
                ? `[FESTIVE](https://google.com/?s=christmas) `
                : ``
            }${help[interaction.commandName].nicename}** cancelled.`,
            `-# Not enough players joined 😭`,
          ];

          const updatedContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.default)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(endHeaderContent.join(`\n`)),
                )
                .setThumbnailAccessory((tn) => tn.setURL(thumbnail)),
            );
          theGame.started = true;
          if (welcomeMsg) {
            try {
              await welcomeMsg.edit({
                components: [updatedContainer],
              });
            } catch (e) {
              logger.warn(e, `Could not edit lobby message after join end`);
            }
          }

          const logMessage = `[${interaction.commandName.toUpperCase()}] ABANDONED. By ${
            interaction.user.username
          }(${interaction.user.id}) IN ${
            interaction.channel && interaction.channel.name
              ? interaction.channel.name
              : `Direct Message`
          }(${interaction.channel.id}) OF ${interaction.channel.guild.name}(${
            interaction.channel.guild.id
          })`;
          logger.warn(logMessage);
          const lChannel = await interaction.client.channels.cache.get(
            channels.commands,
          );
          if (lChannel) lChannel.send(`\`${logMessage}\``);
          endGame(interaction);
          return;
        } else {
          const elseheaderContent = [
            `-# **Game started:**`,
            `### **${
              useEvent &&
              interaction.client.activeEvents.has(`christmas`) &&
              xmasGames.includes(interaction.commandName)
                ? `[FESTIVE](https://google.com/?s=christmas) `
                : ``
            }${help[interaction.commandName].nicename}**`,
            `-# ${LarryEmoji.line_down} **Game number:** ${(
              gameCount + 1
            ).toLocaleString(`en-US`)}`,
            `-# ${LarryEmoji.line_down} **Hosted by:** ${await displayUser(interaction.user.id, true)}`,
          ];
          if (interaction.options) {
            for (const o of interaction.options._hoistedOptions) {
              elseheaderContent.push(
                `-# ${LarryEmoji.line_down} **${ucWords(o.name)}**: ${o.value}`,
              );
            }
          }

          const updatedContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.default)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(elseheaderContent.join(`\n`)),
                )
                .setThumbnailAccessory((tn) => tn.setURL(thumbnail)),
            )
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `-# **Overview:**\n${LarryEmoji.line_down} ${help[interaction.commandName].text.join(`\n${LarryEmoji.line_down} `)}`,
              ),
            );

          theGame.started = true;
          try {
            await welcomeMsg.edit({
              components: [updatedContainer],
            });
          } catch {
            // do nothing
          }
          if (
            interaction.client.activeGames.has(interaction.channel.id) &&
            theGame.host !== false
          ) {
            theGame.startTime = new Date();
            startGame(interaction);
          }
        }
      });
    }
  } catch (e) {
    await interaction.client.activeGames.delete(interaction.channel.id);
    logger.error(e, `Game delete error`);
  }
};

const endGame = async (interaction, useEvent = true) => {
  // Save the game in the database
  // Ping the host if needed
  const { getScheduledGame, startAutoGame } = require(`inc/autoGames.js`);
  const { giveCoin } = require(`inc/larryCoin`);
  if (
    interaction.client.activeGames &&
    interaction.client.activeGames.has(interaction.channel.id)
  ) {
    const gameData = interaction.client.activeGames.get(interaction.channel.id);
    if (
      gameData &&
      gameData.players &&
      (!help[interaction.commandName].minPlayers ||
        gameData.players.length >= help[interaction.commandName].minPlayers)
    ) {
      try {
        gameData.endTime = new Date();

        await Games.create({
          channel_id: interaction.channel.id,
          guild_id: interaction.channel.guild.id,
          game: interaction.commandName,
          game_host: interaction.user.id,
          game_players: gameData.players,
          game_winners: !gameData.winners ? null : gameData.winners,
          game_data: !gameData.game_data ? null : gameData.game_data, // Store extra data for specific game
        });

        const allPlayers = await Players.findAll().catch((dbErr) =>
          logger.error(dbErr, `Find all players error`),
        );
        const usersToCreateData = gameData.players.filter(
          (p) => !allPlayers.find((a) => p === a.user_id),
        );

        const usersToCreate = [];
        for (const p of usersToCreateData) {
          usersToCreate.push({ user_id: p });
        }

        if (usersToCreate && usersToCreate.length > 0) {
          await Players.bulkCreate(usersToCreate).catch((dbErr) =>
            logger.error(dbErr, `Bulk create players error`),
          );
        }
      } catch (e) {
        logger.error(e, `Store game data error`);
      }

      const aCommands = await interaction.client.application.commands.fetch();

      const cmds = {
        cmd: aCommands.findKey((c) => c.name == interaction.commandName),
        profile: aCommands.findKey((c) => c.name == `profile`),
        store: aCommands.findKey((c) => c.name == `store`),
      };

      if (interaction.commandName) {
        // If the channel is not auto games channel, send the host message
        const diff = gameData.endTime.getTime() - gameData.startTime.getTime();

        const ss = Math.floor(diff / 1000) % 60;
        const mm = Math.floor(diff / 1000 / 60) % 60;
        const hh = Math.floor(diff / 1000 / 60 / 60);
        const ggContent = [];
        const allPlayerUnlocks = await PlayerUnlock.findAll({
          where: {
            enabled: true,
            user_id: {
              [Op.in]: gameData.players,
            },
          },
          include: [Unlock],
        }).catch((e) => {
          logger.error(e, `Get unlocks error.`);
        });
        if (interaction.user.id !== interaction.client.user.id) {
          // This is incase it was an automatic game
          // Keep for now.

          // Get all unlocks to speed up stuff

          if (gameData.winners && gameData.winners.length > 0) {
            try {
              for (const winner of gameData.winners) {
                // let winner = gameData.winners[winner_key];
                const playerQuote = allPlayerUnlocks.find(
                  (pu) =>
                    pu.enabled == true &&
                    pu.user_id == winner &&
                    pu.Unlock &&
                    pu.Unlock.dataValues &&
                    pu.Unlock.dataValues.type == `quote`,
                );
                if (
                  playerQuote &&
                  playerQuote.Unlock &&
                  playerQuote.Unlock.dataValues
                ) {
                  interaction.channel.send(
                    `> _${
                      playerQuote.Unlock.dataValues.value
                    }_\n> -# -${await displayUser(winner, false)}`,
                    ``,
                  );
                }
              }
            } catch (e) {
              logger.error(e, `Winner quote error`);
            }
          }

          ggContent.push(
            `${!(await getScheduledGame(interaction.channel.id)) ? `${await displayUser(interaction.user.id, true)}, your` : `Scheduled `} game of **${
              useEvent &&
              interaction.client.activeEvents.has(`christmas`) &&
              xmasGames.includes(interaction.commandName)
                ? `[FESTIVE](https://google.com/?s=christmas) `
                : ``
            }${
              help[interaction.commandName].nicename
                ? help[interaction.commandName].nicename
                : interaction.commandName
            }** ended after \`${hh && hh > 0 ? hh + `h` : ``}${
              mm && mm > 0 ? mm + `m` : ``
            }${ss && ss > 0 ? ss + `s` : ``}\`.`,
          );
        }
        ggContent.push(
          ``,
          `-# **What now?**`,
          `-# ${LarryEmoji.line_down} · </${interaction.commandName}:${cmds.cmd}> to play again,`,
          `-# ${LarryEmoji.line_down} · </store:${cmds.store}> to spend ${LarryEmoji.larry_gold} on customisations`,
          `-# ${LarryEmoji.line_down} · </profile:${cmds.profile}> to view your profile and enable customisations.`,
        );

        const ggContainer = new ContainerBuilder().setAccentColor(
          LarryColours.default,
        );
        ggContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(ggContent.join(`\n`)),
            )
            .setButtonAccessory((button) =>
              button
                .setCustomId(`gg`)
                .setLabel(`Click me`)
                .setStyle(ButtonStyle.Secondary),
            ),
        );

        const ggMsg = await interaction.channel.send({
          components: [ggContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        const ggCollected = [];
        const ggAllowed = [];

        const clickMessages = [
          `You've already clicked this.`,
          `Do it again. I dare you!`,
          `I double dare you!`,
          `You really love this don't you?`,
          `Ok, fine. Have **10** ${LarryEmoji.larry_gold}`,
        ];

        const ggClicks = {};
        for (let p = 0; p < gameData.players.length; p++) {
          ggAllowed.push(gameData.players[p]);
        }
        const ggFilter = (i) =>
          ggAllowed.includes(i.user.id) &&
          // !ggCollected.includes(i.user.id) &&
          i.customId === `gg`;

        const ggCollector = ggMsg.createMessageComponentCollector({
          ggFilter,
          componentType: ComponentType.Button,
          time: !testMode ? 15000 : 5000,
        });
        ggCollector.on(`collect`, async (i) => {
          if (!ggAllowed.includes(i.user.id)) {
            i.reply({
              content: `You were not in the game.`,
              flags: MessageFlags.Ephemeral,
            });
            return;
          } else if (i.customId === `gg`) {
            if (!ggCollected.includes(i.user.id)) {
              ggCollected.push(i.user.id);
              ggClicks[i.user.id] = 0;
              await giveCoin([i.user.id], 1, interaction.guild.id);
              const playerQuote = allPlayerUnlocks.find(
                (pu) =>
                  pu.enabled == true &&
                  pu.user_id == i.user.id &&
                  pu.Unlock &&
                  pu.Unlock.dataValues &&
                  pu.Unlock.dataValues.type == `gg`,
              );

              const ggIcon =
                !playerQuote ||
                !playerQuote.Unlock ||
                !playerQuote.Unlock.dataValues.value
                  ? `**ＧＧ**`
                  : playerQuote.Unlock.dataValues.value;
              i.reply(
                `${await displayUser(i.user.id, true)} says ${
                  !testMode ? ggIcon : `ＧＧ`
                }`,
              );
            } else {
              i.reply({
                content: clickMessages[ggClicks[i.user.id]],
                flags: MessageFlags.Ephemeral,
              });

              ggClicks[i.user.id] = ggClicks[i.user.id] + 1;
              if (ggClicks[i.user.id] >= clickMessages.length) {
                // eslint-disable-next-line no-unused-vars
                const [easterEgg, created] =
                  await PlayerEasterEggs.findOrCreate({
                    where: {
                      user_id: i.user.id,
                      ee_name: `click-me`,
                    },
                  });
                if (created) {
                  const secretUnlocked = require(`inc/secretUnlocked.js`);
                  const amount = await secretUnlocked(`click-me`, interaction);

                  await giveCoin([i.user.id], amount, interaction.guild.id);
                }
              }
            }
          }
        });
        ggCollector.on(`end`, async () => {
          let ggText =
            ggCollected.length == ggAllowed.length
              ? `**EVERYONE** loved to play. What a great bunch you all are `
              : `Only **${ggCollected.length}** of **${ggAllowed.length}** said **GG**... what happened to the rest?`;
          let ggIcon =
            ggCollected.length == ggAllowed.length
              ? `https://cdn.discordapp.com/emojis/1413099214585593997.gif`
              : `https://cdn.discordapp.com/emojis/1413446347327279145.gif`;

          ggText =
            ggCollected.length == 0
              ? `Apparently nobody had fun? Well, that's a bit sad`
              : ggText;
          ggIcon =
            ggCollected.length == 0
              ? `https://cdn.discordapp.com/emojis/1413445102025572422.gif`
              : ggIcon;

          const endContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.default)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(ggContent.join(`\n`)),
            )
            .addSeparatorComponents((separator) => separator)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(ggText),
                )
                .setThumbnailAccessory((thumbnail) => thumbnail.setURL(ggIcon)),
            );
          try {
            ggMsg.edit({ components: [endContainer] });
          } catch (mErr) {
            logger.warn(mErr);
          }

          try {
            if (gameData.winners && gameData.winners.length > 0) {
              await giveCoin(gameData.winners, 1, interaction.guild.id);
            }
            await giveCoin([interaction.user.id], 5, interaction.guild.id);
            const logMessage = `[${interaction.commandName.toUpperCase()}] ENDED. By ${
              interaction.user.username
            }(${interaction.user.id}) in ${
              interaction.channel && interaction.channel.name
                ? interaction.channel.name
                : `Direct Message`
            }(${interaction.channel.id}) of ${interaction.channel.guild.name}(${
              interaction.channel.guild.id
            })`;
            logger.info(logMessage);

            const lChannel = await interaction.client.channels.cache.get(
              channels.commands,
            );
            if (lChannel) lChannel.send(`\`${logMessage}\``);
          } catch (e) {
            logger.error(e, `End game actions error`);
          }
          // DELETE THE GAME DATA

          const gameInEvent = interaction.client.activeEvents.find(
            (e) => e.games && e.games.includes(interaction.commandName),
          );
          if (gameInEvent) {
            const { updateEventCount } = require(`inc/eventManager.js`);
            await updateEventCount(gameInEvent.key, gameData.players);
          }
          try {
            interaction.client.activeGames.set(interaction.channel.id, {});

            interaction.client.activeGames.delete(interaction.channel.id);
          } catch (e) {
            logger.error(e, `Game delete error`);
          }
          updateStatus(interaction.client);

          if (getScheduledGame(interaction.channel.id)) {
            startAutoGame(interaction.channel.id, interaction.client);
          }
        });
      }
    } else {
      // it was not enough players, so we just delete the game
      try {
        // gameData = {};
        interaction.client.activeGames.set(interaction.channel.id, {});
        // delete gameData;
        interaction.client.activeGames.delete(interaction.channel.id);
      } catch (e) {
        logger.error(e, `Game delete error`);
      }
      updateStatus(interaction.client);
    }
  } else {
    // no game
  }
};

const zeroPad = (oNum, places = 1, symbol = ` `, reverse = false) => {
  const num = !oNum ? 0 : oNum;
  const theString = String(num.toLocaleString(`en-US`));
  if (!reverse) {
    return theString.length <= places
      ? theString.padStart(places, symbol)
      : theString.slice(0, places);
  } else {
    return theString.length <= places
      ? theString.padEnd(places, symbol)
      : theString.slice(0, places);
  }
};

const calcTime = (
  firstHours,
  firstMinutes,
  secondHours,
  secondMinutes,
  type = `+`,
) => {
  // let firstTime = first.split(":"); //We now have [hours,minutes]
  // let secondTime = second.split(":"); //We now have [hours,minutes]

  const resultTime = new Date();
  resultTime.setHours(firstHours);
  resultTime.setMinutes(firstMinutes);

  if (type != `-`) {
    resultTime.setHours(resultTime.getHours() + secondHours);
    resultTime.setMinutes(resultTime.getMinutes() + secondMinutes);
  } else {
    resultTime.setHours(resultTime.getHours() - secondHours);
    resultTime.setMinutes(resultTime.getMinutes() - secondMinutes);
  }

  return `${zeroPad(resultTime.getHours(), 2, `0`)}:${zeroPad(
    resultTime.getMinutes(),
    2,
    `0`,
  )}`;
};

const dSort = (a, b) => {
  if (a > b) return +1;
  if (a < b) return -1;
  return 0;
};

const shuffle = (array) => {
  let currentIndex = array.length,
    randomIndex;

  // While there remain elements to shuffle.
  while (currentIndex != 0) {
    // Pick a remaining element.
    randomIndex = Math.floor(Math.random() * currentIndex);
    currentIndex--;

    // And swap it with the current element.
    [array[currentIndex], array[randomIndex]] = [
      array[randomIndex],
      array[currentIndex],
    ];
  }

  return array;
};

const ucWords = (string) => {
  const newString = string.replaceAll(`_`, ` `);
  const theWords = newString.split(` `);
  const returnWords = [];
  theWords.forEach((word) =>
    returnWords.push(word[0].toUpperCase() + word.substring(1)),
  );
  return returnWords.join(` `);
};

const emojiImg = (emoji) => {
  const emojiArray = emoji.split(`:`);

  return `https://cdn.discordapp.com/emojis/${!emojiArray[2] ? emoji : emojiArray[2].replace(`>`, ``)}.${emojiArray[0].toLowerCase().includes(`a`) ? `gif` : `png`}`;
};

const romanise = (num) => {
  const lookup = {
    M: 1000,
    CM: 900,
    D: 500,
    CD: 400,
    C: 100,
    XC: 90,
    L: 50,
    XL: 40,
    X: 10,
    IX: 9,
    V: 5,
    IV: 4,
    I: 1,
  };
  let roman = ``;

  for (const i in lookup) {
    while (num >= lookup[i]) {
      roman += i;
      num -= lookup[i];
    }
  }
  return roman;
};

const formatDuration = (duration) => {
  const returnString = [];
  for (const [period, amount] of Object.entries(duration[`$d`])) {
    if (period !== `milliseconds` && amount > 0) {
      returnString.push(
        `${amount}${period === `seconds` && duration[`$d`].milliseconds > 0 ? `.` + duration[`$d`].milliseconds.toString().slice(0, 2) : ``}${period === `months` ? `mth` : period.charAt(0)}`,
      );
    }
  }
  return returnString.join(``);
};

module.exports = {
  calcTime: calcTime,
  sendHostMsg: sendHostMsg,
  endGame: endGame,
  displayUser: displayUser,
  updateStatus: updateStatus,
  gameOverEmbed: gameOverEmbed,
  gameOverContainer: gameOverContainer,
  setBotEvents: setBotEvents,
  zeroPad: zeroPad,
  ucWords: ucWords,
  dSort: dSort,
  shuffle: shuffle,
  emojiImg: emojiImg,
  romanise: romanise,
  formatDuration: formatDuration,
  updateBio: updateBio,
  cancelGame: cancelGame,
};
