/*
 * Player clicks start, shows embed with their actions
 * when they stop or die, then update main message
 */

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  MessageFlags,
  ButtonStyle,
  EmbedBuilder,
  ComponentType,
  time,
} = require(`discord.js`);

const { sendHostMsg, displayUser, gameOverEmbed, endGame } = require(
  `inc/commonFunctions.js`,
);
const { urls } = require(`data/config`);
const logger = require(`inc/logger.js`);
const { LarryEmoji } = require(`data/LarryImports`);
const endRound = async (interaction) => {
  // Do end round actions...
  try {
    const theGame = interaction.client.activeGames.get(interaction.channel.id);

    if (!theGame) return;

    if (theGame && theGame.roundMsg && theGame.currentRound) {
      // Remove the "start rolling" button
      await theGame.roundMsg.edit({ components: [] });
    }

    const scoreMap = {
      hi: {
        30: 10,
        29: 9,
        28: 8,
        27: 7,
        26: 6,
        25: 5,
        24: 3,
        23: 3,
        22: 2,
        21: 1, // or lower
      },
      lo: {
        5: 10,
        6: 9,
        7: 8,
        8: 7,
        9: 6,
        10: 5,
        11: 4,
        12: 3,
        13: 2,
        14: 1, // or higher
      },
      dice: {
        "1️⃣": 1,
        "2️⃣": 2,
        "3️⃣": 3,
        "4️⃣": 4,
        "5️⃣": 5,
        "6️⃣": 6,
      },
    };

    // Calculate scores
    // Add the first 5 dice
    // Check if dice 6 has up or down
    const sortableScores = [];
    for (const userId of Object.keys(theGame.playerResults)) {
      // total of dice
      let diceSum = 0;
      let rate = 0;
      let multiplier = 1;
      if (
        !theGame.playerResults[userId].rounds[theGame.currentRound] ||
        theGame.playerResults[userId].rounds[theGame.currentRound].length < 1
      ) {
        continue;
      }
      for (
        let d = 0;
        d < theGame.playerResults[userId].rounds[theGame.currentRound].length;
        d++
      ) {
        const theDice =
          theGame.playerResults[userId].rounds[theGame.currentRound][d][0];
        if (d < 5) {
          diceSum = diceSum + parseFloat(scoreMap.dice[theDice]);
        } else {
          // special die
          rate = theDice[1] == `⬆` ? `hi` : `lo`;
          multiplier = theDice[0];
        }
      }

      // Check the score map for that rate and find the score
      let calcScore = !scoreMap[rate][diceSum] ? 1 : scoreMap[rate][diceSum];

      // Multiply the score
      calcScore = calcScore * parseInt(multiplier);

      theGame.playerResults[userId].score =
        !theGame.playerResults[userId].score ||
        theGame.playerResults[userId].score == 0
          ? calcScore
          : calcScore + parseFloat(theGame.playerResults[userId].score);

      sortableScores.push([userId, theGame.playerResults[userId].score]);
    }
    sortableScores.sort((a, b) => {
      return b[1] - a[1];
    }); // sort the scores

    const scoreDescription = [];
    for (const score of sortableScores) {
      scoreDescription.push(
        `\`${score[1]}\`${LarryEmoji.line_down}${await displayUser(score[0])}`,
      );
    }
    // check if highest is over 100
    const winners = sortableScores[0][1] >= 100 ? [sortableScores[0][0]] : [];
    if (winners && winners.length > 0 && sortableScores.length > 1) {
      let p = 1;
      while (sortableScores[p][1] == sortableScores[0][1]) {
        winners.push(sortableScores[p][0]);
        p++;
      }
    }
    const scoreEmbed = new EmbedBuilder()
      .setColor(`Blue`)
      .setTitle(`Round ${theGame.currentRound} Scores`);

    // if winners.length > 0, the game is over...
    // We need to separate scoreDesciption in to lines and limit it to 20 per Embed
    const size = 20;
    const embedContent = [];
    for (let p = 0; p < scoreDescription.length; p += size) {
      embedContent.push(scoreDescription.slice(p, p + size));
    }
    for (let p = 0; p < embedContent.length; p++) {
      scoreEmbed.setDescription(embedContent[p].join(`\n`));
      await interaction.channel.send({ embeds: [scoreEmbed] });
    }

    if (winners.length <= 0) {
      startRound(interaction);
    } else {
      const winnerMentions = [];

      for (const winner of winners) {
        winnerMentions.push(`${await displayUser(winner)}`);
      }
      const scoreEmbed = await gameOverEmbed(interaction);
      scoreEmbed.setDescription(
        `The winner${
          winners.length == 1 ? ` is` : `s are`
        } ${winnerMentions.join(` `)} with \`${
          sortableScores[0][1]
        }\` points!\n\nThank you for playing!`,
      );

      await interaction.channel.send({ embeds: [scoreEmbed] });

      theGame.winners = winners;
      theGame.scores = theGame.playerScores; // Try get record points?
      endGame(interaction);
    }
  } catch (e) {
    logger.error(e, `Hilo dice round error`);
  }
};

const startRound = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  theGame.roundActive = false; // if stays false, then it will end game
  theGame.currentRound = theGame.currentRound + 1; // Increase round number

  // lock num increased once per roll
  const playerReplies = {}; // id: reply

  const getPlayerDice = (i, reroll = false) => {
    const theGame = i.client.activeGames.get(i.channel.id);

    if (!theGame.playerResults[i.user.id].rounds[theGame.currentRound]) {
      theGame.playerResults[i.user.id].rounds[theGame.currentRound] = [];
    }

    // Buttons are all grey
    // Turn blue when selected
    // turn red when "locked"
    // green to roll again

    // row 1: numbered dice (5)
    // row 2: hi/low die
    // row 3: keep rolling
    const action_rows = [new ActionRowBuilder(), new ActionRowBuilder()];

    // [dice, locked, selected]
    if (reroll) {
      theGame.playerResults[i.user.id].rollNum =
        theGame.playerResults[i.user.id].rollNum + 1;
    }

    const sortedDice = [];
    for (let d = 0; d < 6; d++) {
      if (
        reroll && // It is a reroll
        theGame.playerResults[i.user.id].rounds[theGame.currentRound] && // The player round exists
        (!theGame.playerResults[i.user.id].rounds[theGame.currentRound][d] || // The dice does not exist
          (theGame.playerResults[i.user.id].rounds[theGame.currentRound][d] && // the dice exists
            theGame.playerResults[i.user.id].rounds[theGame.currentRound][
              d
            ][1] !== true)) // but it is not locked
      ) {
        // It isn't locked, we can refresh it

        if (d < 5) {
          // Normal dice

          const n = Math.floor(Math.random() * theGame.dice.length);
          theGame.playerResults[i.user.id].rounds[theGame.currentRound][d] = [
            theGame.dice[n],
            false,
            false,
          ];
        } else {
          // Special
          const n = Math.floor(Math.random() * theGame.secondaryDice.length);
          theGame.playerResults[i.user.id].rounds[theGame.currentRound][d] = [
            theGame.secondaryDice[n],
            false,
            false,
          ];
        }
      }

      // We will sort the dice so disabled go to the start
      if (d < 5) {
        const button = new ButtonBuilder()
          .setCustomId(`click_${d}`)
          .setLabel(
            theGame.playerResults[i.user.id].rounds[theGame.currentRound][d][0],
          )
          .setStyle(
            !theGame.playerResults[i.user.id].rounds[theGame.currentRound][d][2]
              ? ButtonStyle.Secondary
              : ButtonStyle.Primary,
          )
          .setDisabled(
            theGame.playerResults[i.user.id].rounds[theGame.currentRound][
              d
            ][1] == true
              ? true
              : false,
          );
        if (
          theGame.playerResults[i.user.id].rounds[theGame.currentRound][d][1] ==
          true
        ) {
          sortedDice.unshift(button);
        } else {
          sortedDice.push(button);
        }
      } else {
        action_rows[1].addComponents(
          new ButtonBuilder()
            .setStyle(
              !theGame.playerResults[i.user.id].rounds[theGame.currentRound][
                d
              ][2]
                ? ButtonStyle.Secondary
                : ButtonStyle.Danger,
            )
            .setCustomId(`click_${d}`)
            .setLabel(
              `${theGame.playerResults[i.user.id].rounds[theGame.currentRound][
                d
              ][0].join(` `)}`,
            )
            .setDisabled(
              theGame.playerResults[i.user.id].rounds[theGame.currentRound][
                d
              ][1] == true
                ? true
                : false,
            ),
        );
      }
    }
    for (const b of sortedDice) {
      action_rows[0].addComponents(b);
    }

    if (theGame.playerResults[i.user.id].rollNum < 5) {
      action_rows.push(new ActionRowBuilder());
      action_rows[2].addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Success)
          .setLabel(`Keep rolling`)
          .setCustomId(`dice_roll`)
          .setDisabled(
            theGame.playerResults[i.user.id].rounds[theGame.currentRound].every(
              (pd) => pd[1] == true,
            ) || theGame.playerResults[i.user.id].rollNum > 4
              ? true
              : false,
          ),
      );
    }
    return action_rows;
  };

  try {
    const countdown = new Date();
    countdown.setSeconds(countdown.getSeconds() + 45);

    // Anything not locked will
    const endLine = `Click "Start Rolling" to begin.\n-# Playing to __${
      theGame.playTo
    }__. Round ends ${time(countdown, `R`)}`;
    let roundEmbed = new EmbedBuilder()
      .setColor(`Blue`)
      .setTitle(`Round ${theGame.currentRound}`)
      .setDescription(endLine);
    const startButton = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`dice_start`)
        .setStyle(ButtonStyle.Primary)
        .setEmoji(`🎲`)
        .setLabel(`Start rolling`),
    );
    theGame.roundMsg = await interaction.channel.send({
      embeds: [roundEmbed],
      components: [startButton],
    });
    // Start a collector to start rolling
    theGame.roundCollector =
      interaction.channel.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 45000,
      });
    // They click the button, get a message with new buttons & collector
    theGame.roundCollector.on(`collect`, async (i) => {
      if (!theGame) {
        // Shouldn't happen
        await i.reply({
          content: `There is no game here.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (!theGame.players.includes(i.user.id)) {
        // User not in the game
        await i.reply({
          content: `You are not in this game.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (i.customId == `dice_start`) {
        if (!theGame.playerResults[i.user.id].rounds[theGame.currentRound]) {
          theGame.playerResults[i.user.id].rounds[theGame.currentRound] = [];
          theGame.playerResults[i.user.id].rollNum = 0;
          theGame.playerResults[i.user.id].rollSelections = 0;
        } else {
          await i.reply({
            content: `You've already started rolling`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        theGame.roundActive = true;

        const endLine = [
          `**Current score (excluding this round):** ${
            theGame.playerResults[i.user.id].score
          }`,
          `- You must select at least **1** button to continue.`,
          `- When time is up, all visible dice will be selected`,
          `- "Interaction Failed" will appear if you click after time is up`,
          `- You can click dice to select or de-select them until you choose to re-roll`,
          `- You can re-roll **${
            4 - theGame.playerResults[i.user.id].rollNum
          }** more times`,
          `-# Playing to __${theGame.playTo}__. Round ends ${time(
            countdown,
            `R`,
          )}`,
        ];
        const replyEmbed = new EmbedBuilder()
          .setColor(`Blue`)
          .setTitle(`Round ${theGame.currentRound}`)
          .setThumbnail(`${urls.web}/img/hiloscore.png`)
          .setDescription(endLine.join(`\n`));

        playerReplies[i.user.id] = await i.reply({
          flags: MessageFlags.Ephemeral,
          embeds: [replyEmbed],
          components: await getPlayerDice(i, true),
        });
        return;
      }

      theGame.roundActive = true;
      if (
        theGame.playerResults[i.user.id].rounds[theGame.currentRound] &&
        theGame.playerResults[i.user.id].rounds[theGame.currentRound].length >
          0 &&
        (theGame.playerResults[i.user.id].rounds[theGame.currentRound].every(
          (pd) => pd[1] == true,
        ) ||
          theGame.playerResults[i.user.id].rollNum > 4)
      ) {
        // The user is in the game, but already out

        await i.reply({
          content: `Your round has already finished.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      roundEmbed = new EmbedBuilder()
        .setColor(`Aqua`)
        .setTitle(`Your dice`)
        .setDescription(`You must click to accept at least one die.`);

      await i.deferUpdate(); // Needed to stop interaction failed

      // if its a number, then we update it, increase roll number to match the total locked
      // if its dice_roll, confirm they have one locked in this round (rollNum == locked dice number)

      if (i.customId == `dice_roll`) {
        // They're trying to reroll

        if (
          !theGame.playerResults[i.user.id] ||
          !theGame.playerResults[i.user.id].rounds ||
          !theGame.playerResults[i.user.id].rounds[theGame.currentRound] ||
          !theGame.playerResults[i.user.id].rounds[theGame.currentRound].find(
            (d) => d[1] == false && d[2] == true,
          )
        ) {
          await i.followUp({
            content: `You need to make a selection first!`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        if (
          theGame.playerResults[i.user.id].rollNum < 5 &&
          !theGame.playerResults[i.user.id].rounds[theGame.currentRound].every(
            (pd) => pd[1] == true,
          )
        ) {
          // Anything slected and not locked must be locked now
          for (
            let d = 0;
            d <
            theGame.playerResults[i.user.id].rounds[theGame.currentRound]
              .length;
            d++
          ) {
            if (
              theGame.playerResults[i.user.id].rounds[theGame.currentRound][
                d
              ][2] == true &&
              theGame.playerResults[i.user.id].rounds[theGame.currentRound][
                d
              ][1] != true
            ) {
              theGame.playerResults[i.user.id].rounds[theGame.currentRound][
                d
              ][1] = true;
            }
          }
          const endLine = [
            `**Current score (excluding this round):** ${
              theGame.playerResults[i.user.id].score
            }`,
            `- You must select at least **1** button to continue.`,
            `- When time is up, all visible dice will be selected`,
            `- You can click dice to select or de-select them until you choose to re-roll`,
            `- You can re-roll **${
              4 - theGame.playerResults[i.user.id].rollNum
            }** more times`,
            `-# Playing to __${theGame.playTo}__. Round ends ${time(
              countdown,
              `R`,
            )}`,
          ];
          const replyEmbed = new EmbedBuilder()
            .setColor(`Blue`)
            .setTitle(`Round ${theGame.currentRound}`)
            .setThumbnail(`${urls.web}/img/hiloscore.png`)
            .setDescription(endLine.join(`\n`));
          await playerReplies[i.user.id].edit({
            embeds: [replyEmbed],
            components: await getPlayerDice(i, true),
            flags: MessageFlags.Ephemeral,
          });
          return;
        } else {
          await i.followUp({
            content: `You cannot roll again.`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
      }

      // They clicked a dice, let's toggle it

      theGame.playerResults[i.user.id].rounds[theGame.currentRound][
        parseInt(i.customId.replace(`click_`, ``))
      ][2] =
        !theGame.playerResults[i.user.id].rounds[theGame.currentRound][
          parseInt(i.customId.replace(`click_`, ``))
        ][2];

      await playerReplies[i.user.id].edit({
        components: await getPlayerDice(i),
        flags: MessageFlags.Ephemeral,
      });
      return;
    });
    theGame.roundCollector.on(`end`, async () => {
      // End the round
      // whatever dice people have are locked in
      if (!theGame.roundActive) {
        await theGame.roundMsg.edit({ components: [] });
        const cancelEmbed = await gameOverEmbed(interaction);

        cancelEmbed.setDescription(
          `Nobody played that round, so the game was ended. There were no winners.`,
        );

        await interaction.channel.send({ embeds: [cancelEmbed] });
        endGame(interaction);
      } else {
        endRound(interaction);
      }
    });
  } catch (e) {
    logger.error(e, `hilodice game error`);
  }
};

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  theGame.roundActive = false;
  theGame.playerResults = {};

  theGame.currentRound = 0;
  theGame.playTo =
    interaction.options && interaction.options.getInteger(`play_to`)
      ? interaction.options.getInteger(`play_to`)
      : 100;
  theGame.dice = [`1️⃣`, `2️⃣`, `3️⃣`, `4️⃣`, `5️⃣`, `6️⃣`];
  theGame.secondaryDice = [
    [`1️⃣`, `⬆`],
    [`2️⃣`, `⬆`],
    [`3️⃣`, `⬆`],
    [`1️⃣`, `⬇`],
    [`2️⃣`, `⬇`],
    [`3️⃣`, `⬇`],
  ];

  // Set all the initial scores
  for (let p = 0; p < theGame.players.length; p++) {
    theGame.playerResults[theGame.players[p]] = {
      score: 0,
      rollNum: 0,
      rollSelections: 0,
      rounds: [[]],
      currentDice: [],
      currentSpecial: [],
    };
  }
  startRound(interaction);
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`hilodice`)
    // .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(0)
    .setDescription(`Start a game of Hi/Lo Dice`)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`Seconds to start`)
        .setRequired(false),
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
    .addIntegerOption((option) =>
      option
        .setName(`play_to`)
        .setMinValue(100)
        .setMaxValue(1000)
        .setDescription(`Score to play to (default 100)`)
        .setRequired(false),
    ),
  async execute(interaction) {
    await sendHostMsg(interaction, startGame, {
      limit:
        interaction.options && interaction.options.getInteger(`play_to`)
          ? interaction.options.getInteger(`play_to`)
          : 100,
    });
  },
};
