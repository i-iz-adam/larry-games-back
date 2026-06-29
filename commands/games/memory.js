const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  MessageFlags,
  time,
  ContainerBuilder,
} = require(`discord.js`);

const {
  zeroPad,
  sendHostMsg,
  endGame,
  displayUser,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const logger = require("inc/logger");

const gameSettings = {
  previewTime: 3, // How many seconds to view
  guessTime: 20, // how many seconds to guess
  selections: 8, // How many selections to make
  numberOfRounds: 5, // default number of rounds
  timeBetweenRounds: 5, // seconds between rounds? or will it just be immediate?
  goodPath: `🔴`, // These are what people want to pick
  badPath: `🚫`, // Don't pick this one, else they're out for the rest of the game.
  normalPath: `🟦`, // default symbol. if they pick these they lose 10 points
};

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  const defineRound = () => {
    if (!interaction.client.activeGames.has(interaction.channel.id)) return;
    theGame.thisRound = []; // Clear the old board.
    const thisRound = []; // Each round is an array of 25 values
    const picks = []; // temporary store the picks so we know not to pick it again
    while (picks.length < gameSettings.selections) {
      let p = Math.floor(Math.random() * 24); // get a random number between 0 and 24 (25 possible selections)
      while (picks.includes(p)) {
        p = Math.floor(Math.random() * 24); // Make sure it's not already picked
      }
      picks.push(p);
    }
    // We now have all the selections, now we get the death square
    let deathSquare = Math.floor(Math.random() * 24); // get a random number between 0 and 24 (25 possible selections)
    while (picks.includes(deathSquare)) {
      deathSquare = Math.floor(Math.random() * 24); // Make sure it's not already picked
    }
    // Fill the board
    for (let s = 0; s < 25; s++) {
      if (picks.includes(s)) {
        thisRound[s] = gameSettings.goodPath;
        theGame.thisRound.push(s);
      } else if (s == deathSquare) {
        thisRound[s] = gameSettings.badPath;
        theGame.deathSquare = s;
      } else {
        thisRound[s] = gameSettings.normalPath;
      }
    }

    return thisRound; // Return the display board
  };

  const startGuess = async () => {
    if (!interaction.client.activeGames.has(interaction.channel.id)) return;
    const memoryContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `-# **Round ${theGame.currentRound}**\nTime to test your memory. Click **GO** to start and remember where the 🔴 were.`,
            ),
          )
          .setButtonAccessory((button) =>
            button
              .setCustomId(`show_btns`)
              .setLabel(`GO`)
              .setStyle(ButtonStyle.Success),
          ),
      );

    const startMsg = await interaction.channel.send({
      flags: MessageFlags.IsComponentsV2,
      components: [memoryContainer],
    });

    let row = 0;
    const theButtons = [];
    for (let x = 0; x < 25; x++) {
      if (!theButtons[row]) {
        theButtons[row] = new ActionRowBuilder();
      }
      theButtons[row].components.push(
        new ButtonBuilder()
          .setCustomId(`${x}`)
          .setLabel(`‎`)
          .setStyle(ButtonStyle.Primary),
      );
      if (theButtons[row].components.length == 5) row++;
    }

    const playerContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addActionRowComponents(theButtons);

    theGame.playerRound = {}; // Reset the round

    const roundFilter = (i) =>
      Object.keys(theGame.playerScores).includes(i.user.id) &&
      !theGame.eliminatedPlayers.includes(i.user.id);

    theGame.collector =
      await interaction.channel.createMessageComponentCollector({
        roundFilter,
        time: gameSettings.guessTime * 1000,
        componentType: ComponentType.Button,
      });
    let scoreToAdd = 10; // Starting score to add
    theGame.timer = setInterval(() => {
      scoreToAdd--;
      if (scoreToAdd <= 0) clearInterval(theGame.timer);
    }, 1000);

    const eliminatedThisRound = [];
    const playersActive = [];
    theGame.collector.on(`collect`, async (i) => {
      /* Make sure those who react are in the player list */

      if (!Object.keys(theGame.playerScores).includes(i.user.id)) {
        await i.reply({
          content: `${LarryEmoji.skull} You are not in the game!`,
          flags: MessageFlags.Ephemeral,
        });
      } else if (
        theGame.eliminatedPlayers &&
        theGame.eliminatedPlayers.includes(i.user.id)
      ) {
        await i.reply({
          content: `${LarryEmoji.skull} You were eliminated`,
          flags: MessageFlags.Ephemeral,
        });
      } else if (i.customId == `show_btns`) {
        if (!playersActive.includes(i.user.id)) {
          playersActive.push(i.user.id);
        }
        theGame.playerMessages[i.user.id] = await i.reply({
          components: [playerContainer],
          flags: [MessageFlags.Ephemeral, MessageFlags.IsComponentsV2],
        });
      } else if (
        theGame.playerRound[i.user.id] &&
        theGame.playerRound[i.user.id].length == gameSettings.selections
      ) {
        await i.reply({
          content: `${LarryEmoji.skull} You've already finished selecting`,
          flags: MessageFlags.Ephemeral,
        });
      } else {
        if (!theGame.playerRound[i.user.id]) {
          theGame.playerRound[i.user.id] = [];
        } // Create the user arry if not exist
        const theSelection = parseInt(i.customId); // Number of the selection
        if (theGame.playerRound[i.user.id].includes(theSelection)) {
          await i.reply({
            content: `${LarryEmoji.skull} You already selected that space.`,
            flags: MessageFlags.Ephemeral,
          });
        } else {
          await i.deferUpdate();
          theGame.playerRound[i.user.id].push(theSelection);
          if (theSelection == theGame.deathSquare) {
            eliminatedThisRound.push(i.user.id);
          } else {
            theGame.playerScores[i.user.id] = theGame.thisRound.includes(
              theSelection,
            )
              ? theGame.playerScores[i.user.id] + scoreToAdd
              : theGame.playerScores[i.user.id] - scoreToAdd; // They loose less points as the time progresses as it is harder to remember
          }

          if (
            theGame.playerRound[i.user.id].length == gameSettings.selections
          ) {
            const a = [];
            for (let x = 0; x < 25; x++) {
              a[x] = theGame.playerRound[i.user.id].includes(x)
                ? gameSettings.goodPath
                : gameSettings.normalPath;
            }
            const boardMsg = [
              `This what you _think_ the board looked like.`,
              a.slice(0, 5).join(``),
              a.slice(5, 10).join(``),
              a.slice(10, 15).join(``),
              a.slice(15, 20).join(``),
              a.slice(20).join(``),
            ];
            await theGame.playerMessages[i.user.id].delete();
            await i.followUp({
              flags: MessageFlags.Ephemeral,
              content: boardMsg.join(`\n`),
            });
          }
        }
      }
    });

    theGame.collector.on(`end`, async () => {
      try {
        startMsg.delete();
      } catch (e) {
        logger.warn(e, `Unable to delete Memory message`);
      }

      const a = [];
      for (let x = 0; x < 25; x++) {
        a[x] = theGame.thisRound.includes(x)
          ? gameSettings.goodPath
          : gameSettings.normalPath;
        a[x] = x == theGame.deathSquare ? gameSettings.badPath : a[x];
      }

      const boardMsg = [
        `-# **The board was:**`,
        a.slice(0, 5).join(``),
        a.slice(5, 10).join(``),
        a.slice(10, 15).join(``),
        a.slice(15, 20).join(``),
        a.slice(20).join(``),
      ];

      // If any are eliminated, add that to the result message.
      if (eliminatedThisRound.length > 0) {
        boardMsg.push(
          `-# **The following player${
            eliminatedThisRound.length == 1 ? ` was` : `s were`
          } eliminated:**`,
        );
        const elimLine = [];
        for (const player of eliminatedThisRound) {
          elimLine.push(await displayUser(player));
        }

        theGame.eliminatedPlayers =
          theGame.eliminatedPlayers.concat(eliminatedThisRound);
        boardMsg.push(elimLine.join(`, `));
      }

      const sortable = [];
      for (const player in theGame.playerScores) {
        sortable.push([player, theGame.playerScores[player]]);
      }

      sortable.sort((a, b) => {
        return a[1] - b[1];
      });

      const scoreContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(boardMsg.join(`\n`)),
        );

      await interaction.channel.send({
        components: [scoreContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      const leaderboardMsg = [`-# **Leaderboard:**`];
      const maxPlayers = sortable.length < 20 ? sortable.length : 20;
      for (let i = sortable.length - 1; i >= 0 && i < maxPlayers; i--) {
        if (sortable[i][1] > 0) {
          const eliminated = theGame.eliminatedPlayers.includes(sortable[i][0])
            ? `~~`
            : ``; // Add strikethrough if they're eliminated.
          leaderboardMsg.push(
            `\`${zeroPad(sortable[i][1], 4)}\` ${eliminated}${await displayUser(
              sortable[i][0],
            )}${eliminated}`,
          );
        }
      }

      if (
        playersActive.length > 0 &&
        theGame.currentRound < gameSettings.numberOfRounds &&
        theGame.eliminatedPlayers.length <
          Object.keys(theGame.playerScores).length
      ) {
        const startsIn = new Date();
        startsIn.setSeconds(
          startsIn.getSeconds() + gameSettings.timeBetweenRounds,
        );
        leaderboardMsg.push(`-# New round starts ${time(startsIn, `R`)}`);
        const leaderboardContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(leaderboardMsg.join(`\n`)),
          );
        await interaction.channel.send({
          components: [leaderboardContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        theGame.timeout = setTimeout(() => {
          startGame(interaction);
        }, gameSettings.timeBetweenRounds * 1000);
      } else {
        leaderboardMsg.unshift(`### Game Over`);
        const goContainer = gameOverContainer(
          interaction,
          leaderboardMsg.join(`\n`),
        );

        await interaction.channel.send({
          components: [goContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        endGame(interaction);
      }
    });
  };

  if (!theGame.playerScores) {
    theGame.playerScores = {};
    for (let p = 0; p < theGame.players.length; p++) {
      theGame.playerScores[theGame.players[p]] = 0;
    }
    theGame.playerRound = {}; // Store each player's current round, resets each round.
    theGame.eliminatedPlayers = []; // playerId: round elminated purely for end of round scoring
    theGame.playerMessages = {};
  }

  theGame.currentRound = !theGame.currentRound ? 1 : theGame.currentRound + 1;

  const a = await defineRound();

  const boardMsg = [
    `-# **Round ${theGame.currentRound}**`,
    `This is the board. Memorise the locations of the 🔴 and watch out for the 🚫`,
    a.slice(0, 5).join(``),
    a.slice(5, 10).join(``),
    a.slice(10, 15).join(``),
    a.slice(15, 20).join(``),
    a.slice(20).join(``),
  ];

  const memoryContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.game)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(boardMsg.join(`\n`)),
    );

  const gameMessage = await interaction.channel.send({
    components: [memoryContainer],
    flags: MessageFlags.IsComponentsV2,
  });

  theGame.timeout = setTimeout(() => {
    gameMessage.delete();
    startGuess();
  }, gameSettings.previewTime * 1000);
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`memory`)
    .setDescription(`How good is your memory?`)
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
    ),
  async execute(interaction) {
    sendHostMsg(interaction, startGame, {}, true);
  },
};
