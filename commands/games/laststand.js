const {
  SlashCommandBuilder,
  ContainerBuilder,
  MessageFlags,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require(`discord.js`);
const { LarryColours, LarryMessages, LarryEmoji } = require(
  `data/LarryImports`,
);
const {
  ucWords,
  displayUser,
  sendHostMsg,
  endGame,
  gameOverContainer,
  shuffle,
} = require(`inc/commonFunctions`);
const { PremiumGuilds, LastStandActions, LastStandThemes } = require(
  `inc/database`,
);
const logger = require(`inc/logger.js`);
const timeForAction = 20;
const { supportGuildId, testMode } = require("data/config");

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  const partner = await PremiumGuilds.findOne({
    where: { guild_id: interaction.guild.id, end_datetime: null },
  });
  // New Game
  theGame.alwaysWinner =
    !interaction.options || !interaction.options.getBoolean(`always_winner`)
      ? false
      : interaction.options.getBoolean(`always_winner`);
  let defaultTheme =
    interaction.client.activeEvents.has(`christmas`) &&
    (!partner || partner.event_games == true)
      ? `christmas`
      : `default`;
  defaultTheme =
    interaction.client.activeEvents.has(`valentines`) &&
    (!partner || partner.event_games == true)
      ? `valentines`
      : defaultTheme;

  theGame.theme =
    !interaction.options ||
    !interaction.options.getString(`theme`) ||
    !interaction.options.getString(`theme`)
      ? defaultTheme
      : interaction.options.getString(`theme`);

  const foundTheme = await LastStandThemes.findOne({
    where: { theme: theGame.theme },
  });
  theGame.theme = !foundTheme ? defaultTheme : foundTheme.theme;

  theGame.pickRandomOnTimeout =
    !interaction.options ||
    !interaction.options.getString(`on_timeout`) ||
    interaction.options.getString(`on_timeout`) !== `random`
      ? true
      : false;
  theGame.possibleActions = await LastStandActions.findAll({
    where: { theme: theGame.theme },
  });

  theGame.playerAlive = {};
  theGame.teams = [];
  theGame.currentRound = 0;
  theGame.roundPlayers = [];
  theGame.playerNum = 0;
  theGame.roundOutput = [];
  theGame.diedThisRound = [];
  theGame.players = shuffle(theGame.players);

  const startRound = async (doContinue = false) => {
    if (!theGame) return;
    try {
      if (!doContinue) {
        theGame.currentRound = theGame.currentRound + 1;
        theGame.playerNum = 0;
        theGame.roundPlayers = Object.keys(theGame.playerAlive).filter(
          (p) => theGame.playerAlive[p] == true,
        );
        theGame.diedThisRound = [];
        theGame.roundOutput = [];
        if (theGame.roundPlayers.length <= 1) {
          const endContent = [
            `### Game Over!`,
            theGame.roundPlayers.length < 1
              ? `**Everyone died!**`
              : `The winner is ${await displayUser(theGame.roundPlayers[0], true)}`,
          ];
          if (
            theGame.theme === `valentines` &&
            theGame.roundPlayers.length.length > 0
          ) {
            // Display team member
            const theTeam = theGame.teams.find(
              (t) =>
                t[0] === theGame.roundPlayers[0] ||
                t[1] === theGame.roundPlayers[0],
            );
            const theirPartner =
              theTeam[0] !== theGame.roundPlayers[0] ? theTeam[1] : theTeam[0];
            if (theirPartner) {
              endContent.push(
                `-# _Their partner, ${await displayUser(theirPartner)}, did not survive._`,
              );
            }
          }

          if (theGame.roundPlayers.length > 0) {
            theGame.winners = theGame.roundPlayers;
          }

          const endContainer = gameOverContainer(
            interaction,
            endContent.join(`\n`),
          );
          await interaction.channel.send({
            components: [endContainer],
            flags: MessageFlags.IsComponentsV2,
          });
          theGame.winners =
            theGame.roundPlayers.length < 1 ? [] : [theGame.roundPlayers[0]];

          endGame(interaction);
        } else {
          startRound(true);
        }
      } else {
        if (theGame.playerNum == 0) {
          theGame.roundPlayers = shuffle(theGame.roundPlayers);
        }

        if (
          (!theGame.alwaysWinner ||
            (theGame.alwaysWinner && theGame.roundPlayers.length > 1)) &&
          theGame.playerNum < theGame.roundPlayers.length &&
          theGame.playerNum < 20 // Max 20 at a time?
        ) {
          const canUseMultipleVictims =
            (!theGame.alwaysWinner ||
              (theGame.alwaysWinner && theGame.roundPlayers.length > 3)) &&
            theGame.playerNum + 1 >= theGame.roundPlayers.length
              ? false
              : true;

          const randomActionNumber = Math.floor(
            Math.random() *
              Object.keys(
                !canUseMultipleVictims
                  ? theGame.possibleActions.filter((a) => a.num_victims < 2)
                  : theGame.possibleActions,
              ).length,
          );

          const thisAction = theGame.possibleActions[randomActionNumber];

          if (thisAction.user_action !== null) {
            // We need to wait for the user
            const usableActions = theGame.possibleActions.filter(
              (a) => a.user_action !== null,
            );
            const cdTimer = new Date();
            cdTimer.setSeconds(cdTimer.getSeconds() + timeForAction);

            const actionText = [
              `${LarryEmoji.loading} ${await displayUser(
                theGame.roundPlayers[theGame.playerNum],
                true,
              )} must choose an action...`,
            ];

            const one = Math.floor(Math.random() * usableActions.length);
            let two = Math.floor(Math.random() * usableActions.length);
            while (one == two) {
              two = Math.floor(Math.random() * usableActions.length);
            }
            let three = Math.floor(Math.random() * usableActions.length);
            while (three == one || three == two) {
              three = Math.floor(Math.random() * usableActions.length);
            }
            let v = Math.floor(Math.random() * theGame.roundPlayers.length);
            while (v == theGame.playerNum) {
              v = Math.floor(Math.random() * theGame.roundPlayers.length);
            }
            const victimDisplay = await displayUser(theGame.roundPlayers[v]);
            const victimDisplayBasic = await displayUser(
              theGame.roundPlayers[v],
              false,
              false,
              false,
            ); // Remove all titles and flair
            const actionContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.game)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(actionText.join(`\n`)),
              )
              .addActionRowComponents((actionRow) =>
                actionRow.setComponents(
                  new StringSelectMenuBuilder()
                    .setCustomId(`action_select`)
                    .addOptions(
                      new StringSelectMenuOptionBuilder()
                        .setValue(`one`)
                        .setEmoji(usableActions[one].emoji)
                        .setLabel(
                          `${usableActions[one].user_action.replace(
                            `{v}`,
                            victimDisplayBasic.replaceAll("`", ""),
                          )}`,
                        ),
                      new StringSelectMenuOptionBuilder()
                        .setValue(`two`)
                        .setEmoji(usableActions[two].emoji)
                        .setLabel(
                          `${usableActions[two].user_action.replace(
                            `{v}`,
                            victimDisplayBasic.replaceAll("`", ""),
                          )}`,
                        ),
                      new StringSelectMenuOptionBuilder()
                        .setValue(`three`)
                        .setEmoji(usableActions[three].emoji)
                        .setLabel(
                          `${usableActions[three].user_action.replace(
                            `{v}`,
                            victimDisplayBasic.replaceAll("`", ""),
                          )}`,
                        ),
                    ),
                ),
              );

            const actionMsg = await interaction.channel.send({
              components: [actionContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            const filter = (i) =>
              i.user.id === theGame.roundPlayers[theGame.playerNum];
            try {
              const confirmation = await actionMsg.awaitMessageComponent({
                filter,
                time: timeForAction * 1000,
              });

              if (confirmation.customId === `one`) {
                theGame.roundOutput.push(
                  `${usableActions[one].emoji} ${await displayUser(
                    theGame.roundPlayers[theGame.playerNum],
                  )} ${usableActions[one].action.replace(
                    `{v}`,
                    victimDisplay,
                  )}`,
                );
                if (
                  usableActions[one].killed === true &&
                  usableActions[one].num_victims === 0
                ) {
                  theGame.playerAlive[theGame.roundPlayers[theGame.playerNum]] =
                    false;

                  theGame.diedThisRound.push(
                    theGame.roundPlayers[theGame.playerNum],
                  );
                } else if (
                  usableActions[one].killed === true &&
                  usableActions[one].num_victims === 1
                ) {
                  theGame.playerAlive[theGame.roundPlayers[v]] = false;
                  victimDisplay;
                }

                await actionMsg.delete();
                theGame.playerNum = theGame.playerNum + 1;
                startRound(true);
              } else if (confirmation.customId === `two`) {
                theGame.roundOutput.push(
                  `${usableActions[two].emoji} ${await displayUser(
                    theGame.roundPlayers[theGame.playerNum],
                  )} ${usableActions[two].action.replace(
                    `{v}`,
                    victimDisplay,
                  )}`,
                );
                if (
                  usableActions[two].killed === true &&
                  usableActions[two].num_victims === 0
                ) {
                  theGame.playerAlive[theGame.roundPlayers[theGame.playerNum]] =
                    false;

                  theGame.diedThisRound.push(
                    theGame.roundPlayers[theGame.playerNum],
                  );
                } else if (
                  usableActions[two].killed === true &&
                  usableActions[two].num_victims === 1
                ) {
                  theGame.playerAlive[theGame.roundPlayers[v]] = false;
                  theGame.diedThisRound.push(theGame.roundPlayers[v]);
                }

                await actionMsg.delete();
                theGame.playerNum = theGame.playerNum + 1;
                startRound(true);
              } else {
                theGame.roundOutput.push(
                  `${usableActions[three].emoji} ${await displayUser(
                    theGame.roundPlayers[theGame.playerNum],
                  )} ${usableActions[three].action.replace(
                    `{v}`,
                    victimDisplay,
                  )}`,
                );
                if (
                  usableActions[three].killed === true &&
                  usableActions[three].num_victims === 0
                ) {
                  theGame.playerAlive[theGame.roundPlayers[theGame.playerNum]] =
                    false;

                  theGame.diedThisRound.push(
                    theGame.roundPlayers[theGame.playerNum],
                  );
                } else if (
                  usableActions[three].killed === true &&
                  usableActions[three].num_victims === 1
                ) {
                  theGame.playerAlive[theGame.roundPlayers[v]] = false;
                  theGame.diedThisRound.push(theGame.roundPlayers[v]);
                }
                await actionMsg.delete();
                theGame.playerNum = theGame.playerNum + 1;
                startRound(true);
              }
            } catch {
              await actionMsg.delete();
              if (!theGame.pickRandomOnTimeout) {
                theGame.roundOutput.push(
                  `⚰ ${await displayUser(
                    theGame.roundPlayers[theGame.playerNum],
                  )} was too slow to take an action.`,
                );
                theGame.playerAlive[theGame.roundPlayers[theGame.playerNum]] =
                  false;
                theGame.diedThisRound.push(
                  theGame.roundPlayers[theGame.playerNum],
                );
              } else {
                const selection = Math.floor(Math.random() * 3 - 1) + 1;
                theGame.roundOutput.push(
                  `${usableActions[selection].emoji} ${await displayUser(
                    theGame.roundPlayers[theGame.playerNum],
                  )} ${usableActions[selection].action.replace(
                    `{v}`,
                    victimDisplay,
                  )}`,
                );
                if (
                  usableActions[selection].killed === true &&
                  usableActions[selection].num_victims === 0
                ) {
                  theGame.playerAlive[theGame.roundPlayers[theGame.playerNum]] =
                    false;

                  theGame.diedThisRound.push(
                    theGame.roundPlayers[theGame.playerNum],
                  );
                } else if (
                  usableActions[selection].killed === true &&
                  usableActions[selection].num_victims === 1
                ) {
                  theGame.playerAlive[theGame.roundPlayers[v]] = false;
                  theGame.diedThisRound.push(theGame.roundPlayers[v]);
                }

                theGame.playerNum = theGame.playerNum + 1;
              }
              theGame.playerNum = theGame.playerNum + 1;
              startRound(true);
            }
          } else if (
            thisAction.resurrection === true &&
            thisAction.num_victims > 0
          ) {
            let deadPlayers = Object.keys(theGame.playerAlive).filter(
              (p) =>
                theGame.playerAlive[p] === false &&
                !theGame.diedThisRound.includes(p),
            );

            if (deadPlayers.length < 1) {
              startRound(true);
            } else {
              const revivedPlayers = [];
              deadPlayers = shuffle(deadPlayers); // Shuffle so its not the same order

              theGame.playerAlive[deadPlayers[0]] = true;
              revivedPlayers.push(await displayUser(deadPlayers[0]));
              if (thisAction.num_victims > 1 && deadPlayers[1]) {
                theGame.playerAlive[deadPlayers[1]] = true;
                revivedPlayers.push(await displayUser(deadPlayers[1]));
              }
              theGame.roundOutput.push(
                `${thisAction.emoji} ${thisAction.action
                  .replaceAll(`{v}`, revivedPlayers.join(` and `))
                  .replaceAll(
                    `{k}`,
                    await displayUser(theGame.roundPlayers[theGame.playerNum]),
                  )}}`,
              );
              startRound(true);
            }
          } else if (thisAction.num_victims === 1) {
            const thisLine = `${thisAction.emoji} ${thisAction.action.replaceAll(
              `{v}`,
              await displayUser(theGame.roundPlayers[theGame.playerNum]),
            )}`;
            if (thisAction.killed == true) {
              theGame.playerAlive[theGame.roundPlayers[theGame.playerNum]] =
                false;
            }
            theGame.diedThisRound.push(theGame.roundPlayers[theGame.playerNum]);

            theGame.playerNum = theGame.playerNum + 1;
            theGame.roundOutput.push(
              `${thisLine.replaceAll(
                `{k}`,
                await displayUser(theGame.roundPlayers[theGame.playerNum]),
              )}`,
            );

            theGame.playerNum = theGame.playerNum + 1;
            startRound(true);
          } else if (thisAction.num_victims > 1) {
            const playerLine = [];

            playerLine.push(
              await displayUser(theGame.roundPlayers[theGame.playerNum]),
            );
            if (thisAction.killed == true) {
              theGame.playerAlive[theGame.roundPlayers[theGame.playerNum]] =
                false;
            }
            theGame.diedThisRound.push(theGame.roundPlayers[theGame.playerNum]);

            theGame.playerNum = theGame.playerNum + 1;
            playerLine.push(
              await displayUser(theGame.roundPlayers[theGame.playerNum]),
            );
            if (thisAction.killed == true) {
              theGame.playerAlive[theGame.roundPlayers[theGame.playerNum]] =
                false;
            }
            theGame.diedThisRound.push(theGame.roundPlayers[theGame.playerNum]);

            theGame.playerNum = theGame.playerNum + 1;

            theGame.roundOutput.push(
              `${thisAction.emoji} ${thisAction.action.replaceAll(
                `{v}`,
                playerLine.join(` and `),
              )}`,
            );
            startRound(true);
          } else {
            theGame.roundOutput.push(
              `${thisAction.emoji} ${thisAction.action.replaceAll(
                `{v}`,
                await displayUser(theGame.roundPlayers[theGame.playerNum]),
              )}`,
            );
            if (theGame.roundOutput.join(`\n`).length > 4096) {
              theGame.roundOutput.pop();
            }
            if (thisAction.killed === true) {
              theGame.playerAlive[theGame.roundPlayers[theGame.playerNum]] =
                false;
            }
            theGame.diedThisRound.push(theGame.roundPlayers[theGame.playerNum]);
            theGame.playerNum = theGame.playerNum + 1;
            startRound(true);
          }
        } else {
          // All players done
          const msgLine = [
            `-# **Round ${theGame.currentRound}**`,
            `>>> ${theGame.roundOutput[0]}`,
          ];
          const startEmbed = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(msgLine.join(`\n`)),
            )
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `-# Theme: **${ucWords(theGame.theme)}**. Players remaining: **${
                  Object.keys(theGame.playerAlive).filter(
                    (p) => theGame.playerAlive[p] == true,
                  ).length
                }**`,
              ),
            );
          const msg = await interaction.channel.send({
            components: [startEmbed],
            flags: MessageFlags.IsComponentsV2,
          });

          let l = 1;
          const addLinesTimer = async () => {
            msgLine.push(theGame.roundOutput[l]);
            startEmbed.components[0].setContent(msgLine.join(`\n`));
            await msg.edit({ components: [startEmbed] });
            if (l < theGame.roundOutput.length) {
              l++;
              setTimeout(addLinesTimer, 1000);
            } else {
              startRound();
            }
          };

          addLinesTimer();
        }
      }
    } catch (e) {
      logger.error(e, `LG error`);
      await interaction.channel.send(LarryMessages.gameCrash);

      endGame(interaction);
    }
  };

  /**
   * START OF GAME
   */

  // Calculate number of teams
  const numTeams = theGame.players.length / 2;

  for (const player of theGame.players) {
    theGame.playerAlive[player] = true;
  }
  const desc = [`**Let the games begin!**`];
  // Make up the teams

  if (theGame.theme === `valentines`) {
    let p = 0;
    for (let t = 0; t < numTeams; t++) {
      theGame.teams.push([]);
      while (theGame.players[p] && theGame.teams[t].length < 2) {
        theGame.teams[t].push(theGame.players[p]);
        theGame.playerAlive[theGame.players[p]] = true;
        p++;
      }
    }

    // Send the teams
    if (theGame.teams.length < 10) {
      desc.push(`-# 💕 **The Couples** 💕`);
      for (const t of theGame.teams) {
        const members = [];
        for (const p of t) {
          members.push(await displayUser(p));
        }
        desc.push(`> - ${members.join(`💕`)}`);
      }
    }
  }

  const startEmbed = new ContainerBuilder()
    .setAccentColor(LarryColours.game)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(desc.join(`\n`)),
    )
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `-# Theme: **${ucWords(theGame.theme)}**. Player${
          Object.keys(theGame.playerAlive).filter(
            (p) => theGame.playerAlive[p] == true,
          ).length == 1
            ? ``
            : `s`
        } remaining: **${
          Object.keys(theGame.playerAlive).filter(
            (p) => theGame.playerAlive[p] == true,
          ).length
        }**`,
      ),
    );

  await interaction.channel.send({
    components: [startEmbed],
    flags: [MessageFlags.IsComponentsV2],
  });

  startRound();
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`laststand`)
    .setContexts(0)
    .setDescription(`Start a game of Larry's Last Stand`)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(
          `How many minutes until game starts (optional. Default 1 minute)`,
        )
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
        .setName(`on_timeout`)
        .setDescription(`When a player misses their interaction...`)
        .addChoices(
          {
            name: `Kick the player`,
            value: `kick`,
          },
          {
            name: `Pick a random action`,
            value: `random`,
          },
        ),
    )
    .addStringOption((option) =>
      option
        .setName(`theme`)
        .setDescription(`Select a theme (optional)`)
        .setRequired(false)
        .setAutocomplete(true),
    )
    .addBooleanOption((option) =>
      option
        .setName(`always_winner`)
        .setDescription(`Ensure there is always a winner (no everyone died)`)
        .setRequired(false),
    ),
  async autocomplete(interaction) {
    const focusedValue = interaction.options.getFocused();
    const choices = await LastStandThemes.findAll();

    const filtered = choices.filter(
      (choice) =>
        choice.theme.toLowerCase().startsWith(focusedValue.toLowerCase()) &&
        (testMode ||
          choice.enabled === true ||
          interaction.guild.id === supportGuildId) &&
        (!testMode ||
          interaction.guild.id === supportGuildId ||
          choice.whitelist.length < 1 ||
          choice.whitelist.includes(interaction.guild.id)) &&
        (!testMode ||
          interaction.guild.id === supportGuildId ||
          choice.blacklist.length < 1 ||
          !choice.blacklist.includes(interaction.guild.id)) &&
        (testMode ||
          interaction.guild.id === supportGuildId ||
          JSON.parse(choice.whitelist).length < 1 ||
          JSON.parse(choice.whitelist).includes(interaction.guild.id)) &&
        (testMode ||
          interaction.guild.id === supportGuildId ||
          JSON.parse(choice.blacklist).length < 1 ||
          !JSON.parse(choice.blacklist).includes(interaction.guild.id)),
    );

    await interaction.respond(
      filtered.map((choice) => ({ name: choice.theme, value: choice.theme })),
    );
  },
  async execute(interaction) {
    const partner = await PremiumGuilds.findOne({
      where: { guild_id: interaction.guild.id, end_datetime: null },
    });
    sendHostMsg(
      interaction,
      startGame,
      {},
      true,
      !partner || partner.event_games ? true : false,
    );
  },
  startGame: startGame,
};
