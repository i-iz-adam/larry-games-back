const {
  SlashCommandBuilder,
  ButtonBuilder,
  ButtonStyle,
  time,
  MessageFlags,
  ComponentType,
  ContainerBuilder,
} = require(`discord.js`);

const {
  shuffle,
  sendHostMsg,
  endGame,
  displayUser,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);

const iconMap = {
  rock: LarryEmoji.rock,
  paper: LarryEmoji.paper,
  scissors: LarryEmoji.scissors,
  lizard: LarryEmoji.lizard,
  spock: LarryEmoji.spock,
};
const startGame = async (interaction, start = true) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  if (start) {
    theGame.activePlayers = [[]];
    theGame.traditional =
      interaction.options && interaction.options.getBoolean(`traditional`)
        ? interaction.options.getBoolean(`traditional`)
        : false;
    theGame.currentPlayer = 0;
    theGame.round = -1;
    // players is changed to activePlayers
    for (let i = 0; i < theGame.players.length; i++) {
      theGame.activePlayers[theGame.round + 1].push(theGame.players[i]);
    }
  }

  if (theGame.currentPlayer == 0) {
    theGame.round = theGame.round + 1;
    theGame.activePlayers[theGame.round] = shuffle(
      theGame.activePlayers[theGame.round],
    ); // Shuffle the players if it's first player
  }

  // if number of players > 1 then we continue, else game over
  if (
    !theGame.activePlayers[theGame.round] ||
    theGame.activePlayers[theGame.round].length < 2
  ) {
    const contentText = [
      `### Game Over!`,
      theGame.activePlayers[theGame.round] &&
      theGame.activePlayers[theGame.round][0]
        ? `Our winner is ${await displayUser(
            theGame.activePlayers[theGame.round][0],
            true,
          )}!`
        : `Nobody won.`,
    ];
    const gameContainer = await gameOverContainer(
      interaction,
      contentText.join(`\n`),
    );

    theGame.winners =
      theGame.activePlayers[theGame.round] &&
      theGame.activePlayers[theGame.round][0]
        ? [theGame.activePlayers[theGame.round][0]]
        : [];

    await interaction.channel.send({
      components: [gameContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    // Cycle through each activePlayers round, going backwards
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
    const player1 = theGame.activePlayers[theGame.round][theGame.currentPlayer];
    const player2 =
      theGame.activePlayers[theGame.round][theGame.currentPlayer + 1];

    const buttons = [
      new ButtonBuilder()
        .setCustomId(`rock`)
        .setLabel(`Rock`)
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(LarryEmoji.rock),
      new ButtonBuilder()
        .setCustomId(`paper`)
        .setLabel(`Paper`)
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(LarryEmoji.paper),
      new ButtonBuilder()
        .setCustomId(`scissors`)
        .setLabel(`Scissors`)
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(LarryEmoji.scissors),
    ];
    if (!theGame.traditional) {
      buttons.push(
        new ButtonBuilder()
          .setCustomId(`lizard`)
          .setLabel(`Lizard`)
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(LarryEmoji.lizard),
        new ButtonBuilder()
          .setCustomId(`spock`)
          .setLabel(`Spock`)
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(LarryEmoji.spock),
      );
    }

    const rpslsEmbed = new ContainerBuilder().setAccentColor(LarryColours.game);
    const rpslsCountdown = new Date();
    rpslsCountdown.setSeconds(rpslsCountdown.getSeconds() + 10);
    const gameContent = [
      `-# **Round ${theGame.round + 1}**`,
      `${await displayUser(player1, true)} ${await displayUser(player2, true)}`,
      `It is your turn. Time ends ${time(rpslsCountdown, `R`)}`,
    ];
    rpslsEmbed
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(gameContent.join(`\n`)),
      )
      .addActionRowComponents((actionRow) => actionRow.setComponents(buttons));

    // Now, Let's respond with the embed.
    const gameMessage = await interaction.channel.send({
      components: [rpslsEmbed],
      flags: MessageFlags.IsComponentsV2,
    });

    theGame.collector = interaction.channel.createMessageComponentCollector({
      time: 10000,
      componentType: ComponentType.Button,
    });

    const selected = [``, ``];

    theGame.collector.on(`collect`, async (i) => {
      if (i.user.id == player1) {
        selected[0] = i.customId;
        i.reply({
          content: `${iconMap[i.customId]}`,
          flags: MessageFlags.Ephemeral,
        });
      } else if (i.user.id == player2) {
        selected[1] = i.customId;
        i.reply({
          content: `${iconMap[i.customId]}`,
          flags: MessageFlags.Ephemeral,
        });
      } else {
        i.reply({
          content: `${LarryEmoji.skull} It is not your turn!`,
          flags: MessageFlags.Ephemeral,
        });
      }
    });

    theGame.collector.on(`end`, async () => {
      const desc = [
        selected[0] !== ``
          ? `${await displayUser(player1)} selected ${iconMap[selected[0]]}`
          : `${await displayUser(player1)} chickened out ${LarryEmoji.chicken}`,
        selected[1] !== ``
          ? `${await displayUser(player2)} selected ${iconMap[selected[1]]}`
          : `${await displayUser(player2)} chickened out ${LarryEmoji.chicken}`,
      ];
      rpslsEmbed.components.pop();
      await gameMessage.edit({
        components: [rpslsEmbed],
      });

      // both chicken, both out
      // If tie, both move on
      // else only winner moves on

      if (!theGame.activePlayers[theGame.round + 1]) {
        theGame.activePlayers[theGame.round + 1] = [];
      }

      if (selected[0] == `` && selected[1] == ``) {
        desc.push(`**Both** players are eliminated.`);
      } else if (selected[0] == selected[1]) {
        desc.push(`**Neither** player is eliminated.`);
        theGame.activePlayers[theGame.round + 1].push(player1);
        theGame.activePlayers[theGame.round + 1].push(player2);
      } else {
        let theWinner = selected[0] == `` ? 1 : 0;
        if (selected[0] !== `` && selected[1] !== ``) {
          if (
            selected.includes(`rock`) &&
            (selected.includes(`lizard`) || selected.includes(`scissors`))
          ) {
            desc.push(
              `# ${LarryEmoji.rock} crushes ${
                selected.includes(`scissors`)
                  ? LarryEmoji.scissors
                  : LarryEmoji.lizard
              }`,
            );
            theWinner = selected[0] == `rock` ? 0 : 1;
          } else if (
            selected.includes(`paper`) &&
            (selected.includes(`rock`) || selected.includes(`spock`))
          ) {
            desc.push(
              `# ${LarryEmoji.paper} ${
                selected.includes(`spock`) ? `disproves` : `covers`
              } ${selected.includes(`spock`) ? LarryEmoji.spock : LarryEmoji.rock}`,
            );
            theWinner = selected[0] == `paper` ? 0 : 1;
          } else if (
            selected.includes(`scissors`) &&
            (selected.includes(`paper`) || selected.includes(`lizard`))
          ) {
            desc.push(
              `# ${LarryEmoji.scissors} ${
                selected.includes(`lizard`) ? `decapitates` : `cuts`
              } ${selected.includes(`lizard`) ? LarryEmoji.lizard : LarryEmoji.paper}`,
            );
            theWinner = selected[0] == `scissors` ? 0 : 1;
          } else if (
            selected.includes(`lizard`) &&
            (selected.includes(`spock`) || selected.includes(`paper`))
          ) {
            desc.push(
              `# ${LarryEmoji.lizard} ${
                selected.includes(`paper`) ? `eats` : `poisons`
              } ${selected.includes(`paper`) ? LarryEmoji.paper : LarryEmoji.spock}`,
            );
            theWinner = selected[0] == `lizard` ? 0 : 1;
          } else if (
            selected.includes(`spock`) &&
            (selected.includes(`scissors`) || selected.includes(`rock`))
          ) {
            desc.push(
              `# ${LarryEmoji.spock} ${
                selected.includes(`rock`) ? `vaporises` : `smashes`
              } ${selected.includes(`rock`) ? LarryEmoji.rock : LarryEmoji.scissors}`,
            );
            theWinner = selected[0] == `spock` ? 0 : 1;
          }

          desc.push(
            `**${
              theWinner == 0
                ? await displayUser(player1)
                : await displayUser(player2)
            } wins this round.**`,
          );
        }
        theGame.activePlayers[theGame.round + 1].push(
          theWinner == 0 ? player1 : player2,
        );
      }
      rpslsEmbed.components[0].setContent(desc.join(`\n`));

      await gameMessage.edit({
        components: [rpslsEmbed],
      });

      // If activePlayer >= players[theGame.round].length, we start new round.
      if (
        theGame.currentPlayer + 3 ==
        theGame.activePlayers[theGame.round].length // +3 as we need to cover 2nd player next round
      ) {
        // There is only 1 left, they move on automatically
        theGame.activePlayers[theGame.round + 1].push(
          theGame.activePlayers[theGame.round][
            theGame.activePlayers[theGame.round].length - 1
          ],
        );
        await interaction.channel.send(
          `${await displayUser(
            theGame.activePlayers[theGame.round][
              theGame.activePlayers[theGame.round].length - 1
            ],
          )} automatically moves on to the next round!`,
        );
        theGame.currentPlayer = 0;
        startGame(interaction, false);
      } else if (
        theGame.currentPlayer + 2 >=
        theGame.activePlayers[theGame.round].length
      ) {
        // Move next round, no more players left
        theGame.currentPlayer = 0;
        startGame(interaction, false);
      } else {
        // continue playing, we still have players to use
        theGame.currentPlayer = theGame.currentPlayer + 2;
        startGame(interaction, false);
      }
    });
  }
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`rpsls`)
    .setDescription(`Start a game of Rock, Paper, Scissors, Lizard, Spock`)
    .setContexts(0)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`How many minutes before game starts?`)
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
        .setName(`traditional`)
        .setDescription(`Enable to keep it basic RPS.`)
        .setRequired(false),
    ),
  async execute(interaction) {
    sendHostMsg(interaction, startGame);
  },
};
