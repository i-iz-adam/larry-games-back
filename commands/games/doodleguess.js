const {
  SlashCommandBuilder,
  time,
  ContainerBuilder,
  MessageFlags,
  AttachmentBuilder,
} = require(`discord.js`);
const Canvas = require(`@napi-rs/canvas`);
const {
  zeroPad,
  sendHostMsg,
  endGame,
  displayUser,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const { ImageLibrary } = require(`inc/database`);
const { testMode } = require(`data/config`);
const logger = require(`inc/logger`);
const { Sequelize } = require("sequelize");

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  // const allImages = await ImageLibrary.findAll({ where: { enabled: true } });
  theGame.playerScores = {};
  theGame.roundNumber = 0;
  theGame.totalRounds = !interaction.options.getInteger(`total_rounds`)
    ? 0
    : interaction.options.getInteger(`total_rounds`);
  theGame.hints = 3;
  theGame.skips = 3;

  const startRound = async () => {
    if (!interaction.client.activeGames.has(interaction.channel.id)) {
      logger.warn(`[DOODLEGUESS] Unable to continue game (Game not found).`);
      return;
    }
    const findImg = await ImageLibrary.findAll({
      where: { enabled: true },
      order: Sequelize.literal(`rand()`),
      limit: 1,
    });
    const data = findImg[0];
    theGame.roundNumber = theGame.roundNumber + 1;
    // const imgNum = Math.floor(Math.random() * allImages.length);
    let displayCount = 0;
    const answer = !data ? `` : data.name;
    let hintUsed = false;
    // let theHint = [];
    const theHint = answer.split(``).map((letter) => {
      if (letter !== ` `) {
        return `_`;
      } else {
        return letter;
      }
    });

    const displayImage = () => {
      // const data = allImages[imgNum];
      // if (!answer) {
      //   answer = data.name;
      //  theHint = answer.split(``).map((letter) => {
      //    if (letter !== ` `) {
      //      return `_`;
      //    } else {
      //      return letter;
      //    }
      //  });
      // }
      const canvas = Canvas.createCanvas(276, 276);
      const ctx = canvas.getContext(`2d`);

      ctx.fillStyle = `white`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = displayCount < 2 ? `black` : `red`;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      const imgData = !testMode ? JSON.parse(data.image) : data.image;

      imgData.forEach((stroke) => {
        const xCoords = stroke[0];
        const yCoords = stroke[1];

        ctx.beginPath();
        ctx.moveTo(xCoords[0] + 20, yCoords[0] + 20);

        for (let i = 1; i < xCoords.length; i++) {
          ctx.lineTo(xCoords[i] + 20, yCoords[i] + 20);
        }

        ctx.stroke();
      });
      if (displayCount >= 2) {
        clearInterval(theGame.timeout);
      }
      return new AttachmentBuilder(canvas.toBuffer(`image/png`), {
        name: `guess.png`,
      });
    };
    let roundImg = await displayImage();
    const displayContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`-# **Round ${theGame.roundNumber}**`),
      )
      .addMediaGalleryComponents((mediaGallery) =>
        mediaGallery.addItems((mediaItem) =>
          mediaItem.setURL(`attachment://guess.png`),
        ),
      );

    theGame.collector = interaction.channel.createMessageCollector({
      time: 120000,
    });
    await interaction.channel.send({
      components: [displayContainer],
      flags: MessageFlags.IsComponentsV2,
      files: [roundImg],
    });
    displayCount++;
    theGame.timeout = setInterval(async () => {
      roundImg = await displayImage();
      await interaction.channel.send({
        components: [displayContainer],
        flags: MessageFlags.IsComponentsV2,
        files: [roundImg],
      });
      displayCount++;
    }, 30000);

    let answered = false;
    let stopGame = false;
    theGame.collector.on(`collect`, async (message) => {
      // if host and it's hint, skip or stop
      if (message.author.bot) return;
      if (
        message.author.id === theGame.host &&
        message.content.toLowerCase() === `lskip`
      ) {
        if (theGame.skips > 0) {
          theGame.skips = theGame.skips - 1;
          theGame.collector.stop();
        } else {
          await message.reply(`${LarryEmoji.skull} No more skips left`);
        }
        // skip
      } else if (
        message.author.id === theGame.host &&
        message.content.toLowerCase() === `lhint`
      ) {
        // hint
        if (!hintUsed && theGame.hints > 0) {
          // stuiff
          hintUsed = true;
          theGame.hints = theGame.hints - 1;
          displayContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(`-# **Hint:**\n> \`${theHint.join(``)}\``),
          );
          roundImg = await displayImage();
          await interaction.channel.send({
            components: [displayContainer],
            flags: MessageFlags.IsComponentsV2,
            files: [roundImg],
          });
        } else {
          await message.reply(`${LarryEmoji.skull} No more hints left`);
        }
      } else if (
        message.author.id === theGame.host &&
        message.content.toLowerCase() === `lstop`
      ) {
        // stop
        stopGame = true;
        await message.reply(`The game will stop after this round.`);
      } else {
        if (theGame.totalRounds > 0) {
          theGame.missedRounds = 0;
        }
        if (!theGame.players.includes(message.author.id)) {
          theGame.players.push(message.author.id);
        }

        if (
          !answered &&
          message.content.toLowerCase().replace(` `, ``) ===
            answer.toLowerCase().replace(` `, ``)
        ) {
          answered = true;
          await message.react(LarryEmoji.check);
          theGame.playerScores[message.author.id] = !theGame.playerScores[
            message.author.id
          ]
            ? 1
            : theGame.playerScores[message.author.id] + 1;
          theGame.collector.stop();
        }
      }
    });
    theGame.collector.on(`end`, async () => {
      clearInterval(theGame.timeout);
      if (!answered) {
        const responseContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.error)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `### ${LarryEmoji.alarm} Time's up!\nThe answer was **${answer}**\n\n-# #${data.id}`,
            ),
          );

        theGame.missedRounds = theGame.missedRounds + 1;
        await interaction.channel.send({
          components: [responseContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const scoreOutput = [`-# **Current scores**`];
      const sortableScores = Object.entries(theGame.playerScores);
      sortableScores.sort((a, b) => b[1] - a[1]);
      for (const [userId, score] of sortableScores.slice(0, 20)) {
        scoreOutput.push(
          `> \`${zeroPad(score, 5)}\` ${await displayUser(userId, false)}`,
        );
      }
      if (scoreOutput.length < 2) {
        scoreOutput.push(`> No scores`);
      }

      if (theGame.missedRounds >= 3) {
        stopGame = true;
      }

      if (
        !stopGame &&
        (theGame.totalRounds === 0 ||
          (theGame.totalRounds > 0 &&
            theGame.roundNumber < theGame.totalRounds))
      ) {
        const cd = new Date();
        cd.setSeconds(cd.getSeconds() + 10);
        scoreOutput.push(``, `_Next image ${time(cd, `R`)}..._`);
        const scoreContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(scoreOutput.join(`\n`)),
          );

        await interaction.channel.send({
          components: [scoreContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        theGame.timeout = setTimeout(startRound, 10000, interaction);
      } else {
        scoreOutput[0] = `### Game Over`;
        scoreOutput.push(``, `Thank you for playing!`);

        const goContainer = gameOverContainer(
          interaction,
          scoreOutput.join(`\n`),
        );
        await interaction.channel.send({
          components: [goContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        theGame.winners =
          sortableScores.length > 0 ? [sortableScores[0][0]] : [];
        endGame(interaction);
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
    .setName(`doodleguess`)
    .setContexts(0)
    .setDescription(`Play a game of Doodle Guess`)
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
        .setName(`total_rounds`)
        .setMinValue(0)
        .setDescription(`Rounds to play (0 for no limit)`)
        .setRequired(false),
    ),
  async execute(interaction) {
    sendHostMsg(interaction, startGame, {}, false);
  },
};
