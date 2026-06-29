/*
 * /hangman
 * Show modal, enter words
 * On submit, show host message
 * Start like normal
 */

const {
  ModalBuilder,
  TextInputStyle,
  SlashCommandBuilder,

  ContainerBuilder,
  MessageFlags,
  ButtonStyle,
  ComponentType,
} = require(`discord.js`);

const {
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
const { ButtonBuilder } = require("discord.js");
const { channels } = require("data/config");

const setupTrivia = async (interaction) => {
  const saveTheme = async (theme, words, user_id) => {
    const newTheme = await HangmanThemes.create({
      name: theme,
      type: `trivia`,
      words: words,
      uses: 1,
      enabled: false,
      submitted_by_user_id: user_id,
    });
    logger.info(`Trivia theme "${theme.toUpperCase()}" saved.`);
    const themeMsgContent = [
      `### New Trivia Theme created`,
      `-# Use the \`/customiser\` command to approve or merge.`,
      `\`ID:          \` ${newTheme.id}`,
      `\`Theme:       \` ${newTheme.name}`,
      `\`Submitted by:\` ${await displayUser(user_id, true)}`,
      `\`Questions:      :\``,
      `> ${newTheme.words.join(`\n`)}`,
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
  const theWords = output.split(`\n`);
  if (theWords.length < 1) {
    await interaction.channel.send({
      content: `Cannot start Trivia without any questions. Use **/trivia** again, but provide words or phrases separated by ,`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  } else {
    interaction.commandName = `trivia`; // Not sure if this will work?

    interaction.words = !randomise
      ? theWords.map((s) => s.trim())
      : shuffle(theWords.map((s) => s.trim()));

    interaction.theme = interaction.fields.getTextInputValue(`themeInput`);
    if (!sharing) {
      saveTheme(interaction.theme, interaction.words, interaction.user.id);
    } else {
      logger.info(`Trivia theme not shared.`);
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

const startGame = async (interaction) => {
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
  let currentRound = -1;
  const timeToAnswer = 30000; // 30s to answer
  // time to answer - answered time / 1000 = points
  // ( so max 300 points per answer)
  // (incorrect answer = -100 points)

  const startRound = async () => {
    const roundAnswers = {};
    currentRound++;
    const question = theGame.words[currentRound].split(`|`)[0];
    let answers = theGame.words[currentRound].split(`|`).slice(1);
    // answers.shift(); // first is the question;
    const actualAnswerText = answers[0];
    answers = shuffle(answers);

    const actualAnswerNumber = Object.keys(answers).find(
      (key) => answers[key] === actualAnswerText,
    );

    const roundText = [
      `-# **Round ${currentRound + 1} - ${theGame.theme}**`,
      `> ### ${question}`,
    ];

    const answerButtons = [];
    for (let b = 0; b < 4 && b < answers.length; b++) {
      roundText.push(`> \`${b + 1}\` ${answers[b]}`);
      answerButtons.push(
        new ButtonBuilder()
          .setCustomId(`${b}`)
          .setLabel(`${b + 1}`)
          .setStyle(ButtonStyle.Primary),
      );
    }

    const triviaContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(roundText.join(`\n`)),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(answerButtons),
      );

    const qStartTime = new Date().getTime();

    const response = await interaction.channel.send({
      components: [triviaContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    theGame.collector = response.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: timeToAnswer,
    });

    theGame.collector.on(`collect`, async (i) => {
      await i.deferUpdate();
      try {
        roundAnswers[i.user.id] = [i.customId, new Date().getTime()];
        if (!theGame.players.includes(i.user.id)) {
          theGame.players.push(i.user.id);
        }
      } catch (e) {
        logger.error(e, `Trivia answer error`);
      }
    });

    theGame.collector.on(`end`, async () => {
      triviaContainer.components.pop();
      const roundText = [
        `-# **Round ${currentRound + 1} - ${theGame.theme}**`,
        `> ### ${question}`,
        `> \`${parseInt(actualAnswerNumber) + 1}\` ${actualAnswerText}`,
      ];
      triviaContainer.components[0].setContent(roundText.join(`\n`));
      await response.edit({ components: [triviaContainer] });

      for (const player of Object.keys(roundAnswers)) {
        // stuff
        if (
          parseInt(roundAnswers[player][0]) === parseInt(actualAnswerNumber)
        ) {
          const pointsWon = Math.round(
            (roundAnswers[player][1] - qStartTime) / 100,
          );
          theGame.playerScores[player] = !theGame.playerScores[player]
            ? pointsWon
            : theGame.playerScores[player] + pointsWon;
        } else {
          theGame.playerScores[player] =
            !theGame.playerScores[player] || theGame.playerScores[player] < 100
              ? 0
              : theGame.playerScores[player] - 100;
        }
      }

      const sortableScores = Object.keys(theGame.playerScores).map((userId) => [
        userId,
        theGame.playerScores[userId],
      ]);

      sortableScores.sort((a, b) => a[1] - b[1]);

      const scoresOutput = [`-# **Current Scores**`];
      for (const k of Object.keys(sortableScores)) {
        const p = sortableScores[k];
        scoresOutput.push(
          `> \`${parseInt(k) + 1}\` \`${p[1]}\` ${await displayUser(p[0], false)}`,
        );
      }

      triviaContainer.components[0].setContent(scoresOutput.join(`\n`));
      await interaction.channel.send({
        components: [triviaContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      if (currentRound >= theGame.words.length - 1) {
        // game over

        theGame.winner = sortableScores[0][0];

        const gameOverText = [
          `### Game Over`,
          `The winner is ${await displayUser(theGame.winner, true)}!`,
        ];
        const goContainer = gameOverContainer(
          interaction,
          gameOverText.join(`\n`),
        );

        await interaction.channel.send({
          components: [goContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        endGame(interaction);
      } else {
        startRound();
      }
    });
  };

  startRound();
};

/* Start of command */
module.exports = {
  isGame: true,
  inTesting: true,
  data: new SlashCommandBuilder()
    .setName(`trivia`)
    .setContexts(0)
    .setDescription(
      `Play a game of Trivia. You will need to provide theme and questions.`,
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
      where: { type: `trivia`, enabled: true },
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
      where: { enabled: true, type: `trivia` },
    });

    if (!interaction.options.getString(`premade_theme`) || themeCount < 1) {
      const extendedHelp = [
        `**Questions & Answers Guide**`,
        `> - One question with answers per line.`,
        `> - Write the question first, then correct answer, then between 1 and 3 incorrect answers`,
        `> - Separate the question and each answer with |`,
        `${LarryEmoji.correct} Correct:`,
        `> - Is this how you write a question?|yes|no|only on Wednesdays|What's a question`,
        `> - Is Larry a bully?|Yes|No`,
        `${LarryEmoji.cross} Incorrect:`,
        `> - Is this how you write a question?yesno`,
        `> -# (Separate with |)`,
        `> - Is this how you write a question?|no|yes`,
        `> -# (correct answer first)`,
        `> - Is this how you write a question?|no|yes|maybe|today|tomorrow|never`,
        `> -# (a maximum of 4 answers)`,
      ];

      const modal = new ModalBuilder()
        .setCustomId(`hmSetup`)
        .setTitle(`Trivia Setup`)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(extendedHelp.join(`\n`)),
        )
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
            .setLabel(`Questions & Answers`)
            .setDescription(
              `List your round answers. Remember, separate each answer with a new line`,
            )

            .setTextInputComponent((textInput) =>
              textInput
                .setCustomId(`wordInput`)
                .setRequired(true)
                .setStyle(TextInputStyle.Paragraph)
                .setPlaceholder(
                  `Is this how you write a question?|yes|no|only on Mondays|What's a question\nIs Larry a bully?|Yes|No`,
                ),
            ),
        )
        .addLabelComponents((label) =>
          label
            .setLabel(`Randomise`)
            .setDescription(
              `Randomise question order? (Answers are always randomised)`,
            )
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

          setupTrivia(modalInteraction);
        })
        .catch((err) => {
          logger.error(err, `Trivia modal error`);
        });
    } else {
      const theme = interaction.options.getString(`premade_theme`);
      if (theme === `random`) {
        const allThemes = await HangmanThemes.findAll({
          where: { enabled: true, type: `trivia` },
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
          where: { enabled: true, type: `trivia` },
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
          where: { name: theme, type: `trivia` },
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
