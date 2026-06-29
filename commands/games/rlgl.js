const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  TextDisplayBuilder,
  MessageFlags,
  ButtonStyle,
  ComponentType,
  time,
  ContainerBuilder,
} = require(`discord.js`);
const {
  sendHostMsg,
  endGame,
  displayUser,
  gameOverContainer,
  shuffle,
} = require(`inc/commonFunctions`);
const { PremiumGuilds } = require(`inc/database`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`rlgl`)
    .setDescription(`Start a game of Red Light Green Light`)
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
        .setName(`blue_light`)
        .setDescription(`Add a 'Blue Light' button (default true)`)
        .setRequired(false),
    )
    .addStringOption((option) =>
      option
        .setName(`no_light`)
        .setDescription(`Add 'No Light' rounds (default no-button)`)
        .setRequired(false)
        .addChoices(
          {
            name: `Button`,
            value: `button`,
          },
          {
            name: `No Button`,
            value: `no_button`,
          },
          {
            name: `None`,
            value: `off`,
          },
        ),
    )
    .addBooleanOption((option) =>
      option
        .setName(`move_buttons`)
        .setDescription(`Buttons won't stay in the same place (default false)`)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`chaos_buttons`)
        .setDescription(`Looks can be deceiving (default false)`),
    ),
  async execute(interaction) {
    const partner = await PremiumGuilds.findOne({
      where: { guild_id: interaction.guild.id, end_datetime: null },
    });
    await sendHostMsg(
      interaction,
      startGame,
      {
        blue_light:
          interaction.options && interaction.options.getBoolean(`blue_light`)
            ? interaction.options.getBoolean(`blue_light`)
            : true,
        no_light:
          interaction.options && interaction.options.getString(`no_light`)
            ? interaction.options.getString(`no_light`)
            : `no_button`,
        move_buttons:
          interaction.options && interaction.options.getBoolean(`move_buttons`)
            ? interaction.options.getBoolean(`move_buttons`)
            : false,
        chaos_buttons:
          interaction.options && interaction.options.getBoolean(`chaos_buttons`)
            ? interaction.options.getBoolean(`chaos_buttons`)
            : true,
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
  theGame.allowEvent =
    !partner || (partner && partner.event_games == true) ? true : false;
  theGame.blue_button =
    !interaction.options ||
    !interaction.options.getBoolean(`blue_button`) ||
    interaction.options.getBoolean(`blue_button`) !== false
      ? true
      : false;
  theGame.chaos_buttons =
    !interaction.options ||
    !interaction.options.getBoolean(`chaos_buttons`) ||
    interaction.options.getBoolean(`chaos_buttons`) !== true
      ? false
      : true;
  theGame.no_light =
    !interaction.options || !interaction.options.getString(`no_light`)
      ? `no_button`
      : interaction.options.getString(`no_light`);
  theGame.move_buttons =
    !interaction.options ||
    !interaction.options.getBoolean(`move_buttons`) ||
    interaction.options.getBoolean(`move_buttons`) !== true
      ? false
      : true;

  theGame.activePlayers = {
    red: [],
    green: [],
    blue: [],
    no: [],
  };
  theGame.allowPlayers = theGame.players.length;
  theGame.allowTime = 10;
  theGame.blueLight = false;
  theGame.squidGame = false;
  theGame.noLightButton = false;
  theGame.theme = `default`;
  theGame.eliminated = [];
  theGame.round = 0; // Start at 0 as it will add 1 each round
  theGame.currentColour = `red`;
  theGame.winners = [];
  for (let i = 0; i < theGame.players.length; i++) {
    theGame.activePlayers.red.push(theGame.players[i]);
  }

  doRedLightGreenLight(interaction);
};

const doRedLightGreenLight = async (interaction) => {
  const theChannel = interaction.channel;
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  const theColours = [`red`, `green`];
  theGame.round++; // Increase teh round numer
  theGame.eliminated[theGame.round] = []; // Create new array for eliminated players
  const selected = []; // These are the players who either clicked the correct button, or any button when no light.
  if (theGame.blue_light) {
    theColours.push(`blue`); // Push blue if not SS
  }
  if (theGame.no_light !== `off`) {
    // push the round. don't worry about button yet
    theColours.push(`no`); // push no only if not SS
  }

  let newColourInt = Math.floor(Math.random() * theColours.length);
  newColourInt =
    newColourInt == theColours.length ? newColourInt - 1 : newColourInt; // Just in case

  const newColour = theColours[newColourInt];
  let buttonStyles = [
    ButtonStyle.Danger,
    ButtonStyle.Success,
    ButtonStyle.Primary,
    ButtonStyle.Secondary,
  ];
  buttonStyles = !theGame.chaos_buttons ? buttonStyles : shuffle(buttonStyles);
  let theButtons = [
    new ButtonBuilder()
      .setCustomId(`red`)
      .setLabel(`Red Light`)
      .setStyle(buttonStyles[0])
      .setEmoji(
        !theGame.allowEvent || !interaction.client.activeEvents.has(`christmas`)
          ? LarryEmoji.red
          : `🎅`,
      ),
    new ButtonBuilder()
      .setCustomId(`green`)
      .setLabel(`Green Light`)
      .setStyle(buttonStyles[1])
      .setEmoji(
        !theGame.allowEvent || !interaction.client.activeEvents.has(`christmas`)
          ? LarryEmoji.green
          : `🎄`,
      ),
  ];

  if (theGame.blue_button) {
    theButtons.push(
      new ButtonBuilder()
        .setCustomId(`blue`)
        .setLabel(`Blue Light`)
        .setStyle(buttonStyles[2])
        .setEmoji(
          !theGame.allowEvent ||
            !interaction.client.activeEvents.has(`christmas`)
            ? LarryEmoji.blue
            : `❄️`,
        ),
    );
  }
  if (theGame.no_light === `button`) {
    theButtons.push(
      new ButtonBuilder()
        .setCustomId(`no`)
        .setLabel(`No Light`)
        .setEmoji(
          !theGame.allowEvent ||
            !interaction.client.activeEvents.has(`christmas`)
            ? LarryEmoji.black
            : `🦌`,
        )
        .setStyle(buttonStyles[3]),
    );
  }
  theButtons = theGame.move_buttons ? shuffle(theButtons) : theButtons;
  const playButtons = new ActionRowBuilder().addComponents(theButtons);

  /* Continue until there is only 1 player left */
  let theLabel = newColour == `red` ? `Red` : `Green`;
  theLabel = newColour == `no` ? `No` : theLabel;
  theLabel = newColour == `blue` ? `Blue` : theLabel;
  const embedColor = newColour == `no` ? `NotQuiteBlack` : theLabel;
  const countdown = new Date();
  countdown.setSeconds(countdown.getSeconds() + theGame.allowTime);
  const rgContainer = new ContainerBuilder()
    .setAccentColor(LarryColours[embedColor])
    .addTextDisplayComponents(
      new TextDisplayBuilder({
        content: `### ${theLabel} light!`,
      }),
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder({ content: `-# ${time(countdown, `R`)}` }),
    )
    .addActionRowComponents(playButtons);

  // const rgEmbed = new EmbedBuilder()
  //  .setColor(embedColor)
  //  .setTitle(`${theLabel} light!`);
  const rgMsg = await theChannel.send({
    // embeds: [rgEmbed],
    // components: [playButtons],
    components: [rgContainer],
    flags: MessageFlags.IsComponentsV2,
  });
  const colourFilter = (i) =>
    theGame[theGame.currentColour].includes(i.user.id);

  theGame.collector = await rgMsg.createMessageComponentCollector({
    colourFilter, // This should stop those not in the game clicking
    componentType: ComponentType.Button,
    time: theGame.allowTime * 1000,
  });
  theGame.collector.on(`collect`, async (i) => {
    if (
      !theGame.activePlayers[theGame.currentColour].includes(i.user.id) ||
      (newColour == `no` && selected.includes(i.user.id))
    ) {
      // They're not in the game, or they've already clicked a button in "no light"
      await i.reply({
        content: `💀 You are not in the game!`,
        flags: MessageFlags.Ephemeral,
      });
    } else if (newColour == `no` && theGame.no_light === `no_button`) {
      // they've clicked a button, but they shouldn't have, they're out
      selected.push(i.user.id);
      await i.reply({
        content: `${LarryEmoji.skull} Uh oh! I said NO light... You're out.`,
        flags: MessageFlags.Ephemeral,
      });
    } else if (i.customId !== newColour) {
      // They've clicked the wrong button. doesn't do anything except slows them down
      await i.reply({
        content: `${LarryEmoji.skull} Oops! wrong button. Try again.`,
        flags: MessageFlags.Ephemeral,
      });
    } else if (selected.length == theGame.allowPlayers) {
      // We've already reached allowed number of players
      await i.reply({
        content: `${LarryEmoji.skull} Too slow!`,
        flags: MessageFlags.Ephemeral,
      });
    } else {
      // They clicked the right button.
      selected.push(i.user.id);
      await i.reply({
        content: `${LarryEmoji.check} You survived... lucky!`,
        flags: MessageFlags.Ephemeral,
      });
    }
  });

  theGame.collector.on(`end`, async () => {
    rgContainer.components.pop();
    rgContainer.components.pop();
    // remove the time and buttons
    await rgMsg.edit({
      components: [rgContainer],
    });

    // All stored clicks are in "selected"
    const keepPlayers = [];
    theGame.eliminated[theGame.round] = {
      light: newColour,
      eliminated: [],
    };

    if (newColour == `no` && theGame.no_light === `no_button`) {
      /* It's no light, so anyone selected is out, everyone else stays in */

      theGame.activePlayers[theGame.currentColour].forEach((player) => {
        // If they're included, then they're out
        if (!selected.includes(player)) {
          keepPlayers.push(player);
        } else {
          theGame.eliminated[theGame.round].eliminated.push(player);
        }
      });
    } else {
      /* Only include those who were selected, if they weren't selected they're out */
      theGame.activePlayers[theGame.currentColour].forEach((player) => {
        if (!selected.includes(player)) {
          theGame.eliminated[theGame.round].eliminated.push(player);
        } else {
          keepPlayers.push(player);
        }
      });
    }
    theGame.activePlayers[theGame.currentColour] = [];
    theGame.activePlayers[newColour] = keepPlayers;
    theGame.currentColour = newColour;
    if (theGame.activePlayers[newColour].length > 1) {
      theGame.allowPlayers = theGame.activePlayers[newColour].length - 1;
      theGame.allowTime = theGame.allowTime > 2 ? theGame.allowTime - 1 : 2; // Reduce the time to click
      const noLightText = `${LarryEmoji.skull} __${
        theGame.eliminated[theGame.round].eliminated.length
      }__ ${
        theGame.eliminated[theGame.round].eliminated.length == 1
          ? `was`
          : `were`
      } eliminated.\n`;

      rgContainer.addTextDisplayComponents(
        new TextDisplayBuilder({
          content: `${noLightText}😅 __${
            theGame.activePlayers[newColour].length
          }__ player${
            theGame.activePlayers[newColour].length > 1 ? `s` : ``
          } remaining.`,
        }),
      );
      await rgMsg.edit({
        components: [rgContainer],
      });
      doRedLightGreenLight(interaction);
    } else {
      await rgMsg.edit({
        components: [rgContainer],
      });

      const gameoverContainer = await gameOverContainer(
        interaction,
        theGame.activePlayers[newColour].length > 0
          ? `🎉 **The Red Light/Green Light winner is ${
              theGame.activePlayers[newColour].length == 1
                ? await displayUser(theGame.activePlayers[newColour][0], true)
                : `NOBODY`
            } !** 🎉`
          : `There was no winner.`,
      );

      const scores = [];
      const theWinner =
        theGame.activePlayers[newColour].length == 1
          ? theGame.activePlayers[newColour][0]
          : ``;
      if (theGame.activePlayers[newColour].length == 1) {
        theGame.winners.push(theWinner);
        scores.push([theWinner, theGame.round + 2]);
      }

      // There were more players, so we need to add their results too
      gameoverContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`**The results were as follows:**`),
      );

      const resultLines = [];

      const players = [];

      for (const roundNum in theGame.eliminated) {
        let roundNumSpace = roundNum < 10 ? `    ` : `   `;
        roundNumSpace = roundNum > 99 ? `  ` : roundNumSpace;
        let roundIcon;

        if (
          !theGame.allowEvent ||
          !interaction.client.activeGames.has(`christmas`)
        ) {
          roundIcon =
            theGame.eliminated[roundNum].light == `green` ? `🟢` : `🔴`;
          roundIcon =
            theGame.eliminated[roundNum].light == `blue` ? `🔵` : roundIcon;
          roundIcon =
            theGame.eliminated[roundNum].light == `no` ? `⚫` : roundIcon;
        } else {
          roundIcon =
            theGame.eliminated[roundNum].light == `green` ? `🎄` : `🎅`;
          roundIcon =
            theGame.eliminated[roundNum].light == `blue` ? `❄️` : roundIcon;
          roundIcon =
            theGame.eliminated[roundNum].light == `no` ? `🦌` : roundIcon;
        }

        const theLine = [`> -# \`${roundNum}${roundNumSpace}\`${roundIcon}`];
        if (theGame.eliminated[roundNum].eliminated.length > 0) {
          for (const player of theGame.eliminated[roundNum].eliminated) {
            players.push(player);
            theLine.push(await displayUser(player));
            scores.push([player, roundNum]);
          }
        } else {
          theLine.push(`Nobody`);
        }

        resultLines[roundNum] = theLine.join(` `);
      }

      resultLines.reverse();

      // paginage
      let currentPage = 0;
      const pages = [[]];
      for (const resultLine of resultLines) {
        if (pages[currentPage].length >= 20) {
          pages.push([]);
          currentPage++;
        }
        pages[currentPage].push(resultLine);
      }

      for (const page of pages) {
        gameoverContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `> -# \`Round\`⚪\`Eliminated Players\`\n${page.join(`\n`)}`,
          ),
        );
      }

      await theChannel.send({
        components: [gameoverContainer],
        flags: MessageFlags.IsComponentsV2,
      });
      scores.sort((a, b) => {
        return a[1] - b[1];
      });
      endGame(interaction);
    }
  });
};
