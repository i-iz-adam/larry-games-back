const { SlashCommandBuilder, ContainerBuilder, MessageFlags } = require(
  `discord.js`,
);
const {
  shuffle,
  displayUser,
  endGame,
  sendHostMsg,
  gameOverContainer,
  emojiImg,
} = require(`inc/commonFunctions.js`);
const { LarryColours, LarryMessages, LarryEmoji } = require(
  `data/LarryImports`,
);
const logger = require("inc/logger");
const { testMode } = require("data/config");

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  theGame.additionalHelp =
    interaction.options && interaction.options.getBoolean(`additional_help`)
      ? interaction.options.getBoolean(`additional_help`)
      : false;
  theGame.theAnswer = 0;
  theGame.currentPlayerNumber = 0;
  theGame.currentMax = 0;
  theGame.currentMin = 0;
  theGame.timeToAnswer = 10;
  theGame.strikeLimit = 3;
  theGame.eliminatedPlayers = [];
  theGame.max =
    interaction.options && interaction.options.getInteger(`max`)
      ? interaction.options.getInteger(`max`)
      : 100;
  theGame.min = 1;
  theGame.strikes = {};

  if (!theGame) {
    await interaction.reply({
      content: LarryMessages.gameCrash,
      flags: MessageFlags.Ephemeral,
    });
    endGame(interaction);
  } else {
    theGame.theAnswer = Math.floor(
      Math.random() * (theGame.max - theGame.min) + theGame.min,
    );
    let theWinner = null;
    theGame.activePlayers = shuffle(theGame.players);

    theGame.currentMax = theGame.max;
    theGame.currentMin = theGame.min;
    if (testMode) {
      logger.info(`HIGHER LOWER ANSWER IS ${theGame.theAnswer}`);
    }
    const startRound = async () => {
      if (
        !theGame ||
        !interaction.client.activeGames.has(interaction.channel.id)
      )
        return;
      if (!theWinner && theGame.activePlayers.length > 1) {
        const currentPlayer =
          theGame.activePlayers[theGame.currentPlayerNumber];

        const playerPing = await displayUser(currentPlayer, true);
        const hlContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `-# **${playerPing}, pick a number between...**\n> # **${theGame.min}** and **${
                theGame.max
              }**`,
            ),
          );
        const collectorFilter = (m) => {
          return currentPlayer === m.author.id && !isNaN(parseInt(m.content));
        };
        await interaction.channel.send({
          components: [hlContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        try {
          const collected = await interaction.channel.awaitMessages({
            filter: collectorFilter,
            time: theGame.timeToAnswer * 1000,
            max: 1,
            errors: [`time`],
          });

          if (
            !theGame ||
            !interaction.client.activeGames.has(interaction.channel.id)
          )
            return;
          if (!collected || !collected.first()) {
            if (theGame.strikes[currentPlayer]) {
              theGame.strikes[currentPlayer]++;
            } else {
              theGame.strikes[currentPlayer] = 1;
            }

            const currentPing = await displayUser(currentPlayer, true);
            const responseContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.error)
              .addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `### ${currentPing} ran out of time and gets a strike (${
                        theGame.strikes[currentPlayer]
                      }/${theGame.strikeLimit})`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(emojiImg(LarryEmoji.cross)),
                  ),
              );
            await interaction.channel.send({
              components: [responseContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            if (theGame.strikes[currentPlayer] >= theGame.strikeLimit) {
              const responseContainer = new ContainerBuilder()
                .setAccentColor(LarryColours.error)
                .addSectionComponents((section) =>
                  section
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `### ${currentPing} has been eliminated.`,
                      ),
                    )
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(emojiImg(LarryEmoji.skull)),
                    ),
                );

              await interaction.channel.send({
                components: [responseContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              theGame.eliminatedPlayers.push(
                theGame.activePlayers[theGame.currentPlayerNumber],
              );
              theGame.activePlayers.splice(theGame.currentPlayerNumber, 1);
            }
            theGame.currentPlayerNumber = theGame.currentPlayerNumber + 1; // Increase player number
            if (theGame.currentPlayerNumber >= theGame.activePlayers.length) {
              // reshuffle and start at 0 again
              theGame.activePlayers = shuffle(theGame.activePlayers);
              theGame.currentPlayerNumber = 0;
            }
            startRound(interaction);
          } else {
            const playerAnswer = parseInt(collected.first().content);
            if (playerAnswer !== theGame.theAnswer) {
              if (
                playerAnswer > theGame.currentMax ||
                playerAnswer < theGame.currentMin
              ) {
                if (theGame.strikes[currentPlayer]) {
                  theGame.strikes[currentPlayer]++;
                } else {
                  theGame.strikes[currentPlayer] = 1;
                }
                const responseContainer = new ContainerBuilder()
                  .setAccentColor(LarryColours.error)
                  .addSectionComponents((section) =>
                    section
                      .addTextDisplayComponents((textDisplay) =>
                        textDisplay.setContent(
                          `### ${
                            LarryEmoji.skull
                          } You've already been told the number is **${
                            playerAnswer > theGame.theAnswer
                              ? `LESS THAN`
                              : `MORE THAN`
                          }** ${playerAnswer}${
                            theGame.additionalHelp
                              ? ` (num ${playerAnswer > theGame.theAnswer ? `<` : `>`} ${
                                  playerAnswer
                                })`
                              : ``
                          }. You get a strike (${theGame.strikes[currentPlayer]}/${
                            theGame.strikeLimit
                          })!`,
                        ),
                      )
                      .setThumbnailAccessory((thumbnail) =>
                        thumbnail.setURL(emojiImg(LarryEmoji.cross)),
                      ),
                  );
                await collected.first().reply({
                  components: [responseContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                if (theGame.strikes[currentPlayer] >= theGame.strikeLimit) {
                  const eliminatedPing = await displayUser(currentPlayer, true);
                  const responseContainer = new ContainerBuilder()
                    .setAccentColor(LarryColours.error)
                    .addSectionComponents((section) =>
                      section
                        .addTextDisplayComponents((textDisplay) =>
                          textDisplay.setContent(
                            `### ${eliminatedPing} has been eliminated.`,
                          ),
                        )
                        .setThumbnailAccessory((thumbnail) =>
                          thumbnail.setURL(emojiImg(LarryEmoji.skull)),
                        ),
                    );

                  await interaction.channel.send({
                    components: [responseContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  // Do we keep them in players for tracking?
                  theGame.eliminatedPlayers.push(
                    theGame.activePlayers[theGame.currentPlayerNumber],
                  );
                  theGame.activePlayers.splice(theGame.currentPlayerNumber, 1);
                }
              } else {
                theGame.currentMax =
                  playerAnswer > theGame.theAnswer &&
                  playerAnswer < theGame.currentMax
                    ? playerAnswer
                    : theGame.currentMax;
                theGame.currentMin =
                  playerAnswer < theGame.theAnswer &&
                  playerAnswer > theGame.currentMin
                    ? playerAnswer
                    : theGame.currentMin;

                const responseContainer = new ContainerBuilder()
                  .setAccentColor(LarryColours.error)
                  .addSectionComponents((section) =>
                    section
                      .addTextDisplayComponents((textDisplay) =>
                        textDisplay.setContent(
                          `-# The number is...\n**${playerAnswer > theGame.theAnswer ? `LESS THAN` : `MORE THAN`}** ${playerAnswer}${
                            theGame.additionalHelp
                              ? ` (num ${playerAnswer > theGame.theAnswer ? `<` : `>`} ${
                                  playerAnswer
                                })`
                              : ``
                          }`,
                        ),
                      )
                      .setThumbnailAccessory((thumbnail) =>
                        thumbnail.setURL(
                          emojiImg(
                            parseFloat(collected.first().content) >
                              theGame.theAnswer
                              ? LarryEmoji.down
                              : LarryEmoji.up,
                          ),
                        ),
                      ),
                  );

                await collected.first().reply({
                  components: [responseContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
              }
              theGame.currentPlayerNumber = theGame.currentPlayerNumber + 1; // Increase player number
              if (theGame.currentPlayerNumber >= theGame.activePlayers.length) {
                // reshuffle and start at 0 again
                theGame.activePlayers = shuffle(theGame.activePlayers);
                theGame.currentPlayerNumber = 0;
              }
              startRound(interaction);
            } else {
              // it matches
              theWinner = theGame.activePlayers[theGame.currentPlayerNumber];
              startRound(interaction);
            }
          }
        } catch {
          if (
            !theGame ||
            !interaction.client.activeGames.has(interaction.channel.id)
          )
            return;

          if (theGame.strikes[currentPlayer]) {
            theGame.strikes[currentPlayer]++;
          } else {
            theGame.strikes[currentPlayer] = 1;
          }

          const currentPing = await displayUser(currentPlayer, true);
          const responseContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.error)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `### ${currentPing} ran out of time and gets a strike (${
                      theGame.strikes[currentPlayer]
                    }/${theGame.strikeLimit})`,
                  ),
                )
                .setThumbnailAccessory((thumbnail) =>
                  thumbnail.setURL(emojiImg(LarryEmoji.cross)),
                ),
            );
          await interaction.channel.send({
            components: [responseContainer],
            flags: MessageFlags.IsComponentsV2,
          });

          if (theGame.strikes[currentPlayer] >= theGame.strikeLimit) {
            const responseContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.error)
              .addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `### ${currentPing} has been eliminated.`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(emojiImg(LarryEmoji.skull)),
                  ),
              );

            await interaction.channel.send({
              components: [responseContainer],
              flags: MessageFlags.IsComponentsV2,
            });
            theGame.eliminatedPlayers.push(
              theGame.activePlayers[theGame.currentPlayerNumber],
            );
            theGame.activePlayers.splice(theGame.currentPlayerNumber, 1);
          }
          theGame.currentPlayerNumber = theGame.currentPlayerNumber + 1; // Increase player number
          if (theGame.currentPlayerNumber >= theGame.activePlayers.length) {
            // reshuffle and start at 0 again
            theGame.activePlayers = shuffle(theGame.activePlayers);
            theGame.currentPlayerNumber = 0;
          }
          startRound(interaction);
        }
      } else {
        // there is a winner
        const goContent = [
          `### Game Over`,
          theGame.activePlayers.length < 1
            ? `No winners this time.`
            : `Our winner is... ${await displayUser(!theWinner ? theGame.activePlayers[0] : theWinner, true)}!`,
        ];
        const goContainer = gameOverContainer(
          interaction,
          goContent.join(`\n`),
        );

        await interaction.channel.send({
          components: [goContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        theGame.winners =
          theGame.activePlayers.length > 0 ? [theGame.activePlayers[0]] : [];

        const scores = [];
        for (let p = 0; p < theGame.players.length; p++) {
          if (p == theGame.activePlayers[0]) {
            scores.push([p, 1]);
          } else {
            scores.push([p, 0]);
          }
        }
        scores.sort(function (a, b) {
          return a[1] - b[1];
        });
        endGame(interaction);
      }
    };
    startRound();
  }
};
/* Start of command */
module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`higherlower`)
    .setDescription(`Higher or Lower? Players take turns to guess`)
    // .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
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
        .setName(`max`)
        .setDescription(`The maximum number. (Default 10xPlayers)`)
        .setMinValue(100)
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
    .addBooleanOption((option) =>
      option
        .setName(`additional_help`)
        .setDescription(
          `Display additional information about number (<x or >x). Default false.`,
        )
        .setRequired(false),
    ),
  async execute(interaction) {
    await sendHostMsg(interaction, startGame);
  },
};
