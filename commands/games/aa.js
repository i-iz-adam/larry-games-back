const {
  SlashCommandBuilder,
  ButtonStyle,
  ComponentType,
  ModalBuilder,
  TextInputStyle,
  MessageFlags,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  time,
  ContainerBuilder,
} = require(`discord.js`);
const secretUnlocked = require(`inc/secretUnlocked.js`);
const {
  displayUser,
  endGame,
  sendHostMsg,
  gameOverContainer,
  zeroPad,
} = require(`inc/commonFunctions.js`);
const { giveCoin } = require(`inc/larryCoin`);
const logger = require(`inc/logger.js`);
const { PlayerEasterEggs } = require(`inc/database.js`);
const { LarryColours, LarryEmoji } = require("data/LarryImports");
const { bannedWords } = require(`data/config`);
/*
const allLetters = [
  `A`,
  `B`,
  `C`,
  `D`,
  `E`,
  `F`,
  `G`,
  `H`,
  `I`,
  `J`,
  `K`,
  `L`,
  `M`,
  `N`,
  `O`,
  `P`,
  `Q`,
  `R`,
  `S`,
  `T`,
  `U`,
  `V`,
  `W`,
  `X`,
  `Y`,
  `Z`,
];
*/
const processAAModal = async (i) => {
  // Modal close, validate number of words and each word first letter is in acronym
  try {
    const theGame = i.client.activeGames.get(i.channel.id);
    if (
      theGame &&
      theGame.allowSubmissions &&
      theGame.players.includes(i.user.id) &&
      !Object.keys(theGame.playerWords[theGame.currentRound]).includes(
        i.user.id,
      )
    ) {
      // They can do something
      const theWord = i.fields.getTextInputValue(`providedWord`);

      if (theWord.split(` `).length !== theGame.numLetters) {
        // not enough words
        i.reply({
          content: `${LarryEmoji.skull} You did not submit enough words. You need __${theGame.numLetters} words__`,
          flags: MessageFlags.Ephemeral,
        });
      } else if (
        Object.values(theGame.playerWords[theGame.currentRound]).some(
          (w) => w.toLowerCase() == theWord.toLowerCase(),
        )
      ) {
        // not enough words
        i.reply({
          content: `${LarryEmoji.cross} JINX! That's already been submitted.`,
          flags: MessageFlags.Ephemeral,
        });
      } else {
        // Validate letters.
        const validated = [];
        for (let l = 0; l < theGame.numLetters; l++) {
          if (
            theWord.split(` `)[l].charAt(0).toLowerCase() !==
              theGame.roundLetters[theGame.currentRound][l].toLowerCase() ||
            ((!theGame.allowBlocked || !i.channel.nsfw) &&
              bannedWords.includes(theWord.toLowerCase()))
          ) {
            // Word was incorrect
            validated.push(theWord.split(` `)[l]);
          }
        }
        if (validated.length > 0) {
          i.reply({
            content: `${LarryEmoji.skull} The following words were not accepted: ${validated.join(
              ` `,
            )}. Your words must start with __${theGame.roundLetters[
              theGame.currentRound
            ].join(` `)}__`,
            flags: MessageFlags.Ephemeral,
          });
        } else {
          theGame.playerWords[theGame.currentRound][i.user.id] = theWord;
          i.reply({
            content: `${LarryEmoji.check} **${theWord}** was accepted.`,
            flags: MessageFlags.Ephemeral,
          });
        }
      }
    } else {
      // They can't submit.
      i.reply({
        content: `You cannot submit at this time.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  } catch (e) {
    logger.error(e, `AA Unknown error`);
    i.reply({
      content: `${LarryEmoji.skull} An unknown error occurred.`,
      flags: MessageFlags.Ephemeral,
    });
  }
};

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  theGame.playerWords = []; // obj per round {player_id: word}
  theGame.lryUsed = false;
  ((theGame.allowBlocked =
    !interaction.options ||
    !interaction.options.getBoolean(`allow_blocked_words`)
      ? false
      : interaction.options.getBoolean(`allow_blocked_words`)),
    (theGame.playerScores = {})); // player_id: 0
  theGame.roundVotes = []; // per round obj {player_id: 0}
  theGame.gameStats = {}; // Save stat's like most voted word?
  theGame.numLetters =
    interaction.options && interaction.options.getInteger(`number`)
      ? interaction.options.getInteger(`number`)
      : 3; // Number of letters for acronym
  theGame.roundLetters = [];
  theGame.timeToThink = !interaction.options.getInteger(`time_to_submit`)
    ? 30
    : interaction.options.getInteger(`time_to_submit`);
  theGame.timeToVote = 30;
  theGame.currentRound = 0;
  theGame.totalRounds = 5;
  theGame.nextRound = 10; // seconds until next round
  theGame.allowSubmissions = false; // To avoid late submissions

  for (let i = 0; i < theGame.players.length; i++) {
    const player = theGame.players[i];
    theGame.playerScores[player] = 0;
  }

  const startRound = async () => {
    if (theGame.currentRound == theGame.totalRounds) {
      // It is game over

      const sortableScores = [];
      for (let p = 0; p < theGame.players.length; p++) {
        sortableScores.push([
          theGame.players[p],
          theGame.playerScores[theGame.players[p]],
        ]);
      }
      sortableScores.sort((a, b) => {
        return b[1] - a[1];
      });
      theGame.winners = [sortableScores[0][0]];
      const gameoverEmbed = await gameOverContainer(interaction);

      await interaction.channel.send({
        components: [gameoverEmbed],
        flags: MessageFlags.IsComponentsV2,
      });

      if (theGame.lryUsed) {
        // eslint-disable-next-line no-unused-vars
        const [easterEgg, created] = await PlayerEasterEggs.findOrCreate({
          where: {
            user_id: sortableScores[0][0],
            ee_name: `larry-letters`,
          },
        });
        if (created) {
          const amount = await secretUnlocked(`larry-letters`, interaction);

          await giveCoin([sortableScores[0][0]], amount, interaction.guild.id);
        }
      }

      endGame(interaction);
    } else {
      // CurrentRound starts at 0 and is increased at the end
      theGame.timeout = setTimeout(
        async () => {
          theGame.roundLetters.push([]);
          while (
            theGame.roundLetters[theGame.currentRound].length <
            theGame.numLetters
          ) {
            let l = String.fromCharCode(
              0 | (Math.random() * 26 + 97),
            ).toUpperCase(); // Math.floor(Math.random() * allLetters.length);
            while (
              // theGame.roundLetters[theGame.currentRound].includes(allLetters[l])
              theGame.roundLetters[theGame.currentRound].includes(l)
            ) {
              // Stop the same letter appearing more than once.
              l = String.fromCharCode(
                0 | (Math.random() * 26 + 97),
              ).toUpperCase(); // Math.floor(Math.random() * allLetters.length);
            }
            // theGame.roundLetters[theGame.currentRound].push(allLetters[l]);
            theGame.roundLetters[theGame.currentRound].push(l);
          }
          if (
            theGame.roundLetters[theGame.currentRound].includes(`L`) &&
            theGame.roundLetters[theGame.currentRound].includes(`R`) &&
            theGame.roundLetters[theGame.currentRound].includes(`Y`)
          ) {
            theGame.lryUsed = true;
          }

          const cdTime = new Date();
          cdTime.setSeconds(cdTime.getSeconds() + theGame.timeToThink);
          const theDesc = [
            `-# **Round ${theGame.currentRound + 1}**`,
            `# ${theGame.roundLetters[theGame.currentRound].join(``)}`,
            `> Click the button below to submit your acronym.`,
            `> Submit exactly __${theGame.numLetters}__ words using the letters above.`,
            `> -# Time ends ${time(cdTime, `R`)}`,
          ];
          const aaContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(theDesc.join(`\n`)),
                )
                .setButtonAccessory((button) =>
                  button
                    .setCustomId(`submit`)
                    .setLabel(`Submit Acronym`)
                    .setStyle(ButtonStyle.Primary),
                ),
            );

          theGame.playerWords[theGame.currentRound] = {};

          theGame.allowSubmissions = true;

          theGame.collector =
            await interaction.channel.createMessageComponentCollector({
              time: (theGame.timeToThink + 1) * 1000,
            });

          const submitMsg = await interaction.channel.send({
            flags: MessageFlags.IsComponentsV2,
            components: [aaContainer],
          });

          // Can I make the modal use this collector?

          theGame.collector.on(`collect`, async (i) => {
            if (!theGame.players.includes(i.user.id)) {
              i.reply({
                content: `${LarryEmoji.skull} You are not in this game.`,
                flags: MessageFlags.Ephemeral,
              });
            } else if (
              Object.keys(theGame.playerWords[theGame.currentRound]).includes(
                i.user.id,
              )
            ) {
              i.reply({
                content: `${LarryEmoji.skull} You have already submitted an acronym this round.`,
                flags: MessageFlags.Ephemeral,
              });
            } else if (i.customId === `submit`) {
              // on collect, show modal
              const modal = new ModalBuilder()
                .setCustomId(`provideacronym`)
                .setTitle(`Provide a Word`)
                .addLabelComponents((label) =>
                  label
                    .setLabel(`Your acronyum`)
                    .setDescription(`${theGame.numLetters} words needed`)
                    .setTextInputComponent((textInput) =>
                      textInput
                        .setCustomId(`providedWord`)
                        .setStyle(TextInputStyle.Short)
                        .setRequired(true),
                    ),
                );
              // Show the modal to the user
              await i.showModal(modal);
            }
          });

          theGame.collector.on(`end`, async () => {
            await submitMsg.delete();
            theGame.allowSubmissions = false;
            theGame.roundVotes[theGame.currentRound] = {};

            if (
              Object.keys(theGame.playerWords[theGame.currentRound]).length < 1
            ) {
              interaction.channel.send(
                `${LarryEmoji.skull} No submissions recieved. Ending game.`,
              );
              endGame(interaction);
            } else {
              const voteDesc = [`### Time to vote!`, `-# **Your choices:**`];

              const selectMenu = new StringSelectMenuBuilder()
                .setCustomId(`selectWord`)
                .setPlaceholder(`Vote now!`);
              for (
                let c = 0;
                c <
                Object.keys(theGame.playerWords[theGame.currentRound]).length;
                c++
              ) {
                const p = Object.keys(
                  theGame.playerWords[theGame.currentRound],
                )[c];
                selectMenu.addOptions(
                  new StringSelectMenuOptionBuilder()
                    .setLabel(theGame.playerWords[theGame.currentRound][p])
                    .setValue(p),
                );
                voteDesc.push(
                  `> - ${theGame.playerWords[theGame.currentRound][p]}`,
                );
              }

              const cTime = new Date();
              cTime.setSeconds(cTime.getSeconds() + theGame.timeToVote);
              voteDesc.push(
                `-# Use the menu below to select. Time ends ${time(cTime, `R`)}`,
              );

              const aaContainer = new ContainerBuilder()
                .setAccentColor(LarryColours.game)
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(voteDesc.join(`\n`)),
                )
                .addActionRowComponents((actionRow) =>
                  actionRow.setComponents(selectMenu),
                );

              theGame.collector =
                await interaction.channel.createMessageComponentCollector({
                  componentType: ComponentType.StringSelect,
                  time: (theGame.timeToVote + 1) * 1000,
                });

              const voteMsg = await interaction.channel.send({
                flags: MessageFlags.IsComponentsV2,
                components: [aaContainer],
              });
              const voted = [];
              theGame.collector.on(`collect`, async (v) => {
                if (v.values[0] == v.user.id) {
                  v.reply({
                    content: `${LarryEmoji.skull} You cannot vote for yourself!.`,
                    flags: MessageFlags.Ephemeral,
                  });
                } else if (!theGame.players.includes(v.user.id)) {
                  v.reply({
                    content: `${LarryEmoji.cross} You're not in this game.`,
                    flags: MessageFlags.Ephemeral,
                  });
                } else if (voted.includes(v.user.id)) {
                  v.reply({
                    content: `${LarryEmoji.cross} You've already voted.`,
                    flags: MessageFlags.Ephemeral,
                  });
                } else {
                  theGame.roundVotes[theGame.currentRound][v.user.id] =
                    v.values[0];

                  if (!theGame.playerScores[v.values[0]]) {
                    theGame.playerScores[v.values[0]] = 1;
                  } else {
                    theGame.playerScores[v.values[0]] =
                      theGame.playerScores[v.values[0]] + 1;
                  }
                  v.reply({
                    content: `${LarryEmoji.check} You've voted for **${
                      theGame.playerWords[theGame.currentRound][v.values[0]]
                    }**.`,
                    flags: MessageFlags.Ephemeral,
                  });
                }
              });
              theGame.collector.on(`end`, async () => {
                // await voteMsg.edit({ components: [] });
                await voteMsg.delete();
                // Collector end, delete dropdown state winner
                const counts = {};
                const endDesc = [];
                for (const num of Object.values(
                  theGame.roundVotes[theGame.currentRound],
                )) {
                  counts[num] = counts[num] ? counts[num] + 1 : 1;
                }
                const countSortable = [];
                for (let c = 0; c < Object.keys(counts).length; c++) {
                  countSortable.push([
                    Object.keys(counts)[c],
                    counts[Object.keys(counts)[c]],
                  ]);
                }

                if (countSortable.length > 0) {
                  countSortable.sort((a, b) => {
                    return b[1] - a[1];
                  }); // Sort the values

                  const winners = [];
                  const winningScore = 0;
                  for (let w = 0; w < countSortable.length; w++) {
                    if (countSortable[w][1] >= winningScore) {
                      winners.push(countSortable[w][0]);
                    }
                  }

                  // counts[0] should now be the winner
                  const pointsToAdd = winners.length > 1 ? 2 : 3;
                  endDesc.push(
                    `-# **Winning acronym${winners.length > 1 ? `s` : ``}:**`,
                  );
                  for (let w = 0; w < winners.length; w++) {
                    if (!theGame.playerScores[winners[w]]) {
                      theGame.playerScores[winners[w]] = pointsToAdd;
                    } else {
                      theGame.playerScores[winners[w]] =
                        theGame.playerScores[winners[w]] + pointsToAdd;
                    }
                    endDesc.push(
                      `> ### ${
                        theGame.playerWords[theGame.currentRound][
                          countSortable[w][0]
                        ]
                      } (${counts[countSortable[w][0]]})`,
                      `> _Submitted by ${await displayUser(countSortable[w][0])}_`,
                    );
                  }
                  endDesc.push(`They win **${pointsToAdd}** points.`);
                  endDesc.push(`-# **Other submissions:**`);
                  const winnerPoints = [];
                  for (let p = 0; p < theGame.players.length; p++) {
                    if (
                      !theGame.roundVotes[theGame.currentRound][
                        theGame.players[p]
                      ]
                    ) {
                      // Player did not vote
                      if (
                        !theGame.playerScores[theGame.players[p]] ||
                        theGame.playerScores[theGame.players[p]] < 1
                      ) {
                        theGame.playerScores[theGame.players[p]] = 0;
                      } else {
                        theGame.playerScores[theGame.players[p]] =
                          theGame.playerScores[theGame.players[p]] - 1;
                      }
                    }
                    if (
                      !winners.includes(theGame.players[p]) &&
                      theGame.playerWords[theGame.currentRound][
                        theGame.players[p]
                      ]
                    ) {
                      // Add theirs to the message
                      endDesc.push(
                        `> ${
                          theGame.playerWords[theGame.currentRound][
                            theGame.players[p]
                          ]
                        } (${
                          counts[theGame.players[p]] &&
                          counts[theGame.players[p]] > 0
                            ? counts[theGame.players[p]]
                            : 0
                        }) by ${await displayUser(theGame.players[p])}`,
                      );
                    }

                    if (
                      theGame.roundVotes[theGame.currentRound][
                        theGame.players[p]
                      ] &&
                      winners.includes(
                        theGame.roundVotes[theGame.currentRound][
                          theGame.players[p]
                        ],
                      )
                    ) {
                      // They voted for a winner
                      if (!theGame.playerScores[theGame.players[p]]) {
                        theGame.playerScores[theGame.players[p]] = 1;
                      } else {
                        theGame.playerScores[theGame.players[p]] =
                          theGame.playerScores[theGame.players[p]] + 1;
                      }
                      winnerPoints.push(theGame.players[p]);
                    }
                  }

                  if (winnerPoints.length > 0) {
                    const wpString = [];
                    for (let wp = 0; wp < winnerPoints.length; wp++) {
                      wpString.push(await displayUser(winnerPoints[wp]));
                    }
                    endDesc.push(
                      `${wpString.join(
                        ` `,
                      )} also win${winnerPoints.length === 1 ? `s` : ``} **1** point for voting for the winner.`,
                    );
                  }
                } else {
                  endDesc.push(`There were no votes.`);
                }

                // total points, vote points already added, just winner and winner vote points

                const sortableScores = [];
                for (let p = 0; p < theGame.players.length; p++) {
                  sortableScores.push([
                    theGame.players[p],
                    theGame.playerScores[theGame.players[p]],
                  ]);
                }
                sortableScores.sort((a, b) => {
                  return b[1] - a[1];
                });
                const scoreDesc = [];
                for (let s = 0; s < sortableScores.length; s++) {
                  scoreDesc.push(
                    `\`${zeroPad(sortableScores[s][1], 3)}\` ${await displayUser(
                      sortableScores[s][0],
                    )}`,
                  );
                }
                const cdTime = new Date();
                cdTime.setSeconds(cdTime.getSeconds() + theGame.nextRound);
                scoreDesc.push(`\n\nNext round ${time(cdTime, `R`)}`);

                const aaContainer = new ContainerBuilder()
                  .setAccentColor(LarryColours.game)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(endDesc.join(`\n`)),
                  )
                  .addSeparatorComponents((separator) => separator)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `-# **Current Scores:**\n>>> ${scoreDesc.join(`\n`)}`,
                    ),
                  );

                interaction.channel.send({
                  flags: MessageFlags.IsComponentsV2,
                  components: [aaContainer],
                });
                // increase round number, new round in 10 seconds
                theGame.currentRound++;
                startRound();
              });
            }
          });
        },
        theGame.currentRound > 0 ? theGame.nextRound * 1000 : 1,
      );
    }
  };

  startRound();
};

/* Start of command */
module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`aa`)
    .setDescription(`AA: Anonymous Acronyms`)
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
        .setName(`time_to_submit`)
        .setDescription(
          `The number of seconds players have to submit (default 45s)`,
        )
        .setMinValue(30)
        .setMaxValue(60)
        .setRequired(false),
    )
    .addIntegerOption((option) =>
      option
        .setName(`number`)
        .setDescription(`The number of letters (2-5, default 3)`)
        .setMinValue(2)
        .setMaxValue(5)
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
        .setName(`allow_blocked_words`)
        .setDescription(`For an 18+ version. Channel must be flagged NSFW`)
        .setRequired(false),
    ),

  async execute(interaction) {
    await sendHostMsg(interaction, startGame);
  },
  processAAModal: processAAModal,
};
