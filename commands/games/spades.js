// on game start, doSpades

const {
  SlashCommandBuilder,
  ContainerBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  time,
  PermissionFlagsBits,
  ActionRowBuilder,
} = require(`discord.js`);
const {
  sendHostMsg,
  endGame,
  displayUser,
  zeroPad,
  shuffle,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);
const logger = require(`inc/logger.js`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { testMode } = require("data/config");

const cardMap = {
  sD: `♦️`,
  sS: `♠️`,
  sH: `♥️`,
  sC: `♣️`,

  11: `J`,
  12: `Q`,
  13: `K`,
  14: `A`,
};
const cardSuits = [`sD`, `sS`, `sH`, `sC`];
const cardNumbers = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]; // do 11, 12, 13, 14 to help sort
const timeForActions = !testMode ? 20 : 5;

const viewHandActionRow = new ActionRowBuilder().addComponents(
  new ButtonBuilder()
    .setCustomId(`view_hand`)
    .setLabel(`View Hand`)
    .setStyle(ButtonStyle.Primary)
    .setEmoji(LarryEmoji.card_fan),
);

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  theGame.players = !testMode ? shuffle(theGame.players) : theGame.players;
  theGame.dealer = -1;
  theGame.playerScores = {};
  theGame.activeSuit = null;
  const doRounds = async () => {
    if (!interaction.client.activeGames.has(interaction.channel.id)) return;
    theGame.activePlayer =
      theGame.activePlayer + 1 >= theGame.players.length
        ? 0
        : theGame.activePlayer + 1;

    if (
      Object.keys(theGame.playerHands).some(
        (p) => theGame.playerHands[p].length === 0,
      )
    ) {
      // someone has no cards, so we need to end the round
      // add points based on winning correct number of tricks
      const roundEndMsg = [`-# **Round End Update**`];
      const scoreUpdateMsg = [`-# **Scores**`];
      for (const player of theGame.players) {
        roundEndMsg.push(
          `\`${zeroPad(theGame.playerTricksWon[player], 2)}\`/\`${zeroPad(theGame.playerBids[player], 2)}\` ${await displayUser(player, false)}`,
        );
        if (
          theGame.playerTricksWon[player] === 0 &&
          theGame.playerBids[player] === 0
        ) {
          theGame.playerScores[player] = !theGame.playerScores[player]
            ? 100
            : theGame.playerScores[player] + 100;
        } else if (
          theGame.playerTricksWon[player] > 0 &&
          theGame.playerBids[player] === 0
        ) {
          theGame.playerScores[player] = !theGame.playerScores[player]
            ? -100
            : theGame.playerScores[player] - 100;
        } else if (
          theGame.playerTricksWon[player] === theGame.playerBids[player]
        ) {
          theGame.playerScores[player] = !theGame.playerScores[player]
            ? theGame.playerTricksWon[player] * 20
            : theGame.playerScores[player] +
              theGame.playerTricksWon[player] * 20;
        } else {
          // they didn't get it right
          let diff =
            theGame.playerTricksWon[player] - theGame.playerBids[player];
          diff = diff > 0 ? diff * -1 : diff;
          theGame.playerScores[player] = !theGame.playerScores[player]
            ? diff * 10
            : theGame.playerScores[player] + diff * 10;
        }

        scoreUpdateMsg.push(
          `\`${zeroPad(theGame.playerScores[player], 4)}\` ${await displayUser(player, false)}`,
        );
      }

      const roundEndContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(roundEndMsg.join(`\n`)),
        );
      interaction.channel.send({
        components: [roundEndContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      roundEndContainer.components[0].setContent(scoreUpdateMsg.join(`\n`));
      interaction.channel.send({
        components: [roundEndContainer],
        flags: MessageFlags.IsComponentsV2,
      });
      if (
        !Object.keys(theGame.playerScores).some(
          (p) =>
            theGame.playerScores[p] >= 300 || theGame.playerScores[p] <= -300,
        )
      ) {
        startRound();
      } else {
        const gameOver = gameOverContainer(interaction, `Game Over`);
        interaction.channel.send({
          components: [gameOver],
          flags: MessageFlags.IsComponentsV2,
        });
        endGame(interaction);
      }
    } else if (
      Object.keys(theGame.playerHands).every(
        (p) => theGame.playerHands[p].length > 0,
      ) &&
      Object.keys(theGame.roundCards).filter(
        (c) => theGame.roundCards[c] !== false,
      ).length < theGame.players.length
    ) {
      // for each player starting with active

      const roundContent = [
        `${await displayUser(theGame.players[theGame.activePlayer], true)}, it's time to select your card`,
        `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
        `Spades ${!theGame.spadesBroken ? `ARE NOT` : `ARE`} broken.`,
        `You must follow suit. If you do not have any in the leading suit, you can play anything else (including spades)`,
        `Click "View Hand" to select your card.`,
      ];
      if (Object.keys(theGame.roundCards).length > 0) {
        roundContent.push(
          `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
          `-# **Played cards:**`,
          `${Object.values(theGame.roundCards)
            .map((h) => LarryEmoji[`card_${h[0]}`])
            .join(``)}`,
          `${Object.values(theGame.roundCards)
            .map((h) => LarryEmoji[`card_${h[1]}`])
            .join(``)}`,
        );
      }

      const cardSelectMenu = new StringSelectMenuBuilder()
        .setCustomId(`select_card`)
        .setPlaceholder(`Select card`);

      theGame.playerHands[theGame.players[theGame.activePlayer]].sort(
        (a, b) => a[2] - b[2],
      );

      const hasActiveSuit =
        theGame.activeSuit &&
        theGame.playerHands[theGame.players[theGame.activePlayer]].find(
          (s) => s[1] === theGame.activeSuit,
        )
          ? true
          : false;
      // [number/colour, suit, id]
      for (const card of theGame.playerHands[
        theGame.players[theGame.activePlayer]
      ]) {
        // add option

        if (
          (theGame.activeSuit && card[1] === theGame.activeSuit) || // It is the active suit
          (!theGame.activeSuit && theGame.spadesBroken && card[1] === `sS`) || // there is no active suit and spades is broken
          (!theGame.activeSuit && card[1] !== `sS`) || // There is no active suit and it's not a spade
          (theGame.activeSuit && !hasActiveSuit) // There is an active Suit, but they don't have any
        ) {
          cardSelectMenu.addOptions(
            new StringSelectMenuOptionBuilder()
              .setValue(card[2].toString())
              .setEmoji(LarryEmoji[`card_${card[1]}`])
              .setLabel(
                `${!cardMap[card[0].replace(`r`, ``).replace(`b`, ``)] ? card[0].replace(`r`, ``).replace(`b`, ``) : cardMap[card[0].replace(`r`, ``).replace(`b`, ``)]}${cardMap[card[1]]}`,
              ),
          );
        }
      }

      const roundContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(roundContent.join(`\n`)),
        )
        .addActionRowComponents(viewHandActionRow);
      const roundMsg = await interaction.channel.send({
        components: [roundContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.collector = interaction.channel.createMessageComponentCollector({
        time: timeForActions * 1000,
      });

      theGame.collector.on(`collect`, async (i) => {
        // stuff
        if (!theGame.players.includes(i.user.id)) {
          await i.reply({
            content: `${LarryEmoji.skull} You are not in the game.`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        } else if (i.customId === `view_hand`) {
          // view hand
          theGame.playerHands[i.user.id].sort((a, b) => a[2] - b[2]);
          const perRow = 5;
          const playerReply = [``, ``];
          let r = 0;
          for (let c = 0; c < theGame.playerHands[i.user.id].length; c++) {
            if (c % perRow === 0) {
              playerReply.push(``, ``);
              r = r + 2;
            }
            const h = theGame.playerHands[i.user.id][c];
            playerReply[r] = playerReply[r] + LarryEmoji[`card_${h[0]}`];

            playerReply[r + 1] =
              playerReply[r + 1] + LarryEmoji[`card_${h[1]}`];
          }

          if (theGame.players[theGame.activePlayer] === i.user.id) {
            theGame.collector.resetTimer();
            // add select menu
          }
          await i.reply({
            content: playerReply.join(`\n`),
            components:
              i.user.id !== theGame.players[theGame.activePlayer]
                ? []
                : [new ActionRowBuilder().addComponents(cardSelectMenu)],
            flags: MessageFlags.Ephemeral,
          });
          return;
        } else {
          // pick their card
          await i.deferUpdate();
          theGame.roundCards[i.user.id] = theGame.playerHands[i.user.id].find(
            (c) => c[2] === parseInt(i.values[0]),
          );
          if (!theGame.activeSuit || theGame.activeSuit === null) {
            theGame.activeSuit = theGame.roundCards[i.user.id][1];
          }
          if (
            !theGame.spadesBroken &&
            theGame.roundCards[i.user.id][1] === `sS`
          ) {
            theGame.spadesBroken = true;
          }

          // await i.message.delete();
          theGame.collector.stop();
        }
      });

      theGame.collector.on(`end`, async () => {
        // If nothing selected, pick random of eligible cards
        roundContainer.components.pop();
        await roundMsg.edit({ components: [roundContainer] });
        if (!theGame.roundCards[theGame.players[theGame.activePlayer]]) {
          // pick random
          let possibleCards = theGame.playerHands[
            theGame.players[theGame.activePlayer]
          ].filter(
            (card) =>
              card[1] === theGame.activeSuit || // It is the active suit
              (!theGame.activeSuit &&
                theGame.spadesBroken &&
                card[1] === `sS`) || // there is no active suit and spades is broken
              (!theGame.activeSuit && card[1] !== `sS`) || // It's not a spade and there is no active suit
              (!hasActiveSuit && theGame.spadesBroken && card[1] === `sS`) || // They don't have any of the active suit and spades is broken
              (!hasActiveSuit && card[1] !== `sS`), // They don't have any of the active suit and spades is broken;
          );
          if (possibleCards.length < 1) {
            // break spades
            theGame.spadesBroken = true;
            possibleCards = theGame.playerHands[
              theGame.players[theGame.activePlayer]
            ].filter((card) => card[1] === `sS`);
          }

          const pickedCard = Math.floor(Math.random() * possibleCards.length);
          theGame.roundCards[theGame.players[theGame.activePlayer]] =
            possibleCards[pickedCard];

          if (!theGame.activeSuit || theGame.activeSuit === null) {
            theGame.activeSuit =
              theGame.roundCards[theGame.players[theGame.activePlayer]][1];
          }
        }

        // remove the card from their hand
        const index = theGame.playerHands[
          theGame.players[theGame.activePlayer]
        ].findIndex(
          (c) =>
            c[2] ===
            theGame.roundCards[theGame.players[theGame.activePlayer]][2],
        );
        if (index > -1) {
          theGame.playerHands[theGame.players[theGame.activePlayer]].splice(
            index,
            1,
          );
        }

        doRounds();
      });
    } else if (
      Object.keys(theGame.roundCards).filter(
        (c) => theGame.roundCards[c] !== false,
      ).length === theGame.players.length
    ) {
      let winner;
      const spadesPlayers = Object.keys(theGame.roundCards).filter(
        (p) => theGame.roundCards[p][1] === `sS`,
      );

      const max = {
        player: ``,
        number: 0,
      };
      if (!spadesPlayers || spadesPlayers.length < 1) {
        // nobody played spades, find highest in lead suit

        for (const player of theGame.players.filter(
          (p) => theGame.roundCards[p][1] === theGame.activeSuit,
        )) {
          if (
            parseInt(
              theGame.roundCards[player][0].replace(`b`, ``).replace(`r`, ``),
            ) > max.number
          ) {
            max.number = parseInt(
              theGame.roundCards[player][0].replace(`b`, ``).replace(`r`, ``),
            );
            max.player = player;
          }
        }
        winner = max.player;
      } else if (spadesPlayers.length === 1) {
        winner = spadesPlayers[0];
      } else {
        for (const player of theGame.players.filter(
          (p) => theGame.roundCards[p][1] === `sS`,
        )) {
          if (
            parseInt(
              theGame.roundCards[player][0].replace(`b`, ``).replace(`r`, ``),
            ) > max.number
          ) {
            max.number = parseInt(
              theGame.roundCards[player][0].replace(`b`, ``).replace(`r`, ``),
            );
            max.player = player;
          }
        }
        winner = max.player;
      }

      theGame.playerTricksWon[winner] = !theGame.playerTricksWon[winner]
        ? 1
        : theGame.playerTricksWon[winner] + 1;

      const endContent = [
        `${await displayUser(winner, true)} wins the trick!`,
        `${Object.values(theGame.roundCards)
          .map((h) => LarryEmoji[`card_${h[0]}`])
          .join(``)}`,
        `${Object.values(theGame.roundCards)
          .map((h) => LarryEmoji[`card_${h[1]}`])
          .join(``)}`,
      ];

      await interaction.channel.send(endContent.join(`\n`));
      // winner is new first player
      theGame.roundCards = {};
      theGame.activePlayer = theGame.players.indexOf(winner);
      theGame.activeSuit = null;
      doRounds();
    } else {
      // not sure?
      logger.error(`Spades error`);
      interaction.channel.send(`${LarryEmoji.skull} An unknown error occurred`);
      endGame();
    }
  };

  const startRound = async () => {
    theGame.dealer =
      theGame.dealer + 1 >= theGame.players.length ? 0 : theGame.dealer + 1;
    theGame.spadesBroken = false;
    theGame.leadSuit = null;
    theGame.playerTricksWon = {};
    theGame.playerBids = {};
    theGame.playerHands = {};
    theGame.roundCards = {};
    theGame.activePlayer = -1;
    for (const player of theGame.players) {
      theGame.playerTricksWon[player] = 0;
      theGame.playerBids[player] = 0;
      theGame.playerHands[player] = [];
    }

    let messageContent = [
      `${await displayUser(theGame.players[theGame.dealer], true)} is the dealer.`,
      `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
      `Shuffling cards...`,
    ];
    const messageContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(messageContent.join(`\n`)),
      );

    let introMsg = await interaction.channel.send({
      components: [messageContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    theGame.cardDeck = [];
    let cardNum = 0;
    for (const cardSuit of cardSuits) {
      for (const cardNumber of cardNumbers) {
        theGame.cardDeck.push([
          cardSuit === `sD` || cardSuit === `sH`
            ? `r` + cardNumber
            : `b` + cardNumber,
          cardSuit,
          cardNum,
        ]);
        cardNum++;
      }
    }
    theGame.cardDeck = shuffle(theGame.cardDeck);

    messageContent[messageContent.length - 1] += `done.`;
    messageContent.push(`Dealing cards...`);
    messageContainer.components[0].setContent(messageContent.join(`\n`));
    await introMsg.edit({
      components: [messageContainer],
    });

    let playerNum = 0;
    for (const card of theGame.cardDeck) {
      theGame.playerHands[theGame.players[playerNum]].push(card);
      playerNum = playerNum + 1 >= theGame.players.length ? 0 : playerNum + 1;
    }

    const cardsPerHand = Object.values(theGame.playerHands)[
      theGame.players.length - 1
    ].length;

    messageContent[messageContent.length - 1] += `done.`;
    messageContainer.components[0].setContent(messageContent.join(`\n`));
    await introMsg.edit({
      components: [messageContainer],
    });

    const placeBidActionRow = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`place_bid`)
        .setMaxValues(1)
        .setPlaceholder(`Place your bid`),
    );
    for (let h = 0; h <= cardsPerHand; h++) {
      placeBidActionRow.components[0].addOptions(
        new StringSelectMenuOptionBuilder().setValue(`${h}`).setLabel(`${h}`),
      );
    }

    const cd = new Date();
    cd.setSeconds(cd.getSeconds() + timeForActions);
    messageContent = [
      `### Place your bids`,
      `-# Total tricks: **${cardsPerHand}**`,
      `${LarryEmoji.line_down} Click "View Hand" to view your hand`,
      `${LarryEmoji.line_down} Then use the dropdown to select how many tricks you think you will win.`,
      `${LarryEmoji.line_down} If you don't select, it will be assumed you bid zero.`,
      `-# Time ends ${time(cd, "R")}`,
    ];
    messageContainer.components[0].setContent(messageContent.join(`\n`));
    messageContainer
      .addActionRowComponents(viewHandActionRow)
      .addActionRowComponents(placeBidActionRow);
    introMsg = await interaction.channel.send({
      components: [messageContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    theGame.collector = introMsg.createMessageComponentCollector({
      time: timeForActions * 1000,
    });

    theGame.collector.on(`collect`, async (i) => {
      // stuff
      if (!theGame.players.includes(i.user.id)) {
        await i.reply({
          content: `${LarryEmoji.skull} You are not in the game.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      } else if (i.customId === `view_hand`) {
        // view hand
        await i.deferUpdate({ flags: MessageFlags.Ephemeral });
        theGame.playerHands[i.user.id].sort((a, b) => a[2] - b[2]);
        const perRow = 5;
        const playerReply = [[], []];

        for (const c of theGame.playerHands[i.user.id]) {
          playerReply[0].push(LarryEmoji[`card_${c[0]}`]);
          playerReply[1].push(LarryEmoji[`card_${c[1]}`]);
        }

        const rows = [];
        for (const c = 0; c < playerReply[0].length; c + perRow) {
          rows.push(playerReply[0].splice(c, perRow));
          rows.push(playerReply[1].splice(c, perRow));
        }

        const replyContent = [];
        for (const row of rows) {
          replyContent.push(row.join(``));
        }

        await i.followUp({
          content: rows.map((r) => r.join(``)).join(`\n`),
          flags: MessageFlags.Ephemeral,
        });
        return;
      } else if (i.customId === `place_bid`) {
        await i.deferUpdate();
        theGame.playerBids[i.user.id] = parseInt(i.values[0]);
        return;
      }
    });

    theGame.collector.on(`end`, async () => {
      // stuff
      messageContainer.components.pop();
      messageContainer.components.pop();
      messageContent = [`-# **Bids locked**`];
      for (const player of Object.keys(theGame.playerBids)) {
        messageContent.push(
          `> \`${zeroPad(theGame.playerBids[player], 3)}\` ${await displayUser(player, false)}`,
        );
      }
      messageContainer.components[0].setContent(messageContent.join(`\n`));
      await introMsg.edit({
        components: [messageContainer],
      });
      doRounds();
    });
  };
  startRound();
};

module.exports = {
  isGame: true,
  inTesting: true,
  data: new SlashCommandBuilder()
    .setName(`spades`)
    .setDescription(`Start a game of Spades`)
    .setContexts(0)

    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`How many minutes before game starts?`)
        .setRequired(false),
    ),
  async execute(interaction) {
    sendHostMsg(interaction, startGame, {}, true);
  },
};
