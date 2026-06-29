/**
 * SPLIT OR STEEL
 * Concept from TSTOU
 *
 * - Start a giveaway to join
 * - Offer a prize of <number> <prize>
 * - After <time> seconds, select 2 people
 * - Have 2 buttons. Split or Steal (30 minutes to choose)
 * - If they both split, then they get half of <number> each.
 * - If they both steal, they get nothing
 * - If one person steals, they get all
 */

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  MessageFlags,
  ActionRowBuilder,
  time,
} = require(`discord.js`);
const { displayUser, sendHostMsg, endGame, gameOverEmbed } = require(
  `inc/commonFunctions.js`,
);

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  const buttons = {
    split: new ButtonBuilder()
      .setStyle(ButtonStyle.Secondary)
      .setCustomId(`sos_split`)
      .setLabel(`Split`)
      .setEmoji(`🤝`),
    steal: new ButtonBuilder()
      .setStyle(ButtonStyle.Secondary)
      .setCustomId(`sos_steal`)
      .setLabel(`Steal`)
      .setEmoji(`😈`),
  };
  // Add the end of collector, select 2 people
  const playerOne = Math.floor(Math.random() * theGame.players.length);
  let playerTwo = Math.floor(Math.random() * theGame.players.length);
  while (playerOne === playerTwo) {
    // Stop it selecting same person
    playerTwo = Math.floor(Math.random() * theGame.players.length);
  }
  const cd = new Date();
  cd.setSeconds(cd.getSeconds() + 30);
  // Post choices
  const updatedMsg = [
    `Select your options.`,
    `Click **SPLIT** if you want to share the prize.`,
    `Click **STEAL** if you are feeling greedy and want it all.`,
    ``,
    `Ends ${time(cd, `R`)}`,
  ];

  const sosEmbed = new EmbedBuilder()
    .setColor(`#598baf`)
    .setDescription(updatedMsg.join(`\n`));
  const updatedRow = new ActionRowBuilder().addComponents(
    buttons.split,
    buttons.steal,
  );
  const newResponse = await interaction.channel.send({
    content: `${await displayUser(
      theGame.players[playerOne],
      true,
    )} and ${await displayUser(theGame.players[playerTwo], true)}`,
    embeds: [sosEmbed],
    components: [updatedRow],
  });
  // Start a new collector

  theGame.collector = newResponse.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: 30000,
  });
  const playerSelections = {};

  theGame.collector.on(`collect`, async (i) => {
    if (
      i.user.id !== theGame.players[playerOne] &&
      i.user.id !== theGame.players[playerTwo]
    ) {
      // It's not their turn
      i.reply({
        content: `You're not in the game!`,
        flags: MessageFlags.Ephemeral,
      });
    } else {
      const playerNum = theGame.players[playerOne] == i.user.id ? 1 : 2;
      const instead = playerSelections[playerNum] ? ` instead` : ``;
      playerSelections[playerNum] =
        i.customId === `sos_split` ? `SPLIT` : `STEAL`;

      i.reply({
        content: `You selected **${
          i.customId === `sos_split` ? `SPLIT` : `STEAL`
        }**${instead}.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  });

  theGame.collector.on(`end`, async () => {
    newResponse.edit({ components: [] });
    // Determine result
    const resultMsg = [`The results are in!`];
    if (!playerSelections[1] && !playerSelections[2]) {
      // nobody clicked, they get nothing.
      resultMsg.push(
        `${await displayUser(theGame.players[playerOne])} did not click`,
      );
      resultMsg.push(
        `${await displayUser(theGame.players[playerTwo])} did not click`,
      );
      resultMsg.push(`They both get nothing. What a disappointment.`);
    } else if (
      playerSelections[1] == `STEAL` &&
      playerSelections[2] == `STEAL`
    ) {
      // Both steal, they get nothing
      resultMsg.push(
        `${await displayUser(theGame.players[playerOne])} selected ||STEAL||`,
      );
      resultMsg.push(
        `${await displayUser(theGame.players[playerTwo])} selected ||STEAL||`,
      );
      resultMsg.push(
        `They both get nothing. That's what happens when you're greedy.`,
      );
    } else if (
      playerSelections[1] == `SPLIT` &&
      playerSelections[2] == `SPLIT`
    ) {
      // Both split, they share
      resultMsg.push(
        `${await displayUser(theGame.players[playerOne])} selected ||SPLIT||`,
      );
      resultMsg.push(
        `${await displayUser(theGame.players[playerTwo])} selected ||SPLIT||`,
      );
      resultMsg.push(
        `Aww, thats nice. They both get ${Math.floor(
          interaction.options.getInteger(`prize_amount`) / 2,
        )} ${interaction.options.getString(`prize_item`)}.`,
      );
    } else if (
      playerSelections[1] == `SPLIT` &&
      playerSelections[2] == `STEAL`
    ) {
      // Player 2 stole, they get all
      resultMsg.push(
        `${await displayUser(theGame.players[playerOne])} selected ||SPLIT||`,
      );
      resultMsg.push(
        `${await displayUser(theGame.players[playerTwo])} selected ||STEAL||`,
      );
      resultMsg.push(
        `${await displayUser(
          theGame.players[playerTwo],
          true,
        )} gets ${interaction.options.getInteger(
          `prize_amount`,
        )} ${interaction.options.getString(`prize_item`)}.`,
      );
    } else if (
      playerSelections[1] == `STEAL` &&
      playerSelections[2] == `SPLIT`
    ) {
      // Player 1 stole, they get all
      resultMsg.push(
        `${await displayUser(theGame.players[playerOne])} selected ||STEAL||`,
      );
      resultMsg.push(
        `${await displayUser(theGame.players[playerTwo])} selected ||SPLIT||`,
      );
      resultMsg.push(
        `${await displayUser(
          theGame.players[playerOne],
          true,
        )} gets ${interaction.options.getInteger(
          `prize_amount`,
        )} ${interaction.options.getString(`prize_item`)}.`,
      );
    } else {
      // Not sure what happened here
      resultMsg.push(`I could not determine a result.`);
    }
    const goEmbed = await gameOverEmbed(interaction);
    goEmbed.setDescription(resultMsg.join(`\n`));
    // Add author
    interaction.channel.send({
      embeds: [goEmbed],
    });

    endGame(interaction);
  });
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`sos`)
    .setDescription(
      `Start a game of SPLIT or STEAL. Use your own reward system (eg. XP) as prizes.`,
    )
    .setContexts(0)
    .addStringOption((option) =>
      option
        .setName(`prize_item`)
        .setDescription(`What is the prize item?`)
        .setRequired(true),
    )

    .addIntegerOption((option) =>
      option
        .setName(`prize_amount`)
        .setDescription(`The amount of the prize`)
        .setRequired(true)
        .setMinValue(0),
    )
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
    sendHostMsg(interaction, startGame, {
      prize_amount: interaction.options.getInteger(`prize_amount`),
      prize_item: interaction.options.getString(`prize_item`),
    });
  },
};
