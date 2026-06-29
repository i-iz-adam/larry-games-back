const {
  ActionRowBuilder,
  ModalBuilder,
  TextInputStyle,
  SlashCommandBuilder,
  time,
  PermissionFlagsBits,
  ContainerBuilder,
  MessageFlags,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require(`discord.js`);
const {
  zeroPad,
  sendHostMsg,
  endGame,
  displayUser,
  shuffle,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const logger = require(`inc/logger.js`);

// Process the information from the modal
const setup20Q = async (interaction) => {
  const output = interaction.fields.getTextInputValue(`wordInput`);
  const theWords = output.split(`\n`);
  interaction.commandName = `20q`; // Not sure if this will work?
  interaction.words = theWords;
  interaction.theme = interaction.fields.getTextInputValue(`themeInput`);
  sendHostMsg(interaction, startGame, {
    theme: interaction.theme,
  });
};

const startGame = async (interaction, newRound = true) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  if (!theGame.words) {
    theGame.words = interaction.words;
  }
  if (!theGame.theme) {
    theGame.theme = interaction.theme;
  }
  if (!theGame.playerScores) {
    theGame.playerScores = {};

    for (const player of theGame.players) {
      if (player != interaction.user.id) theGame.playerScores[player] = 0;
    }
  }

  if (theGame.players.includes(interaction.user.id)) {
    // remove the host
    const index = theGame.players.indexOf(interaction.user.id);
    if (index > -1) {
      theGame.players.splice(index, 1);
    }
  }
  if (newRound) {
    theGame.allowGuesses = false;
    theGame.abandon = false; // If 2 rounds without guesses, abandon
    theGame.round = !theGame.round ? 1 : theGame.round + 1;
    // Current word number is round - 1;
    theGame.questions = []; // { question: ..., answer: ...}
    theGame.guesses = [];
    theGame.word = theGame.words[theGame.round - 1];
    theGame.playerStatus = {};
    theGame.roundPlayers = [];
    for (const player of theGame.players) {
      theGame.playerStatus[player] = true;
      theGame.roundPlayers.push(player);
    }

    theGame.roundPlayers = shuffle(theGame.roundPlayers);
    theGame.currentPlayerNum = -1;
  } else {
    theGame.allowGuesses = true;
  }

  if (
    Object.keys(theGame.playerStatus).every(
      (p) => theGame.playerStatus[p] !== true,
    ) ||
    theGame.roundPlayers.length < 1 ||
    theGame.questions.length >= 20
  ) {
    // Everyone is inactive or exceeded 20 q's, end round
    theGame.skipWord = true;
    checkEndRound(interaction);
  } else {
    theGame.currentPlayerNum =
      theGame.currentPlayerNum >= Object.keys(theGame.playerStatus).length
        ? 0
        : theGame.currentPlayerNum + 1;
    theGame.currentPlayer = theGame.roundPlayers[theGame.currentPlayerNum];

    while (theGame.playerStatus[theGame.currentPlayer] != true) {
      theGame.currentPlayerNum =
        theGame.currentPlayerNum >= Object.keys(theGame.playerStatus).length
          ? 0
          : theGame.currentPlayerNum + 1;
      theGame.currentPlayer = theGame.roundPlayers[theGame.currentPlayerNum];
    }

    const cd = new Date();
    cd.setSeconds(cd.getSeconds() + 30);

    const guessesContainer = new ContainerBuilder().setAccentColor(
      LarryColours.game,
    );

    guessesContainer.addTextDisplayComponents({
      content: `## Round ${theGame.round} of ${theGame.words.length}\n### Theme: ${theGame.theme}`,
    });

    if (theGame.questions.length > 0) {
      guessesContainer.addTextDisplayComponents({
        content: `**Previous Questions:**\n>>> - ${theGame.guestions.join(
          `\n- `,
        )}`,
      });
    }
    if (theGame.guesses.length > 0) {
      guessesContainer.addTextDisplayComponents({
        content: `**Previous Guesses:**\n>>> - ${theGame.guesses.join(`\n- `)}`,
      });
    }
    // pick a player
    guessesContainer.addTextDisplayComponents({
      content: `${await displayUser(
        theGame.currentPlayer,
        true,
      )} it is your turn to ask a question.\n-# Write your question in the channel. Be sure to include a **?** at the end and the host will be prompted to answer.\n-# Your time ends ${time(
        cd,
        `R`,
      )}`,
    });

    if (theGame.currentRound > 1) {
      guessesContainer.addTextDisplayComponents({
        content: `**All players** can use this time to guess answers. Simply type \`guess\` followed by your word`,
      });
    }

    let collectorTime = 30000;
    theGame.skipWord = false;
    let response;
    if (theGame.word && theGame.word.replace(/[^a-zA-Z0-9]/g, ``).length < 1) {
      await interaction.channel.send(
        `💀 Cannot identify word. Skipping round.`,
      );
      theGame.skipWord = true;
      collectorTime = 1;
    } else {
      response = await interaction.channel.send({
        components: [guessesContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    }
    const cFilter = (m) => theGame.roundPlayers.includes(m.author.id);

    theGame.collector = await interaction.channel.createMessageCollector({
      cFilter,
      time: collectorTime, // Default time 30 seconds for guess, 30 seconds for host, 30 seconds for host again
    });
    theGame.answered = ``;
    theGame.thisQ = ``;
    theGame.guessedThisPhase = [];

    theGame.collector.on(`collect`, async (message) => {
      try {
        if (!theGame.roundPlayers.includes(message.author.id)) return;
        if (
          message.content.slice(-1) == `?` &&
          message.author.id == theGame.currentPlayer
        ) {
          theGame.thisQ = message.content;
          // send or update the message
        } else if (
          message.content.toLowerCase().split(` `).length > 1 &&
          message.content.toLowerCase().split(` `)[0] == `guess`
        ) {
          // it's a guess, check the word
          if (
            message.content.toLowerCase().replace(`guess `, ``) ==
            theGame.word.toLowerCase()
          ) {
            // it's correct
            await message.react(LarryEmoji.check);
            theGame.answered = message.author.id;
            theGame.playerScores[message.author.id] = !theGame.playerScores[
              message.author.id
            ]
              ? 1
              : theGame.playerScores[message.author.id] + 1;
            theGame.collector.stop();
          } else {
            // it's incorrect, remove the player
            const index = theGame.roundPlayers.indexOf(message.author.id);
            if (index > -1) {
              theGame.roundPlayers.splice(index, 1);
            }
            await message.react(LarryEmoji.cross);
            theGame.guesses.push(message.content);
          }
        }
      } catch (e) {
        logger.error(e);
      }
    });

    theGame.collector.on(`end`, async () => {
      if (!theGame.thisQ || theGame.thisQ == ``) {
        // remove the player from the round
        const index = theGame.roundPlayers.indexOf(theGame.currentPlayer);
        if (index > -1) {
          theGame.roundPlayers.splice(index, 1);
        }
        await interaction.channel.send(
          `${await displayUser(
            theGame.currentPlayer,
          )} did not respond in time. They are out this round.`,
        );
        // ping a new player
        startGame(interaction, false);
      } else {
        // do host action
        const hostContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addTextDisplayComponents({
            content: `${await displayUser(
              interaction.user.id,
              true,
            )}, it is time to choose your response to the question:\n>>> ${theGame.thisQ}`,
          })
          .addActionRowComponents(
            new ActionRowBuilder().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(`response`)
                .setPlaceholder(`Host response`)
                .setOptions(
                  new StringSelectMenuOptionBuilder()
                    .setLabel(`Yes`)
                    .setEmoji(`✅`)
                    .setValue(`yes`),
                  new StringSelectMenuOptionBuilder()
                    .setLabel(`No`)
                    .setEmoji(`❌`)
                    .setValue(`no`),
                  new StringSelectMenuOptionBuilder()
                    .setLabel(`Invalid`)
                    .setEmoji(`⚠`)
                    .setValue(`invalid`),
                ),
            ),
          );

        const reply = await response.reply({
          components: [hostContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        // collector

        theGame.collector = interaction.channel.createMessageComponentCollector(
          {
            time: collectorTime,
          },
        );

        theGame.collector.on(`collect`, async (i) => {
          // do stuff
          if (i.customId == `response` && i.user.id == interaction.user.id) {
            // Host action
            theGame.questions.push([theGame.thisQ, i.values[0]]);
          } else {
            await i.reply({
              content: `You cannot do that.`,
              flags: MessageFlags.Ephemeral,
            });
          }
        });

        theGame.collector.on(`end`, async () => {
          // do other stuff
          await reply.delete();
          checkEndRound(interaction);
        });
      }
    });
  }
};

const checkEndRound = async (interaction) => {
  if (!interaction.client.activeGames.has(interaction.channel.id)) return;

  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  try {
    const outputLine = [];
    const endEmbed = new ContainerBuilder().setAccentColor(LarryColours.game);
    const sortable = [];

    for (const p of Object.keys(theGame.playerScores)) {
      sortable.push([p, theGame.playerScores[p]]);
    }

    sortable.sort((a, b) => {
      return b[1] - a[1];
    });

    if (sortable.length > 0) {
      for (const c of sortable) {
        outputLine.push(`> \`${zeroPad(c[1], 7)}\` ${await displayUser(c[0])}`);
      }
    }

    if (theGame.answered && theGame.answered !== ``) {
      outputLine.unshift(
        `${await displayUser(
          theGame.answered,
          true,
        )} guessed the following word correctly:\n# ${theGame.word}\n`,
      );
    }

    if (
      !theGame.skipWord && // not skipped
      (!theGame.answered || theGame.answered == ``) &&
      theGame.questions.length < 20
    ) {
      startGame(interaction, false); // Start a new phase
    } else if (theGame.round >= theGame.words.length) {
      // Game Over
      outputLine.push(`\nThank you for playing!`);

      const endEmbed = await gameOverContainer(
        interaction,
        outputLine.join(`\n`),
      );

      await interaction.channel.send({
        components: [endEmbed],
        flags: MessageFlags.IsComponentsV2,
      });

      endGame(interaction);
    } else {
      const cd = new Date();
      cd.setSeconds(cd.getSeconds() + 15);
      outputLine.unshift(`-# **Current Scores**`);
      outputLine.push(`-# New round starting ${time(cd, `R`)}`);
      endEmbed.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(outputLine.join(`\n`)),
      );

      await interaction.channel.send({
        components: [endEmbed],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.timeout = setTimeout(() => startGame(interaction, true), 15000);
    }
  } catch (e) {
    logger.error(e);
    interaction.channel.send(
      `${LarryEmoji.skull} There was an error and the game was cancelled.`,
    );
    endGame(interaction);
  }
};

/* Start of command */
module.exports = {
  inTesting: true,
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`20q`)
    .setContexts(0)
    .setDescription(
      `Start a game of 20 questions. You will need to provide theme and words.`,
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`Time until game starts`)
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
    const modal = new ModalBuilder()
      .setCustomId(`20qSetup`)
      .setTitle(`20 Questions Setup`)
      .addLabelComponents((label) =>
        label
          .setLabel(`Theme`)
          .setDescription(`The theme of your game`)
          .setTextInputComponent((textInput) =>
            textInput
              .setCustomId(`themeInput`)
              .setRequired(true)
              .setStyle(TextInputStyle.Short),
          ),
      )
      .addLabelComponents((label) =>
        label
          .setLabel(`Input words`)
          .setDescription(`ONE WORD PER LINE`)
          .setTextInputComponent((textInput) =>
            textInput
              .setCustomId(`wordInput`)
              .setRequired(true)
              .setStyle(TextInputStyle.Paragraph),
          ),
      );

    // Show the modal to the user
    await interaction.showModal(modal);
    const modalFilter = (i) => i.user.id === interaction.user.id;
    interaction
      .awaitModalSubmit({ time: 120000, modalFilter })
      .then((modalInteraction) => {
        modalInteraction.options = interaction.options;

        setup20Q(modalInteraction);
      })
      .catch((err) => {
        logger.error(err, `20Q modal error`);
      });
  },
};
