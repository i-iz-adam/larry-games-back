const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ComponentType,
  ModalBuilder,
  time,
  TextInputStyle,
  userMention,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ContainerBuilder,
} = require(`discord.js`);

const {
  zeroPad,
  sendHostMsg,
  endGame,
  displayUser,
  gameOverEmbed,
  shuffle,
} = require(`inc/commonFunctions.js`);

const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const wordChecker = require(`inc/wordChecker.js`);
const logger = require(`inc/logger.js`);

const processRandomModal = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  if (
    theGame &&
    theGame.allowActions && // actions are allowed
    !theGame.eliminated.includes(interaction.user.id) &&
    theGame.players.includes(interaction.user.id) &&
    // theGame.currentRound == 1 ||
    (theGame.currentRound == 1 ||
      theGame.currentRound % 10 == 0 ||
      theGame.currentAction == `provideWord`)
  ) {
    // We want the word to be added
    const theWord = interaction.fields.getTextInputValue(`providedWord`);

    let wordInvalidReason = ``;
    if (theGame.currentWords[interaction.user.id]) {
      // They have already sent a word
      wordInvalidReason = `You have already provided a word.`;
    } else if (theWord.split(` `).length > 1) {
      wordInvalidReason = `You provided more than one word.`;
    } else if (!theWord.match(/^[a-zA-Z]+$/)) {
      wordInvalidReason = `Your word contains invalid characters.`;
    } else if (theWord.length < 5) {
      wordInvalidReason = `Your word was not at least 5 characters long.`;
    } else if (theWord.length > 10) {
      wordInvalidReason = `Your word was more than 10 characters long.`;
    } else if (
      !theGame.allowBlocked &&
      !(await wordChecker(theWord.toLowerCase()))
    ) {
      wordInvalidReason = `Your word is either forbidden or not in the dictionary .`;
    } else if (
      theGame.allowBlocked &&
      !(await wordChecker(theWord.toLowerCase(), true))
    ) {
      wordInvalidReason = `Your word is not in the dictionary.`;
    }
    if (wordInvalidReason && wordInvalidReason.length > 0) {
      logger.warn(`${wordInvalidReason} (${theWord})`);
      // They did it wrong, they're eliminated
      theGame.eliminated.push(interaction.user.id);
      theGame.newEliminated.push(interaction.user.id);
      interaction.reply({
        content: wordInvalidReason,
        flags: MessageFlags.Ephemeral,
      });
    } else {
      if (
        !Object.keys(theGame.currentWords).find(
          (uId) =>
            theGame.currentWords[uId].toLowerCase() == theWord.toLowerCase(),
        )
      ) {
        theGame.currentWords[interaction.user.id] = theWord;
      } else {
        // Word already exists, accept it, but don't save it.
      }

      theGame.passedPlayers.push(interaction.user.id);
      interaction.reply({
        content: `Word submitted successfully.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    // });
  }
};
const processRandomMessage = async (message, theGame) => {
  // Do stuff

  if (
    theGame.allowActions &&
    message.content.length == theGame.actionValue.toString().length &&
    !theGame.eliminated.includes(message.author.id) &&
    theGame.players.includes(message.author.id) &&
    (theGame.currentAction == `repeatWord` ||
      theGame.currentAction == `mathQuestion` ||
      theGame.currentAction == `pingPlayer`)
  ) {
    if (
      message.content.toLowerCase() ==
      theGame.actionValue.toString().toLowerCase()
    ) {
      theGame.passedPlayers.push(message.author.id);
      message.react(LarryEmoji.check);
    } else {
      // They did it wrong, they're eliminated
      theGame.eliminated.push(message.author.id);
      theGame.newEliminated.push(message.author.id);
    }
  } else {
    // Ignore the message
    return;
  }
};

const availableActions = [
  `pressButton`, // Everything else is random
  `selectOption`,
  `repeatWord`,
  `pingPlayer`,
  `reactEmote`,
  `mathQuestion`,
  // "provideWord",
  // "codebreaker",
];

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  theGame.allowBlocked =
    interaction.channel.nsfw &&
    interaction.options &&
    interaction.options.getBoolean(`allow_blocked_words`)
      ? interaction.options.getBoolean(`allow_blocked_words`)
      : false;
  theGame.currentRound = !theGame.currentRound ? 1 : theGame.currentRound + 1;
  theGame.allowActions = false; // Stop new actions from working
  theGame.actionValue = ``; // If emote, ping, etc. this is what they need to provide
  if (theGame.currentRound == 1) {
    theGame.eliminated = [];
    // let a = Math.floor(Math.random() * startActions.length);
    // theGame.currentAction = startActions[a];
    theGame.currentAction = `provideWord`;
    theGame.currentTime = 20;
  } else {
    theGame.currentTime =
      theGame.currentTime <= 6 ? 6 : theGame.currentTime - 1;
    const a = Math.floor(Math.random() * availableActions.length);
    if (
      (!theGame.currentWords ||
        Object.values(theGame.currentWords).length < 1) &&
      (availableActions[a] == `selectOption` ||
        availableActions[a] == `repeatWord`)
    ) {
      theGame.currentAction = `provideWord`;
    } else {
      theGame.currentAction = availableActions[a];
    }
  }
  const shuffledIcons = shuffle(Object.values(LarryEmoji));

  const selectedIcons = shuffledIcons.slice(0, 5);
  const randomDesc = [`### Round ${theGame.currentRound}`];
  if (theGame.newEliminated && theGame.newEliminated.length > 0) {
    const eList = [];
    for (let e = 0; e < theGame.newEliminated.length; e++) {
      eList.push(await displayUser(theGame.newEliminated[e]));
    }
    randomDesc.push(`-# **Eliminated...**`, `> ` + eList.join(`, `));
  }
  const rList = [];
  if (theGame.players.length > 10) {
    rList.push(`**${theGame.players.length}** players`);
  } else {
    for (let r = 0; r < theGame.players.length; r++) {
      if (!theGame.eliminated.includes(theGame.players[r])) {
        rList.push(await displayUser(theGame.players[r]));
      }
    }
  }
  randomDesc.push(`-# **Remaining...**`, `> ` + rList.join(`, `));
  let taskString = ``;
  theGame.newEliminated = []; // clear recent eliminated
  const randomComponents = []; // Will store any components to add
  theGame.passedPlayers = []; // List players who clicked correctly
  // If round 1 or a multiple of 10, we do words, else its random
  if (
    // theGame.currentRound == 1 ||
    theGame.currentRound % 10 == 0 ||
    theGame.currentAction == `provideWord`
  ) {
    theGame.currentWords = {}; // Will store words players have given, user_id: word
    taskString = `Click the button then provide one (1) ENGLISH word between five (5) and ten (10) letters WITHOUT numbers or other characters in the box provided.`;
    randomComponents.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`provideword`)
          .setStyle(ButtonStyle.Primary)
          .setLabel(`Provide word`),
      ),
    );
  } else if (theGame.currentAction == `pressButton`) {
    randomComponents.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`red`)
          .setStyle(ButtonStyle.Danger)
          .setLabel(`Red`),
        new ButtonBuilder()
          .setCustomId(`blue`)
          .setStyle(ButtonStyle.Primary)
          .setLabel(`Blue`),
        new ButtonBuilder()
          .setCustomId(`green`)
          .setStyle(ButtonStyle.Success)
          .setLabel(`Green`),
        new ButtonBuilder()
          .setCustomId(`black`)
          .setStyle(ButtonStyle.Secondary)
          .setLabel(`Black`),
      ),
    );
    const possibleColours = [`red`, `blue`, `green`, `black`];
    const c = Math.floor(Math.random() * possibleColours.length);
    theGame.actionValue = possibleColours[c];

    taskString = `Press the **${possibleColours[c].toUpperCase()}** button.`;
  } else if (theGame.currentAction == `selectOption`) {
    // Shuffle array
    const shuffled = Object.keys(theGame.currentWords).sort(
      () => 0.5 - Math.random(),
    );

    // Get sub-array of first n elements after shuffled
    const selected = shuffled.slice(0, 5);
    const v = Math.floor(Math.random() * selected.length);
    theGame.actionValue = selected[v];
    taskString = `Select **${
      theGame.currentWords[selected[v]]
    }** from the menu below.`;
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId(`selectOption`)
      .setPlaceholder(`Make a selection!`);

    for (let c = 0; c < selected.length; c++) {
      selectMenu.addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel(theGame.currentWords[selected[c]])
          // .setDescription(selected[c])
          .setValue(selected[c]), // Value is the user ID of the person who said the word
      );
    }
    randomComponents.push(new ActionRowBuilder().addComponents(selectMenu));
  } else if (theGame.currentAction == `repeatWord`) {
    const v = Math.floor(
      Math.random() * Object.keys(theGame.currentWords).length,
    );
    const id = Object.keys(theGame.currentWords)[v];
    theGame.actionValue = theGame.currentWords[id];
    taskString = `Write **${theGame.actionValue}** here.`;
  } else if (theGame.currentAction == `pingPlayer`) {
    const v = Math.floor(Math.random() * theGame.players.length);
    theGame.actionValue = userMention(theGame.players[v]);
    const pp = await interaction.client.users.cache.get(theGame.players[v]);
    taskString = `Ping __${pp.username}__ here.`;
  } else if (theGame.currentAction == `reactEmote`) {
    const v = Math.floor(Math.random() * selectedIcons.length);

    theGame.actionValue = selectedIcons[v];
    taskString = `React to this with ${theGame.actionValue}`;
  } else if (theGame.currentAction == `mathQuestion`) {
    // do stuff
    const mathIcons = {
      "+": `+`,
      "-": `-`, // LarryEmoji.minus,
      "=": `=`, // LarryEmoji.equals,
    };

    const type =
      Object.keys(mathIcons)[
        Math.floor(Math.random() * (Object.keys(mathIcons).length - 1)) // minus 1 cause of equals
      ];
    let theAnswer = 0;
    let firstNumber = 0;
    let secondNumber = 0;

    while (
      !Number.isInteger(theAnswer) ||
      theAnswer % 1 != 0 ||
      theAnswer == 0 ||
      theAnswer > 150 ||
      theAnswer < -100
    ) {
      firstNumber = Math.floor(Math.random() * 100);
      secondNumber = Math.floor(Math.random() * 100);
      if (type == `+`) {
        theAnswer = firstNumber + secondNumber;
      } else {
        theAnswer = firstNumber - secondNumber;
      }
    }
    theGame.actionValue = theAnswer.toString();
    const theQuestion = `${zeroPad(firstNumber, 2, ` `)} ${mathIcons[type]} ${zeroPad(
      secondNumber,
      2,
      ` `,
    )} ${mathIcons[`=`]} ??`;
    taskString = `Quick Math! **${theQuestion}**`;
  } else if (theGame.currentAction == `codebreaker`) {
    // do stuff

    taskString = `Codebreaker round!`;
  } else {
    logger.warn(`An unknown action...`);
  }
  randomDesc.push(`-# **Larry Says...**`, `> ## ${taskString}`);
  const cd = new Date();
  if (theGame.currentAction != `provideWord`) {
    cd.setSeconds(cd.getSeconds() + theGame.currentTime);
  } else {
    cd.setSeconds(cd.getSeconds() + 15);
  }

  randomDesc.push(`-# **Time ends**`, `> ${time(cd, `R`)}`);
  const randomContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(randomDesc.join(`\n`)),
    )
    .addActionRowComponents(randomComponents);
  const randomMsg = await interaction.channel.send({
    components: [randomContainer],
    flags: MessageFlags.IsComponentsV2,
  });

  theGame.allowActions = true;

  if (
    theGame.currentRound == 1 ||
    theGame.currentRound % 10 == 0 ||
    theGame.currentAction == `provideWord`
  ) {
    theGame.collector = randomMsg.createMessageComponentCollector({
      time: 15000,
    });

    theGame.collector.on(`collect`, async (i) => {
      if (
        theGame.players.includes(i.user.id) &&
        !theGame.eliminated.includes(i.user.id)
      ) {
        // Open a modal
        if (i.customId == `provideword`) {
          const modal = new ModalBuilder()
            .setCustomId(`providewordmodal`)
            .setTitle(`Provide a Word`)
            .addLabelComponents((label) =>
              label
                .setLabel(`Your word`)
                .setDescription(
                  `Must be an ENGLISH word, between 5 and 10 letters. No other numbers, characters or spaces.`,
                )

                .setTextInputComponent((textInput) =>
                  textInput
                    .setCustomId(`providedWord`)
                    .setStyle(TextInputStyle.Short)
                    .setPlaceholder(`Larry`)
                    .setMinLength(5)
                    .setMaxLength(10)
                    .setRequired(true),
                ),
            );

          // Show the modal to the user
          await i.showModal(modal);
        }
      }
    });
    theGame.collector.on(`end`, async () => {
      randomContainer.components.pop();
      await randomMsg.edit({ components: [randomContainer] });
      checkResults(interaction);
    });
  } else if (theGame.currentAction == `pressButton`) {
    // Use collector

    theGame.collector = randomMsg.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: theGame.currentTime * 1000,
    });

    theGame.collector.on(`collect`, async (i) => {
      await i.deferUpdate();
      if (
        theGame.players.includes(i.user.id) &&
        !theGame.eliminated.includes(i.user.id)
      ) {
        if (i.customId !== theGame.actionValue) {
          theGame.eliminated.push(i.user.id);
          theGame.newEliminated.push(i.user.id);
        } else {
          theGame.passedPlayers.push(i.user.id);
        }
      }
    });
    theGame.collector.on(`end`, async () => {
      randomContainer.components.pop();
      await randomMsg.edit({ components: [randomContainer] });
      checkResults(interaction);
    });
  } else if (theGame.currentAction == `selectOption`) {
    theGame.collector = randomMsg.createMessageComponentCollector({
      componentType: ComponentType.StringSelect,
      time: theGame.currentTime * 1000,
    });
    theGame.collector.on(`collect`, async (i) => {
      await i.deferUpdate();
      if (
        theGame.players.includes(i.user.id) &&
        !theGame.eliminated.includes(i.user.id)
      ) {
        if (i.values[0] !== theGame.actionValue) {
          theGame.eliminated.push(i.user.id);
          theGame.newEliminated.push(i.user.id);
        } else {
          theGame.passedPlayers.push(i.user.id);
        }
      }
    });
    theGame.collector.on(`end`, async () => {
      randomContainer.components.pop();
      await randomMsg.edit({ components: [randomContainer] });
      checkResults(interaction);
    });
  } else if (
    theGame.currentAction == `repeatWord` ||
    theGame.currentAction == `pingPlayer` ||
    theGame.currentAction == `mathQuestion`
  ) {
    const collectorFilter = (m) => theGame.players.includes(m.author.id);
    theGame.collector = interaction.channel.createMessageCollector({
      filter: collectorFilter,
      time: theGame.currentTime * 1000,
    });

    theGame.collector.on(`collect`, (m) => {
      processRandomMessage(m, theGame);
    });
    theGame.collector.on(`end`, () => {
      checkResults(interaction);
    });

    // setTimeout(checkResults, theGame.currentTime * 1000, interaction);
  } else if (theGame.currentAction == `reactEmote`) {
    theGame.collector = randomMsg.createReactionCollector({
      time: (theGame.currentTime + 5) * 1000,
    });
    for (let r = 0; r < shuffledIcons.length && r < 6; r++) {
      randomMsg.react(shuffledIcons[r]);
    }

    theGame.collector.on(`collect`, (reaction, user) => {
      if (
        theGame.players.includes(user.id) &&
        !theGame.eliminated.includes(user.id)
      ) {
        if (reaction.emoji.toString() !== theGame.actionValue) {
          theGame.eliminated.push(user.id);
          theGame.newEliminated.push(user.id);
        } else {
          theGame.passedPlayers.push(user.id);
        }
      }
    });

    theGame.collector.on(`end`, () => {
      checkResults(interaction);
    });
  }
};

const checkResults = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  // Loop through each player. If they didn't provide, eliminate them.
  for (const p of theGame.players) {
    if (!theGame.passedPlayers.includes(p) && !theGame.eliminated.includes(p)) {
      theGame.eliminated.push(p);
      theGame.newEliminated.push(p);
    }
  }

  // Check if only 1 player left...
  const goEmbed = await gameOverEmbed(interaction);

  if (theGame.players.every((p) => theGame.eliminated.includes(p))) {
    // Everyone was out
    goEmbed.setDescription(`Everyone was eliminated. There were no winners!`);
    await interaction.channel.send({ embeds: [goEmbed] });
    theGame.winners = [];
    theGame.game_data = [];
    // Don't need to update ELO
    endGame(interaction);
  } else if (theGame.passedPlayers.length == 1) {
    // Only 1 player left
    goEmbed.setDescription(
      `The winner is ${await displayUser(theGame.passedPlayers[0], true)}`,
    );
    await interaction.channel.send({ embeds: [goEmbed] });
    theGame.winners = theGame.passedPlayers;
    theGame.game_data = [];
    // Winner gets 1 point, everyone else 0
    const scores = [];
    for (let p = 0; p < theGame.players.length; p++) {
      if (p == theGame.passedPlayers[0]) {
        scores.push([p, 1]);
      } else {
        scores.push([p, 0]);
      }
    }
    scores.sort((a, b) => {
      return a[1] - b[1];
    });
    endGame(interaction);
  } else {
    startGame(interaction);
  }
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`says`)
    .setDescription(`Start a game of Larry Says`)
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
        .setName(`allow_blocked_words`)
        .setDescription(`For an 18+ version. Channel must be flagged NSFW`)
        .setRequired(false),
    ),
  async execute(interaction) {
    sendHostMsg(interaction, startGame, {}, true);
  },
  processRandomModal: processRandomModal,
  processRandomMessage: processRandomMessage,
};
