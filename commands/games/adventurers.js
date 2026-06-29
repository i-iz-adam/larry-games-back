const {
  SlashCommandBuilder,
  time,
  MessageFlags,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  ContainerBuilder,
} = require(`discord.js`);

const {
  shuffle,
  displayUser,
  sendHostMsg,
  endGame,
  gameOverContainer,
  zeroPad,
  emojiImg,
} = require(`inc/commonFunctions.js`);
const { help } = require(`data/help`);
const logger = require(`inc/logger.js`);

const { giveCoin } = require(`inc/larryCoin`);
const { PlayerEasterEggs } = require(`inc/database`);
const secretUnlocked = require(`inc/secretUnlocked`);
const { urls } = require(`data/config`);
const {
  LarryColours,
  LarryMessages,
  LarryEmoji,
} = require("data/LarryImports");
const { getPerks } = require("inc/perksManager");

const gameSettings = {
  gif: help[`adventurers`].gif,
  timeForActions: 10, // How long to pick
  numberOfDays: 5,
  minimumPlayers: 1,
  cardValues: {},
  treasureCards: {},
  hazardCards: {},
  cardNames: {},
  idols: 1, // Number to add per round
};
gameSettings.cardValues[LarryEmoji.coins] = 1; // * players
gameSettings.cardValues[LarryEmoji.gold] = 2; // * players
gameSettings.cardValues[LarryEmoji.gem] = 3; // * players
gameSettings.cardValues[LarryEmoji.idol] = 200; // Set amount

gameSettings.treasureCards[LarryEmoji.coins] = 10; // 5 days. every 2 days after 5 add 3
gameSettings.treasureCards[LarryEmoji.gold] = 7; // 5 days. every 2 days after 5 add 2
gameSettings.treasureCards[LarryEmoji.gem] = 4; // 5 days. every 2 days after 5 add 1

gameSettings.hazardCards[LarryEmoji.snake] = 3; // 5 days. every 2 days after 5 add 1
gameSettings.hazardCards[LarryEmoji.spider] = 3; // 5 days. every 2 days after 5 add 1
gameSettings.hazardCards[LarryEmoji.bang] = 3; // 5 days. every 2 days after 5 add 1
gameSettings.hazardCards[LarryEmoji.bat] = 3; // 5 days. every 2 days after 5 add 1
gameSettings.hazardCards[LarryEmoji.bone] = 3; // 5 days. every 2 days after 5 add 1
gameSettings.hazardCards[LarryEmoji.acid] = 3; // 5 days. every 2 days after 5 add 1

gameSettings.cardNames[LarryEmoji.coins] = `Coins`;
gameSettings.cardNames[LarryEmoji.gold] = `Gold`;
gameSettings.cardNames[LarryEmoji.gem] = `Gems`;
gameSettings.cardNames[LarryEmoji.idol] = `An idol`;

gameSettings.cardNames[LarryEmoji.snake] = `Snakes`;
gameSettings.cardNames[LarryEmoji.spider] = `Spiders`;
gameSettings.cardNames[LarryEmoji.bang] = `A rockfall`;
gameSettings.cardNames[LarryEmoji.bat] = `Bats`;
gameSettings.cardNames[LarryEmoji.bone] = `Human remains`;
gameSettings.cardNames[LarryEmoji.acid] = `An acid pool`;

const startGame = async (interaction) => {
  // We take advantage of the interaction.client.activeGames which has all the players and stuff in it already.
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  theGame.autoStay = await getPerks(
    `adventurers_auto_stay`,
    theGame.players,
    true,
  );
  theGame.idolBonusClaimed = false; // Ensure idol bonuses will work
  theGame.idols = 1;
  theGame.theDeck = [];
  theGame.playerScores = {};
  theGame.hazardCards = {};
  theGame.treasureCards = {};
  theGame.roundCards = [];
  theGame.roundNumber = 0;
  theGame.roundPlayers = [];
  theGame.inactivePlayers = [];
  theGame.afkPlayers = {};
  theGame.numberOfDays =
    interaction.options && interaction.options.getInteger(`run_days`)
      ? interaction.options.getInteger(`run_days`)
      : 5;
  theGame.numberOfDays =
    theGame.numberOfDays > theGame.players.length * 2
      ? theGame.players.length * 2
      : theGame.numberOfDays;
  theGame.numberOfDays = theGame.numberOfDays > 30 ? 30 : theGame.numberOfDays;
  theGame.userBalances = {}; // Store the balances for each player player_id: { total: 0, best: 0}
  theGame.lost = {
    treasure: 0,
    idols: 0,
  };
  for (let hc = 0; hc < Object.keys(gameSettings.hazardCards).length; hc++) {
    const cardType = Object.keys(gameSettings.hazardCards)[hc];
    theGame.hazardCards[cardType] =
      theGame.numberOfDays <= 10
        ? gameSettings.hazardCards[cardType]
        : Math.floor((theGame.numberOfDays - 10) / 2) +
          gameSettings.hazardCards[cardType];
  }
  for (let hc = 0; hc < Object.keys(gameSettings.treasureCards).length; hc++) {
    const cardType = Object.keys(gameSettings.treasureCards)[hc];
    let multiplier = cardType == LarryEmoji.coins ? 3 : 2;
    multiplier = cardType == LarryEmoji.gem ? 1 : multiplier;
    theGame.treasureCards[cardType] =
      theGame.numberOfDays <= 10
        ? gameSettings.treasureCards[cardType]
        : Math.floor((theGame.numberOfDays - 10) / 2) * multiplier +
          gameSettings.treasureCards[cardType];
  }

  // Set all the initial scores
  for (let p = 0; p < theGame.players.length; p++) {
    theGame.playerScores[theGame.players[p]] = 0;
  }

  const startRound = async () => {
    try {
      theGame.theDeck = []; // reset the deck
      theGame.roundCards = []; // reset the round Cards
      theGame.idols++; // Increase the idol number

      for (const card of Object.keys(theGame.treasureCards)) {
        for (let i = 0; i < theGame.treasureCards[card]; i++) {
          theGame.theDeck.push(card);
        }
      }

      for (const card of Object.keys(theGame.hazardCards)) {
        for (let i = 0; i < theGame.hazardCards[card]; i++) {
          theGame.theDeck.push(card);
        }
      }

      for (let i = 0; i < theGame.idols; i++) {
        theGame.theDeck.push(LarryEmoji.idol);
      }
      theGame.theDeck = shuffle(theGame.theDeck); // Shuffle the cards
      theGame.roundPlayers = Object.keys(theGame.playerScores); // All players are in
      theGame.roundNumber++; // Increase the round

      startActions(); // Commence the actual round plays
    } catch (e) {
      logger.error(e, `Adventurers Error`);
      await interaction.channel.send(LarryMessages.gameCrash);

      endGame(interaction);
    }
  };

  const checkGameOver = async () => {
    if (
      theGame.roundNumber < theGame.numberOfDays &&
      Object.keys(theGame.playerScores).length >= 1
    ) {
      const cdTime = new Date();
      cdTime.setSeconds(cdTime.getSeconds() + gameSettings.timeForActions);
      const newRoundContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `The day ended and all adventurers returned to camp admiring their finds from that day and wonder what they might find tomorrow...\n\nA new day starts ${time(
                  cdTime,
                  `R`,
                )}.`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(`Camping`)
                .setURL(`${urls.web}/img/camping.gif`),
            ),
        );

      await interaction.channel.send({
        components: [newRoundContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.timeout = setTimeout(
        startRound,
        gameSettings.timeForActions * 1000,
      );
    } else {
      // Game Over
      const scoreOutput = [];

      for (const player of Object.keys(theGame.playerScores)) {
        scoreOutput.push([player, theGame.playerScores[player]]);
      }

      scoreOutput.sort((a, b) => {
        return b[1] - a[1];
      }); // Sort the values

      // The winner is the first person, however if there is more with same score, they win too
      const theWinners = [scoreOutput[0][0]];

      let i = 1;
      if (scoreOutput.length > 1) {
        while (scoreOutput[i] && scoreOutput[0][1] == scoreOutput[i][1]) {
          // Hopefully this works...
          theWinners.push(scoreOutput[i][0]);
          i++;
        }
      }

      // Add fields for scores and AFKs
      const winnerTitle = `The winner${theWinners.length > 1 ? `s are` : ` is`}`;
      const winnerLines = []; // use field for winners
      const scoreLines = [];
      if (theWinners.length > 0) {
        theGame.winners = theWinners;
        for (const w of theWinners) {
          winnerLines.push(
            `\`$${zeroPad(theGame.playerScores[w], 8)}\`${LarryEmoji.line_down}${await displayUser(
              w,
              true,
            )}`,
          );
        }
      } else {
        theGame.winners = [];
        winnerLines.push(`NOBODY!`);
      }
      for (const s of scoreOutput) {
        if (scoreLines.join(`\n`).length < 950 && !theWinners.includes(s[0])) {
          scoreLines.push(
            `\`$${zeroPad(s[1], 8)}\` ${await displayUser(s[0])}`,
          );
        }
      }

      const contentText = [
        `### Game Over!`,
        `-# **${winnerTitle}**`,
        winnerLines.join(`\n`),
        `-# **${scoreOutput > scoreLines ? `Top Scores` : `Final scores`}**`,
        scoreLines.length > 1 ? scoreLines.join(`\n`) : `No other adventurers`,
        `-# _**$${theGame.lost.treasure}** treasure and **${theGame.lost.idols}** idols were missed in this game._`,
      ];
      const gameoverContainer = await gameOverContainer(
        interaction,
        contentText.join(`\n`),
      );

      await interaction.channel.send({
        components: [gameoverContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.game_data = {
        lost: theGame.lost,
        scores: theGame.playerScores, // We can use this if we want to find all treasure
        idolsFound: theGame.idolsFound ? theGame.idolsFound : 0,
      };
      endGame(interaction);
    }
  };

  const startActions = async () => {
    const theCard = theGame.theDeck.shift(); // Remove the card from the deck

    let containerColour = Object.keys(gameSettings.hazardCards).includes(
      theCard,
    )
      ? LarryColours.game // Hazard
      : LarryColours.default; // Idol

    containerColour = Object.keys(gameSettings.treasureCards).includes(theCard)
      ? LarryColours.warning // Treasure
      : containerColour;

    const gameContainer = new ContainerBuilder()
      .setAccentColor(containerColour)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `### Day ${theGame.roundNumber} of ${theGame.numberOfDays}${interaction.options.getInteger(`run_days`) && theGame.numberOfDays !== interaction.options.getInteger(`run_days`) ? `\n-# _(Total days adjusted for player count)_` : ``}`,
        ),
      );

    const cardValue =
      gameSettings.cardValues[theCard] && theCard !== LarryEmoji.idol
        ? gameSettings.cardValues[theCard] *
          (Object.keys(theGame.playerScores).length * 10) // Times value by number players
        : 0; // Make it zero

    gameContainer.addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **The expedition found...**\n## **${
              gameSettings.cardNames[theCard]
            }**${cardValue > 0 ? ` worth **$` + cardValue + `**` : ``}`,
          ),
        )
        .setThumbnailAccessory((thumbnail) =>
          thumbnail.setURL(emojiImg(theCard)),
        ),
    );

    if (theCard == LarryEmoji.idol) theGame.idols--; // remove an idol from the count
    const existingFinds = [];
    if (theGame.roundCards.length > 0) {
      // There were more cards, add them to the list
      for (const card of theGame.roundCards) {
        if (!card[2] || card[2] == false) {
          existingFinds.push(
            `${card[0]} **${gameSettings.cardNames[card[0]]}**${
              card[1] > 0 ? ` worth **$` + card[1] + `**` : ``
            }`,
          );
        }
      }
    }
    theGame.roundCards.push([theCard, cardValue, false]); // Add the card to round cards now [card, value, ???]

    // If it was a hazard how many of those are revealed?
    if (existingFinds.length > 0) {
      gameContainer.addSeparatorComponents((separator) => separator);
      gameContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `-# **Existing finds...**\n> ${existingFinds.join(`\n> `)}`,
        ),
      );
    }
    if (
      Object.keys(gameSettings.hazardCards).includes(theCard) &&
      theGame.roundCards.filter((x) => x[0] == theCard).length >= 2
    ) {
      // End of the round, everyone gets nothing
      theGame.hazardCards[theCard] = theGame.hazardCards[theCard] - 1; // remove the hazard card

      // Find amount of treasure lost
      for (let c = 0; c < theGame.roundCards.length; c++) {
        const card = theGame.roundCards[c];

        // Loop through each card add the value to total

        if (Object.keys(gameSettings.hazardCards).includes(card[0])) {
          // if the card is a hazard, skip
        } else if (card[0] == LarryEmoji.idol) {
          theGame.lost.idols = theGame.lost.idols + 1;
        } else {
          theGame.lost.treasure = theGame.lost.treasure + card[1];
        }
      }

      await interaction.channel.send({
        components: [gameContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      const fledContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `# All remaining adventurers ran out of the cave empty handed.`,
          ),
        );
      await interaction.channel.send({
        components: [fledContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      checkGameOver();
    } else {
      const thePlayers = [];
      for (const player of theGame.roundPlayers) {
        thePlayers.push(await displayUser(player));
      }

      gameContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `-# **On this expedition...**\n> ${
            thePlayers.join(`, `).length >= 1024
              ? `**${thePlayers.length}** players`
              : thePlayers.join(`, `)
          }`,
        ),
      );

      const footerText = [
        `-# **You can now...**`,
        `> ${LarryEmoji.flashlight} **Continue** exploring and look for more treasure _or_\n> ${LarryEmoji.tent} **Return** to camp, sharing what you've found with anyone else who leaves.\n-# _You can use the **View Loot** button to view how much you've claimed so far._`,
      ];
      if (theGame.autoStay.length > 0) {
        const autoStayPings = [];
        for (const player of theGame.autoStay) {
          autoStayPings.push(await displayUser(player, false));
        }
        footerText.push(
          `> -# _${autoStayPings.join(`, `)} you don't need to click (auto-stay)_`,
        );
      }
      gameContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(footerText.join(`\n`)),
      );

      gameContainer.addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`continue`)
            .setStyle(ButtonStyle.Success)
            .setLabel(`Continue`)
            .setEmoji(LarryEmoji.flashlight),
          new ButtonBuilder()
            .setCustomId(`leave`)
            .setStyle(ButtonStyle.Danger)
            .setLabel(`Return`)
            .setEmoji(LarryEmoji.tent),
          new ButtonBuilder()
            .setCustomId(`view`)
            .setStyle(ButtonStyle.Secondary)
            .setLabel(`View Loot`)
            .setEmoji(`💰`),
        ),
      );
      const actionMsg = await interaction.channel.send({
        components: [gameContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.collector = actionMsg.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: gameSettings.timeForActions * 1000,
      });
      const leavingPlayers = [];
      const stayingPlayers = [];
      const emptyHandedPlayers = [];
      const playerActions = {};
      theGame.collector.on(`collect`, async (i) => {
        try {
          if (!theGame.players.includes(i.user.id)) {
            await i.reply({
              content: `${LarryEmoji.skull} You are not in this game.`,
              flags: MessageFlags.Ephemeral,
            });
          } else if (i.customId === `view`) {
            await i.reply({
              content: `💰 So far you've collected \`$${theGame.playerScores[i.user.id]}\` worth of loot.`,
              flags: MessageFlags.Ephemeral,
            });
          } else if (!theGame.roundPlayers.includes(i.user.id)) {
            await i.reply({
              content: `${LarryEmoji.cross} You're not on this expedition.`,
              flags: MessageFlags.Ephemeral,
            });
          } else {
            playerActions[i.user.id] = i.customId;
            await i.reply({
              content: `${
                i.customId == `leave` ? LarryEmoji.tent : LarryEmoji.flashlight
              } You've chosen to ${i.customId}.`,
              flags: MessageFlags.Ephemeral,
            });
          }
        } catch (e) {
          logger.warn(e);
        }
      });

      theGame.collector.on(`end`, async () => {
        gameContainer.components.pop();
        actionMsg.edit({ components: [gameContainer] });
        for (const player of theGame.roundPlayers) {
          if (!playerActions[player]) {
            if (!theGame.autoStay.includes(player)) {
              // They did not click, they leave empty handed
              emptyHandedPlayers.push(player);
            } else {
              stayingPlayers.push(player);
            }
          } else if (playerActions[player] == `leave`) {
            // If they didn't pick, they leave.

            leavingPlayers.push(player);
          } else {
            stayingPlayers.push(player);
          }
        }

        if (leavingPlayers.length + emptyHandedPlayers.length > 0) {
          // Someone has left, we go through the cards and divide
          // Only divide values for leaving Players, if people didn't click, nothing changes
          let received = 0;
          let idolsReceived = 0;
          if (leavingPlayers.length > 0) {
            // The leaving players get values

            for (let c = 0; c < theGame.roundCards.length; c++) {
              const card = theGame.roundCards[c];

              if (
                Object.keys(gameSettings.hazardCards).includes(card[0]) ||
                card[2] == true
              ) {
                // if the card is a hazard, skip
              } else if (card[0] == LarryEmoji.idol) {
                theGame.roundCards[c] = [card[0], card[1], true];

                if (leavingPlayers.length > 1) {
                  // Nobody gets the idol
                  theGame.lost.idols = theGame.lost.idols + 1;
                } else {
                  // The leaving player gets the idol
                  theGame.playerScores[leavingPlayers[0]] =
                    theGame.playerScores[leavingPlayers[0]] +
                    gameSettings.cardValues[LarryEmoji.idol];
                  idolsReceived++;
                  // eslint-disable-next-line no-unused-vars
                  const [easterEgg, created] =
                    await PlayerEasterEggs.findOrCreate({
                      where: {
                        user_id: leavingPlayers[0],
                        ee_name: `idol`,
                      },
                    });

                  if (created) {
                    // They earned it

                    const amount = await secretUnlocked(`idol`, interaction);

                    await giveCoin(
                      [leavingPlayers[0]],
                      amount,
                      interaction.guild.id,
                    );
                  }
                }
              } else {
                // It is a treasure card, divide 10s
                while (card[1] > 0 && card[1] >= leavingPlayers.length * 10) {
                  for (const player of leavingPlayers) {
                    theGame.playerScores[player] =
                      theGame.playerScores[player] + 10;
                  }

                  card[1] = card[1] - leavingPlayers.length * 10; // Remove the value
                  received = received + 10; // to see how much everyone
                }
                // Then divide 1s
                while (card[1] > 0 && card[1] >= leavingPlayers.length) {
                  for (const player of leavingPlayers) {
                    theGame.playerScores[player] =
                      theGame.playerScores[player] + 1;
                  }

                  card[1] = card[1] - leavingPlayers.length; // Remove the value
                  received = received + 1; // to see how much everyone
                }

                if (card[1] > 0) {
                  theGame.roundCards[c] = card; // Update the card
                } else {
                  theGame.roundCards[c] = [card[0], card[1], true];
                }
              }
            }
          }

          const thePlayers = [];
          for (const player of leavingPlayers) {
            thePlayers.push(await displayUser(player));
          }

          let theDescription =
            leavingPlayers.length > 0
              ? `${thePlayers.join(`, `)} ${
                  leavingPlayers.length > 1 ? `each ` : ``
                }received **$${received}**${
                  idolsReceived > 0
                    ? ` and **Idol${idolsReceived > 1 ? `s` : ``}** worth **$${
                        idolsReceived * gameSettings.cardValues[LarryEmoji.idol]
                      }**`
                    : ``
                }!`
              : ``;

          const emptyHandedMentions = [];
          for (const r of emptyHandedPlayers) {
            emptyHandedMentions.push(await displayUser(r));
          }

          theDescription =
            emptyHandedPlayers.length > 0
              ? theDescription +
                `${
                  leavingPlayers.length > 0 ? `\n\n` : ``
                }${emptyHandedMentions.join(
                  `, `,
                )} did not click and left empty handed 😢`
              : theDescription;

          const leftContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(theDescription),
                )
                .setThumbnailAccessory((thumbnail) =>
                  thumbnail
                    .setDescription(`Left`)
                    .setURL(emojiImg(LarryEmoji.tent)),
                ),
            );

          interaction.channel.send({
            components: [leftContainer],
            flags: MessageFlags.IsComponentsV2,
          });
          if (idolsReceived > 0) {
            theGame.idolsFound = !theGame.idolsFound
              ? idolsReceived
              : theGame.idolsFound + idolsReceived;
            // Idols were recieved. They will get a bonus OR they will get Marks
          }
          if (stayingPlayers.length > 0) {
            theGame.roundPlayers = stayingPlayers; // They're moving on
            startActions(); // Move to more actions
          } else {
            checkGameOver();
          }
        } else {
          // Nobody leaving, there must be players staying
          theGame.roundPlayers = stayingPlayers; // They're moving on
          if (stayingPlayers.length > 0) {
            startActions(); // Move to more actions
          } else {
            checkGameOver();
          }
        }
      });
    }
  };

  startRound(interaction);
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`adventurers`)
    // //.setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(0)
    .setDescription(
      `Leave early and take the treasure, or take the risk for more`,
    )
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
        .setName(`run_days`)
        .setMinValue(5)
        .setMaxValue(30)
        .setDescription(
          `How many days. Min: 5 (default); Max: 30/2xPlayers (the higher)`,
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
    ),
  async execute(interaction) {
    await sendHostMsg(interaction, startGame);
  },
};
