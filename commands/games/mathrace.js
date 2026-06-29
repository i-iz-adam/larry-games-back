const {
  SlashCommandBuilder,
  time,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
  SeparatorBuilder,
} = require(`discord.js`);
const {
  zeroPad,
  sendHostMsg,
  endGame,
  displayUser,
  calcTime,
  dSort,
  romanise,
} = require(`inc/commonFunctions.js`);
const { LarryPlayerStat } = require(`inc/database`);

const logger = require(`inc/logger.js`);
const { LarryMessages, LarryEmoji, LarryColours } = require(
  `data/LarryImports`,
);

const settings = {
  rounds: 20,
  timeBetweenRounds: 10,
  timeToAnswer: 10,
};

/*
MATH RACE does not use join
*/

const startRound = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  if (!theGame || (theGame.missedRounds && theGame.missedRounds >= 3)) {
    await interaction.channel.send(
      `> ### Ending game as 3 rounds in a row with no answers.`,
    );
    endGame(interaction);
    return;
  }

  try {
    const equations =
      theGame.mode && theGame.mode != `time`
        ? [`+`, `-`, `÷`, `x`]
        : [`+`, `-`]; // These are what it uses

    const type = equations[Math.floor(Math.random() * equations.length)];
    let theAnswer = 0;
    let firstNumber = 0;
    let secondNumber = 0;
    let theQuestion;
    if (interaction.channel.mode !== `time`) {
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
        } else if (type == `-`) {
          theAnswer = firstNumber - secondNumber;
        } else if (type == `÷`) {
          theAnswer = firstNumber / secondNumber;
        } else {
          theAnswer = firstNumber * secondNumber;
        }
      }
      theGame.currentAnswer =
        theGame.mode == `roman` ? romanise(theAnswer) : theAnswer;

      if (theGame.mode !== `roman`) {
        theQuestion = `# **${zeroPad(
          firstNumber,
          2,
          ` `,
        )}** [${type}](<https://google.com/s=${type}>) **${zeroPad(
          secondNumber,
          2,
          ` `,
        )}** [=](<https://google.com/s=equals>) **??**`;
      } else {
        theQuestion = `# **${romanise(
          firstNumber,
        )}** [${type}](<https://google.com/s=${type}>) **${romanise(
          secondNumber,
        )}** [=](<https://google.com/s=equals>) **??**`;
      }
    } else {
      const firstNumber = []; // hours,minutes
      const secondNumber = []; // hours,minutes
      firstNumber.push(Math.floor(Math.random() * 23)); // Add hour
      firstNumber.push(Math.floor(Math.random() * 59)); // add minutes
      secondNumber.push(Math.floor(Math.random() * 3)); // Add up to 3 hours
      secondNumber.push(Math.floor(Math.random() * 59)); // Add up to 59 mins
      theGame.currentAnswer = calcTime(
        firstNumber[0],
        firstNumber[1],
        secondNumber[0],
        secondNumber[1],
        type,
      );

      theQuestion = `# **${zeroPad(firstNumber[0], 2, `0`)}:${zeroPad(
        firstNumber[1],
        2,
        `0`,
      )}** [${type}](<https://google.com/s=${type}>) **${zeroPad(
        secondNumber[0],
        2,
        `0`,
      )}:${zeroPad(
        secondNumber[1],
        2,
        `0`,
      )}** [=](<https://google.com/s=equals>) **??**`;
    }

    const messageContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `-# **Question ${theGame.roundScores.length + 1}**`,
        ),
      )
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(theQuestion),
      );

    theGame.roundStartTime = new Date().getTime();

    await interaction.channel.send({
      components: [messageContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    theGame.collector = interaction.channel.createMessageCollector({
      time: settings.timeToAnswer * 1000,
    });
    let answered = false;

    theGame.collector.on(`collect`, async (message) => {
      theGame.missedRounds = 0;
      if (
        // !isNaN(parseFloat(message.content)) &&
        !theGame.players.includes(message.author.id)
      ) {
        theGame.players.push(message.author.id);
      }
      if (
        !answered &&
        (message.content == theGame.currentAnswer ||
          message.content.toUpperCase() == theGame.currentAnswer)
      ) {
        answered = true;
        const timeDiff = new Date().getTime() - theGame.roundStartTime;
        message.react(LarryEmoji.check); // React to message
        theGame.roundScores.push([message.author.id, timeDiff.toFixed(2)]);
        let fastestMsg = ``;

        /**
         * PBs
         */
        const [dbUser] = await LarryPlayerStat.findOrCreate({
          where: { user_id: message.author.id, stat_item: `mr_fastest_time` },
          defaults: { stat_value: `0` },
        });

        if (timeDiff / 1000 < theGame.fastest.time) {
          theGame.fastest.user = message.author.id;
          theGame.fastest.time = (timeDiff / 1000).toFixed(2);
          fastestMsg = `\n💨 **NEW FASTEST TIME**`;
        }
        if (
          timeDiff / 1000 < parseFloat(dbUser.stat_value) ||
          parseFloat(dbUser.stat_value) == 0 ||
          parseFloat(dbUser.stat_value) == null
        ) {
          fastestMsg += `\n🏆 **NEW PERSONAL BEST**`;
          await dbUser.update({
            stat_value: (timeDiff / 1000).toFixed(2).toString(),
          });
        }

        const responseContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.success)
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
              `${LarryEmoji.check} ${await displayUser(
                message.author.id,
              )} got the answer in **${(timeDiff / 1000).toFixed(
                2,
              )}** seconds.${fastestMsg}`,
            ),
          );

        await interaction.channel.send({
          components: [responseContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        theGame.collector.stop();
      }
    });

    theGame.collector.on(`end`, async () => {
      if (!answered && theGame) {
        theGame.roundScores.push([``, 0]);
        theGame.allowAnswers = false;
        const responseContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.error)
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
              `### ${LarryEmoji.alarm} Time's up!\nThe answer was **${theGame.currentAnswer}**`,
            ),
          );

        theGame.missedRounds = theGame.missedRounds + 1;
        await interaction.channel.send({
          components: [responseContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else {
        theGame.missedRounds = 0;
      }

      const scoreContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(`-# **Current scores**`),
        )
        .addSeparatorComponents(new SeparatorBuilder());
      /* Check scores */

      const scoreOutput = [];
      const personalBests = {};
      const scoreboard = {};

      for (const score of theGame.roundScores) {
        if (score[0] !== `` && score[1] > 0) {
          personalBests[score[0]] =
            !personalBests[score[0]] || score[1] < personalBests[score[0]]
              ? score[1]
              : personalBests[score[0]];
          scoreboard[score[0]] = !scoreboard[score[0]]
            ? 1
            : scoreboard[score[0]] + 1;
        }
      }

      const sortable = [];
      for (const player in scoreboard) {
        sortable.push([player, scoreboard[player], personalBests[player]]);
      }

      sortable.sort((a, b) => {
        return dSort(b[1], a[1]) || dSort(b[2], a[2]);
      });

      // sortable.sort(function (a, b) {
      //  return b[1] - a[1];
      // });

      for (let i = 0; i < sortable.length && i < 20; i++) {
        scoreOutput.push(
          `\`${zeroPad(sortable[i][1], 3)}\`${LarryEmoji.line_down}\`${zeroPad(
            personalBests[sortable[i][0]] / 1000 == theGame.fastest.time
              ? `**` + personalBests[sortable[i][0]] / 1000 + `s**`
              : personalBests[sortable[i][0]] / 1000 + `s`,
            7,
          )}\`${LarryEmoji.line_down}${await displayUser(sortable[i][0])}`,
        );
      }

      scoreContainer.addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          scoreOutput.length > 0 ? scoreOutput.join(`\n`) : `No scores.`,
        ),
      );
      scoreContainer.addSeparatorComponents(new SeparatorBuilder());
      if (theGame.roundScores.length < theGame.totalRounds) {
        const cd = new Date();
        cd.setSeconds(cd.getSeconds() + settings.timeBetweenRounds);

        scoreContainer.addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            `_Next question ${time(cd, `R`)}..._`,
          ),
        );
      } else {
        scoreContainer.addTextDisplayComponents(
          new TextDisplayBuilder().setContent(`Thank you for playing!`),
        );
      }

      await interaction.channel.send({
        components: [scoreContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      if (theGame && theGame.roundScores.length < theGame.totalRounds) {
        theGame.timeout = setTimeout(
          startRound,
          settings.timeBetweenRounds * 1000,
          interaction,
        );
      } else {
        theGame.winners = [sortable[0][0]];
        endGame(interaction);
      }
    });
  } catch (err) {
    logger.error(err, `Mathrace error`);
    await interaction.channel.send(LarryMessages.gameCrash);

    endGame(interaction);
  }
};

/* Start of command */
module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`mathrace`)
    .setDescription(`Math race! Who can get the most right first?`)
    .setContexts(0)
    .addIntegerOption((option) =>
      option
        .setName(`rounds`)
        .setDescription(`The number of rounds (default 20)`)
        .setRequired(false),
    )
    .addStringOption((option) =>
      option
        .setName(`mode`)
        .setDescription(`Select a game mode`)
        .setRequired(false)
        .addChoices(
          { name: `Default`, value: `default` },
          { name: `Roman`, value: `roman` },
          { name: `Time`, value: `time` },
        ),
    )
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`How many minutes until game starts`)
        .setRequired(false),
    ),

  async execute(interaction) {
    sendHostMsg(
      interaction,
      startGame,
      {
        mode:
          interaction.options && interaction.options.getString(`mode`)
            ? interaction.options.getString(`mode`)
            : `default`,
        rounds:
          interaction.options &&
          interaction.options.getInteger(`rounds`) &&
          interaction.options.getInteger(`rounds`) >= 5
            ? interaction.options.getInteger(`rounds`)
            : settings.rounds,
      },
      false,
    );
  },
};

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  /* Create basic message */
  theGame.missedRounds = 0;
  theGame.roundScores = [];
  theGame.currentAnswer = 0;
  theGame.fastest = {
    user: ``,
    time: 1000,
  }; // Shouldn't be needed

  ((theGame.roundStartTime = ``), // To calc time diff. might not be needed
    (theGame.mode =
      interaction.options && interaction.options.getString(`mode`)
        ? interaction.options.getString(`mode`)
        : `default`));
  theGame.totalRounds =
    interaction.options &&
    interaction.options.getInteger(`rounds`) &&
    interaction.options.getInteger(`rounds`) >= 5
      ? interaction.options.getInteger(`rounds`)
      : settings.rounds; // If it's 0, it's infinity mode

  startRound(interaction);
};
