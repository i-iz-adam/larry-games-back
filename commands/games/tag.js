const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ComponentType,
  time,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  MessageFlags,
} = require(`discord.js`);

const {
  dSort,
  zeroPad,
  sendHostMsg,
  endGame,
  displayUser,
  gameOverEmbed,
  shuffle,
} = require(`inc/commonFunctions.js`);

const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const logger = require(`inc/logger.js`);

const checkAfkStatus = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  if (theGame) {
    if (theGame.currentIt) {
      // Mark them as AFK
      const theDesc = [
        `${await displayUser(
          theGame.currentIt,
          false,
        )} ran out of time to select, loses __5__ points and a life.`,
        `A new "it" will be determined.`,
      ];

      if (theGame.playerData[theGame.currentIt].lives <= 0) {
        // They're eliminated
        theDesc.push(
          `${await displayUser(
            theGame.currentIt,
            false,
          )} has no more lives and is eliminated.`,
        );
      }

      theGame.playerData[theGame.currentIt].score =
        parseFloat(theGame.playerData[theGame.currentIt].score) - 5; // remove 5 points
      theGame.playerData[theGame.currentIt].lives =
        theGame.playerData[theGame.currentIt].lives - 1;
      theGame.currentIt = ``; // clear the IT
      const itEmbed = new EmbedBuilder()
        .setColor(`Red`)
        .setTitle(`Missed!`)
        .setDescription(theDesc.join(`\n`));

      await interaction.channel.send({ embeds: [itEmbed] });
      checkRound(interaction);
    } else {
      logger.warn(`TAG - No current it.`);
      checkRound(interaction);
    }
  } else {
    // No tag game, just ignore
  }
};

const checkRound = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  const goEmbed = new EmbedBuilder().setColor(LarryColours.game);
  const goDescription = [`\`Lives\` \`Points\` \`Player\``];

  const lines = [];
  for (const player of Object.keys(theGame.playerData)) {
    lines.push([
      player,
      theGame.playerData[player].score ? theGame.playerData[player].score : 0,
      theGame.playerData[player].lives,
    ]);
  }

  lines.sort((a, b) => {
    return (
      dSort(parseFloat(b[2]), parseFloat(a[2])) ||
      dSort(parseFloat(b[1]), parseFloat(a[1]))
    );
  });

  // winner has most points with lives
  const maxDisplay = 10;
  for (const k in lines) {
    if (k < maxDisplay || lines[k][0] === theGame.currentIt) {
      goDescription.push(
        `\`${zeroPad(theGame.playerData[lines[k][0]].lives, 4)}\`${LarryEmoji.line_down}\`${zeroPad(
          lines[k][1],
          6,
        )}\`${LarryEmoji.line_down}${
          theGame.playerData[lines[k][0]].lives < 1
            ? `~~` + (await displayUser(lines[k][0])) + `~~`
            : await displayUser(lines[k][0])
        }`,
      );
    }
  }

  if (goDescription.length == 1) {
    goDescription.push(`There were no players in the game.`);
  }
  if (Object.keys(lines).length > 10) {
    goDescription.push(``, `-# Only the top 10 players are displayed.`);
  }
  goEmbed.setDescription(goDescription.join(`\n`));

  if (
    Object.keys(theGame.playerData).filter(
      (p) => theGame.playerData[p].lives >= 1,
    ).length <= 2
  ) {
    // GAME OVER
    const goEmbed = await gameOverEmbed(interaction);
    theGame.winners = [lines[0][0]];
    goDescription.unshift(
      `The winner is ${await displayUser(lines[0][0])}`,
      ``,
    );

    goEmbed.setDescription(goDescription.join(`\n`));

    await interaction.channel.send({ embeds: [goEmbed] });

    endGame(interaction);

    // Show stats for...
    // Most tag % (tagged / tagged+missed)
    // Work out a score? Tag = 1, miss = 0, hit = -1
  } else {
    const goEmbed = new EmbedBuilder();
    goEmbed
      .setColor(`Blue`)
      .setTitle(`Scores`)
      .setDescription(goDescription.join(`\n`));
    // Continue
    interaction.channel.send({ embeds: [goEmbed] });
    startTag(interaction);
  }
};

const startTag = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  if (!theGame.currentIt || theGame.currentIt == ``) {
    // need to pick an it

    const itPlayers = shuffle(
      Object.keys(theGame.playerData).filter(
        (p) => theGame.playerData[p].lives > 0,
      ),
    );
    const itNum = Math.floor(Math.random() * itPlayers.length);
    theGame.currentIt = itPlayers[itNum];
  }

  theGame.currentRound = theGame.currentRound + 1;

  // Populate a dropdown with maximum of 5 players...
  // Each player has a random % chance of success
  // Success rate is 0 on join, but then changed when added to dropdown

  const tagSelect = new StringSelectMenuBuilder()
    .setCustomId(`select_tag`)
    .setPlaceholder(`Nobody selected`);

  const thePlayers = await shuffle(
    Object.keys(theGame.playerData).filter(
      (p) => theGame.playerData[p].lives > 0,
    ),
  ); // Shuffle players so they're not in same order

  for (let j = 0; j <= 5 && j <= thePlayers.length; j++) {
    if (thePlayers[j] && thePlayers[j] != theGame.currentIt) {
      // They can't tag themselves
      const thisUser = await interaction.client.users.cache.get(thePlayers[j]);
      const thisMember = await interaction.channel.guild.members.cache.get(
        thePlayers[j],
      );

      theGame.playerData[thePlayers[j]].success_rate = Math.floor(
        Math.random() * 10,
      ); // Between 0 (no chance) and 10 (100% chance).

      if (thisUser && (theGame.tagBack || thePlayers[j] !== theGame.lastIt)) {
        const rowOption = new StringSelectMenuOptionBuilder()
          .setLabel(
            thisMember && thisMember.nickname
              ? thisMember.nickname
              : thisUser.username,
          )
          .setValue(thisUser.id)
          .setDescription(
            `${thisUser.username} (${
              theGame.playerData[thePlayers[j]].success_rate * 10
            }%)`,
          )
          .setDefault(false);

        tagSelect.addOptions(rowOption);
      }
    }
  }
  const endCountdown = new Date();
  endCountdown.setSeconds(endCountdown.getSeconds() + theGame.timeForActions);
  // clearTimeout(interaction.client.tagTimeouts[interaction.channel.id]);
  const itEmbed = new EmbedBuilder()
    .setColor(`Purple`)
    .setTitle(`You're it!`)
    .setThumbnail(`https://media.giphy.com/media/3o6Mb5Cy5tZFkNLLLa/giphy.gif`)
    .setDescription(
      `${await displayUser(
        theGame.currentIt,
        false,
      )} is it. Select a person to try and tag. Ends ${time(endCountdown, `R`)}`,
    );

  const theComponents = new ActionRowBuilder().addComponents(tagSelect);

  const itMsg = await interaction.channel.send({
    content: `${await displayUser(theGame.currentIt, true)}`,
    embeds: [itEmbed],
    components: [theComponents],
  });

  // Start a collector
  theGame.collector = itMsg.createMessageComponentCollector({
    componentType: ComponentType.StringSelect,
    time: theGame.timeForActions * 1000,
  });

  let tagged = false;
  theGame.collector.on(`collect`, async (i) => {
    if (i.user.id !== theGame.currentIt) {
      // Do nothing
      await i.reply({
        content: `You're not it!`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    } else if (
      Object.keys(theGame.playerData).includes(i.values[0]) &&
      theGame.playerData[i.values[0]].lives >= 1
    ) {
      await i.deferUpdate();
      const theChance = theGame.playerData[i.values[0]].success_rate
        ? theGame.playerData[i.values[0]].success_rate / 10
        : 0;

      if (
        theGame.playerData[i.values[0]].hide &&
        parseFloat(theGame.playerData[i.values[0]].hide) > 0
      ) {
        const itEmbed = new EmbedBuilder()
          .setColor(`Yellow`)
          .setTitle(`Hiding!`)
          .setDescription(
            `${await displayUser(
              i.values[0],
            )} was hiding so ${await displayUser(
              theGame.currentIt,
            )}'s tag failed and they're still it.`,
          );
        theGame.playerData[i.values[0]].hide =
          parseFloat(theGame.playerData[i.values[0]].hide) - 1;

        theGame.pointsToWin =
          parseFloat(theGame.pointsToWin) > -5
            ? parseFloat(theGame.pointsToWin) - 1
            : -5;

        await interaction.channel.send({ embeds: [itEmbed] });

        tagged = true;
        theGame.collector.stop();
      } else if (Math.random() < theChance) {
        // Remove a live
        theGame.playerData[i.values[0]].lives =
          theGame.playerData[i.values[0]].lives - 1;
        // Add some points
        theGame.playerData[i.user.id].score =
          theGame.playerData[i.user.id].score + theGame.pointsToWin;

        const theDesc = [
          `${await displayUser(
            theGame.currentIt,
          )} successfully tagged ${await displayUser(
            i.values[0],
          )} and receives \`${parseFloat(theGame.pointsToWin)}\` points.`,
        ];

        if (theGame.playerData[i.values[0]].lives <= 0) {
          // They're eliminated
          theDesc.push(
            `${await displayUser(
              i.values[0],
            )} has no more lives and is eliminated.`,
            `${await displayUser(theGame.currentIt)} is still IT.`,
          );

          theGame.pointsToWin = 5; // Reset points to win
        } else {
          // They're still in
          theDesc.push(
            `${await displayUser(i.values[0])} loses a life and is now IT.`,
          );
          // Update the IT
          theGame.lastIt = theGame.currentIt; // Move the person to last it.
          theGame.currentIt = i.values[0]; // Make new person "it"
          theGame.pointsToWin = 5; // Reset points to win
        }

        const itEmbed = new EmbedBuilder()
          .setColor(`Green`)
          .setTitle(`Tagged!`)
          .setDescription(theDesc.join(`\n`));

        await interaction.channel.send({ embeds: [itEmbed] });
        tagged = true;
        theGame.collector.stop();

        return;
      } else {
        const itEmbed = new EmbedBuilder()
          .setColor(`Red`)
          .setTitle(`Missed!`)
          .setDescription(
            `${await displayUser(
              theGame.currentIt,
            )} tried to tag ${await displayUser(
              i.values[0],
            )} but was unsuccessful so they're still it.`,
          );

        theGame.pointsToWin =
          parseFloat(theGame.pointsToWin) > -5
            ? parseFloat(theGame.pointsToWin) - 1
            : -5;

        await interaction.channel.send({ embeds: [itEmbed] });

        tagged = true;
        theGame.collector.stop();
      }
    } else {
      await i.reply({
        content: `❌ ${await displayUser(i.values[0])} is not in the game.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  });

  theGame.collector.on(`end`, async () => {
    await itMsg.delete();
    if (tagged) {
      checkRound(interaction);
    } else {
      checkAfkStatus(interaction);
    }
  });
};

const startGame = async (interaction) => {
  // Games table will have all the players, we need to move it all to the ActiveTags table
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  theGame.currentIt = ``; // Who is currently "it"
  theGame.lastIt = ``; // The last successful tag is the "current winner" and cannot be tagged back
  theGame.playerData = {}; // Who is still alive
  theGame.tagBack = !interaction.options.getBoolean(`tag_back`)
    ? false
    : interaction.options.getBoolean(`tag_back`);
  theGame.currentRound = 0; // Just for tracking number
  theGame.pointsToWin = 5; // Starts at 5 and decreases each miss
  theGame.timeForActions = 15;

  // Game data will be stored once game starts
  for (let p = 0; p < theGame.players.length; p++) {
    theGame.playerData[theGame.players[p]] = {
      score: 0, // Holds the score
      lives: 3, // Everyone starts with 3 lives
      missed: 0, // NOT NEEDED?
      success_rate: 0,
      hide: 0, // shields
      reflect: 0,
      alive: true, // If they have 0 lives they're dead anyway...
    };
  }

  startTag(interaction);
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`tag`)
    .setDescription(`Start a game of Tag`)
    .setContexts(0)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`Time until game begins.`),
    )
    .addIntegerOption((option) =>
      option
        .setName(`max_players`)
        .setMinValue(2)
        .setDescription(
          `Maximum number of players which can join (can not exceed any default)`,
        )
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`allow_tagback`)
        .setDescription(`Allow tag back? (default false)`),
    ),
  async execute(interaction) {
    sendHostMsg(interaction, startGame);
  },
};
