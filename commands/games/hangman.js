const {
  ModalBuilder,
  TextInputStyle,
  SlashCommandBuilder,
  time,
  ContainerBuilder,
  MessageFlags,
} = require(`discord.js`);

const {
  zeroPad,
  sendHostMsg,
  endGame,
  displayUser,
  gameOverContainer,
  shuffle,
} = require(`inc/commonFunctions.js`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const logger = require(`inc/logger.js`);
const { HangmanThemes } = require("inc/database");
const { Sequelize } = require("sequelize");
const { channels } = require("data/config");

const setupHangman = async (interaction) => {
  const saveTheme = async (theme, words, user_id) => {
    const newTheme = await HangmanThemes.create({
      name: theme,
      words: words.map((w) => w.toLowerCase()),
      uses: 1,
      type: `hangman`,
      enabled: false,
      submitted_by_user_id: user_id,
    });
    logger.info(`Hangman theme "${theme.toUpperCase()}" saved.`);
    const themeMsgContent = [
      `### New Hangman Theme created`,
      `-# Use the \`/customiser\` command to approve or merge.`,
      `\`ID:          \` ${newTheme.id}`,
      `\`Theme:       \` ${newTheme.name}`,
      `\`Submitted by:\` ${await displayUser(user_id, true)}`,
      `\`Words:      :\``,
      `> ${newTheme.words.join(`,`)}`,
    ];

    const msgChannel = interaction.client.channels.cache.get(channels.todo);

    const themeContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.admin)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(themeMsgContent.join(`\n`)),
      );
    msgChannel.send({
      components: [themeContainer],
      flags: MessageFlags.IsComponentsV2,
    });
    // Send message stating theme created with ID, Theme, words
    // Use command to approve, delete or merge
  };

  const output = interaction.fields.getTextInputValue(`wordInput`);
  const randomise = interaction.fields.getField(`randomise`).value;
  const sharing = interaction.fields.getField(`sharing`).value;
  // Each line should be separated by a line break?
  const theWords = output.includes(`\n`)
    ? output.split(`\n`)
    : output.split(`,`);

  if (theWords.length < 1) {
    await interaction.channel.send({
      content: `Cannot start Hangman without any words. Use **/hangman** again, but provide words or phrases separated by ,`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  } else {
    interaction.commandName = `hangman`; // Not sure if this will work?

    interaction.words = !randomise
      ? theWords.map((s) => s.trim())
      : shuffle(theWords.map((s) => s.trim()));

    interaction.theme = interaction.fields.getTextInputValue(`themeInput`);
    if (!sharing && interaction.words.length > 1) {
      saveTheme(interaction.theme, interaction.words, interaction.user.id);
    } else {
      logger.info(`Hangman theme not shared.`);
    }
    sendHostMsg(
      interaction,
      startGame,
      {
        theme: interaction.theme,
      },
      false,
    );
  }
};
const stages = [`😃`, `😅`, `😐`, `😕`, `😧`, `😰`, `😵`, `💀`, `👻`];
const hangmanFace = (stage = 0) => {
  return stage >= stages.length ? stages[stages.length - 1] : stages[stage];
};

const hangmanTemplate = [
  `——————`,
  `|/   |`,
  `|   \\⬜/`,
  `|    |`,
  `|    |`,
  `|   /\\`,
  `________`,
];

const startGame = async (interaction, newRound = true) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  if (!theGame) return;

  if (!theGame.words) {
    theGame.words = interaction.words;
  }
  if (!theGame.theme) {
    theGame.theme = interaction.theme;
  }
  if (!theGame.playerScores) {
    theGame.playerScores = {};
  }
  if (newRound) {
    theGame.allowGuesses = false;
    theGame.showLetters = [];
    theGame.face = 0;
    theGame.abandon = false; // If 2 rounds without guesses, abandon

    theGame.round = !theGame.round ? 1 : theGame.round + 1;
    // Current word number is round - 1;
    theGame.word = theGame.words[theGame.round - 1];
  } else {
    theGame.allowGuesses = true;
  }

  // The hint will be the word, replacing any unguessed letters with _
  const theHint = [];
  for (const letter of theGame.word.split(``)) {
    if (!theGame.showLetters.includes(letter.toLowerCase())) {
      // theHint.push(letter.replace(/[a-zA-Z0-9]+/g, "+"));
      theHint.push(letter.replace(/[a-zA-Z0-9]+/gi, `❓`));
    } else {
      theHint.push(letter);
    }
  }

  const cd = new Date();
  cd.setSeconds(cd.getSeconds() + 30);

  const hangmanContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.game)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `Round **${theGame.round}** of **${theGame.words.length}**\n-# **Theme:** ${theGame.theme}`,
      ),
    )

    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `\`\`\`${hangmanTemplate
          .join(`\n`)
          .replace(`⬜`, hangmanFace(theGame.face))}\`\`\``,
      ),
    )

    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `### ${theHint.join(``).toUpperCase().replace(` `, LarryEmoji.space)}`,
      ),
    );

  theGame.face = theGame.face + 1;

  // if (theGuesses.length > 0) {
  if (theGame.face > 0) {
    hangmanContainer.addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `-# **Guesses:**\n${theGame.showLetters.sort().join(` `).toUpperCase()}`,
      ),
    );
  } else {
    hangmanContainer.addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `-# **First phase:**\nNo word guessing (just letters or numbers). One try per player.`,
      ),
    );
  }
  hangmanContainer.addTextDisplayComponents((textDisplay) =>
    textDisplay.setContent(`-# **Ends:**\n${time(cd, `R`)}`),
  );

  const playerGuesses = {};
  let collectorTime = 30000;
  let skipWord = false;

  if (theGame.word && theGame.word.replace(/[^a-zA-Z0-9]/g, ``).length < 1) {
    await interaction.channel.send(`💀 Cannot identify word. Skipping round.`);
    skipWord = true;
    collectorTime = 1;
  } else {
    await interaction.channel.send({
      components: [hangmanContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  }
  const cFilter = (m) => !playerGuesses[m.author.id] && !m.author.bot;

  theGame.collector = await interaction.channel.createMessageCollector({
    cFilter,
    time: collectorTime, // Default time 30 seconds?
  });
  let answered = ``;

  theGame.guessedThisPhase = [];

  theGame.collector.on(`collect`, async (message) => {
    try {
      if (
        message.content.length == 1 &&
        !playerGuesses[message.author.id] &&
        !theGame.guessedThisPhase.includes(message.content.toLowerCase())
      ) {
        playerGuesses[message.author.id] = true;

        if (theGame.showLetters.includes(message.content.toLowerCase())) {
          message.react(LarryEmoji.warn);
        } else if (
          theGame.word.toLowerCase().includes(message.content.toLowerCase()) &&
          !theGame.showLetters.includes(message.content.toLowerCase())
        ) {
          theGame.showLetters.push(message.content.toLowerCase());
          theGame.guessedThisPhase.push(message.content.toLowerCase());

          message.react(LarryEmoji.check);
        } else {
          theGame.showLetters.push(message.content.toLowerCase());

          theGame.guessedThisPhase.push(message.content.toLowerCase());
          message.react(LarryEmoji.cross);
        }
      } else if (
        theGame.face > 0 &&
        message.content.toLowerCase().replace(/\W+/g, ``) ==
          theGame.word.toLowerCase().replace(/\W+/g, ``) &&
        theGame.allowGuesses &&
        theGame.allowGuesses == true
      ) {
        // It matches
        message.react(LarryEmoji.check);
        answered = message.author.id;
        theGame.playerScores[message.author.id] = !theGame.playerScores[
          message.author.id
        ]
          ? 1
          : theGame.playerScores[message.author.id] + 1;
        // clearTimeout(theGame.timeout)
        theGame.collector.stop(); // Stop the collector
      } else {
        // ignore the message
      }
    } catch (e) {
      logger.error(e, `hangman collect error`);
    }
  });

  theGame.collector.on(`end`, async (c) => {
    if (!c || !c.size || c.size < 1) {
      if (!theGame.abandon) {
        theGame.abandon = true;
      } else {
        await interaction.channel.send(
          `> ### Ending game as 2 rounds in a row with no responses.`,
        );
        endGame(interaction);
        return;
      }
    }
    const outputLine = [];
    const sortable = [];

    for (const p of Object.keys(theGame.playerScores)) {
      sortable.push([p, theGame.playerScores[p]]);
      if (!theGame.players.includes(p)) {
        theGame.players.push(p);
      }
    }

    sortable.sort((a, b) => {
      return b[1] - a[1];
    });

    if (sortable.length > 0) {
      for (const c of sortable) {
        outputLine.push(
          `${zeroPad(c[1], 7)}${LarryEmoji.line_down}${await displayUser(c[0])}`,
        );
      }
    }

    if (answered && answered !== ``) {
      outputLine.unshift(
        `${await displayUser(
          answered,
          true,
        )} guessed the following word correctly:\n# ${theGame.word}\n`,
      );
    }
    // We have a winner
    // Advise the winner and their word
    // Show leaderboard
    // If more words, then start new round
    // Else game over

    if (
      !skipWord && // not skipped
      (!answered || answered == ``) && // not answered
      theGame.face < stages.length // still has stages
    ) {
      startGame(interaction, false); // Start a new phase
    } else if (theGame.round >= theGame.words.length) {
      // Game Over
      outputLine.push(`\nThank you for playing!`);
      outputLine.unshift(`### Game Over!`);
      const endEmbed = gameOverContainer(interaction, outputLine.join(`\n`));

      await interaction.channel.send({
        components: [endEmbed],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.winners = !sortable || !sortable[0] ? [] : [sortable[0][0]];
      endGame(interaction);
    } else {
      const cd = new Date();
      cd.setSeconds(cd.getSeconds() + 15);

      outputLine.push(`\nNew round starting ${time(cd, `R`)}`);
      const endEmbed = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `### Current Scores\n${outputLine.join(`\n`)}`,
          ),
        );

      await interaction.channel.send({
        components: [endEmbed],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.timeout = setTimeout(() => startGame(interaction, true), 15000);
    }
  });
};

/* Start of command */
module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`hangman`)
    .setContexts(0)
    .setDescription(
      `Play a game of Hangman. You will need to provide theme and words.`,
    )
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`Time until game starts`)
        .setRequired(false),
    )
    .addStringOption((option) =>
      option
        .setName(`premade_theme`)
        .setDescription(`Select a premade theme (optional)`)
        .setRequired(false)
        .setAutocomplete(true),
    ),
  async autocomplete(interaction) {
    const focusedValue = interaction.options.getFocused();
    const allThemes = await HangmanThemes.findAll({
      where: { enabled: true, type: `hangman` },
    });

    const filtered = allThemes.filter(
      (t) =>
        t.name.toLowerCase().includes(focusedValue.toLowerCase()) ||
        t.id.toString().includes(focusedValue),
    );
    const options = filtered.length > 20 ? filtered.slice(0, 20) : filtered;

    options.unshift(
      { name: `Random Theme`, id: `random` },
      { name: `Pot Luck (random words from any theme)`, id: `potluck` },
    );

    await interaction.respond(
      options.map((choice) => ({
        name: choice.name, // Only return first 20 characters
        value: choice.id.toString(), // Value will always be a number so should be small enough
      })),
    );
  },
  async execute(interaction) {
    const themeCount = await HangmanThemes.count({
      where: { type: `hangman`, enabled: true },
    });

    if (!interaction.options.getString(`premade_theme`) || themeCount < 1) {
      const modal = new ModalBuilder()
        .setCustomId(`hmSetup`)
        .setTitle(`Hangman Setup`)
        .addLabelComponents((label) =>
          label
            .setLabel(`Theme`)
            .setDescription(`The theme of your game`)
            .setTextInputComponent((textInput) =>
              textInput
                .setCustomId(`themeInput`)
                .setRequired(true)
                .setStyle(TextInputStyle.Short)
                .setPlaceholder(`eg. Larry Games`),
            ),
        )
        .addLabelComponents((label) =>
          label
            .setLabel(`Answers`)
            .setDescription(
              `List your round answers. Separate each answer with ,`,
            )

            .setTextInputComponent((textInput) =>
              textInput
                .setCustomId(`wordInput`)
                .setRequired(true)
                .setStyle(TextInputStyle.Paragraph)
                .setPlaceholder(`eg...\nDice Dare,Dice Attack,Codebreaker`),
            ),
        )
        .addLabelComponents((label) =>
          label
            .setLabel(`Randomise`)
            .setDescription(`Randomise answer order?`)
            .setCheckboxComponent((checkbox) =>
              checkbox.setCustomId(`randomise`),
            ),
        )
        .addLabelComponents((label) =>
          label
            .setLabel(`Disable Theme Sharing`)
            .setDescription(`I do not want to share this theme.`)
            .setCheckboxComponent((checkbox) =>
              checkbox.setCustomId(`sharing`),
            ),
        );

      // Show the modal to the user
      await interaction.showModal(modal);
      const modalFilter = (i) => i.user.id === interaction.user.id;
      interaction
        .awaitModalSubmit({ time: 120000, modalFilter })
        .then((modalInteraction) => {
          modalInteraction.options = interaction.options;

          setupHangman(modalInteraction);
        })
        .catch((err) => {
          logger.error(err, `Hangman modal error`);
        });
    } else {
      const theme = interaction.options.getString(`premade_theme`);
      if (theme === `random`) {
        const allThemes = await HangmanThemes.findAll({
          where: { enabled: true, type: `hangman` },
        });

        const themeNum = Math.floor(Math.random() * allThemes.length);

        const useTheme = allThemes[themeNum];
        interaction.words = shuffle(JSON.parse(useTheme.words));
        interaction.words = interaction.words.slice(0, 10);
        interaction.theme = await displayUser(useTheme.user_id, false);
        interaction.submitted = `Pot Luck`;
        sendHostMsg(
          interaction,
          startGame,
          {
            theme: interaction.theme,
            submitted_by: interaction.submitted,
          },
          false,
        );
      } else if (theme === `potlock`) {
        const allThemes = await HangmanThemes.findAll({
          where: { enabled: true, type: `hangman` },
          order: Sequelize.random(),
          limit: 10,
        });

        let allWords = [];
        for (const theme of allThemes) {
          allWords = allWords.concat(JSON.parse(theme.words));
        }
        allWords = shuffle(allWords);
        interaction.words = allWords.slice(0, 10);
        interaction.theme = `Pot Luck`;
        interaction.submitted = `Pot Luck`;
        sendHostMsg(
          interaction,
          startGame,
          {
            theme: `Pot Luck`,
            submitted_by: interaction.submitted,
          },
          false,
        );
      } else {
        const useTheme = await HangmanThemes.findOne({
          where: { name: theme, type: `hangman` },
        });
        interaction.words = shuffle(JSON.parse(useTheme.words));
        interaction.words = interaction.words.slice(0, 10);
        interaction.theme = useTheme.name;
        interaction.submitted = await displayUser(useTheme.user_id, false);
        sendHostMsg(
          interaction,
          startGame,
          {
            theme: interaction.theme,
            submitted_by: interaction.submitted,
          },
          false,
        );
      }
    }
  },
};
