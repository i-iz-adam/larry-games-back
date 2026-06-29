const {
  SlashCommandBuilder,
  ButtonStyle,
  ComponentType,
  ContainerBuilder,
  MessageFlags,
  time,
} = require(`discord.js`);

const { displayUser, sendHostMsg, endGame, gameOverContainer } = require(
  `inc/commonFunctions.js`,
);

const { LarryEmoji, LarryColours } = require(`data/LarryImports`);

const timeBetweenRounds = 10; // Seconds between rounds.
const gameReactions = {
  heads: LarryEmoji.heads,
  tails: LarryEmoji.tails,
};
const selectedCoins = {
  first: -1,
  second: -1,
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`twoup`)
    .setContexts(0)
    .setDescription(`Flip coins and start a game of Two-Up`)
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
    ),
  async execute(interaction) {
    await sendHostMsg(interaction, startGame);
  },
};

const startRound = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  theGame.roundNumber++;
  const roundPlayers = {
    heads: [],
    tails: [],
    both: [],
  };

  const startsIn = new Date();
  startsIn.setSeconds(startsIn.getSeconds() + timeBetweenRounds);
  const twoupContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.game)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(`-# **Round ${theGame.roundNumber}**`),
    )
    .addSeparatorComponents((separator) => separator)
    .addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `${gameReactions.heads}${gameReactions.heads}`,
          ),
        )
        .setButtonAccessory((button) =>
          button
            .setCustomId(`heads`)
            .setLabel(`H + H`)
            .setStyle(ButtonStyle.Secondary),
        ),
    )
    .addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `${gameReactions.tails}${gameReactions.tails}`,
          ),
        )
        .setButtonAccessory((button) =>
          button
            .setCustomId(`tails`)
            .setLabel(`T + T`)
            .setStyle(ButtonStyle.Secondary),
        ),
    )
    .addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `${gameReactions.heads}${gameReactions.tails}`,
          ),
        )
        .setButtonAccessory((button) =>
          button
            .setCustomId(`both`)
            .setLabel(`H + T`)
            .setStyle(ButtonStyle.Secondary),
        ),
    )

    .addSeparatorComponents((separator) => separator)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(`-# Ends ${time(startsIn, `R`)}`),
    );

  let gameMessage = await interaction.channel.send({
    components: [twoupContainer],
    flags: MessageFlags.IsComponentsV2,
  });

  const playerSelections = {};

  theGame.collector = interaction.channel.createMessageComponentCollector({
    time: timeBetweenRounds * 1000,
    componentType: ComponentType.Button,
  });
  theGame.collector.on(`collect`, async (i) => {
    /* Make sure those who react are in the player list */

    if (!theGame.activePlayers.includes(i.user.id)) {
      await i.reply({
        content: `${LarryEmoji.skull} You are not in the game!`,
        flags: MessageFlags.Ephemeral,
      });
    } else if (!playerSelections[i.user.id]) {
      /* They're in the game */
      playerSelections[i.user.id] = i.customId;
      roundPlayers[i.customId].push(i.user.id);
      await i.reply({
        content: `${
          i.customId == `both`
            ? gameReactions.heads + ` ` + gameReactions.tails
            : gameReactions[i.customId] + ` ` + gameReactions[i.customId]
        }`,
        flags: MessageFlags.Ephemeral,
      });
    } else {
      /* They're changing their selection */
      const index = roundPlayers[playerSelections[i.user.id]].indexOf(
        i.user.id,
      );
      if (index > -1) {
        // only splice array when item is found
        roundPlayers[playerSelections[i.user.id]].splice(index, 1); // 2nd parameter means remove one item only
      }
      playerSelections[i.user.id] = i.customId;
      roundPlayers[i.customId].push(i.user.id);
      await i.reply({
        content: `${
          i.customId == `both`
            ? gameReactions.heads + ` ` + gameReactions.tails
            : gameReactions[i.customId] + ` ` + gameReactions[i.customId]
        } selected.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  });

  theGame.collector.on(`end`, async () => {
    const theSelections = {
      heads: [],
      tails: [],
      both: [],
    };
    for (const selection of Object.keys(roundPlayers)) {
      for (const playerId of roundPlayers[selection]) {
        theSelections[selection].push(playerId);
      }
    }
    const playerOutput = [
      `-# **Selections**`,
      `### ${gameReactions.heads}${gameReactions.heads}\n> -# ${
        roundPlayers.heads.length < 1
          ? `NOBODY`
          : theSelections.heads.join(`, `)
      }`,
      `### ${gameReactions.tails}${gameReactions.tails}\n> -# ${
        roundPlayers.tails.length < 1
          ? `NOBODY`
          : theSelections.tails.join(`, `)
      }`,
      `### ${gameReactions.heads}${gameReactions.tails}\n> -# ${
        roundPlayers.both.length < 1 ? `NOBODY` : theSelections.both.join(`, `)
      }`,
    ];
    const selectionContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(playerOutput.join(`\n`)),
      );

    await gameMessage.edit({
      flags: MessageFlags.IsComponentsV2,
      components: [selectionContainer],
    });

    /* Loop through each react */
    const possibleValues = [0, 1]; // Remember 0 is heads, 1 is tails.

    selectedCoins.first = Math.floor(Math.random() * possibleValues.length);
    selectedCoins.second = Math.floor(Math.random() * possibleValues.length);

    const roundResult =
      selectedCoins.first !== selectedCoins.second
        ? `both`
        : Object.keys(gameReactions)[selectedCoins.first];

    const resultContent = [
      `-# **Round ${theGame.roundNumber} Results**`,
      `> # ${Object.values(gameReactions)[selectedCoins.first]} ${
        Object.values(gameReactions)[selectedCoins.second]
      }`,
    ];
    const resultContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(resultContent.join(`\n`)),
      );

    if (roundPlayers[roundResult].length > 1) {
      const startsIn = new Date();
      startsIn.setSeconds(startsIn.getSeconds() + timeBetweenRounds);
      const playerNames = [];
      for (const playerId of roundPlayers[roundResult]) {
        playerNames.push(playerId);
      }

      resultContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `${playerNames.join(
            `, `,
          )} move on to the next round. Any other players are eliminated.\n-# Next round starts ${time(startsIn, `R`)}`,
        ),
      );

      theGame.activePlayers = roundPlayers[roundResult];
      theGame.timeout = setTimeout(
        startRound,
        timeBetweenRounds * 1000,
        interaction,
      );

      gameMessage = await interaction.channel.send({
        components: [resultContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    } else {
      /* Game Over */
      let desc = `### Game Over!\n# ${
        Object.values(gameReactions)[selectedCoins.first]
      } ${Object.values(gameReactions)[selectedCoins.second]}\n`;

      const theWinner = [];
      if (roundPlayers[roundResult] > 0) {
        theWinner.push(roundPlayers[roundResult][0]);

        desc += `The winner is ${await displayUser(
          roundPlayers[roundResult][0],
          true,
        )}!`;
      } else {
        desc += `Everyone lost!`;
      }
      const goEmbed = await gameOverContainer(interaction, desc);

      await interaction.channel.send({
        components: [goEmbed],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.winners = theWinner;
      endGame(interaction);
    }
  });
};

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  theGame.activePlayers = [];
  theGame.roundNumber = 0;
  for (let p = 0; p < theGame.players.length; p++) {
    theGame.activePlayers.push(theGame.players[p]);
  }

  startRound(interaction);
};
