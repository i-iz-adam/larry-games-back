// on game start, doSpades

const {
  SlashCommandBuilder,
  ContainerBuilder,
  MessageFlags,
  ComponentType,
  time,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require(`discord.js`);
const {
  zeroPad,
  sendHostMsg,
  displayUser,
  endGame,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);

const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { urls } = require(`data/config`);
const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  const gains = {
    good: [2, 6],
    bad: [4, -10],
  };

  // Start on Monday, end on Sunday
  const weather = [
    [
      `Clear`,
      LarryColours.DarkGreen,
      `${urls.web}/img/games/lobster/sunny.png`,
    ],
    [`Good`, LarryColours.Green, `${urls.web}/img/games/lobster/suncloud.png`],
    [`Cloudy`, LarryColours.Yellow, `${urls.web}/img/games/lobster/cloud.png`],
    [`Rain`, LarryColours.Orange, `${urls.web}/img/games/lobster/rain.png`],
    [`Storm`, LarryColours.Red, `${urls.web}/img/games/lobster/lightning.png`],
    [
      `Tornado`,
      LarryColours.DarkRed,
      `${urls.web}/img/games/lobster/tornado.png`,
    ],
  ];
  theGame.currentDay = -1;
  // give each player 6 pots
  // players start with $50 (mode 20-100)
  theGame.playerResults = {};
  for (const player of theGame.players) {
    theGame.playerResults[player] = [
      [false, false, false, false, false, false], // true if offshore
      50,
      0,
      player,
    ];
  }

  const startDay = async () => {
    theGame.currentDay++;
    theGame.predictedWeather = !theGame.actualWeather
      ? Math.floor(Math.random() * 5) + 1
      : theGame.actualWeather;
    // Check if tuesday
    // check if thursday
    // check if saturday

    // roll weather prediction (1/2/3 good, 4/5/6 bad)

    if (theGame.currentDay === 0) {
      const announceContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `All players have been given a **$50** loan to start their business. You will need to pay this back at the end of the game.`,
          ),
        );
      await interaction.channel.send({
        components: [announceContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    const cd = new Date();
    cd.setSeconds(cd.getSeconds() + 30);

    const weatherText = [];
    for (let w = 0; w < weather.length; w++) {
      if (w === theGame.predictedWeather) {
        weatherText.push(`> ${LarryEmoji.larry_arrow} **${weather[w][0]}**`);
      } else {
        weatherText.push(`> -# ${weather[w][0]}`);
      }
    }

    const dayText = [
      `### Day ${theGame.currentDay + 1}\n-# **Yesterday's Weather**\n${weatherText.join(`\n`)}`,
      ``,
      `-# **Earnings if better weather:**`,
      `> -# \`In-Shore \` \`$ ${zeroPad(gains.good[0], 3)}/pot\``,
      `> -# \`Off-shore\` \`$ ${zeroPad(gains.good[1], 3)}/pot\``,
      `-# **Earnings if worse weather:**`,
      `> -# \`In-Shore \` \`$ ${zeroPad(gains.bad[0], 3)}/pot\``,
      `> -# \`Off-shore\` \`$ ${zeroPad(gains.bad[1], 3)}/pot\``,
      ``,
      `How would you like to allocate pots?`,
      `-# _Time ends ${time(cd, `R`)}_`,
    ];

    let dayContainer = new ContainerBuilder()
      .setAccentColor(weather[theGame.predictedWeather][1])
      .addSectionComponents((section) =>
        section
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(weather[theGame.predictedWeather][2]),
          )
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(dayText.join(`\n`)),
          ),
      )
      /*
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId("0")
            .setLabel("0")
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("1")
            .setLabel("1")
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("2")
            .setLabel("2")
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("3")
            .setLabel("3")
            .setStyle(ButtonStyle.Secondary),
        ),
      )


      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId("4")
            .setLabel("4")
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("5")
            .setLabel("5")
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("6")
            .setLabel("6")
            .setStyle(ButtonStyle.Secondary),
        ),
      )
        */
      .addSeparatorComponents((separator) => separator)
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`pots`)
            .setPlaceholder(`How many pots to send?`)
            .addOptions(
              new StringSelectMenuOptionBuilder()
                .setValue(`0`)
                .setLabel(`0 Offshore`)
                .setDescription(`(Leaving 6 in-shore)`),
              new StringSelectMenuOptionBuilder()
                .setValue(`1`)
                .setLabel(`1 Offshore`)
                .setDescription(`(Leaving 5 in-shore)`),
              new StringSelectMenuOptionBuilder()
                .setValue(`2`)
                .setLabel(`2 Offshore`)
                .setDescription(`(Leaving 4 in-shore)`),
              new StringSelectMenuOptionBuilder()
                .setValue(`3`)
                .setLabel(`3 Offshore`)
                .setDescription(`(Leaving 3 in-shore)`),
              new StringSelectMenuOptionBuilder()
                .setValue(`4`)
                .setLabel(`4 Offshore`)
                .setDescription(`(Leaving 2 in-shore)`),
              new StringSelectMenuOptionBuilder()
                .setValue(`5`)
                .setLabel(`5 Offshore`)
                .setDescription(`(Leaving 1 in-shore)`),
              new StringSelectMenuOptionBuilder()
                .setValue(`6`)
                .setLabel(`6 Offshore`)
                .setDescription(`(Leaving 0 in-shore)`),
            ),
        ),
      );
    const dayMsg = await interaction.channel.send({
      components: [dayContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    theGame.collector = dayMsg.createMessageComponentCollector({
      // componentType: ComponentType.Button,
      componentType: ComponentType.StringSelect,
      time: 30000,
    });
    theGame.collector.on(`collect`, async (i) => {
      if (!theGame.players.includes(i.user.id)) {
        i.reply({
          content: `${LarryEmoji.skull} You are not in this game.`,
          flags: MessageFlags.Ephemeral,
        });
      } else {
        if (i.customId !== `0`) {
          // for (let p = 0; p < parseInt(i.customId); p++) {
          for (let p = 0; p < parseInt(i.values[0]); p++) {
            theGame.playerResults[i.user.id][0][p] = true;
          }
        }
        const pDisplay = await displayUser(i.user.id, true);
        const sendContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${pDisplay} selected **${i.values[0]}** pot${i.values[0] !== `1` ? `s` : ``} offshore and **${6 - parseFloat(i.values[0])}** in-shore.`,
            ),
          );
        i.reply({
          components: [sendContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        setTimeout(() => {
          i.deleteReply();
        }, 7500);
      }
    });
    theGame.collector.on(`end`, async (c) => {
      // if they didn't click, lose money

      const finedPlayers = [];
      for (const player of theGame.players) {
        if (!c || !c.find((b) => b.user.id === player)) {
          finedPlayers.push(await displayUser(player, true));
          theGame.playerResults[player][1] =
            theGame.playerResults[player][1] - 50;
        }
      }
      if (finedPlayers.length > 0) {
        const fineContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `The following players did not select and have been fined **$50**\n> ${finedPlayers.join(`\n> `)}`,
            ),
          );
        await interaction.channel.send({
          components: [fineContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      }

      dayContainer.components.pop();
      dayContainer.components.pop();
      await dayMsg.edit({
        components: [dayContainer],
      });
      theGame.actualWeather = Math.floor(Math.random() * 5) + 1;
      const weatherIsBad =
        theGame.actualWeather > theGame.predictedWeather ? true : false;

      const weatherText = [];
      for (let w = 0; w < weather.length; w++) {
        if (w === theGame.actualWeather) {
          weatherText.push(`> ${LarryEmoji.larry_arrow} **${weather[w][0]}**`);
        } else {
          weatherText.push(`> -# ${weather[w][0]}`);
        }
      }

      if (theGame.currentDay >= 6) {
        for (const player of Object.keys(theGame.playerResults)) {
          theGame.playerResults[player][1] =
            theGame.playerResults[player][1] - 50;
        }
      }

      const dayText = [
        `### Day ${theGame.currentDay + 1}\n-# **Today's Weather**\n${weatherText.join(`\n`)}`,
        ``,
        theGame.currentDay < 6
          ? `-# **Top Players**`
          : `-# **Final Scores**\n-# (After all loans have been repaid)`,
      ];

      for (const player of Object.keys(theGame.playerResults)) {
        const offShore = theGame.playerResults[player][0].filter(
          (p) => p === true,
        );
        const inShore = theGame.playerResults[player][0].filter(
          (p) => p !== true,
        );

        if (!weatherIsBad) {
          theGame.playerResults[player][1] =
            theGame.playerResults[player][1] +
            inShore.length * gains.good[0] +
            offShore.length * gains.good[1];
        } else {
          theGame.playerResults[player][1] =
            theGame.playerResults[player][1] +
            inShore.length * gains.bad[0] +
            offShore.length * gains.bad[1];
        }

        // count how many are true
        // add/take winnings
        // count how many are false
        // add winnings
      }

      const sortablePlayers = Object.values(theGame.playerResults);
      sortablePlayers.sort((a, b) => b[1] - a[1]);
      for (const player of sortablePlayers.splice(0, 10)) {
        dayText.push(
          `\`$ ${zeroPad(Math.round(player[1]), 4)}\`${LarryEmoji.line_down}${await displayUser(player[3], false)}`,
        );
      }

      dayContainer = new ContainerBuilder()
        .setAccentColor(weather[theGame.actualWeather][1])
        .addSectionComponents((section) =>
          section
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(weather[theGame.actualWeather][2]),
            )
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(dayText.join(`\n`)),
            ),
        );

      await interaction.channel.send({
        components: [dayContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      if (theGame.currentDay < 6) {
        if (theGame.currentDay === 1) {
          // Lotto
          const cd = new Date();
          cd.setSeconds(cd.getSeconds() + 30);
          const lottoContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### Lotto Day!\nChoose a number. If it is drawn, you win **$100**\n\n-# _Time ends ${time(cd, `R`)}_`,
              ),
            )
            .addActionRowComponents((actionRow) =>
              actionRow.setComponents(
                new StringSelectMenuBuilder()
                  .setCustomId(`lotto`)
                  .setPlaceholder(`Select your winning number`)
                  .addOptions(
                    new StringSelectMenuOptionBuilder()
                      .setValue(`2`)
                      .setLabel(`2`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`3`)
                      .setLabel(`3`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`4`)
                      .setLabel(`4`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`5`)
                      .setLabel(`5`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`6`)
                      .setLabel(`6`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`7`)
                      .setLabel(`7`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`8`)
                      .setLabel(`8`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`9`)
                      .setLabel(`9`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`10`)
                      .setLabel(`10`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`11`)
                      .setLabel(`11`),
                    new StringSelectMenuOptionBuilder()
                      .setValue(`12`)
                      .setLabel(`12`),
                  ),
              ),
            );
          const lottoNumbers = {};

          const lottoMsg = await interaction.channel.send({
            components: [lottoContainer],
            flags: MessageFlags.IsComponentsV2,
          });
          theGame.collector = lottoMsg.createMessageComponentCollector({
            componentType: ComponentType.StringSelect,
            time: 30000,
          });
          theGame.collector.on(`collect`, async (i) => {
            if (!theGame.players.includes(i.user.id)) {
              i.reply({
                content: `${LarryEmoji.skull} You are not in this game.`,
                flags: MessageFlags.Ephemeral,
              });
            } else {
              await i.deferUpdate();
              lottoNumbers[i.user.id] = parseInt(i.values[0]);
            }
          });

          theGame.collector.on(`end`, async () => {
            // stuff
            lottoContainer.components.pop();
            lottoContainer.components[0].setContent(
              `### Lotto Day!\n# > ${LarryEmoji.dice_roll} ${LarryEmoji.dice_roll}`,
            );
            await lottoMsg.edit({
              components: [lottoContainer],
            });

            const lottoOne = Math.floor(Math.random() * 5) + 1;
            const lottoTwo = Math.floor(Math.random() * 5) + 1;
            const lottoNumbersSum = lottoOne + lottoTwo;
            const winners = Object.keys(lottoNumbers).filter(
              (p) => lottoNumbers[p] === lottoNumbersSum,
            );
            const winnerNames = [];
            for (const winner of winners) {
              winnerNames.push(await displayUser(winner, false));
              theGame.playerResults[winner][1] =
                theGame.playerResults[winner][1] + 100;
            }

            const diceEmojis = [
              LarryEmoji.skull,
              LarryEmoji.d1,
              LarryEmoji.d2,
              LarryEmoji.d3,
              LarryEmoji.d4,
              LarryEmoji.d5,
              LarryEmoji.d6,
            ];

            lottoContainer.components[0].setContent(
              `### Lotto Day!\n# > ${diceEmojis[lottoOne]} ${diceEmojis[lottoTwo]}\n\n-# **Winners:**\n> ${!winnerNames || winnerNames.length < 1 ? `Nobody` : winnerNames.join(`\n> `)}`,
            );
            await lottoMsg.edit({
              components: [lottoContainer],
            });
            theGame.timeout = setTimeout(startDay, 5000);
          });
        } else if (theGame.currentDay === 3) {
          // taxes due

          const lottoContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### Taxes Due!\nEveryone is charged **3%** tax on their winnings (provided they have any).`,
              ),
            );
          await interaction.channel.send({
            components: [lottoContainer],
            flags: MessageFlags.IsComponentsV2,
          });
          for (const player of Object.keys(theGame.playerResults)) {
            theGame.playerResults[player][1] =
              theGame.playerResults[player][1] > 50
                ? theGame.playerResults[player][1] -
                  ((theGame.playerResults[player][1] - 50) / 100) * 3
                : theGame.playerResults[player][1];
          }
          theGame.timeout = setTimeout(startDay, 5000);
        } else if (theGame.currentDay === 5) {
          // interest paid

          const lottoContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### Interest Paid!\nEveryone with more than $0 in their bank gain **5%** bonus interest.`,
              ),
            );

          await interaction.channel.send({
            components: [lottoContainer],
            flags: MessageFlags.IsComponentsV2,
          });
          for (const player of Object.keys(theGame.playerResults)) {
            theGame.playerResults[player][1] =
              theGame.playerResults[player][1] > 0
                ? theGame.playerResults[player][1] +
                  (theGame.playerResults[player][1] / 100) * 5
                : theGame.playerResults[player][1];
          }
          theGame.timeout = setTimeout(startDay, 5000);
        } else {
          theGame.timeout = setTimeout(startDay, 5000);
        }
      } else {
        const sortablePlayers = Object.values(theGame.playerResults);
        sortablePlayers.sort((a, b) => b[1] - a[1]);

        theGame.winners = [sortablePlayers[0][3]];
        const goContainer = await gameOverContainer(
          interaction,
          `### Game Over!\nThe winner is ${await displayUser(sortablePlayers[0][3], true)}`,
        );
        await interaction.channel.send({
          components: [goContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        endGame(interaction);
      }
    });
  };

  startDay();

  // players allocate pots (in-shore/off-shore)
  // roll for actual weather
  // if actual < predicted, bad weather & current Y
  // else good weather & current N

  // NO current - Inshore (2 / pot), Offshore (6/pot)
  // YES current - Inshore (4/pot), Offshore(-10/pot)

  // Tuesday lottery (everyone pick number between 2-12), winners get $100
  // Thursday taxes (pay 3% on current profits - opening profit)
  // Saturday interest (add 5%)
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`lobster`)
    .setDescription(`Start a game of Lobster Pots`)
    .setContexts(0)
    // setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`How many minutes before game starts?`)
        .setRequired(false),
    ),
  async execute(interaction) {
    sendHostMsg(interaction, startGame, {}, true);
  },
};
