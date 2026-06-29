const {
  SlashCommandBuilder,
  ContainerBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  MessageFlags,
  ButtonBuilder,
  ButtonStyle,
} = require(`discord.js`);
const { Games, Players, LarryCoin, Friendships, PlayerEasterEggs } = require(
  `inc/database.js`,
);
const sequelize = require(`sequelize`);
const { ucWords, displayUser, zeroPad } = require(`inc/commonFunctions.js`);
const { help } = require(`data/help`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const { Op } = require(`sequelize`);
const fs = require(`node:fs`);
const { urls, testMode } = require(`data/config`);
const path = require(`node:path`);

const doSecrets = async (interaction) => {
  await interaction.deferReply();
  const lbData = await PlayerEasterEggs.findAll({
    limit: 20,
    group: [`user_id`],
    attributes: [`user_id`, [sequelize.fn(`COUNT`, `user_id`), `UserCount`]],
    order: [[`UserCount`, `DESC`]],
  });

  const output = [`### Secrets Top 20`];
  for (const secret of lbData) {
    const display = await displayUser(secret.user_id, false);
    output.push(
      `\`${zeroPad(secret.dataValues.UserCount, 4)}\`${LarryEmoji.line_down}${display}`,
    );
  }
  const resultContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(output.join(`\n`)),
    );
  await interaction.followUp({
    components: [resultContainer],
    flags: MessageFlags.IsComponentsV2,
  });
};

const doTopFriends = async (interaction) => {
  await interaction.deferReply();

  // votes
  const fetchedData = await Friendships.findAll({
    order: [[`poke_count`, `DESC`]],
  });

  const lbData = [];
  let i = 0;
  for (const row of fetchedData.splice(0, 20)) {
    lbData.push(
      `\`${zeroPad(i + 1, 4)}\`${LarryEmoji.line_down}\`${zeroPad(row.poke_count, 5)}\`${LarryEmoji.line_down}${await displayUser(row.primary_user_id, false)} & ${await displayUser(row.secondary_user_id, false)}`,
    );

    i++;
  }

  const lbContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`### Larry Top Friendships`),
        )
        .setThumbnailAccessory((thumbnail) =>
          thumbnail.setURL(`${urls.web}/img/1771669154004_1.png`),
        ),
    )
    .addSeparatorComponents((separator) => separator)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(lbData.join(`\n`)),
    );

  await interaction.followUp({
    components: [lbContainer],
    flags: MessageFlags.IsComponentsV2,
  });
};

const doLeaderboardV2 = async (interaction, defaultType = `players`) => {
  await interaction.deferReply();

  const lbType = defaultType;
  let lbSort = `DESC`;
  let lbDisplay = `plays`;
  let lbGame = `all`;
  let lbPeriod = `all`;
  let lbGlobal = true;

  let lbData = [];

  const getLeaderboardData = async () => {
    if (lbDisplay === `richlist`) {
      const allPlayers = await LarryCoin.findAll({
        order: [[`current_amount`, `DESC`]],
      });
      const totalCoin = await LarryCoin.sum(`current_amount`);

      const outputText = [];
      let userFound = false;
      let i = 0;
      for (const player of allPlayers.splice(0, 20)) {
        outputText.push(
          `\`${zeroPad(i + 1, 4)}\`${LarryEmoji.line_down}\`${zeroPad(player.current_amount && player.current_amount > 0 ? player.current_amount.toFixed(2) : 0, 8)}\`${LarryEmoji.line_down}${await displayUser(player.user_id, false)}`,
        );
        if (player.user_id === interaction.user.id) {
          userFound = true;
        }
        i++;
      }
      if (!userFound) {
        const player = allPlayers.find(
          (u) => u.user_id === interaction.user.id,
        );
        const playerRank = Object.keys(allPlayers).find(
          (p) => allPlayers[p].user_id === interaction.user.id,
        );
        outputText.push(
          `----`,
          `\`${zeroPad(playerRank, 4)}.\` \`${zeroPad(player.current_amount && player.current_amount > 0 ? player.current_amount.toFixed(2) : 0, 8)}\`${LarryEmoji.line_down}${await displayUser(player.user_id, false)}`,
        );
      }
      outputText.push(
        ``,
        `-# Total **${totalCoin.toFixed(2)}** ${LarryEmoji.larry_gold} earned.`,
      );
      lbData = outputText;
    } else if (lbDisplay === `votes`) {
      // votes
      const fetchedData = await Players.findAll({
        order: [[`vote_count`, `DESC`]],
      });
      lbData = [];
      let userFound = false;
      let i = 0;
      for (const row of fetchedData.splice(0, 20)) {
        lbData.push(
          `\`${zeroPad(i + 1, 4)}\`${LarryEmoji.line_down}\`${zeroPad(row.vote_count, 5)}\`${LarryEmoji.line_down}\`${zeroPad(row.vote_streak, 3)}/${zeroPad(row.vote_streak_high, 3)}\`${LarryEmoji.line_down}${await displayUser(row.user_id, false)}`,
        );
        if (row.user_id === interaction.user.id) {
          userFound = true;
        }
        i++;
      }
      if (!userFound) {
        const row = fetchedData.find((u) => u.user_id === interaction.user.id);
        const playerRank = Object.keys(fetchedData).find(
          (p) => fetchedData[p].user_id === interaction.user.id,
        );
        lbData.push(
          `---`,
          `\`${zeroPad(playerRank, 4)}.\` \`${zeroPad(row.vote_count, 5)}\`${LarryEmoji.line_down}\`${zeroPad(row.vote_streak, 3)}/${zeroPad(row.vote_streak_high, 3)}\`${LarryEmoji.line_down}${await displayUser(row.user_id, false)}`,
        );
      }
    } else {
      const theWhere = {};

      if (lbPeriod !== `all`) {
        const periodTime = new Date();
        periodTime.setHours(0);
        periodTime.setMinutes(0);
        periodTime.setSeconds(0);
        periodTime.setMilliseconds(0);
        switch (lbPeriod) {
          case `today`:
            // No change to time
            break;
          case `week`:
            periodTime.setDate(periodTime.getDate() - periodTime.getDay());
            break;
          case `month`:
            periodTime.setDate(1);
            break;
          case `year`:
            periodTime.setDate(1);
            periodTime.setMonth(0);
            break;
        }
        theWhere[`createdAt`] = {
          [Op.gt]: periodTime,
        };
      }
      if (lbType !== `servers` && !lbGlobal) {
        theWhere[`guild_id`] = interaction.guild.id;
      }
      if (lbGame !== `all`) {
        theWhere[`game`] = lbGame;
      }

      const fetchedData = await Games.findAll(
        theWhere && Object.keys(theWhere).length > 0
          ? { where: theWhere }
          : undefined,
      );

      // with fetched data, we want to make it sortable
      const guildCounts = {};
      const playerCounts = {};

      for (const row of fetchedData) {
        const gamePlayers = !testMode
          ? JSON.parse(row.game_players)
          : [...row.game_players];
        const gameWinners = !testMode
          ? JSON.parse(row.game_winners)
          : !row.game_winners
            ? []
            : [...row.game_winners];
        if (
          gamePlayers &&
          (testMode || (!testMode && gamePlayers.length > 4))
        ) {
          // Games must have 5 or more players to qualify.
          if (!guildCounts[row.guild_id]) {
            guildCounts[row.guild_id] = { id: row.guild_id, plays: 1 };
          } else {
            guildCounts[row.guild_id].plays =
              guildCounts[row.guild_id].plays + 1;
          }

          for (const player of gamePlayers) {
            if (!playerCounts[player]) {
              playerCounts[player] = {
                id: player,
                plays: 1,
                wins: 0,
                hosts: 0,
              };
            } else {
              playerCounts[player].plays = playerCounts[player].plays + 1;
            }
            if (gameWinners && gameWinners.includes(player)) {
              playerCounts[player].wins = playerCounts[player].wins + 1;
            }
          }

          // keep host separate incase the host left the game
          if (row.game_host !== interaction.client.user.id) {
            if (!playerCounts[row.game_host]) {
              playerCounts[row.game_host] = {
                id: row.game_host,
                plays: 0,
                wins: 0,
                hosts: 1,
              };
            } else {
              playerCounts[row.game_host].hosts =
                playerCounts[row.game_host].hosts + 1;
            }
          }
        }
      }

      // data is set, now we sort and display
      // use object.values to sort (id is [0])
      const sortableData = Object.values(
        lbType === `servers` ? guildCounts : playerCounts,
      );
      if (lbType !== `servers`) {
        sortableData.sort((a, b) =>
          lbSort !== `DESC`
            ? a[lbDisplay] - b[lbDisplay]
            : b[lbDisplay] - a[lbDisplay],
        );
      } else {
        sortableData.sort((a, b) =>
          lbSort !== `DESC` ? a.plays - b.plays : b.plays - a.plays,
        );
      }

      lbData = sortableData;
    }
  };
  await getLeaderboardData();

  const getLeaderboardContainer = async (showControls = true) => {
    const lbContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `### Larry Top ${ucWords(lbType)}\n-# **${lbDisplay.toUpperCase()}**`,
            ),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(`${urls.web}/img/1771669154004_1.png`),
          ),
      )

      .addSeparatorComponents((separator) => separator);

    if (lbData.length < 1) {
      lbContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`No Data.`),
      );
    } else if (lbDisplay === `votes` || lbDisplay === `richlist`) {
      lbContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(lbData.join(`\n`)),
      );
    } else {
      const lbContent = [];

      let currentItemFound = false;
      let key = 0;

      for (const item of lbData.slice(0, 20)) {
        const guild =
          lbType !== `servers`
            ? false
            : interaction.client.guilds.cache.get(item.id);
        const displayName =
          lbType !== `servers`
            ? await displayUser(item.id, false)
            : !guild
              ? `Unknown Server`
              : guild.name;

        lbContent.push(
          `\`${zeroPad(lbSort !== `ASC` ? key + 1 : lbData.length - key, 8)}\`${LarryEmoji.line_down}\`${lbType !== `servers` ? zeroPad(item[lbDisplay], 6) : zeroPad(item.plays, 6)}\`${LarryEmoji.line_down}${displayName}${item.id === interaction.user.id || item.id === interaction.guild.id ? LarryEmoji.larry_arrow_reverse : ``}`,
        );
        currentItemFound =
          (lbType === `servers` && item.id === interaction.guild.id) ||
          (lbType === `players` && item.id === interaction.user.id)
            ? true
            : currentItemFound;
        key++;
      }

      if (!currentItemFound) {
        // find them
        const currentItem = lbData.find((o) =>
          lbType !== `servers`
            ? o.id === interaction.user.id
            : o.id === interaction.guild.id,
        );
        const k = Object.keys(lbData).find((key) =>
          lbType !== `servers`
            ? lbData[key].id === interaction.user.id
            : lbData[key].id === interaction.guild.id,
        );
        if (k && currentItem) {
          if (lbSort !== `ASC`) {
            lbContent.push(
              `...`,
              `\`${zeroPad(lbSort !== `ASC` ? k + 1 : lbData.length - k, 8)}\`${LarryEmoji.line_down}\`${lbType !== `servers` ? zeroPad(currentItem[lbDisplay], 6) : zeroPad(currentItem.plays, 6)}\`${LarryEmoji.line_down}${lbType !== `servers` ? await displayUser(interaction.user.id, false) : interaction.guild.name}${LarryEmoji.larry_arrow_reverse}`,
            );
          } else {
            lbContent.unshift(
              `\`${zeroPad(lbSort !== `ASC` ? k + 1 : lbData.length - k, 8)}\`${LarryEmoji.line_down}\`${lbType !== `servers` ? zeroPad(currentItem[lbDisplay], 6) : zeroPad(currentItem.plays, 6)}\`${LarryEmoji.line_down}${lbType !== `servers` ? await displayUser(interaction.user.id, false) : interaction.guild.name}${LarryEmoji.larry_arrow_reverse}`,
              `...`,
            );
          }
        }
      }

      lbContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(lbContent.join(`\n`)),
      );
    }
    // TODO display the user or server if not in top 20...
    if (showControls) {
      const actionRowComponents = [
        new ButtonBuilder()
          .setCustomId(`sort`)
          .setStyle(ButtonStyle.Secondary)
          .setLabel(`Sort ${lbSort.toUpperCase()}`)
          .setEmoji(lbSort === `DESC` ? `🔽` : `🔼`),
      ];
      if (lbType !== `servers`) {
        actionRowComponents.push(
          new ButtonBuilder()
            .setCustomId(`global`)
            .setDisabled(lbType !== `players` ? true : false)
            .setStyle(ButtonStyle.Secondary)
            .setLabel(lbGlobal ? `Globally` : `In ${interaction.guild.name}`)
            .setEmoji(lbGlobal ? `🌐` : `🏠`),
        );
      }

      lbContainer
        .addSeparatorComponents((separator) => separator)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`-# **Filters:**`),
        )
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(actionRowComponents),
        );

      const games = [];

      fs.readdir(path.join(__dirname, `../games`), async (err, files) => {
        for (const file of files) {
          games.push(file.replace(`.js`, ``));
        }
      });

      const gameMenu = new StringSelectMenuBuilder()
        .setCustomId(`game`)
        .setMaxValues(1)
        .setDisabled(
          lbDisplay === `votes` || lbDisplay === `richlist` ? true : false,
        )
        .setPlaceholder(`Select what game to display`);

      const aCommands = await interaction.client.application.commands.fetch();

      const cmds = aCommands.filter((c) => games.includes(c.name));
      let c = 0;
      const sortable = [];
      for (const cmd of cmds) {
        sortable.push([cmd[1].name, cmd]);
      }
      sortable.sort((a, b) => {
        return a[0] - b[0];
      });
      for (const item of sortable) {
        const cmd = item[0];
        if (c < 25 && help[cmd]) {
          gameMenu.addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel(help[cmd].nicename)
              .setValue(cmd)
              .setEmoji(
                LarryEmoji[`game_${cmd}`]
                  ? LarryEmoji[`game_${cmd}`]
                  : LarryEmoji.larry,
              )
              .setDefault(lbGame == cmd ? true : false)
              .setDescription(`${help[cmd].nicename} total`),
          );
        }
        c++;
      }

      lbContainer
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`-# **Display:**`),
        )
        .addSeparatorComponents((separator) => separator)
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(gameMenu),
        );
      // show select menu to determine wins/hosts/points?
      if (lbType === `players`) {
        lbContainer.addActionRowComponents((actionRow) =>
          actionRow.setComponents(
            new StringSelectMenuBuilder()
              .setCustomId(`display`)
              .setMaxValues(1)
              .setPlaceholder(`Select what to display`)
              .addOptions(
                new StringSelectMenuOptionBuilder()
                  .setValue(`plays`)
                  .setLabel(`Plays`)
                  .setEmoji(`🎲`)
                  .setDefault(lbDisplay === `plays` ? true : false),
                new StringSelectMenuOptionBuilder()
                  .setValue(`wins`)
                  .setLabel(`Wins`)
                  .setEmoji(`🏆`)
                  .setDefault(lbDisplay === `wins` ? true : false),
                new StringSelectMenuOptionBuilder()
                  .setValue(`hosts`)
                  .setLabel(`Hosts`)
                  .setEmoji(`🌟`)
                  .setDefault(lbDisplay === `hosts` ? true : false),
                // new StringSelectMenuOptionBuilder()
                //  .setValue(`votes`)
                //  .setLabel(`Votes`)
                //  .setEmoji(`✅`)
                //  .setDefault(lbDisplay === `votes` ? true : false),
                new StringSelectMenuOptionBuilder()
                  .setValue(`richlist`)
                  .setLabel(`Rich List`)
                  .setEmoji(LarryEmoji.larry_gold)
                  .setDefault(lbDisplay === `richlist` ? true : false),
              ),
          ),
        );
      }
      lbContainer.addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`period`)
            .setMaxValues(1)
            .setPlaceholder(`Select what period`)
            .setDisabled(
              lbDisplay === `votes` || lbDisplay === `richlist` ? true : false,
            )
            .addOptions(
              new StringSelectMenuOptionBuilder()
                .setValue(`all`)
                .setLabel(`All time`)
                .setDefault(lbPeriod === `all` ? true : false),
              new StringSelectMenuOptionBuilder()
                .setValue(`today`)
                .setLabel(`Today`)
                .setDefault(lbPeriod === `today` ? true : false),
              new StringSelectMenuOptionBuilder()
                .setValue(`week`)
                .setLabel(`This Week`)
                .setDefault(lbPeriod === `wins` ? true : false),
              new StringSelectMenuOptionBuilder()
                .setValue(`month`)
                .setLabel(`This Month`)
                .setDefault(lbPeriod === `month` ? true : false),
              new StringSelectMenuOptionBuilder()
                .setValue(`year`)
                .setLabel(`This Year`)
                .setDefault(lbPeriod === `year` ? true : false),
            ),
        ),
      );
    }

    return [lbContainer];
  };

  const response = await interaction.followUp({
    components: await getLeaderboardContainer(true),
    flags: MessageFlags.IsComponentsV2,
    withResponse: true,
  });

  const collectorFilter = (i) => i.user.id === interaction.user.id;

  const collector = response.createMessageComponentCollector({
    collectorFilter,
    time: 120000,
  });

  collector.on(`collect`, async (i) => {
    // stuff
    if (i.user.id !== interaction.user.id) {
      i.reply({
        content: `${LarryEmoji.skull} These are not for you!`,
        flags: MessageFlags.Ephemeral,
      });
    } else if (i.customId === `global`) {
      await i.deferUpdate();
      lbGlobal = !lbGlobal;
      await getLeaderboardData();
      await response.edit({
        components: await getLeaderboardContainer(true),
      });
    } else if (i.customId === `period`) {
      await i.deferUpdate();
      lbPeriod = i.values[0];
      await getLeaderboardData();
      await response.edit({
        components: await getLeaderboardContainer(true),
      });
    } else if (i.customId === `game`) {
      await i.deferUpdate();
      lbGame = i.values[0];
      await getLeaderboardData();
      await response.edit({
        components: await getLeaderboardContainer(true),
      });
    } else if (i.customId === `sort`) {
      await i.deferUpdate();
      lbSort = lbSort === `DESC` ? `ASC` : `DESC`;
      lbData.reverse();
      await response.edit({
        components: await getLeaderboardContainer(true),
      });
    } else if (i.customId === `display`) {
      await i.deferUpdate();
      lbDisplay = i.values[0];
      await getLeaderboardData();
      await response.edit({
        components: await getLeaderboardContainer(true),
      });
    }
  });

  collector.on(`end`, async () => {
    await response.edit({
      components: await getLeaderboardContainer(false),
    });
  });
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`leaderboard`)
    .setDescription(`Larry Leaders`)
    .setContexts(0)
    .addSubcommand((subcommand) =>
      subcommand.setName(`players`).setDescription(`Top players`),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName(`servers`).setDescription(`Top servers`),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName(`friends`).setDescription(`Best friendships`),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`secrets`)
        .setDescription(`Who has found the most secrets?`),
    ),
  async execute(interaction) {
    switch (interaction.options.getSubcommand()) {
      case `servers`:
        doLeaderboardV2(interaction, `servers`);
        break;
      case `secrets`:
        doSecrets(interaction);
        break;
      case `friends`:
        doTopFriends(interaction);

        break;
      default:
        doLeaderboardV2(interaction);
        break;
    }
  },
};
