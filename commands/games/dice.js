const {
  SlashCommandBuilder,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  ContainerBuilder,
  time,
} = require(`discord.js`);
const { getPerks } = require("inc/perksManager");
const {
  zeroPad,
  sendHostMsg,
  displayUser,
  endGame,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);
const logger = require(`inc/logger.js`);
const { giveCoin } = require(`inc/larryCoin`);
const { PlayerEasterEggs } = require(`inc/database`);
const secretUnlocked = require(`inc/secretUnlocked`);
const { LarryColours, LarryMessages, LarryEmoji } = require(
  `data/LarryImports`,
);
const buttonRow = new ActionRowBuilder().addComponents(
  new ButtonBuilder()
    .setCustomId(`dice_roll`)
    .setStyle(ButtonStyle.Success)
    .setEmoji(LarryEmoji.dice_roll)
    .setLabel(`Roll`),
  new ButtonBuilder()
    .setCustomId(`dice_stop`)
    .setStyle(ButtonStyle.Danger)
    .setLabel(`Stop`)
    .setEmoji(LarryEmoji.stop),
);

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  const allPerks = await getPerks(`dice_ignore_skull`, theGame.players, true);

  theGame.skullIgnore = {};
  for (const player of allPerks) {
    theGame.skullIgnore[player] = 1;
  }
  theGame.playTo = interaction.options.getInteger(`play_to`)
    ? interaction.options.getInteger(`play_to`)
    : 100;
  theGame.plainDice = !interaction.options.getBoolean(`plain_dice`)
    ? false
    : !interaction.options.getBoolean(`plain_dice`);
  theGame.exact = !interaction.options.getBoolean(`exact`)
    ? false
    : interaction.options.getBoolean(`exact`);
  theGame.eliminations = !interaction.options.getBoolean(`eliminations`)
    ? false
    : interaction.options.getBoolean(`eliminations`);
  theGame.extraDice = !interaction.options.getBoolean(`extra_dice`)
    ? false
    : interaction.options.getBoolean(`extra_dice`);
  theGame.reverse = !interaction.options.getBoolean(`reverse`)
    ? false
    : interaction.options.getBoolean(`reverse`);
  theGame.immediateEnd = !interaction.options.getBoolean(`end_immediately`)
    ? false
    : interaction.options.getBoolean(`end_immediately`);

  theGame.skulledPlayers = [];

  theGame.dice = [
    LarryEmoji.skull,
    !theGame.plainDice ? LarryEmoji.d1 : `1️⃣`,
    !theGame.plainDice ? LarryEmoji.d2 : `2️⃣`,
    !theGame.plainDice ? LarryEmoji.d3 : `3️⃣`,
    !theGame.plainDice ? LarryEmoji.d4 : `4️⃣`,
    !theGame.plainDice ? LarryEmoji.d5 : `5️⃣`,
    !theGame.plainDice ? LarryEmoji.d6 : `6️⃣`,
    !theGame.plainDice ? LarryEmoji.d10 : `🔟`,
  ];

  if (theGame.extraDice) {
    theGame.dice.push(!theGame.plainDice ? LarryEmoji.d10i : `🔙`);
  }

  theGame.playerScores = {};
  theGame.playerRounds = {};

  // Set all the initial scores
  for (let p = 0; p < theGame.players.length; p++) {
    theGame.playerScores[theGame.players[p]] = 0;
    theGame.playerRounds[theGame.players[p]] = [];
  }
  theGame.currentRound = -1; // Start on -1

  const startRound = async () => {
    if (
      !interaction.client.activeGames.has(interaction.channel.id) ||
      !theGame
    ) {
      logger.warn(`[DICE] Could not find game.`);
      return;
    }
    theGame.currentRound = theGame.currentRound + 1;
    const roundStopped = []; // List of IDs of stopped players
    const playerMessages = {}; // Store the player messages for this round
    const playerMessageComponents = {};
    const roundPlayers = []; // track players who clicked
    // Send message with start button
    const countdown = new Date();

    countdown.setSeconds(
      !theGame.reverse
        ? countdown.getSeconds() + 30
        : countdown.getSeconds() + 15,
    );

    const roundContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(`### Round ${theGame.currentRound + 1}`),
          )
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `-# Playing to ${!theGame.exact ? `` : `EXACTLY `}**${
                theGame.playTo
              }**. Round ends ${time(countdown, `R`)}`,
            ),
          )
          .setButtonAccessory(
            new ButtonBuilder()
              .setCustomId(`dice_start`)
              .setStyle(ButtonStyle.Primary)
              // .setEmoji(LarryEmoji.dice_roll)
              .setLabel(`Start rolling`),
          ),
      )
      .addSeparatorComponents((separator) => separator)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`Round started.`),
      );

    const resultEmbedLines = []; // Will store the output for the results
    const ignoreUsed = [];
    theGame.roundMsg = await interaction.channel.send({
      components: [roundContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    theGame.collector = interaction.channel.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: !theGame.reverse ? 30000 : 15000,
    });

    // Collector to catch start
    theGame.collector.on(`collect`, async (i) => {
      if (!theGame.players.includes(i.user.id)) {
        await i.reply({
          content: `${LarryEmoji.skull} You are not in this game.`,
          flags: MessageFlags.Ephemeral,
        });
      } else if (roundStopped.includes(i.user.id)) {
        // The user is in the game, but already out
        await i.reply({
          content: `${LarryEmoji.skull} Your round has already finished.`,
          flags: MessageFlags.Ephemeral,
        });
      } else if (
        i.customId === `dice_start` &&
        roundPlayers.includes(i.user.id)
      ) {
        await i.reply({
          content: `${LarryEmoji.skull} You've already started rolling.`,
          flags: MessageFlags.Ephemeral,
        });
      } else {
        const playerText = `\nClick ${LarryEmoji.dice_roll} to continue or ${LarryEmoji.stop} to end your round.\nRolling a ${LarryEmoji.skull} will end your round and you will get no points.${
          !theGame.extraDice
            ? ``
            : `\nRolling the black die will end your round and give you **-10 points**.`
        }`;

        // They are in the game, check if its start, roll or stop

        if (i.customId === `dice_start`) {
          if (!roundPlayers.includes(i.user.id)) {
            roundPlayers.push(i.user.id);
          }
          playerMessageComponents[i.user.id] = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(playerText),
            )
            .addActionRowComponents(buttonRow);

          theGame.playerRounds[i.user.id][theGame.currentRound] = [];
          playerMessages[i.user.id] = await i.reply({
            flags: [MessageFlags.Ephemeral, MessageFlags.IsComponentsV2],
            components: [playerMessageComponents[i.user.id]],
          });
        } else if (i.customId === `dice_roll`) {
          try {
            if (!i) return;
            await i.deferUpdate(); // Stop interaction failed

            let diceValue = Math.floor(Math.random() * theGame.dice.length);

            if (
              theGame.playerRounds[i.user.id] &&
              theGame.playerRounds[i.user.id][theGame.currentRound] &&
              theGame.playerRounds[i.user.id][theGame.currentRound].length <
                1 &&
              diceValue < 1 &&
              !theGame.extraDice
            ) {
              diceValue = Math.floor(
                Math.random() * (theGame.dice.length - 1) + 1,
              );
            }

            if (diceValue < 1 && theGame.skullIgnore[i.user.id] > 0) {
              ignoreUsed.push(i.user.id);
              theGame.skullIgnore[i.user.id] =
                theGame.skullIgnore[i.user.id] - 1;
              diceValue = Math.floor(
                Math.random() * (theGame.dice.length - 1) + 1,
              );
            }

            diceValue = diceValue == 7 ? 10 : diceValue;
            diceValue = diceValue == 8 ? -10 : diceValue;
            if (
              theGame.playerRounds[i.user.id] &&
              theGame.playerRounds[i.user.id][theGame.currentRound]
            ) {
              theGame.playerRounds[i.user.id][theGame.currentRound].push(
                diceValue,
              );

              const resultline = `${theGame.playerRounds[i.user.id][
                theGame.currentRound
              ]
                .map((r) => {
                  if (r == 10) {
                    return theGame.dice[7];
                  } else if (r == -10) {
                    return theGame.dice[8];
                  } else {
                    return theGame.dice[r];
                  }
                })
                .join(``)}`;
              // playerMessageComponents[i.user.id].components.pop(); // Remove the text
              if (diceValue === 0) {
                if (!theGame.skulledPlayers.includes(i.user.id)) {
                  theGame.skulledPlayers.push(i.user.id);
                }
                roundStopped.push(i.user.id);
                playerMessageComponents[i.user.id].components.pop(); // Remove buttons
                resultEmbedLines.push(
                  `\`${zeroPad("0", 3)}\`  ${await displayUser(i.user.id, false)} ${resultline}`,
                );
              }
              if (playerMessageComponents[i.user.id].components[0]) {
                playerMessageComponents[i.user.id].components[0].setContent(
                  `${playerText}\n\n-# **Your dice:**\n> ## ${resultline}\n-# **Score:** ${
                    theGame.playerRounds[i.user.id][
                      theGame.currentRound
                    ].includes(0)
                      ? 0
                      : theGame.playerRounds[i.user.id][
                          theGame.currentRound
                        ].reduce((a, b) => a + b, 0)
                  } / ${
                    theGame.playerScores[i.user.id] +
                    theGame.playerRounds[i.user.id][
                      theGame.currentRound
                    ].reduce((a, b) => a + b, 0)
                  }${!ignoreUsed || !ignoreUsed.includes(i.user.id) ? `` : `\n-# _One ignore skull was used._`}`,
                );
              }
              if (playerMessageComponents[i.user.id]) {
                playerMessages[i.user.id]
                  .edit({
                    components: [playerMessageComponents[i.user.id]],
                  })
                  .catch(() => {
                    logger.warn(`[DICE] Could not edit player message`);
                  });
              }

              if (diceValue === 0) {
                if (theGame.reverse) {
                  theGame.playerScores[i.user.id] =
                    theGame.playerScores[i.user.id] +
                    theGame.playerRounds[i.user.id][
                      theGame.currentRound
                    ].reduce((a, b) => a + b, 0); // Add the score of the dice
                }

                if (resultEmbedLines.length > 0) {
                  let linesToAdd = ``;
                  let l = 0;
                  while (
                    linesToAdd.length < 3800 &&
                    l < resultEmbedLines.length
                  ) {
                    if (
                      linesToAdd.length + resultEmbedLines[l].length + 2 <
                      3800
                    ) {
                      linesToAdd += `${resultEmbedLines[l]}\n`;
                      l++;
                    } else {
                      break;
                    }
                  }

                  roundContainer.components[2].setContent(linesToAdd);
                }
                if (roundContainer.components.length > 0) {
                  try {
                    await theGame.roundMsg.edit({
                      components: [roundContainer],
                    });
                  } catch {
                    logger.warn(`[DICE] Could not edit round message`);
                  }
                }
                if (roundStopped.length === theGame.players.length) {
                  theGame.collector.stop();
                }
              }
            }
          } catch (err) {
            logger.error(err, `Dice roll error`);
          }
        } else if (i.customId === `dice_stop`) {
          try {
            if (
              !theGame.playerRounds[i.user.id][theGame.currentRound] ||
              theGame.playerRounds[i.user.id][theGame.currentRound].length < 1
            ) {
              await i.reply({
                content: `You need to roll before you can stop.`,
                flags: MessageFlags.Ephemeral,
              });
            } else {
              roundStopped.push(i.user.id);
              await i.deferUpdate(); // Stop interaction failed
              playerMessageComponents[i.user.id].components.pop(); // remove the buttons
              // playerMessageComponents[i.user.id].components.pop(); // Remove the text
              const resultline = `${theGame.playerRounds[i.user.id][
                theGame.currentRound
              ]
                .map((r) => {
                  if (r == 10) {
                    return theGame.dice[7];
                  } else if (r == -10) {
                    return theGame.dice[8];
                  } else {
                    return theGame.dice[r];
                  }
                })
                .join(``)}${LarryEmoji.stop}`;
              if (
                playerMessageComponents[i.user.id] &&
                playerMessageComponents[i.user.id].components[0]
              ) {
                playerMessageComponents[i.user.id].components[0].setContent(
                  `${playerText}\n\n-# **Your dice:**\n> ## ${resultline}\n-# **Score:** ${theGame.playerRounds[
                    i.user.id
                  ][theGame.currentRound].reduce((a, b) => a + b, 0)} / ${
                    theGame.playerScores[i.user.id] +
                    theGame.playerRounds[i.user.id][
                      theGame.currentRound
                    ].reduce((a, b) => a + b, 0)
                  }`,
                );
              }
              resultEmbedLines.push(
                `\`${zeroPad(
                  theGame.playerRounds[i.user.id][theGame.currentRound].reduce(
                    (a, b) => a + b,
                    0,
                  ),
                  3,
                )}\`  ${await displayUser(i.user.id, false)} ${resultline}`,
              );
              if (
                playerMessages[i.user.id] &&
                playerMessageComponents[i.user.id]
              ) {
                playerMessages[i.user.id]
                  .edit({
                    components: [playerMessageComponents[i.user.id]],
                  })
                  .catch(() => {
                    logger.warn(`[DICE] Could not edit player message`);
                  });
              }
              theGame.playerScores[i.user.id] = !theGame.playerRounds[
                i.user.id
              ][theGame.currentRound]
                ? theGame.playerScores[i.user.id]
                : theGame.playerScores[i.user.id] +
                  theGame.playerRounds[i.user.id][theGame.currentRound].reduce(
                    (a, b) => a + b,
                    0,
                  ); // Add the score of the dice

              roundContainer.components[
                roundContainer.components.length - 1
              ].setContent(
                `${
                  resultEmbedLines >= 10
                    ? resultEmbedLines.slice(-10).join(`\n`)
                    : resultEmbedLines.join(`\n`)
                }`,
                // ),
              );

              await theGame.roundMsg
                .edit({ components: [roundContainer] })
                .catch(() => {
                  logger.warn(`[DICE] Could not edit round message`);
                });
            }
            if (
              theGame.immediateEnd && // It's immediate end
              ((!theGame.exact &&
                theGame.playerScores[i.user.id] >= theGame.playTo) || // Not exact and their total >=
                (theGame.exact &&
                  theGame.playerScores[i.user.id] == theGame.playTo)) // it is exact and they match
            ) {
              theGame.collector.stop();
            } else if (roundStopped.length === theGame.players.length) {
              theGame.collector.stop();
            }
          } catch (err) {
            logger.error(err, `Dice stop error`);
          }
        }
      }
    });
    theGame.collector.on(`end`, async () => {
      if (theGame.roundMsg) {
        roundContainer.components[0].accessory.setDisabled(true);
        theGame.roundMsg.edit({ components: [roundContainer] });
      } else {
        logger.warn(theGame.roundMsg, `[DICE] Could not find round message`);
      }
      if (roundPlayers.length < 1) {
        await interaction.channel.send({
          content: LarryMessages.noPlayers,
        });
        endGame(interaction);
      } else {
        endRound(interaction);
      }
    });
  };

  const endRound = async (interaction) => {
    const theGame = interaction.client.activeGames.get(interaction.channel.id);

    try {
      if (!theGame) {
        logger.warn(theGame, `Dice unexpected end`);
        interaction.channel.send(
          `${LarryEmoji.skull} The game ended unexpededly`,
        );
        endGame(interaction);
      } else {
        if (theGame.eliminations) {
          const eliminated = [];
          for (let i = 0; i < theGame.players.length; i++) {
            // Eliminate the player if they did not click
            if (
              !theGame.playerRounds[theGame.players[i]][theGame.currentRound] ||
              theGame.playerRounds[theGame.players[i]][theGame.currentRound]
                .length < 1
            ) {
              eliminated.push(theGame.players[i]);
            }
          }
          // Find those to eliminate FIRST, then delete them after.
          // Not sure if we should only eliminate in reverse mode?
          if (eliminated.length > 0) {
            for (let i = 0; i < eliminated.length; i++) {
              const index = theGame.players.indexOf(eliminated[i]);
              if (index > -1) {
                // only splice array when item is found
                theGame.players.splice(index, 1); // 2nd parameter means remove one item only
              }
              theGame.playerScores[eliminated[i]] = 0;
              delete theGame.playerScores[eliminated[i]];
            }
            const elim = [];
            for (const p of eliminated) {
              elim.push(await displayUser(p));
            }

            const scoreEmbed = new ContainerBuilder()
              .setAccentColor(LarryColours.error)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `### ${LarryEmoji.skull} Eliminated Players\nThe following players were eliminated for not stopping in time:\n>>> ${elim.join(
                    `, `,
                  )}`,
                ),
              );
            await interaction.channel.send({
              components: [scoreEmbed],
              flags: MessageFlags.IsComponentsV2,
            });
          }
        }

        if (theGame.exact) {
          // will they be eliminated?
          // if its not reverse and they exceed the amount - yes
          // if its reverse, it would be game over anyway.
          // if its rounds?
          // if its lives - yes.

          const eliminated = [];
          for (let i = 0; i < theGame.players.length; i++) {
            // Eliminate the player if their score is more than required
            if (theGame.playerScores[theGame.players[i]] > theGame.playTo) {
              eliminated.push(theGame.players[i]);
            }
          }

          // Find those to eliminate FIRST, then delete them after.
          // Not sure if we should only eliminate in reverse mode?
          if (eliminated.length > 0) {
            for (let i = 0; i < eliminated.length; i++) {
              const index = theGame.players.indexOf(eliminated[i]);
              if (index > -1) {
                // only splice array when item is found
                theGame.players.splice(index, 1); // 2nd parameter means remove one item only
              }
              theGame.playerScores[eliminated[i]] = 0;
              delete theGame.playerScores[eliminated[i]];
            }
            const elim = [];
            for (const p of eliminated) {
              elim.push(await displayUser(p));
            }

            if (elim.length > 0) {
              const elimEmbed = new ContainerBuilder()
                .setAccentColor(LarryColours.error)
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `### ${LarryEmoji.skull} Eliminated Players\nThe following players were eliminated as they exceeded the required total:\n>>> ${elim.join(
                      `, `,
                    )}`,
                  ),
                );
              await interaction.channel.send({
                components: [elimEmbed],
                flags: MessageFlags.IsComponentsV2,
              });
            }
          }
        }

        let gameOver = false;
        const sortedScores = [];
        for (const p of Object.keys(theGame.playerScores)) {
          if (theGame.players.includes(p)) {
            if (theGame.playerScores[p] >= theGame.playTo) {
              gameOver = true;
            }

            sortedScores.push([p, theGame.playerScores[p]]);
          }
        }
        if (sortedScores.length < 1) {
          // Players were eliminated, most probably from playing exact.
          gameOver = true;
        }

        sortedScores.sort((a, b) => {
          return !theGame.reverse ? b[1] - a[1] : a[1] - b[1];
        }); // sort the scores

        let theWinners = [];
        let winnerMentions = [];
        let winningScore = theGame.reverse ? 9999 : 0;
        const scoreDescription = [];

        for (let s = 0; s < sortedScores.length; s++) {
          if (!sortedScores[s][1]) {
            sortedScores[s][1] = theGame.reverse ? 9999 : 0;
          }
          if (
            (!theGame.reverse && sortedScores[s][1] > winningScore) ||
            (theGame.reverse && sortedScores[s][1] < winningScore)
          ) {
            theWinners = [sortedScores[s][0]];
            winnerMentions = [await displayUser(sortedScores[s][0], true)];
            winningScore = sortedScores[s][1];
          } else if (sortedScores[s][1] == winningScore) {
            theWinners.push(sortedScores[s][0]);
            winnerMentions.push(await displayUser(sortedScores[s][0], true));
          } else {
            // Do nothing
          }
          if (theGame.players.includes(sortedScores[s][0])) {
            scoreDescription.push(
              `\`${zeroPad(sortedScores[s][1], 4)}\`  ${await displayUser(
                sortedScores[s][0],
                false,
              )}`,
            );
          }
        }
        // We need to separate scoreDesciption in to lines and limit it to 20 per Embed

        const embedContent = [];
        for (let p = 0; p < scoreDescription.length; p += 20) {
          embedContent.push(scoreDescription.slice(p, p + 20));
        }
        for (const page of embedContent) {
          const scoreEmbed = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### Round ${theGame.currentRound + 1} Scores\n\n${page.join(`\n`)}`,
              ),
            );

          await interaction.channel.send({
            components: [scoreEmbed],
            flags: MessageFlags.IsComponentsV2,
          });
        }

        if (!gameOver) {
          startRound(interaction);
        } else {
          const contentText = `### Game Over!\n-# **The winner${
            winnerMentions.length > 1 ? `s are` : ` is`
          }...**\n> ### ${winnerMentions.join(` `)}\nwith **${
            theGame.playerScores[theWinners[0]]
          }** points.`;
          const scoreEmbed = await gameOverContainer(interaction, contentText);

          await interaction.channel.send({
            components: [scoreEmbed],
            flags: MessageFlags.IsComponentsV2,
          });
          if (theWinners && theWinners.length > 0) {
            for (const winner of theWinners) {
              if (!theGame.skulledPlayers.includes(winner)) {
                // eslint-disable-next-line no-unused-vars
                const [easterEgg, created] =
                  await PlayerEasterEggs.findOrCreate({
                    where: {
                      user_id: winner,
                      ee_name: `perfect-dice`,
                    },
                  });

                if (created) {
                  // They earned it
                  const amount = await secretUnlocked(
                    `perfect-dice`,
                    interaction,
                  );

                  await giveCoin([winner], amount, interaction.guild.id);
                }
              }
            }
          }

          theGame.winners = theWinners;
          theGame.scores = theGame.playerScores; // Try get record points?
          endGame(interaction);
        }
      }
    } catch (e) {
      logger.error(e, `Dice game error`);
      interaction.channel.send(LarryMessages.gameCrash);
      endGame(interaction);
    }
  };

  startRound();
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`dice`)
    .setContexts(0)
    .setDescription(`Start a game of Dice Dare`)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`How many minutes until game starts`)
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
    )
    .addBooleanOption((option) =>
      option
        .setName(`plain_dice`)
        .setDescription(`Use 1️⃣2️⃣3️⃣ instead of 🎲`)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`exact`)
        .setDescription(
          `Players must get EXACT amount to win or be eliminated.`,
        )
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`eliminations`)
        .setDescription(`Eliminate players who do not stop in time`)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`reverse`)
        .setDescription(`Lowest points wins`)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`extra_dice`)
        .setDescription(`Have extra dice`)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`end_immediately`)
        .setDescription(`End game immediately when someone stops with score`)
        .setRequired(false),
    ),
  async execute(interaction) {
    await sendHostMsg(interaction, startGame, {
      limit: interaction.options.getInteger(`play_to`)
        ? interaction.options.getInteger(`play_to`)
        : 100,
      plain_dice: !interaction.options.getBoolean(`plain_dice`)
        ? false
        : !interaction.options.getBoolean(`plain_dice`),
      exact: !interaction.options.getBoolean(`exact`)
        ? false
        : interaction.options.getBoolean(`exact`),
      eliminations: !interaction.options.getBoolean(`eliminations`)
        ? false
        : interaction.options.getBoolean(`eliminations`),
      extra_dice: !interaction.options.getBoolean(`extra_dice`)
        ? false
        : interaction.options.getBoolean(`extra_dice`),
      reverse: !interaction.options.getBoolean(`reverse`)
        ? false
        : interaction.options.getBoolean(`reverse`),
      immediate_end: !interaction.options.getBoolean(`end_immediately`)
        ? false
        : interaction.options.getBoolean(`end_immediately`),
    });
  },
};
