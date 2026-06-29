const {
  MessageFlags,
  SlashCommandBuilder,
  ButtonBuilder,
  ActionRowBuilder,
  ButtonStyle,
  ComponentType,
  ContainerBuilder,
  time,
} = require(`discord.js`);
const { displayUser, sendHostMsg, endGame, gameOverContainer } = require(
  `inc/commonFunctions.js`,
);
const { PlayerEasterEggs, PremiumGuilds } = require(`inc/database`);

const { giveCoin } = require(`inc/larryCoin`);
const logger = require(`inc/logger.js`);
const secretUnlocked = require(`inc/secretUnlocked`);
const { LarryColours, LarryMessages, LarryEmoji } = require(
  `data/LarryImports`,
);
const { getPerks } = require("inc/perksManager");

const answers = [`✅`, `⚠️`, `❌`];

/* Start of command */
module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`codebreaker`)
    .setDescription(`Who can be first to crack the code?`)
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
    .addIntegerOption((option) =>
      option
        .setName(`code_size`)
        .setDescription(
          `How many symbols used in the code? (default 4, cannot exceed number_choices)`,
        )
        .setMinValue(2)
        .setMaxValue(10)
        .setRequired(false),
    )
    .addIntegerOption((option) =>
      option
        .setName(`code_choices`)
        .setDescription(`How many choices to guess from? (default 6)`)
        .setMinValue(2)
        .setMaxValue(10)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`allow_duplicates`)
        .setDescription(`Allow same symbols in the code? (default false)`)
        .setRequired(false),
    ),
  async execute(interaction) {
    const partner = await PremiumGuilds.findOne({
      where: { guild_id: interaction.guild.id, end_datetime: null },
    });
    sendHostMsg(
      interaction,
      startGame,
      {
        code_size:
          !interaction.options || !interaction.options.getInteger(`code_size`)
            ? 4
            : interaction.options.getInteger(`code_size`),
        code_choices:
          !interaction.options ||
          !interaction.options.getInteger(`code_choices`)
            ? 6
            : interaction.options.getInteger(`code_choices`),

        allow_duplicates:
          !interaction.options ||
          !interaction.options.getBoolean(`allow_duplicates`)
            ? false
            : interaction.options.getBoolean(`allow_duplicates`),
      },
      true,
      !partner || partner.event_games ? true : false,
    );
  },
};

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  const partner = await PremiumGuilds.findOne({
    where: { guild_id: interaction.guild.id, end_datetime: null },
  });
  theGame.allowEvent = !partner || partner.event_games ? true : false;
  theGame.currentRound = 0;
  theGame.playerScores = {};
  theGame.allowDuplicates =
    interaction.options && interaction.options.getBoolean(`allow_duplicates`)
      ? interaction.options.getBoolean(`allow_duplicates`)
      : false;
  theGame.code = []; // The code for the round
  theGame.code_size =
    interaction.options && interaction.options.getInteger(`code_size`)
      ? interaction.options.getInteger(`code_size`)
      : 4;
  theGame.code_choices =
    interaction.options && interaction.options.getInteger(`code_choices`)
      ? interaction.options.getInteger(`code_choices`)
      : 6;
  theGame.timeToAnswer = theGame.code_size * 3; // Time to answer is 3 seconds per code size
  theGame.code_choices =
    theGame.code_choices < theGame.code_size
      ? theGame.code_size
      : theGame.code_choices; // Ensure code choices is at least code size

  theGame.mode =
    interaction.options && interaction.options.getString(`mode`)
      ? interaction.options.getString(`mode`)
      : `normal`;

  for (const player of theGame.players) {
    theGame.playerScores[player] = [];
  }
  const now = new Date();
  theGame.roundTimes = {
    start: now.getTime(),
    players: {},
  };
  const allPerks = await getPerks(`code_hint`, theGame.players, true);
  const allColours =
    !interaction.client.activeEvents.has(`christmas`) || !theGame.allowEvent
      ? [`🍎`, `🍌`, `🥑`, `🍇`, `🥥`, `🍊`, `🥔`, `🍄`, `🍉`, `🍒`]
      : [
          `🧝`,
          `🎄`,
          `⛄`,
          `🍬`,
          `🎅`,
          `🎁`,
          `🎀`,
          `❄️`,
          `🌟`,
          `🦌`,
          `⛸️`,
          `🛷`,
        ];
  const colours = allColours.slice(0, theGame.code_choices);

  const checkedCode = (code) => {
    const checked = [];
    if (code && code.length > 0) {
      for (let i = 0; i < code.length; i++) {
        if (code[i] == theGame.code[i]) {
          checked.push(answers[0]);
        } else if (theGame.code.includes(code[i])) {
          checked.push(answers[1]);
        } else {
          checked.push(answers[2]);
        }
      }
    }
    return checked;
  };

  const startRound = async () => {
    try {
      if (theGame.currentRound === 0) {
        // Initialise code

        while (theGame.code.length < theGame.code_size) {
          let colNum = Math.floor(Math.random() * colours.length);
          if (!theGame.allowDuplicates || theGame.allowDuplicates !== true) {
            while (theGame.code.includes(colours[colNum])) {
              // Keep looping until it doesnt exist
              colNum = Math.floor(Math.random() * colours.length);
            }
          }
          theGame.code.push(colours[colNum]);
        }
        const randomClueNum = Math.floor(Math.random() * theGame.code.length);
        const randomClue = theGame.code.map((c, k) =>
          k === randomClueNum ? c : `❓`,
        );
        for (const player of theGame.players) {
          if (allPerks.includes(player)) {
            // send DM with clue
            try {
              await interaction.client.users.send(
                player,
                `-# **Your codebreaker private clue:**\n> ${randomClue.join(``)}`,
              );
            } catch {
              logger.warn(player, `Could not send private clue.`);
            }
          }
        }
      }

      for (const player of theGame.players) {
        theGame.playerScores[player].push([]);
      }
      theGame.completed = 0;
      const countdown = new Date();
      countdown.setSeconds(countdown.getSeconds() + theGame.timeToAnswer);
      const gameContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`-# **Round ${theGame.currentRound + 1}**`),
        )
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `It's time to guess the code.\n> You must select **${
              theGame.code_size
            }** of the **${
              colours.length
            }** options otherwise your turn will be missed.${
              !theGame.allowDuplicates
                ? `\n> Each colour only appears in the code ONCE.`
                : ``
            }`,
          ),
        )

        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`-# Time ends ${time(countdown, `R`)}`),
        );

      const colourSelect = [new ActionRowBuilder()];
      if (colours.length > 3) {
        colourSelect.push(new ActionRowBuilder());
      }
      if (colours.length > 6) {
        colourSelect.push(new ActionRowBuilder());
      }
      if (colours.length > 9) {
        colourSelect.push(new ActionRowBuilder());
      }
      // If the key < 4, add to first row, else add to second
      for (const key in colours) {
        const colour = colours[key];
        if (key < 3) {
          colourSelect[0].addComponents(
            new ButtonBuilder()
              .setCustomId(colour)
              .setEmoji(colour)
              .setStyle(ButtonStyle.Secondary),
          );
        } else if (colours.length > 3 && key >= 3 && key < 6) {
          colourSelect[1].addComponents(
            new ButtonBuilder()
              .setCustomId(colour)
              .setEmoji(colour)
              .setStyle(ButtonStyle.Secondary),
          );
        } else if (colours.length > 6 && key >= 6 && key < 9) {
          colourSelect[2].addComponents(
            new ButtonBuilder()
              .setCustomId(colour)
              .setEmoji(colour)
              .setStyle(ButtonStyle.Secondary),
          );
        } else {
          // Add to a third row
          colourSelect[3].addComponents(
            new ButtonBuilder()
              .setCustomId(colour)
              .setEmoji(colour)
              .setStyle(ButtonStyle.Secondary),
          );
        }
      }

      theGame.roundTimes.players = {}; // reset

      for (const select of colourSelect) {
        gameContainer.addActionRowComponents(select);
      }

      const theRoundMsg = await interaction.channel.send({
        flags: MessageFlags.IsComponentsV2,
        components: [gameContainer],
      }); // Send the message to the channel

      theGame.collector =
        await interaction.channel.createMessageComponentCollector({
          componentType: ComponentType.Button,
          time: theGame.timeToAnswer * 1000,
        });

      theGame.collector.on(`collect`, async (i) => {
        if (!theGame.players.includes(i.user.id)) {
          i.reply({
            content: `${LarryEmoji.skull} You are not in the game!`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        } else if (
          theGame.playerScores[i.user.id] &&
          theGame.playerScores[i.user.id][theGame.currentRound] &&
          theGame.playerScores[i.user.id][theGame.currentRound].length >=
            theGame.code.length
        ) {
          i.reply({
            content: `${LarryEmoji.skull} You've already reached your selection limit.`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        } else if (
          (!theGame.allowDuplicates || theGame.allowDuplicates === false) &&
          theGame.playerScores[i.user.id][theGame.currentRound] &&
          theGame.playerScores[i.user.id][theGame.currentRound].includes(
            i.customId,
          )
        ) {
          i.reply({
            content: `${LarryEmoji.skull} That colour is already used.`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        } else {
          await i.deferUpdate();
          theGame.playerScores[i.user.id][theGame.currentRound].push(
            i.customId,
          ); // add it to the round

          if (
            theGame.playerScores[i.user.id][theGame.currentRound].length ==
            theGame.code_size
          ) {
            const playerEmbed = new ContainerBuilder()
              .setAccentColor(LarryColours.game)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(`### Your results:`),
              );
            theGame.completed = theGame.completed + 1;

            for (let j = 0; j < theGame.playerScores[i.user.id].length; j++) {
              const rowNum = j + 1;

              const row = theGame.playerScores[i.user.id][j];
              if (row) {
                const theirCode = checkedCode(row);
                if (theirCode && theirCode.length > 0) {
                  playerEmbed.addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `-# **Round ${rowNum}**\n${row.length > 8 ? `-# ` : ``}${row.length > 0 ? row.join(``) : ``}\n${row.length > 8 ? `-# ` : ``}${theirCode.join(``)}`,
                    ),
                  );
                }
              }
            }

            i.followUp({
              components: [playerEmbed],
              flags: [MessageFlags.Ephemeral, MessageFlags.IsComponentsV2],
            });
            const currentTime = new Date();
            theGame.roundTimes.players[i.user.id] = currentTime.getTime();
            if (theGame.completed == Object.keys(theGame.playerScores).length) {
              theGame.collector.stop();
            }
          }
        }
      });

      theGame.collector.on(`end`, async (c) => {
        if (theGame) {
          if (c.size < 1) {
            await interaction.channel.send(LarryMessages.noPlayers);
            endGame(interaction);
            return;
          }

          for (let c = 0; c < colourSelect.length; c++) {
            gameContainer.components.pop();
          }
          try {
            await theRoundMsg.edit({ components: [gameContainer] }); // remove the buttons
          } catch (mErr) {
            logger.warn(mErr, `Could not find message`);
          }

          const theAnswers = {}; // PlayerID: [];
          const winners = [];

          for (const player of Object.keys(theGame.playerScores)) {
            const array1 = theGame.code;
            const array2 =
              !theGame.playerScores[player] ||
              !theGame.playerScores[player][theGame.currentRound]
                ? []
                : theGame.playerScores[player][theGame.currentRound];
            if (
              array1 &&
              array2 &&
              array1.length == array2.length &&
              array1.every(function (element, index) {
                return element === array2[index];
              })
            ) {
              winners.push(player);
            } // arrays match, toggle end.
            theAnswers[player] = checkedCode(
              !theGame.playerScores[player] ||
                !theGame.playerScores[player][theGame.currentRound]
                ? []
                : theGame.playerScores[player][theGame.currentRound],
            );
          }

          if (winners.length < 1) {
            const scoreContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.game)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(`-# **Current Results:**`),
              );
            const output = [];
            for (const player of Object.keys(theAnswers)) {
              let actualAnswer = theAnswers[player].join(``);
              if (actualAnswer.length < theGame.code_size) {
                actualAnswer += `\``;
                while (actualAnswer.length < theGame.code_size + 1) {
                  actualAnswer += ` `;
                }

                actualAnswer += `\``;
              }

              try {
                output.push(`${actualAnswer} ${await displayUser(player)}`);
              } catch (err) {
                logger.warn(err, `Codebreaker player error`);
              }
            }

            scoreContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(output.join(`\n`)),
            );
            await interaction.channel.send({
              components: [scoreContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            theGame.currentRound = theGame.currentRound + 1;
            startRound(interaction);
          } else {
            // We want to sort the winners by time
            const sortable = [];
            for (const winner of winners) {
              sortable.push([
                `${await displayUser(winner, true)} (${(
                  (theGame.roundTimes.players[winner] -
                    theGame.roundTimes.start) /
                  1000
                ).toFixed(2)}s)`,
                (
                  (theGame.roundTimes.players[winner] -
                    theGame.roundTimes.start) /
                  1000
                ).toFixed(2),
              ]);
              if (theGame.currentRound === 0) {
                // eslint-disable-next-line no-unused-vars
                const [easterEgg, created] =
                  await PlayerEasterEggs.findOrCreate({
                    where: {
                      user_id: winner,
                      ee_name: `codebreaker-one`,
                    },
                  });

                if (created) {
                  // They earned it
                  const amount = await secretUnlocked(
                    `codebreaker-one`,
                    interaction,
                  );

                  await giveCoin([winner], amount, interaction.guild.id);
                }
              }
            }
            sortable.sort((a, b) => {
              return a[1] - b[1];
            });

            let contentText = `### Game Over!\n-# **The winner is...**\n### ${
              sortable.map((s) => s[0])[0]
            }\n-# **The code was...**\n### ${theGame.code.join(``)}`;

            // Update for one winner
            if (winners.length > 1) {
              contentText += `\n-# **Also got the code correct...**\n${
                sortable.map((s) => s[0]).join(`\n`).length <= 1000
                  ? sortable.map((s) => s[0]).join(`\n`)
                  : `${sortable.length - 1} other players (too many to mention)`
              }`;
            }
            const gameEmbed = await gameOverContainer(interaction, contentText);
            await interaction.channel.send({
              components: [gameEmbed],
              flags: MessageFlags.IsComponentsV2,
            });

            theGame.winners = winners;
            theGame.game_data = [];

            const scores = [];
            for (let p = 0; p < Object.keys(theGame.playerScores).length; p++) {
              if (winners.includes(p)) {
                scores.push([p, 1]);
              } else {
                scores.push([p, 0]);
              }
            }
            scores.sort(function (a, b) {
              return a[1] - b[1];
            });
            endGame(interaction);
          }
        }
      });
    } catch (e) {
      logger.error(e, `Codebreaker error`);
    }
  };

  startRound(interaction);
};
