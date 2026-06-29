const { SlashCommandBuilder, time, ContainerBuilder, MessageFlags } = require(
  `discord.js`,
);
const {
  displayUser,
  endGame,
  sendHostMsg,
  gameOverContainer,
  shuffle,
  emojiImg,
} = require(`inc/commonFunctions.js`);

const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const logger = require(`inc/logger.js`);
const wordChecker = require(`inc/wordChecker.js`);
const starterWords = [`Larry`, `Word`, `Hello`, `Chain`, `Game`];

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  theGame.mode =
    interaction.options && interaction.options.getString(`mode`)
      ? interaction.options.getString(`mode`)
      : `lives`;

  theGame.dictionary =
    interaction.options && interaction.options.getBoolean(`dictionary`)
      ? interaction.options.getBoolean(`dictionary`)
      : true;
  theGame.allowlocked =
    interaction.options && interaction.options.getBoolean(`allow_blocked_words`)
      ? interaction.options.getBoolean(`allow_blocked_words`)
      : false;
  theGame.players = shuffle(theGame.players); // Shuffle so they're not in order
  // Setup the lives
  theGame.minLength =
    interaction.options && interaction.options.getInteger(`min_length`)
      ? interaction.options.getInteger(`min_length`)
      : 1;
  theGame.showDefinitions =
    interaction.options &&
    interaction.options.getBoolean(`display_definitions`) === false
      ? false
      : true;
  theGame.maxLength =
    interaction.options && interaction.options.getInteger(`max_length`)
      ? interaction.options.getInteger(`max_length`)
      : 99;

  if (theGame.minLength > theGame.maxLength) {
    // If min is mode, we make them equal
    theGame.minLength = theGame.maxLength;
  }
  theGame.totalRounds =
    theGame.mode == `rounds` &&
    interaction.options &&
    interaction.options.getInteger(`rounds`)
      ? interaction.options.getInteger(`rounds`)
      : 20;
  theGame.playerLives = {};
  theGame.playerScores = {};
  for (let p = 0; p < theGame.players.length; p++) {
    theGame.playerScores[theGame.players[p]] = 0;
    theGame.playerLives[theGame.players[p]] =
      theGame.mode == `lives` &&
      interaction.options &&
      interaction.options.getInteger(`lives`)
        ? interaction.options.getInteger(`lives`)
        : 1;
  }
  theGame.currentRound = 0;
  theGame.usedWords = []; // Will list all words used
  const w = Math.floor(Math.random() * starterWords.length);
  theGame.currentWord = starterWords[w]; // The word currently in use
  theGame.timeToAnswer = 18;
  theGame.minWordSize = 1;
  theGame.eliminatedPlayers = []; // Store so we can identify winner and the others still get Elo
  theGame.currentPlayerNumber = -1; // It will increase it first anyway

  const startRound = async () => {
    if (!interaction.client.activeGames.has(interaction.channel.id)) return;

    const loseLife = async () => {
      const userId = theGame.players[theGame.currentPlayerNumber];
      theGame.playerLives[userId] = theGame.playerLives[userId] - 1;
      if (theGame.playerLives[userId] <= 0) {
        // Eliminate player
        theGame.eliminatedPlayers.push(userId);

        const displayPlayer = await displayUser(userId, true);

        const index = theGame.players.indexOf(userId);
        if (index > -1) {
          // only splice array when item is found
          theGame.players.splice(index, 1); // 2nd parameter means remove one item only
        }

        const afkContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `### ${displayPlayer} has been eliminated.\n\n-# **${theGame.players.length}** player${theGame.players.length === 1 ? `` : `s`} remain${theGame.players.length === 1 ? `s` : ``}`,
                ),
              )
              .setThumbnailAccessory((thumbnail) =>
                thumbnail
                  .setDescription(`Eliminated`)

                  .setURL(emojiImg(LarryEmoji.skull)),
              ),
          );

        await interaction.channel.send({
          components: [afkContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else {
        const displayPlayer = await displayUser(userId);
        const afkContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `### ${displayPlayer} loses a life and has \`${
                    theGame.playerLives[userId]
                  }\` left.`,
                ),
              )
              .setThumbnailAccessory((thumbnail) =>
                thumbnail
                  .setDescription(`Loses life`)
                  .setURL(emojiImg(LarryEmoji.cross)),
              ),
          );

        await interaction.channel.send({
          components: [afkContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      }
      return true;
    };

    try {
      // Check for game over
      // Only 1 player left?

      if (
        theGame &&
        theGame.players.length > 1 &&
        (theGame.mode !== `rounds` ||
          (theGame.mode == `rounds` &&
            theGame.currentRound < theGame.totalRounds))
      ) {
        if (!theGame.tryAgain || theGame.tryAgain == false) {
          theGame.currentPlayerNumber = theGame.currentPlayerNumber + 1; // Increase player number
          if (theGame.currentPlayerNumber >= theGame.players.length) {
            // reshuffle and start at 0 again
            theGame.players = shuffle(theGame.players);
            theGame.currentPlayerNumber = 0;
          }
        } else {
          theGame.tryAgain = false;
        }

        const resContainer = new ContainerBuilder();

        const cd = new Date();
        cd.setSeconds(cd.getSeconds() + 18);

        const displayPlayer = await displayUser(
          theGame.players[theGame.currentPlayerNumber],
          true,
        );
        const wordContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${displayPlayer}, give a word after...\n> # ${theGame.currentWord.toUpperCase()}\n-# Ends ${time(
                cd,
                `R`,
              )}`,
            ),
          );

        const collectorFilter = (m) =>
          theGame.players[theGame.currentPlayerNumber] === m.author.id;
        await interaction.channel.send({
          components: [wordContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        try {
          const collected = await interaction.channel.awaitMessages({
            filter: collectorFilter,
            max: 1,
            time: 18_000,
            errors: [`time`],
          });
          const first = collected.first().content.toLowerCase().substring(0, 1);
          const last = theGame.currentWord
            .toLowerCase()
            .substring(theGame.currentWord.length - 1);
          if (
            collected
              .first()
              .content.toLowerCase()
              .replace(/[^a-z0-9]+/gi, ``).length < theGame.minLength
          ) {
            resContainer
              .setAccentColor(LarryColours.game)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `${LarryEmoji.cross} __${collected
                    .first()
                    .content.replaceAll(
                      /[^a-zA-Z]/g,
                      ``,
                    )}__ is too short.\n-# Your word must be at least __${
                    theGame.minLength
                  } letters__ in length.`,
                ),
              );

            await collected.first().reply({
              components: [resContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            theGame.tryAgain = false;
            theGame.currentRound = theGame.currentRound + 1;
            if (theGame.mode != `lives`) {
              startRound();
            } else {
              await loseLife();
              startRound();
            }
          } else if (
            collected.first().content.toLowerCase().length > theGame.maxLength
          ) {
            resContainer
              .setAccentColor(LarryColours.game)

              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `${LarryEmoji.cross} __${
                    collected.first().content
                  }__ is too long.\n-# Your word cannot be longer than __${
                    theGame.maxLength
                  } letters__ in length.`,
                ),
              );

            await collected.first().reply({
              components: [resContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            theGame.tryAgain = false;
            theGame.currentRound = theGame.currentRound + 1;
            if (theGame.mode != `lives`) {
              startRound();
            } else {
              await loseLife();
              startRound();
            }
          } else if (
            theGame.usedWords.includes(
              collected
                .first()
                .content.toLowerCase()
                .replace(/[^a-z0-9]+/gi, ``),
            )
          ) {
            // Word already used
            // Word not permitted

            resContainer
              .setAccentColor(LarryColours.game)

              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `${LarryEmoji.cross} __${collected.first().content}__ has already been used.`,
                ),
              );
            await collected.first().reply({
              components: [resContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            theGame.tryAgain = false;
            theGame.currentRound = theGame.currentRound + 1;
            if (theGame.mode != `lives`) {
              startRound();
            } else {
              await loseLife();
              startRound();
            }
          } else if (first !== last) {
            // Word not permitted

            resContainer
              .setAccentColor(LarryColours.game)

              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `${LarryEmoji.cross} __${
                    collected.first().content
                  }__ does not start with the last letter of ${
                    theGame.currentWord
                  }.`,
                ),
              );
            await collected.first().reply({
              components: [resContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            theGame.tryAgain = false;
            theGame.currentRound = theGame.currentRound + 1;
            if (theGame.mode != `lives`) {
              startRound();
            } else {
              await loseLife();
              startRound();
            }
          } else {
            const definition = !theGame.dictionary
              ? null
              : await wordChecker(collected.first().content.toLowerCase());

            if (theGame.dictionary && !definition) {
              // Word not permitted
              resContainer.addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `${LarryEmoji.cross} __${collected.first().content}__ is not an acceptable word.`,
                ),
              );

              await collected.first().reply({
                components: [resContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              theGame.tryAgain = false;
              theGame.currentRound = theGame.currentRound + 1;
              if (theGame.mode != `lives`) {
                startRound();
              } else {
                await loseLife();
                startRound();
              }
            } else {
              // Word exists and not already used

              resContainer
                .setAccentColor(LarryColours.game)

                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `${LarryEmoji.check} __${collected
                      .first()
                      .content.replace(
                        /[^a-z0-9]+/gi,
                        ``,
                      )}__ accepted.${!theGame.showDefinitions || !definition || definition === true ? `` : `\n> _${definition}_`}`,
                  ),
                );

              theGame.currentRound = theGame.currentRound + 1;
              if (theGame.mode == `rounds`) {
                // Add points equal to the number of letters
                theGame.playerScores[
                  theGame.players[theGame.currentPlayerNumber]
                ] =
                  theGame.playerScores[
                    theGame.players[theGame.currentPlayerNumber]
                  ] + collected.first().content.length;
              }
              theGame.currentWord = collected
                .first()
                .content.replace(/[^a-z0-9]+/gi, ``);
              theGame.usedWords.push(
                collected
                  .first()
                  .content.toLowerCase()
                  .replace(/[^a-z0-9]+/gi, ``),
              );
              await collected.first().reply({
                components: [resContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              startRound(interaction);
            }
          }
          // Validate the word
          // If not exists, or used, lose a life
          // If no lives, eliminate
          // Start new round
        } catch {
          resContainer
            .setAccentColor(LarryColours.game)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(`Time's up!`),
                )
                .setThumbnailAccessory((thumbnail) =>
                  thumbnail
                    .setDescription(`Incorrect`)
                    .setURL(emojiImg(LarryEmoji.cross)),
                ),
            );

          await interaction.channel.send({
            components: [resContainer],
            flags: MessageFlags.IsComponentsV2,
          });

          theGame.currentRound = theGame.currentRound + 1;

          if (theGame.mode === `lives`) {
            await loseLife();
            startRound();
          } else {
            startRound();
          }
        }
      } else {
        // Only 1 player left or number of rounds reached.
        const theDesc = [];
        const theWinners = [];
        if (theGame.mode == `lives` && theGame.players.length >= 1) {
          theWinners.push(theGame.players[0]);
        } else if (theGame.mode == `rounds`) {
          const sortableScores = [];
          for (let p = 0; p < Object.keys(theGame.playerScores).length; p++) {
            const pl = Object.keys(theGame.playerScores)[p];
            sortableScores.push([pl, theGame.playerScores[pl]]);
          }
          // Sort the scores from high to low
          sortableScores.sort((a, b) => {
            return b[1] - a[1];
          }); // Sort the values

          // The winner is the first person, however if there is more with same score, they win too
          const theWinners = [sortableScores[0][0]];
          let i = 1;
          if (sortableScores.length > 1) {
            while (
              sortableScores[i] &&
              sortableScores[0][1] == sortableScores[i][1]
            ) {
              // Hopefully this works...
              theWinners.push(sortableScores[i][0]);
              i++;
            }
          }
        } else {
          // It is rounds mode
        }

        const winnerLine = [];
        for (let w = 0; w < theWinners.length; w++) {
          winnerLine.push(await displayUser(theWinners[w], true));
        }
        theDesc.push(
          theWinners.length >= 1
            ? `Our winner${
                theWinners.length == 1 ? ` is` : `s are`
              }... ${winnerLine.join(` `)}${
                theGame.mode !== `lives`
                  ? `on **` + theGame.playerScores[theWinners[0]] + ` points**!`
                  : `.`
              }`
            : `No winners this time.`,
        );

        const gameContainer = await gameOverContainer(
          interaction,
          theDesc.join(`\n`),
        );

        await interaction.channel.send({
          components: [gameContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        const storyContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `### The Story...\n>>> ` + theGame.usedWords.join(` `),
            ),
          );
        interaction.channel.send({
          components: [storyContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        if (theGame.eliminatedPlayers) {
          theGame.players = theGame.players.concat(theGame.eliminatedPlayers);
        }
        theGame.winners = theWinners;
        // theGame.players.length == 1 ? [theGame.players[0]] : [];
        // For ELO, winner gets 1, everyone else gets 0;
        const scores =
          theGame.players.length == 1 ? [[theGame.players[0], 1]] : [];
        for (let p = 0; p < theGame.eliminatedPlayers.length; p++) {
          scores.push([theGame.eliminatedPlayers[p], 0]);
        }
        scores.sort(function (a, b) {
          return a[1] - b[1];
        });
        endGame(interaction);
      }
    } catch (e) {
      logger.error(e, `wordchain error`);
    }
  };

  startRound();
};

/* Start of command */
module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`wordchain`)
    .setDescription(`Start a game of Word Chain`)
    .setContexts(0)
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
    .addStringOption((option) =>
      option
        .setName(`mode`)
        .setDescription(`The game mode`)
        .setRequired(false)
        .addChoices(
          { name: `Lives (default)`, value: `lives` },
          { name: `Rounds`, value: `rounds` },
        ),
    )
    .addIntegerOption((option) =>
      option
        .setName(`lives`)
        .setDescription(`Lives mode only. How many lives (default 1)`)
        .setRequired(false)
        .setMinValue(1),
    )
    .addIntegerOption((option) =>
      option
        .setName(`rounds`)
        .setDescription(`Rounds mode only. How many rounds? (default 20)`)
        .setMinValue(1)
        .setRequired(false),
    )
    .addIntegerOption((option) =>
      option
        .setName(`min_length`)
        .setDescription(`Minimum length of word (default 1)`)
        .setMinValue(1),
    )
    .addIntegerOption((option) =>
      option
        .setName(`max_length`)
        .setDescription(`Maximum length of word (default 99)`)
        .setMinValue(1),
    )
    .addBooleanOption((option) =>
      option
        .setName(`dictionary`)
        .setDescription(
          `Validate for ENGLISH words? (false removes all validations)`,
        ),
    )
    .addBooleanOption((option) =>
      option
        .setName(`allow_blocked_words`)
        .setDescription(`For an 18+ version`)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`display_definitions`)
        .setDescription(`Display word definitions (default true)`)
        .setRequired(false),
    ),
  async execute(interaction) {
    const options = {};
    if (interaction.options) {
      if (interaction.options.getString(`mode`)) {
        options[`mode`] = interaction.options.getString(`mode`);
      }
      if (
        (!options[`mode`] || options[`mode`] == `lives`) &&
        interaction.options.getInteger(`lives`)
      ) {
        options[`lives`] = interaction.options.getInteger(`lives`);
      }
      if (
        (!options[`mode`] || options[`mode`] == `rounds`) &&
        interaction.options.getInteger(`rounds`)
      ) {
        options[`rounds`] = interaction.options.getInteger(`rounds`);
      }
      if (interaction.options.getInteger(`min_length`)) {
        options[`minimum_length`] = interaction.options.getInteger(`min_value`);
      }
      if (interaction.options.getInteger(`min_length`)) {
        options[`maximum_length`] = interaction.options.getInteger(`max_value`);
      }
      if (interaction.options.getBoolean(`dictionary`)) {
        options[`dictionary`] = interaction.options.getBoolean(`dictionary`);
      }
    }
    await sendHostMsg(interaction, startGame, options);
  },
};
