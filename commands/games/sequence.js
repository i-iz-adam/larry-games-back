const {
  SlashCommandBuilder,
  time,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ComponentType,
  ContainerBuilder,
} = require(`discord.js`);

const {
  zeroPad,
  displayUser,
  sendHostMsg,
  endGame,
  shuffle,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);

const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const seqIcons = [
  `🏀`,
  `🎩`,
  `🪀`,
  `🎷`,
  `🩺`,
  `📷`,
  `🪓`,
  `🔏`,
  `🚗`,
  `🌏`,
  `🎈`,
  `🎡`,
];

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  theGame.playerScores = !theGame.playerScores ? {} : theGame.playerScores; // Will store the scores
  theGame.totalRounds = 5; // Not sure if we will do more than this
  theGame.showSequenceTime = 1; // Time per character to display the sequence before deleting
  theGame.timeToGuess = 3; // Time per character in sequence
  theGame.maxSequenceLength = 20; // If it reaches this long, everyone gets points

  const startRound = async () => {
    theGame.currentRound = !theGame.currentRound ? 1 : theGame.currentRound + 1; // Start at round 0 as it will add it at the start of the round
    theGame.sequence = []; // Reset the sequence
    theGame.roundResults = {}; // Reset the results
    theGame.removedPlayers = [];
    const iconRow = async () => {
      const rows = [new ActionRowBuilder()];
      let cRow = 0;
      for (let i = 0; i < seqIcons.length; i++) {
        if (i == 4 || i == 8) {
          rows.push(new ActionRowBuilder());
          cRow++;
        }
        rows[cRow].addComponents(
          new ButtonBuilder()
            .setCustomId(seqIcons[i])
            .setLabel(seqIcons[i])
            .setStyle(ButtonStyle.Secondary),
        );
      }

      return rows;
    };

    const doSequence = async () => {
      const rIcons = shuffle(seqIcons);
      const i = Math.floor(Math.random() * rIcons.length);
      // Add to the sequence
      theGame.sequence.push(rIcons[i]);
      theGame.roundResults = {}; // Reset the results
      const msgContent = [
        `-# **Round ${theGame.currentRound}**`,
        `> # ${theGame.sequence.join(``)}`,
      ];
      const rEmbed = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(msgContent.join(`\n`)),
        );
      const rMsg = await interaction.channel.send({
        components: [rEmbed],
        flags: MessageFlags.IsComponentsV2,
      });

      const editMsg = async () => {
        msgContent[1] = `Repeat the sequence by clicking the buttons in CORRECT ORDER`;
        rEmbed.components[0].setContent(msgContent.join(`\n`));
        rEmbed.addActionRowComponents(await iconRow());
        await rMsg.edit({ components: [rEmbed] });

        theGame.collector = interaction.channel.createMessageComponentCollector(
          {
            componentType: ComponentType.Button,
            time: theGame.timeToGuess * theGame.sequence.length * 1000,
          },
        );

        theGame.collector.on(`collect`, async (i) => {
          if (!theGame.players.includes(i.user.id)) {
            i.reply({
              content: `${LarryEmoji.skull} You're not in this game.`,
              flags: MessageFlags.Ephemeral,
            });
          } else if (
            theGame.roundResults[i.user.id] &&
            theGame.roundResults[i.user.id].length >= theGame.sequence.length
          ) {
            i.reply({
              content: `${LarryEmoji.skull} You've already completed your sequence.`,
              flags: MessageFlags.Ephemeral,
            });
          } else if (theGame.removedPlayers.includes(i.user.id)) {
            i.reply({
              content: `${LarryEmoji.skull} You've been eliminated.`,
              flags: MessageFlags.Ephemeral,
            });
          } else {
            await i.deferUpdate();
            if (!theGame.roundResults[i.user.id]) {
              theGame.roundResults[i.user.id] = [i.customId];
            } else {
              theGame.roundResults[i.user.id].push(i.customId);
            }
          }
        });

        theGame.collector.on(`end`, async () => {
          rMsg.delete();

          for (const player of theGame.players) {
            if (!theGame.roundResults[player]) {
              theGame.removedPlayers.push(player);
            } else if (
              !theGame.roundResults[player].every(
                (v, i) => v == theGame.sequence[i],
              )
            ) {
              theGame.removedPlayers.push(player);
            } else {
              theGame.playerScores[player] = !theGame.playerScores[player]
                ? theGame.sequence.length
                : theGame.playerScores[player] + theGame.sequence.length;
            }
          }

          if (
            theGame.sequence.length == theGame.maxSequenceLength ||
            theGame.players.length - theGame.removedPlayers.length <= 1
          ) {
            // end the round

            const endRoundContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.game)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `### Round completed.\n-# **The sequence was:**\n> # ${theGame.sequence.join(
                    ``,
                  )}`,
                ),
              );

            await interaction.channel.send({
              components: [endRoundContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            const scoreOutput = [];
            for (const [player, score] of Object.entries(
              theGame.playerScores,
            )) {
              scoreOutput.push([
                player,
                score,
                `\`${zeroPad(score, 4)}\`${LarryEmoji.line_down}${await displayUser(
                  player,
                )}`,
              ]);
            }
            scoreOutput.sort((a, b) => {
              return b[1] - a[1];
            });

            if (
              theGame.currentRound == theGame.totalRounds ||
              theGame.players.length <= 1
            ) {
              // do game over

              const sEmbed = await gameOverContainer(
                interaction,
                `### Game Over\n${scoreOutput.length < 1 ? `No scores` : scoreOutput.map((s) => s[2]).join(`\n`)}`,
              );

              await interaction.channel.send({
                components: [sEmbed],
                flags: MessageFlags.IsComponentsV2,
              });
              endGame(interaction);
            } else {
              // do continue
              const cd = new Date();
              cd.setSeconds(cd.getSeconds() + 10);
              const scoreContainer = new ContainerBuilder()
                .setAccentColor(LarryColours.game)
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `### Scores\n${scoreOutput.length < 1 ? `No scores` : scoreOutput.map((s) => s[2]).join(`\n`)}\n-# A new round starts ${time(cd, `R`)}`,
                  ),
                );

              await interaction.channel.send({
                components: [scoreContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              theGame.timeout = setTimeout(startRound, 10000, interaction);
            }
          } else {
            doSequence();
          }
        });
      };

      theGame.timeout = setTimeout(
        editMsg,
        theGame.sequence.length * theGame.showSequenceTime * 1000,
      );
    };

    doSequence();
  };
  startRound();
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`sequence`)
    .setDescription(`Start a game of Sequence`)
    .setContexts(0)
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
    sendHostMsg(interaction, startGame);
  },
};
