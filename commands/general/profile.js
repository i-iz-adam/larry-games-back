const {
  SlashCommandBuilder,
  time,
  MessageFlags,
  ContainerBuilder,
  SectionBuilder,
  ButtonStyle,
  ButtonBuilder,
  LabelBuilder,
  ModalBuilder,
  StringSelectMenuOptionBuilder,
  StringSelectMenuBuilder,
  TextInputStyle,
  TextInputBuilder,
  CheckboxGroupBuilder,
  CheckboxGroupOptionBuilder,
} = require(`discord.js`);
const {
  Games,
  Players,
  PlayerUnlock,
  Unlock,
  Specials,
  FarmNotifications,
  PlayerEasterEggs,
  PlayerEvents,
} = require(`inc/database`);

const { emojiImg, ucWords, zeroPad, displayUser } = require(
  `inc/commonFunctions`,
);
const { supportGuildId, botAdmins, roles, botStaff, testMode } = require(
  `data/config`,
);
const logger = require(`inc/logger.js`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const { Op } = require(`sequelize`);
const dayjs = require(`dayjs`);
const customParseFormat = require(`dayjs/plugin/customParseFormat`);
const utc = require(`dayjs/plugin/utc`);
const timezone = require(`dayjs/plugin/timezone`);
const easterEggs = require(`data/easterEggs.json`);
const weeklyEvents = require("data/weeklyEvents");
dayjs.extend(customParseFormat);
dayjs.extend(utc);
dayjs.extend(timezone);
const months = [
  `January`,
  `February`,
  `March`,
  `April`,
  `May`,
  `June`,
  `July`,
  `August`,
  `September`,
  `October`,
  `November`,
  `December`,
];

const secretLevels = {
  100: [`Common`, LarryEmoji.common], // common
  70: [`Uncommon`, LarryEmoji.uncommon], // uncommon
  50: [`Rare`, LarryEmoji.rare], // rare,
  30: [`Epic`, LarryEmoji.epic], // epic
  10: [`Legendary`, LarryEmoji.legendary], // epic
};

const isValidHexColour = (str) => {
  if (!str || !str[0] || str[0] != `#`) return false;

  if (!(str.length == 4 || str.length == 7)) return false;

  for (let i = 1; i < str.length; i++) {
    if (
      !(
        (str[i].charCodeAt(0) <= `0`.charCodeAt(0) &&
          str[i].charCodeAt(0) <= 9) ||
        (str[i].charCodeAt(0) >= `a`.charCodeAt(0) &&
          str[i].charCodeAt(0) <= `f`.charCodeAt(0)) ||
        str[i].charCodeAt(0) >= `A`.charCodeAt(0) ||
        str[i].charCodeAt(0) <= `F`.charCodeAt(0)
      )
    ) {
      return false;
    }
  }

  return true;
};

const getUserProfile = async (interaction) => {
  const response = await interaction.deferReply({ withResponse: true });
  let pageNum = 0;
  const perPage = 5;
  const secretList = [];
  let displayPage = `view_general`;
  const viewUser =
    interaction.options && interaction.options.getUser(`user`)
      ? interaction.options.getUser(`user`)
      : interaction.user;

  const now = new Date();
  const mStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const mEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const allGames = await Games.findAll();

  const [viewPlayer] = await Players.findOrCreate({
    where: { user_id: viewUser.id },
  });
  const playerCount = await Players.count();
  const allEasterEggs = await PlayerEasterEggs.findAll();
  const allSecrets = await PlayerEasterEggs.findAll({
    where: { user_id: viewUser.id },
  });

  for (const item of Object.keys(easterEggs)) {
    const secret = easterEggs[item];
    const allCount = allEasterEggs.filter((e) => e.ee_name === item).length; // How many have it
    const playerItem = allSecrets.find((s) => s.ee_name === item);
    const levelRate =
      allCount < 1 ? 0 : ((allCount / playerCount) * 100).toFixed(2);
    let level = 100;

    if (levelRate <= 10) {
      level = 10;
    } else if (levelRate <= 30) {
      level = 30;
    } else if (levelRate <= 50) {
      level = 50;
    } else if (levelRate <= 70) {
      level = 70;
    }

    const secretText = [
      `-# _${!playerItem ? `???` : secret.description}_`,
      `-# \`Found by:\` **${allCount}** player${allCount === 1 ? `` : `s`}`,
      `-# \`Unlocked:\` ${!playerItem ? `never` : time(playerItem.createdAt, `R`)}`,
    ];

    secretList.push([secretLevels[level], secretText.join(`\n`), item]);
  }

  const [playerFarmNotifications] = await FarmNotifications.findOrCreate({
    where: { user_id: viewUser.id },
  });

  const wonGames = !viewUser
    ? []
    : allGames.filter(
        (g) => g.game_winners && g.game_winners.includes(viewUser.id),
      );
  const wonThisMonth = allGames.filter(
    (g) =>
      g.game_winners &&
      g.game_winners.includes(viewUser.id) &&
      g.createdAt >= mStart &&
      g.createdAt < mEnd,
  );
  const wonThisServer = !viewUser
    ? []
    : allGames.filter(
        (g) =>
          g.game_winners &&
          g.game_winners.includes(viewUser.id) &&
          interaction.channel.guild &&
          g.guild_id == interaction.channel.guild.id,
      );
  const playedGames = !viewUser
    ? []
    : allGames.filter(
        (g) =>
          g.game_players && g.game_players.includes(viewUser.id) && g.createdAt,
      );

  const playTimes = playedGames.map((g) => new Date(g.createdAt));

  const lastPlay =
    !playTimes || playTimes.length < 1 ? null : Math.max(...playTimes);

  const playingSince = new Date(
    !playTimes || playTimes.length < 1
      ? viewPlayer.createdAt
      : Math.min(...playTimes),
  );

  const lastPlayGame = !viewUser
    ? null
    : allGames.find(
        (g) =>
          g.game_players &&
          g.game_players.includes(viewUser.id) &&
          new Date(g.createdAt).getTime() == lastPlay,
      );

  const playedThisMonth = !viewUser
    ? []
    : allGames.filter(
        (g) =>
          g.game_players &&
          g.game_players.includes(viewUser.id) &&
          g.createdAt >= mStart &&
          g.createdAt < mEnd,
      );
  const playedThisServer = !viewUser
    ? []
    : allGames.filter(
        (g) =>
          g.game_players &&
          g.game_players.includes(viewUser.id) &&
          g.guild_id == interaction.channel.guild.id,
      );
  const hostedGames = !viewUser
    ? []
    : allGames.filter((g) => g.game_host == viewUser.id);
  const hostedThisMonth = !viewUser
    ? []
    : allGames.filter(
        (g) =>
          g.game_host == viewUser.id &&
          g.createdAt >= mStart &&
          g.createdAt < mEnd,
      );
  const hostedThisServer = !viewUser
    ? []
    : allGames.filter(
        (g) =>
          g.game_host == viewUser.id &&
          g.guild_id == interaction.channel.guild.id,
      );
  const tPlayed =
    playedGames && playedGames.length > 0 ? playedGames.length : 0;
  const tWon = wonGames && wonGames.length > 0 ? wonGames.length : 0;
  const tHosted =
    hostedGames && hostedGames.length > 0 ? hostedGames.length : 0;
  const lWon = 0;
  const lPlayed = 0;
  const lHosted = 0;

  const larryLand = await interaction.client.guilds.cache.get(supportGuildId);

  const memberSpecialRoles = [];
  const guildMember = larryLand.members.cache.find(
    (m) => m.user.id == viewUser.id,
  );

  let playerUnlocks = !viewUser
    ? null
    : await PlayerUnlock.findAll({
        where: {
          user_id: viewUser.id,
        },
      });

  const roleSpecials = await Specials.findAll({
    where: {
      role_id: {
        [Op.not]: null,
      },
    },
  });

  const allPlayerEvents = await PlayerEvents.findAll({
    where: { user_id: viewUser.id },
  });

  const unlockTotals = {
    gg: await Unlock.count({ where: { type: `gg` } }),
    quote: await Unlock.count({ where: { type: `quote` } }),
    flair: await Unlock.count({ where: { type: `display` } }),
    join: await Unlock.count({ where: { type: `join` } }),
  };

  const userMarks = {
    gg: [],
    quote: [],
    flair: [],
    join: [],
  };

  const specialRolesToDisplay = [
    roles.staff,
    roles.booster,
    roles.sponsor,
    roles.partner,
    roles.top_player,
    roles.top_winner,
    roles.top_host,
    roles.tag,
  ];

  if (guildMember) {
    for (const r of roleSpecials) {
      const theRole = larryLand.roles.cache.get(r.role_id);
      if (theRole && guildMember.roles.cache.has(r.role_id)) {
        if (specialRolesToDisplay.includes(r.role_id)) {
          memberSpecialRoles.push(theRole);
        }
      }
    }
  }

  if (playerUnlocks && playerUnlocks.length > 0) {
    for (const unlock of playerUnlocks) {
      const thisUnlock = await unlock.getUnlock();
      if (thisUnlock) {
        userMarks[
          thisUnlock.type === `display` ? `flair` : thisUnlock.type
        ].push([thisUnlock.dataValues, unlock.enabled]);
      }
    }
  }
  // GG (current)
  let currentGG = userMarks.gg.find((m) => m[1] == true);
  let currentQuote = userMarks.quote.find((m) => m[1] == true);
  let currentJoin = userMarks.join.find((m) => m[1] == true);
  let currentFlair = userMarks.flair.find((m) => m[1] == true);

  const getPageButtons = () => {
    const profileButtons = [];
    if (displayPage !== `view_general`) {
      profileButtons.push(
        new ButtonBuilder()
          .setCustomId(`view_general`)
          .setLabel(`Details`)
          .setEmoji(`🗒️`)
          .setStyle(ButtonStyle.Secondary),
      );
    }
    if (displayPage !== `view_stats`) {
      profileButtons.push(
        new ButtonBuilder()
          .setCustomId(`view_stats`)
          .setLabel(`Stats`)
          .setEmoji(`📊`)
          .setStyle(ButtonStyle.Secondary),
      );
    }
    if (displayPage !== `view_secrets`) {
      profileButtons.push(
        new ButtonBuilder()
          .setCustomId(`view_secrets`)
          .setLabel(`Shhhh...`)
          .setEmoji(`🤫`)
          .setStyle(ButtonStyle.Secondary),
      );
    }
    if (viewUser.id === interaction.user.id) {
      if (displayPage !== `view_unlockables`) {
        profileButtons.push(
          new ButtonBuilder()
            .setCustomId(`view_unlockables`)
            .setLabel(`Unlocks`)
            .setEmoji(`🔓`)
            .setStyle(ButtonStyle.Secondary),
        );
      }
      profileButtons.push(
        new ButtonBuilder()
          .setCustomId(`view_alerts`)
          .setLabel(`Alerts`)
          .setEmoji(`🚨`)
          .setStyle(ButtonStyle.Secondary),
      );
      if (
        interaction.guild.id === supportGuildId &&
        (interaction.member.roles.cache.has(roles.sponsor) ||
          botAdmins.includes(interaction.user.id) ||
          botStaff.includes(interaction.user.id))
      ) {
        profileButtons.push(
          new ButtonBuilder()
            .setCustomId(`view_special`)
            .setLabel(`Special`)
            .setEmoji(`⭐`)
            .setStyle(ButtonStyle.Secondary),
        );
      }
    }
    return profileButtons;
  };

  const getDisplayPage = async (hideButtons = false) => {
    const playerContainer = new ContainerBuilder().setAccentColor(
      !viewPlayer || !viewPlayer.hex_colour
        ? LarryColours.default
        : parseInt(`0x` + viewPlayer.hex_colour.slice(1), 16),
    );

    const viewUserDisplay = await displayUser(viewUser.id);

    if (displayPage === `view_unlockables`) {
      playerContainer
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(`### ${viewUserDisplay}\n# Unlockables`),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(viewUser.displayName)
                .setURL(viewUser.displayAvatarURL()),
            ),
        )
        .addSeparatorComponents((separator) => separator);
      if (!viewPlayer || !viewPlayer.emote || viewPlayer.emote !== ``) {
        playerContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `### Flair\n-# **${userMarks.flair.length}** of **${unlockTotals.flair}** collected`,
          ),
        );
      } else {
        playerContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### Flair\n-# **${userMarks.flair.length}** of **${unlockTotals.flair}** collected`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(viewUser.displayName)
                .setURL(emojiImg(viewPlayer.emote)),
            ),
        );
      }

      const flairCurrentMenu = 0;
      const flairSelectMenus = [
        new StringSelectMenuBuilder()
          .setCustomId(`flair_select${flairCurrentMenu}`)
          .setPlaceholder(`Select Flair`)
          .setDisabled(
            userMarks.flair.length > 0 && !hideButtons ? false : true,
          )
          .addOptions(
            new StringSelectMenuOptionBuilder()

              .setLabel(`Remove`)
              .setValue(`remove`)
              .setEmoji(`🗑️`),
          ),
      ];

      if (userMarks.flair && userMarks.flair.length > 0) {
        for (const userSpecial of userMarks.flair) {
          flairSelectMenus[flairCurrentMenu].addOptions(
            new StringSelectMenuOptionBuilder()
              .setDefault(
                currentFlair && userSpecial[0].id === currentFlair[0].id
                  ? true
                  : false,
              )
              .setLabel(
                userSpecial[0].value.split(`:`).length > 1
                  ? ucWords(userSpecial[0].value.split(`:`)[1])
                  : userSpecial[0].value,
              )
              .setValue(userSpecial[0].id.toString())
              .setEmoji(userSpecial[0].value),
          );
        }
      } else {
        flairSelectMenus[flairCurrentMenu].addOptions(
          new StringSelectMenuOptionBuilder()
            .setDefault(true)
            .setEmoji(`❌`)
            .setLabel(`No flair available`)
            .setValue(`no`),
        );
      }

      for (const ggSelectMenu of flairSelectMenus) {
        if (ggSelectMenu.options.length > 0) {
          playerContainer.addActionRowComponents((actionRow) =>
            actionRow.setComponents(ggSelectMenu),
          );
        }
      }

      playerContainer
        .addSeparatorComponents((separator) => separator)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `### Quote\n-# **${userMarks.quote.length}** of **${
              unlockTotals.quote
            }** collected\n${
              !currentQuote ? `` : `> _` + currentQuote[0].value + `_`
            }`,
          ),
        );

      const quoteSelectMenus = [
        new StringSelectMenuBuilder()
          .setCustomId(`quote_select0`)
          .setPlaceholder(`Select Quote`)
          .setDisabled(
            userMarks.quote.length > 0 && !hideButtons ? false : true,
          )
          .addOptions(
            new StringSelectMenuOptionBuilder()

              .setLabel(`Remove`)
              .setValue(`remove`)
              .setEmoji(`🗑️`),
          ),
      ];
      let quoteCurrentMenu = 0;

      if (userMarks.quote.length > 0) {
        for (const quote of userMarks.quote) {
          if (quoteSelectMenus[quoteCurrentMenu].options.length >= 24) {
            quoteCurrentMenu++;
            quoteSelectMenus.push(
              new StringSelectMenuBuilder()
                .setCustomId(`quote_select${quoteCurrentMenu}`)
                .setPlaceholder(`Select Quote`),
            );
          }
          quoteSelectMenus[quoteCurrentMenu].addOptions(
            new StringSelectMenuOptionBuilder()
              .setDefault(
                currentQuote && quote[0].id === currentQuote[0].id
                  ? true
                  : false,
              )
              .setLabel(quote[0].value)
              .setValue(quote[0].id.toString())
              .setEmoji(`💬`),
          );
        }
      } else {
        quoteSelectMenus[quoteCurrentMenu].addOptions(
          new StringSelectMenuOptionBuilder()
            .setDefault(true)
            .setEmoji(`❌`)
            .setLabel(`No quotes available`)
            .setValue(`no`),
        );
      }

      for (const ggSelectMenu of quoteSelectMenus) {
        playerContainer.addActionRowComponents((actionRow) =>
          actionRow.setComponents(ggSelectMenu),
        );
      }

      playerContainer
        .addSeparatorComponents((separator) => separator)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `### Join\n-# **${userMarks.join.length}** of **${
              unlockTotals.join
            }** collected\n${
              !currentJoin ? `` : `> _` + currentJoin[0].value + `_`
            }`,
          ),
        );

      const joinSelectMenus = [
        new StringSelectMenuBuilder()
          .setCustomId(`join_select0`)
          .setPlaceholder(`Select Join`)
          .setDisabled(userMarks.join.length > 0 && !hideButtons ? false : true)
          .addOptions(
            new StringSelectMenuOptionBuilder()

              .setLabel(`Remove`)
              .setValue(`remove`)
              .setEmoji(`🗑️`),
          ),
      ];
      let joinCurrentMenu = 0;

      if (userMarks.join.length > 0) {
        for (const join of userMarks.join) {
          if (joinSelectMenus[joinCurrentMenu].options.length >= 24) {
            joinCurrentMenu++;
            joinSelectMenus.push(
              new StringSelectMenuBuilder()
                .setCustomId(`join_select${joinCurrentMenu}`)
                .setPlaceholder(`Select Join`),
            );
          }
          joinSelectMenus[joinCurrentMenu].addOptions(
            new StringSelectMenuOptionBuilder()
              .setDefault(
                currentJoin && join[0].id === currentJoin[0].id ? true : false,
              )
              .setLabel(join[0].value)
              .setValue(join[0].id.toString())
              .setEmoji(`💬`),
          );
        }
      } else {
        joinSelectMenus[joinCurrentMenu].addOptions(
          new StringSelectMenuOptionBuilder()
            .setDefault(true)
            .setEmoji(`❌`)
            .setLabel(`No joins available`)
            .setValue(`no`),
        );
      }

      for (const ggSelectMenu of joinSelectMenus) {
        playerContainer.addActionRowComponents((actionRow) =>
          actionRow.setComponents(ggSelectMenu),
        );
      }

      playerContainer.addSeparatorComponents((separator) => separator);
      // GG (section with thumbnail)

      if (currentGG && currentGG !== ``) {
        playerContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### GG\n-# **${userMarks.gg.length}** of **${unlockTotals.gg}** collected`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(viewUser.displayName)
                .setURL(emojiImg(currentGG[0].value)),
            ),
        );
      } else {
        playerContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `### GG\n-# **${userMarks.gg.length}** of **${unlockTotals.gg}** collected`,
          ),
        );
      }
      // Add buttons to cycle
      // or select menu to change?
      let ggCurrentMenu = 0;
      const ggSelectMenus = [
        new StringSelectMenuBuilder()
          .setCustomId(`gg_select${ggCurrentMenu}`)
          .setPlaceholder(`Select GG`)
          .setDisabled(userMarks.gg.length > 0 && !hideButtons ? false : true)
          .addOptions(
            new StringSelectMenuOptionBuilder()

              .setLabel(`Remove`)
              .setValue(`remove`)
              .setEmoji(`🗑️`),
          ),
      ];
      if (userMarks.gg.length > 0) {
        for (const gg of userMarks.gg) {
          if (ggSelectMenus[ggCurrentMenu].options.length >= 24) {
            ggCurrentMenu++;
            ggSelectMenus.push(
              StringSelectMenuBuilder()
                .setCustomId(`gg_select${ggCurrentMenu}`)
                .setPlaceholder(`Select GG`)
                .setDisabled(userMarks.gg.length > 0 ? false : true),
            );
          }
          ggSelectMenus[ggCurrentMenu].addOptions(
            new StringSelectMenuOptionBuilder()
              .setDefault(
                currentGG && gg[0].id === currentGG[0].id ? true : false,
              )
              .setEmoji(gg[0].value)
              .setLabel(ucWords(gg[0].value.split(`:`)[1].replace(`gg_`, ``)))
              .setValue(gg[0].id.toString()),
          );
        }
      } else {
        ggSelectMenus[ggCurrentMenu].addOptions(
          new StringSelectMenuOptionBuilder()
            .setDefault(true)
            .setEmoji(`❌`)
            .setLabel(`No GGs available`)
            .setValue(`no`),
        );
      }
      for (const ggSelectMenu of ggSelectMenus) {
        playerContainer.addActionRowComponents((actionRow) =>
          actionRow.setComponents(ggSelectMenu),
        );
      }
    } else if (displayPage === `view_stats`) {
      const profileText = {
        total: [
          `> \`Played: \` ${zeroPad(tPlayed + lPlayed, 10)}`,
          `> \`Won:    \` ${zeroPad(tWon + lWon, 10)}${
            tWon + lWon > 0
              ? ` (` +
                (((tWon + lWon) / (tPlayed + lPlayed)) * 100).toFixed(2) +
                `%)`
              : ``
          }`,
          `> \`Hosted: \` ${zeroPad(tHosted, 10)}${
            tHosted + lHosted > 0
              ? ` (` +
                (((lHosted + tHosted) / (tPlayed + lPlayed)) * 100).toFixed(2) +
                `%)`
              : ``
          }`,
        ],
        month: [
          `> \`Played: \` ${zeroPad(
            playedThisMonth && playedThisMonth.length > 0
              ? playedThisMonth.length
              : 0,
            10,
          )}`,
          `> \`Won:    \` ${zeroPad(
            wonThisMonth && wonThisMonth.length > 0 ? wonThisMonth.length : 0,
            10,
          )}${
            wonThisMonth.length > 0
              ? ` (` +
                ((wonThisMonth.length / playedThisMonth.length) * 100).toFixed(
                  2,
                ) +
                `%)`
              : ``
          }`,
          `> \`Hosted: \` ${zeroPad(
            hostedThisMonth && hostedThisMonth.length > 0
              ? hostedThisMonth.length
              : 0,
            10,
          )}${
            hostedThisMonth.length > 0
              ? ` (` +
                (
                  (hostedThisMonth.length / playedThisMonth.length) *
                  100
                ).toFixed(2) +
                `%)`
              : ``
          }`,
        ],
        server: [
          `> \`Played: \` ${zeroPad(
            playedThisServer && playedThisServer.length > 0
              ? playedThisServer.length
              : 0,
            10,
          )}`,
          `> \`Won:    \` ${zeroPad(
            wonThisServer && wonThisServer.length > 0
              ? wonThisServer.length
              : 0,
            10,
          )}${
            wonThisServer.length > 0
              ? ` (` +
                (
                  (wonThisServer.length / playedThisServer.length) *
                  100
                ).toFixed(2) +
                `%)`
              : ``
          }`,
          `> \`Hosted: \` ${zeroPad(
            hostedThisServer && hostedThisServer.length > 0
              ? hostedThisServer.length
              : 0,
            10,
          )}${
            hostedThisServer.length > 0
              ? ` (` +
                (
                  (hostedThisServer.length / playedThisServer.length) *
                  100
                ).toFixed(2) +
                `%)`
              : ``
          }`,
        ],
      };

      playerContainer
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### ${viewUserDisplay}\n# Player Statistics`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(viewUser.displayName)
                .setURL(viewUser.displayAvatarURL()),
            ),
        )
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **In __${
              interaction.channel.guild.name
            }__**\n${profileText.server.join(`\n`)}`,
          ),
        )
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **All of __${
              months[now.getMonth()]
            }__**\n${profileText.month.join(`\n`)}`,
          ),
        )
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **Overall**\n${profileText.total.join(`\n`)}`,
          ),
        );

      if (interaction.client.activeEvents.size > 0) {
        const eventContent = [];
        for (const [eventKey, event] of interaction.client.activeEvents) {
          // stuff
          const playerEventData = allPlayerEvents.find(
            (e) => e.event === eventKey,
          );
          const eventData = weeklyEvents.find((e) => e.key === eventKey);
          if (eventData && eventData.goal) {
            if (playerEventData) {
              eventContent.push(
                `-# **${event.label}**`,
                `> \`Amount: \` ${zeroPad(playerEventData.amount + ` / ` + eventData.goal, 10)}`,
              );
              if (
                playerEventData.data &&
                Object.keys(playerEventData.data).length > 0
              ) {
                for (const data of Object.keys(playerEventData.data)) {
                  eventContent.push(
                    `> \`${zeroPad(ucWords(data) + `:`, 8, ` `, true)}\` ${zeroPad(playerEventData.data[data], 10)}`,
                  );
                }
              }
            }
          }
        }
        playerContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(eventContent.join(`\n`)),
        );
      }
    } else if (displayPage === `view_secrets`) {
      for (const secretItem of secretList.slice(
        pageNum * perPage,
        perPage * pageNum + perPage,
      )) {
        playerContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(secretItem[1]),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(emojiImg(secretItem[0][1])),
            ),
        );
      }
      if (!hideButtons) {
        playerContainer.addActionRowComponents((actionRow) =>
          actionRow.setComponents(
            new ButtonBuilder()
              .setCustomId(`first_page`)
              .setDisabled(
                pageNum === 0 || secretList.length < perPage ? true : false,
              )
              .setLabel(`⏮️`)
              .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
              .setCustomId(`prev_page`)
              .setLabel(`⏪`)
              .setDisabled(
                pageNum === 0 || secretList.length < perPage ? true : false,
              )
              .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
              .setCustomId(`next_page`)
              .setLabel(`⏩`)
              .setDisabled(
                pageNum >= Math.ceil(secretList.length / perPage) - 1 ||
                  secretList.length < perPage
                  ? true
                  : false,
              )
              .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
              .setCustomId(`last_page`)
              .setDisabled(
                pageNum >= Math.ceil(secretList.length / perPage) - 1 ||
                  secretList.length < perPage
                  ? true
                  : false,
              )
              .setLabel(`⏭️`)
              .setStyle(ButtonStyle.Secondary),
          ),
        );
      }
    } else {
      const headerSection = new SectionBuilder()
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `### ${viewUserDisplay}\n-# **Playing since**:\n> ${
              playingSince ? time(playingSince, `f`) : `Never`
            }\n-# **Last played**:\n> ${
              lastPlayGame && lastPlayGame.dataValues
                ? lastPlayGame.dataValues.game.toUpperCase() + ` on `
                : ``
            }${
              !lastPlay || isNaN(lastPlay)
                ? `Never`
                : time(new Date(lastPlay), `f`)
            }`,
          ),
        )
        .setThumbnailAccessory((thumbnail) =>
          thumbnail
            .setDescription(viewUser.displayName)
            .setURL(viewUser.displayAvatarURL()),
        );

      if (memberSpecialRoles && memberSpecialRoles.length > 0) {
        headerSection.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **Special roles**:\n> ${
              botAdmins.includes(viewUser.id) ? `Bot Admin, ` : ``
            }${memberSpecialRoles.map((r) => r.name).join(`, `)}`,
          ),
        );
      }
      playerContainer.addSectionComponents(headerSection);

      if (
        viewUser.id === interaction.user.id &&
        !hideButtons &&
        !viewPlayer.birthday
      ) {
        playerContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(`-# **Birthday**:\n> Not set`),
            )
            .setButtonAccessory((button) =>
              button
                .setCustomId(`set_birthday`)
                .setLabel(`Set Birthday`)
                .setStyle(ButtonStyle.Secondary),
            ),
        );
      } else {
        let bday = `Not set`;
        if (viewPlayer.birthday) {
          const bdayYear =
            new Date().getMonth() >
              parseInt(viewPlayer.birthday.split(`-`)[1]) - 1 &&
            new Date().getDate() > parseInt(viewPlayer.birthday.split(`-`)[0])
              ? new Date().getFullYear() + 1
              : new Date().getFullYear();

          const bdayDate = new Date(
            bdayYear,
            parseInt(viewPlayer.birthday.split(`-`)[1]) - 1,
            parseInt(viewPlayer.birthday.split(`-`)[0]),
          );

          bday = time(bdayDate, `R`);

          if (viewPlayer.birthday.split(`-`)[2] !== `0000`) {
            // calc age

            const age =
              bdayDate.getFullYear() -
              parseInt(viewPlayer.birthday.split(`-`)[2]);
            bday += ` (${age})`;
          }
        }

        playerContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`-# **Birthday**:\n> ${bday}`),
        );
      }

      if (
        viewUser.id === interaction.user.id &&
        !hideButtons &&
        !viewPlayer.timezone
      ) {
        playerContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(`-# **Current time**:\n> Not set`),
            )
            .setButtonAccessory((button) =>
              button
                .setCustomId(`set_timezone`)
                .setLabel(`Set Timezone`)
                .setStyle(ButtonStyle.Secondary),
            ),
        );
      } else {
        let bday = `Not set`;
        if (viewPlayer.timezone) {
          const now = new Date();
          const options = {
            timeZone: viewPlayer.timezone, // Use IANA zone name
            hour: `2-digit`,
            minute: `2-digit`,
            second: `2-digit`,
            hour12: true,
          };
          bday = now.toLocaleString(`en-US`, options);
        }

        playerContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`-# **Current time**:\n> ${bday}`),
        );
      }
      /*
      const voteSection = [
        `-# **Votes**:`,
        `> \`Last voted:    \` ${!viewPlayer.vote_last ? `NEVER` : time(new Date(viewPlayer.vote_last), `R`)}`,
        `> \`Total votes:   \` **${viewPlayer.vote_count}** (${viewPlayer.vote_streak} in a row)`,
      ];
      playerContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(voteSection.join(`\n`)),
      );
      */
    }
    if (!hideButtons) {
      playerContainer
        .addSeparatorComponents((separator) => separator)
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(getPageButtons()),
        );
    }
    return playerContainer;
  };

  const specialModal = async (i) => {
    const modal = new ModalBuilder()
      .setCustomId(`user_special`)
      .setTitle(`Special Options`)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`Thank you for your support!`),
      );

    const hexColourInput = new TextInputBuilder()
      .setCustomId(`hex_colour`)
      .setStyle(TextInputStyle.Short)
      .setMaxLength(7)
      .setMinLength(0)
      .setRequired(false)
      .setPlaceholder(`#FFFFFF`);

    if (viewPlayer && viewPlayer.hex_colour) {
      hexColourInput.setValue(viewPlayer.hex_colour);
    }

    const hexColourLabel = new LabelBuilder()
      .setLabel(`🎨 Favourite colour?`)
      .setDescription(`This will update your profile colour.`)
      .setTextInputComponent(hexColourInput);

    modal.addLabelComponents(hexColourLabel);

    await i.showModal(modal);

    i.awaitModalSubmit({ time: 60_000 })
      .then(async (newI) => {
        const hexColour = newI.fields.getTextInputValue(`hex_colour`);

        if (hexColour !== `` && !isValidHexColour(hexColour)) {
          await newI.reply({
            content: `${LarryEmoji.skull} The colour entered is invalid. Must be a hex code starting with #. Eg. \`#FFFFFF\``,
            flags: MessageFlags.Ephemeral,
          });
        } else {
          await viewPlayer.update({
            hex_colour:
              LarryColours[hexColour] ||
              LarryColours[
                `${hexColour.charAt(0).toUpperCase()}${hexColour
                  .slice(1)
                  .toLowerCase()}`
              ]
                ? `` + LarryColours[hexColour] ||
                  `` +
                    LarryColours[
                      `${hexColour.charAt(0).toUpperCase()}${hexColour
                        .slice(1)
                        .toLowerCase()}`
                    ].toString()
                : `${hexColour && !hexColour.includes(`#`) ? `#` : ``}${
                    !hexColour ? `` : hexColour.toUpperCase()
                  }`,
          });

          newI.reply({
            content: `${LarryEmoji.check} Your special options have been updated.`,
            flags: MessageFlags.Ephemeral,
          });
          pageContainer = await getDisplayPage();
          try {
            await interaction.editReply({
              components: [pageContainer],
            });
          } catch (e) {
            logger.error(e, `Profile display error`);
            interaction.reply(`Unable to load user profile.`);
            return;
          }
        }
      })
      .catch((err) => {
        if (testMode) {
          logger.warn(err, `Birthday modal error`);
        }
      });
  };

  const alertsModal = async (i) => {
    const modal = new ModalBuilder()
      .setCustomId(`user_alerts`)
      .setTitle(`Set Alerts`);

    const checkBoxGroup = new CheckboxGroupBuilder()
      .setCustomId(`alerts`)
      .addOptions(
        new CheckboxGroupOptionBuilder()
          .setLabel(`Poke DMs`)
          .setValue(`poke_reminder`)
          .setDefault(
            !playerFarmNotifications || !playerFarmNotifications.poke_reminder
              ? false
              : playerFarmNotifications.poke_reminder,
          )
          .setDescription(
            `Direct message when you've been poked and you're running out of time to poke back.`,
          ),
        // new CheckboxGroupOptionBuilder()
        //  .setLabel(`Vote DMs`)
        //  .setValue(`vote_reminder`)
        //  .setDefault(
        //    !playerFarmNotifications || !playerFarmNotifications.vote_reminder
        //      ? false
        //      : playerFarmNotifications.vote_reminder,
        //  )
        //  .setDescription(`Direct message when you're able to vote again.`),
        new CheckboxGroupOptionBuilder()
          .setLabel(`Farm DMs`)
          .setValue(`send_dm`)
          .setDefault(
            !playerFarmNotifications || !playerFarmNotifications.send_dm
              ? false
              : playerFarmNotifications.send_dm,
          )
          .setDescription(`Direct message when crops are ready to harvest.`),
        new CheckboxGroupOptionBuilder()
          .setLabel(`Farm Pings`)
          .setDescription(
            `You will be tagged in your most recently used farming channel.`,
          )
          .setDefault(
            !playerFarmNotifications || !playerFarmNotifications.send_channel
              ? false
              : playerFarmNotifications.send_channel,
          )
          .setValue(`send_channel`),
      );

    const alertLabel = new LabelBuilder()
      .setLabel(`Set alerts`)
      .setDescription(`All are optional.`)
      .setCheckboxGroupComponent(checkBoxGroup);

    modal.addLabelComponents(alertLabel);

    await i.showModal(modal);

    i.awaitModalSubmit({ time: 60_000 })
      .then(async (newI) => {
        const results = newI.fields.getField(`alerts`).values;

        await playerFarmNotifications.update({
          send_dm: !results.includes(`send_dm`) ? false : true,
          send_channel: !results.includes(`send_channel`) ? false : true,
          // vote_reminder: !results.includes(`vote_reminder`) ? false : true,
          poke_reminder: !results.includes(`poke_reminder`) ? false : true,
        });

        newI.reply({
          content: `${LarryEmoji.check} Your alerts are set.`,
          flags: MessageFlags.Ephemeral,
        });
      })
      .catch((err) => {
        if (testMode) {
          logger.warn(err, `Alerts modal error`);
        }
      });
  };

  const timezoneModal = async (i) => {
    const modal = new ModalBuilder()
      .setCustomId(`user_timezone`)
      .setTitle(`Set Timezone`)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `Once set, your timezone cannot be changed. [Find your timezone](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)`,
        ),
      );

    const timezoneField = new LabelBuilder()
      .setLabel(`Timezone string:`)
      .setDescription(`Must be valid.`)
      .setTextInputComponent((textInput) =>
        textInput
          .setCustomId(`timezone`)
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setPlaceholder(`Australia/Perth`),
      );

    modal.addLabelComponents(timezoneField);
    await i.showModal(modal);

    i.awaitModalSubmit({ time: 60_000 })
      .then(async (newI) => {
        const timezone = newI.fields.getTextInputValue(`timezone`);

        try {
          dayjs().tz(timezone); // This will validate if it is real or not
          await viewPlayer.update({
            timezone: timezone,
          });
          await viewPlayer.reload();
          newI.reply({
            content: `${LarryEmoji.check} Your timezone has been set.`,
            flags: MessageFlags.Ephemeral,
          });
        } catch (e) {
          logger.warn(e, `Timezone error`);
          newI.reply({
            content: `${LarryEmoji.skull} ${e.message}. [Find your timezone](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)`,
            flags: MessageFlags.Ephemeral,
          });
        }

        pageContainer = await getDisplayPage();
        try {
          await interaction.editReply({
            components: [pageContainer],
          });
        } catch (e) {
          logger.error(e, `Profile display error`);
          interaction.reply(`Unable to load user profile.`);
          return;
        }
      })
      .catch((err) => logger.warn(err, `Timezone modal error`));
  };

  const birthdayModal = async (i) => {
    const modal = new ModalBuilder()
      .setCustomId(`user_birthday`)
      .setTitle(`Set Birthday`)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`Once set, your birthday cannot be changed.`),
      );

    const birthDateField = new LabelBuilder()
      .setLabel(`Day:`)
      .setDescription(`The day. Must be valid.`)
      .setTextInputComponent((textInput) =>
        textInput
          .setCustomId(`birth_date`)
          .setStyle(TextInputStyle.Short)
          .setMinLength(1)
          .setMaxLength(2)
          .setRequired(true)
          .setPlaceholder(`3`),
      );

    const birthMonthField = new LabelBuilder()
      .setLabel(`Month:`)
      .setDescription(`Select from below`)
      .setStringSelectMenuComponent((stringSelect) =>
        stringSelect
          .setCustomId(`birth_month`)
          .setPlaceholder(`Select month`)
          .setRequired(true)
          .setMaxValues(1)
          .addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel(`January`)
              .setValue(`1`),
            new StringSelectMenuOptionBuilder()
              .setLabel(`February`)
              .setValue(`2`),
            new StringSelectMenuOptionBuilder().setLabel(`March`).setValue(`3`),
            new StringSelectMenuOptionBuilder().setLabel(`April`).setValue(`4`),
            new StringSelectMenuOptionBuilder().setLabel(`May`).setValue(`5`),
            new StringSelectMenuOptionBuilder().setLabel(`June`).setValue(`6`),
            new StringSelectMenuOptionBuilder().setLabel(`July`).setValue(`7`),
            new StringSelectMenuOptionBuilder()
              .setLabel(`August`)
              .setValue(`8`),
            new StringSelectMenuOptionBuilder()
              .setLabel(`September`)
              .setValue(`9`),
            new StringSelectMenuOptionBuilder()
              .setLabel(`October`)
              .setValue(`10`),
            new StringSelectMenuOptionBuilder()
              .setLabel(`November`)
              .setValue(`11`),
            new StringSelectMenuOptionBuilder()
              .setLabel(`December`)
              .setValue(`12`),
          ),
      );

    const birthYearField = new LabelBuilder()
      .setLabel(`Year:`)
      .setDescription(`Optional`)
      .setTextInputComponent((textInput) =>
        textInput
          .setCustomId(`birth_year`)
          .setStyle(TextInputStyle.Short)
          .setMinLength(4)
          .setMaxLength(4)
          .setRequired(false)
          .setPlaceholder(`2022`),
      );

    modal.addLabelComponents(birthDateField, birthMonthField, birthYearField);
    await i.showModal(modal);

    i.awaitModalSubmit({ time: 60_000 })
      .then(async (newI) => {
        const birthDate = newI.fields.getTextInputValue(`birth_date`);
        const birthMonth = newI.fields.getStringSelectValues(`birth_month`);
        const birthYear = newI.fields.getTextInputValue(`birth_year`);

        if (
          !dayjs(
            `${!birthYear ? 2000 : birthYear}-${parseInt(birthMonth) < 10 ? `0` + birthMonth : birthMonth}-${birthDate}`,
            `YYYY-MM-DD`,
            true,
          ).isValid()
        ) {
          // Only use 2000 in birth year to validate date when year not provided. Does not get saved.
          newI.reply({
            content: `${LarryEmoji.skull} Invalid birth date`,
            flags: MessageFlags.Ephemeral,
          });
        } else {
          await viewPlayer.update({
            birthdate: new Date(
              `${!birthYear ? `0000` : birthYear}-${birthMonth}-${birthDate}`,
            ),
          });
          await viewPlayer.reload();

          newI.reply({
            content: `${LarryEmoji.check} Your birthday has been set.`,
            flags: MessageFlags.Ephemeral,
          });
          pageContainer = await getDisplayPage();
          try {
            await interaction.editReply({
              components: [pageContainer],
            });
          } catch (e) {
            logger.error(e, `Profile display error`);
            interaction.reply(`Unable to load user profile.`);
            return;
          }
        }
      })
      .catch((err) => {
        if (testMode) {
          logger.warn(err, `Birthday modal error`);
        }
      });
  };

  let pageContainer = await getDisplayPage();
  try {
    await interaction.followUp({
      components: [pageContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  } catch (e) {
    logger.error(e, `Profile display error`);
    interaction.reply(`Unable to load user profile.`);
    return;
  }

  const collector =
    await response.resource.message.createMessageComponentCollector({
      time: !testMode ? 120000 : 30000,
    });

  collector.on(`collect`, async (i) => {
    if (i.user.id !== interaction.user.id) {
      await i.reply({
        content: `${LarryEmoji.skull} This is not for you.`,
        flags: MessageFlags.Ephemeral,
      });
    } else if (i.customId === `first_page`) {
      pageNum = 0;
      await interaction.editReply({ components: [await getDisplayPage()] });
    } else if (i.customId === `prev_page`) {
      pageNum = Math.max(0, pageNum - 1);
      await interaction.editReply({ components: [await getDisplayPage()] });
    } else if (i.customId === `next_page`) {
      pageNum = Math.min(Math.ceil(secretList / perPage) - 1, pageNum + 1);
      await interaction.editReply({ components: [await getDisplayPage()] });
    } else if (i.customId === `last_page`) {
      pageNum = Math.ceil(secretList / perPage) - 1;
      await interaction.editReply({ components: [await getDisplayPage()] });
    } else if (i.customId === `set_timezone`) {
      timezoneModal(i);
    } else if (i.customId === `set_birthday`) {
      birthdayModal(i);
    } else if (i.customId === `view_special`) {
      specialModal(i);
    } else if (i.customId === `view_alerts`) {
      alertsModal(i);
    } else {
      await i.deferUpdate();
      if (i.customId.includes(`gg_select`)) {
        if (currentGG && currentGG[0]) {
          await PlayerUnlock.update(
            { enabled: false },
            {
              where: {
                UnlockId: currentGG[0].id,
                user_id: interaction.user.id,
              },
            },
          );
        }
        if (i.values[0] !== `remove`) {
          await PlayerUnlock.update(
            { enabled: true },
            {
              where: {
                UnlockId: parseFloat(i.values[0]),
                user_id: interaction.user.id,
              },
            },
          );
          currentGG = userMarks.gg.find(
            (m) => m[0].id == parseFloat(i.values[0]),
          );
        }
        playerUnlocks = !viewUser
          ? null
          : await PlayerUnlock.findAll({
              where: {
                user_id: viewUser.id,
              },
            });
        currentGG = userMarks.gg.find((m) => m[1] == true);
        pageContainer = await getDisplayPage();
        await interaction.editReply({ components: [pageContainer] });
      } else if (i.customId.includes(`quote_select`)) {
        if (currentQuote && currentQuote[0]) {
          await PlayerUnlock.update(
            { enabled: false },
            {
              where: {
                UnlockId: currentQuote[0].id,
                user_id: interaction.user.id,
              },
            },
          );
        }
        if (i.values[0] !== `remove`) {
          await PlayerUnlock.update(
            { enabled: true },
            {
              where: {
                UnlockId: parseFloat(i.values[0]),
                user_id: interaction.user.id,
              },
            },
          );
          currentQuote = userMarks.quote.find(
            (m) => m[0].id == parseFloat(i.values[0]),
          );
        }
        playerUnlocks = !viewUser
          ? null
          : await PlayerUnlock.findAll({
              where: {
                user_id: viewUser.id,
              },
            });
        pageContainer = await getDisplayPage();
        await interaction.editReply({ components: [pageContainer] });
      } else if (i.customId.includes(`join_select`)) {
        if (currentJoin && currentJoin[0]) {
          await PlayerUnlock.update(
            { enabled: false },
            {
              where: {
                UnlockId: currentJoin[0].id,
                user_id: interaction.user.id,
              },
            },
          );
        }
        if (i.values[0] !== `remove`) {
          await PlayerUnlock.update(
            { enabled: true },
            {
              where: {
                UnlockId: parseFloat(i.values[0]),
                user_id: interaction.user.id,
              },
            },
          );
          currentJoin = userMarks.join.find(
            (m) => m[0].id == parseFloat(i.values[0]),
          );
        }
        playerUnlocks = !viewUser
          ? null
          : await PlayerUnlock.findAll({
              where: {
                user_id: viewUser.id,
              },
            });
        pageContainer = await getDisplayPage();
        await interaction.editReply({ components: [pageContainer] });
      } else if (i.customId.includes(`flair_select`)) {
        if (currentFlair && currentFlair[0]) {
          await PlayerUnlock.update(
            { enabled: false },
            {
              where: {
                UnlockId: currentFlair[0].id,
                user_id: interaction.user.id,
              },
            },
          );
        }
        if (i.values[0] !== `remove`) {
          await PlayerUnlock.update(
            { enabled: true },
            {
              where: {
                UnlockId: parseFloat(i.values[0]),
                user_id: interaction.user.id,
              },
            },
          );
          currentFlair = userMarks.flair.find(
            (m) => m[0].id == parseFloat(i.values[0]),
          );
        }
        playerUnlocks = !viewUser
          ? null
          : await PlayerUnlock.findAll({
              where: {
                user_id: viewUser.id,
              },
            });

        pageContainer = await getDisplayPage();
        await interaction.editReply({ components: [pageContainer] });
      } else {
        displayPage = i.customId;

        pageContainer = await getDisplayPage();

        await interaction.editReply({ components: [pageContainer] });
      }
    }
  });

  collector.on(`end`, async () => {
    // delete all the action row components
    pageContainer = await getDisplayPage(true);

    try {
      await interaction.editReply({ components: [pageContainer] });
    } catch {
      // ignore
    }
  });
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`profile`)
    .setContexts(0)
    .addUserOption((option) =>
      option.setName(`user`).setRequired(false).setDescription(`User to view`),
    )
    .setDescription(`View a player profile`),

  async execute(interaction) {
    const viewUser =
      interaction.options && interaction.options.getUser(`user`)
        ? interaction.options.getUser(`user`)
        : interaction.user;

    if (viewUser.bot) {
      await interaction.reply({
        content: `Bot's don't have user profiles!`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await getUserProfile(interaction);
  },
};
