// Challenge to a duel
// Players join
// Shuffle Players
// Pick 2 players
// Button stays disabled, pick a time up to 10 seconds, randomly choose to a colour order to display
// Show a colour for 5 seconds before changing to next
// If all colours have been displayed, end round and both have chickened out and are eliminated
// RED = shoot Civilian bab - don't shoot! (shooter lost)
// GREEN = First to shoot (Shooter wins)
// BLUE = Too early (shooter has cooldown for 5 seconds to reload, gives other player a chance)
// Loser is out, winner moves on.
// Continue until only 1 player is left

// :lt_aim: @user (their turn, waiting for button)
// :lt_skull: @user (they died)
// :lt_shoot: @user (they won)
// :lt_civilian: @user (they shot a civilian)
// :lt_reload: @user (they're delayed)

// gif https://media.tenor.com/2wgODo9m6IgAAAAC/duel-slap.gif

const {
  SlashCommandBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ComponentType,
  ContainerBuilder,
} = require(`discord.js`);

const {
  sendHostMsg,
  endGame,
  displayUser,
  gameOverContainer,
  shuffle,
} = require(`inc/commonFunctions.js`);

const { LarryEmoji, LarryColours } = require(`data/LarryImports`);

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  theGame.activePlayers = [[], []];
  theGame.currentPlayer = 0; // keys of the first active players
  theGame.round = 0;
  theGame.mode =
    interaction.options && interaction.options.getString(`difficulty`)
      ? interaction.options.getString(`difficulty`)
      : `hard`;
  theGame.timer = null;
  // Once eliminated, players are removed from player list

  for (let i = 0; i < theGame.players.length; i++) {
    theGame.activePlayers[1].push(theGame.players[i]);
  }

  const startRound = async () => {
    if (
      theGame.round > 0 && // not game start
      (theGame.currentPlayer >= theGame.activePlayers[theGame.round].length || // currentPlayer exceeds the total players
        theGame.currentPlayer + 1 >=
          theGame.activePlayers[theGame.round].length) // currentPlayer + 1 exceeds thte total players
    ) {
      // Not enough players. Move to next round.
      if (
        theGame.currentPlayer < theGame.activePlayers[theGame.round].length && // the current player is within current round players
        (!theGame.activePlayers[theGame.round + 1] || // next round doesn't exist
          !theGame.activePlayers[theGame.round + 1].includes(
            theGame.activePlayers[theGame.round][theGame.currentPlayer], // Next round does not include the player
          ))
      ) {
        // Last player isn't in, so we add them.
        if (!theGame.activePlayers[theGame.round + 1]) {
          theGame.activePlayers[theGame.round + 1] = [];
        }
        theGame.activePlayers[theGame.round + 1].push(
          theGame.activePlayers[theGame.round][theGame.currentPlayer],
        );
      }
      theGame.currentPlayer = 0; // reset the current player
    }

    // Start new round if needed
    if (theGame.currentPlayer == 0) {
      theGame.round = theGame.round + 1;
    }

    if (
      !theGame.activePlayers[theGame.round] ||
      theGame.activePlayers[theGame.round].length < 2
    ) {
      // Not enough players for a new round. Game over.
      const scoreContainer = await gameOverContainer(
        interaction,
        `### Game Over!\n${
          theGame.activePlayers[theGame.round] &&
          theGame.activePlayers[theGame.round][0]
            ? `Our winner is ${await displayUser(
                theGame.activePlayers[theGame.round][0],
                true,
              )}!`
            : `Nobody won.`
        }`,
      );

      await interaction.channel.send({
        components: [scoreContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.winners =
        theGame.activePlayers[theGame.round] &&
        theGame.activePlayers[theGame.round][0]
          ? [theGame.activePlayers[theGame.round][0]]
          : [];
      const scores = [];
      const added = []; // store the added players
      for (let r = theGame.activePlayers.length - 1; r >= 0; r--) {
        for (let p = 0; p < theGame.activePlayers[r].length; p++) {
          if (!added.includes(theGame.activePlayers[r][p])) {
            scores.push([theGame.activePlayers[r][p], r]);
            added.push(theGame.activePlayers[r][p]);
          }
        }
      }
      endGame(interaction);
    } else {
      if (theGame.currentPlayer == 0) {
        theGame.activePlayers[theGame.round] = shuffle(
          theGame.activePlayers[theGame.round],
        ); // Shuffle the players if it's first player
      }

      const thePlayers = [
        theGame.activePlayers[theGame.round][theGame.currentPlayer],
        theGame.activePlayers[theGame.round][theGame.currentPlayer + 1],
      ];
      const playerData = [
        await interaction.client.users.fetch(thePlayers[0]),
        await interaction.client.users.fetch(thePlayers[1]),
      ];

      const theButtons = [
        new ButtonBuilder()
          .setCustomId(`civilian`)
          .setStyle(
            theGame.mode == `hard` ? ButtonStyle.Secondary : ButtonStyle.Danger,
          )
          .setEmoji(LarryEmoji.innocent),
        new ButtonBuilder()
          .setCustomId(`shoot`)
          .setStyle(
            theGame.mode == `hard`
              ? ButtonStyle.Secondary
              : ButtonStyle.Success,
          )
          .setEmoji(LarryEmoji.shoot),
        new ButtonBuilder()
          .setCustomId(`reload`)
          .setStyle(
            theGame.mode == `hard`
              ? ButtonStyle.Secondary
              : ButtonStyle.Primary,
          )
          .setEmoji(LarryEmoji.reload),
      ];

      let theButton = new ButtonBuilder()
        .setCustomId(`aim`)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true)
        .setEmoji(LarryEmoji.target);

      const buttonOrder = shuffle([0, 1, 2]);
      let activeButton = 0;

      const playerOutput = [
        [LarryEmoji.target, await displayUser(thePlayers[0], true)],
        [LarryEmoji.target, await displayUser(thePlayers[1], true)],
      ];

      const roundContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`### Round ${theGame.round}`),
        )
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(playerOutput[0].join(` `)),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(
                  !playerData[0].displayName
                    ? playerData[0].username
                    : playerData[0].displayName,
                )
                .setURL(playerData[0].displayAvatarURL()),
            ),
        )
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(playerOutput[1].join(` `)),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(
                  !playerData[1].displayName
                    ? playerData[1].username
                    : playerData[1].displayName,
                )
                .setURL(playerData[1].displayAvatarURL()),
            ),
        )
        .addSeparatorComponents((separator) => separator)
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(`### Fire when ready!`),
            )
            .setButtonAccessory(theButton),
        );

      const gameFilter = (i) => thePlayers.includes(i.user.id);
      theGame.collector = interaction.channel.createMessageComponentCollector({
        time: 40000, // 30 Seconds should be heaps of time 7+7+7+7 = 28. It should stop before then anyway
        componentType: ComponentType.Button,
        filter: gameFilter,
      });

      const roundMsg = await interaction.channel.send({
        flags: MessageFlags.IsComponentsV2,
        components: [roundContainer],
      });

      theGame.timer = setInterval(
        () => {
          if (activeButton < buttonOrder.length && eliminated < 0) {
            // if shoot used, end the round already

            theButton = theButtons[buttonOrder[activeButton]]; // update button
            roundContainer.components[
              roundContainer.components.length - 1
            ].setButtonAccessory(theButton);

            roundMsg.edit({ components: [roundContainer] });
            activeButton++; // Increase for next time
          } else {
            clearInterval(theGame.timer);
            theGame.collector.stop();
          }
        },
        Math.floor(Math.random() * (10 - 4) + 4) * 1000,
      );
      const delayPlayers = {};
      delayPlayers[thePlayers[0]] = false;
      delayPlayers[thePlayers[1]] = false;
      let eliminated = -1;
      let civilianKilled = false;

      theGame.collector.on(`collect`, async (i) => {
        if (eliminated >= 0) return;
        await i.deferUpdate();

        if (delayPlayers[i.user.id]) {
          i.followUp({
            content: `${LarryEmoji.reload} ${await displayUser(
              i.user.id,
              true,
            )}, you are reloading...`,
          });
        } else if (i.customId == `civilian`) {
          // player is eliminated
          clearInterval(theGame.timer);
          eliminated = i.user.id === thePlayers[0] ? 0 : 1;

          civilianKilled = true;
          theGame.collector.stop();
          /*
          let updateRow = thePlayers[0] == i.user.id ? 0 : 1;
          playerOutput[updateRow] = `~~${LarryEmoji.innocent} ${await displayUser(
            i.user.id,
            true,
          )}~~`;
          roundContainer.components[1].components[0].setContent(
            playerOutput[0],
          );
          roundContainer.components[2].components[0].setContent(
            playerOutput[1],
          );
          roundContainer.components[
            roundContainer.components.length - 1
          ].setButtonAccessory(theButton);

          roundMsg.edit({ components: [roundContainer] });
*/
        } else if (i.customId == `reload`) {
          delayPlayers[i.user.id] = true;
          const reloadMsg = await i.channel.send({
            content: `${LarryEmoji.reload} ${await displayUser(
              i.user.id,
              true,
            )} decided to reload (I don't think it was a good idea)`,
          });
          setTimeout(() => {
            delayPlayers[i.user.id] = false;

            reloadMsg.delete();
          }, 5000);
        } else if (i.customId == `shoot`) {
          // opponent is eliminated
          clearInterval(theGame.timer);
          eliminated = thePlayers[0] === i.user.id ? 1 : 0;

          theGame.collector.stop();
        }
      });

      theGame.collector.on(`end`, async () => {
        if (theGame.timer) clearInterval(theGame.timer); // Cancel any more button changes

        const displayPlayers = [
          await displayUser(thePlayers[0], true),
          await displayUser(thePlayers[1], true),
        ];

        if (eliminated < 0) {
          // nobody was elimnated. they're both out

          playerOutput[0][0] = LarryEmoji.chicken;
          playerOutput[1][0] = LarryEmoji.chicken;

          roundContainer.components[1].components[0].setContent(
            playerOutput[0].join(` `),
          );
          roundContainer.components[2].components[0].setContent(
            playerOutput[1].join(` `),
          );
          roundContainer.components.pop();
          roundContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `Both players were too scared to shoot. We don't need chickens here. You're both out!`,
            ),
          );

          await roundMsg.edit({
            components: [roundContainer],
            flags: MessageFlags.IsComponentsV2,
          });

          theGame.currentPlayer = theGame.currentPlayer + 2;
          startRound(interaction);
        } else {
          // Someone was eliminated
          if (!theGame.activePlayers[theGame.round + 1]) {
            theGame.activePlayers[theGame.round + 1] = [];
          }
          theGame.activePlayers[theGame.round + 1].push(
            eliminated === 0 ? thePlayers[1] : thePlayers[0],
          );

          playerOutput[eliminated][0] = LarryEmoji.skull;

          roundContainer.components[1].components[0].setContent(
            `${eliminated === 0 ? `~~` : ``}${playerOutput[0].join(` `)}${eliminated === 0 ? `~~` : ``}`,
          );
          roundContainer.components[2].components[0].setContent(
            `${eliminated === 1 ? `~~` : ``}${playerOutput[1].join(` `)}${eliminated === 1 ? `~~` : ``}`,
          );
          roundContainer.components.pop();
          roundContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${displayPlayers[eliminated]} ${!civilianKilled ? `was shot` : `shot a civilian`}, ${
                eliminated === 1 ? displayPlayers[0] : displayPlayers[1]
              } moves on to the next round.`,
            ),
          );

          await roundMsg.edit({
            components: [roundContainer],
            flags: MessageFlags.IsComponentsV2,
          });

          theGame.currentPlayer = theGame.currentPlayer + 2;
          theGame.timeout = setTimeout(startRound, 5000, interaction);
        }
      });
    }
  };

  startRound(interaction);
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`shootout`)
    .setDescription(`Start a game of Shootout`)
    .setContexts(0)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`How many minutes to start?`)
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
        .setName(`difficulty`)
        .setDescription(
          `Easy (coloured buttons) or Hard (same colour buttons, default)`,
        )
        .setRequired(false)
        .addChoices(
          {
            value: `easy`,
            name: `Easy`,
          },
          { value: `hard`, name: `Hard` },
        ),
    ),
  async execute(interaction) {
    sendHostMsg(interaction, startGame);
  },
};
