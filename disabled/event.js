const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  time,
  ContainerBuilder,
  ButtonStyle,
  ComponentType,
  ButtonBuilder,
} = require(`discord.js`);

const { zeroPad, displayUser } = require(`inc/commonFunctions.js`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const { LarryEvent } = require(`inc/database.js`);
const { testMode } = require("data/config");

module.exports = {
  inTesting: true,
  premiumCommand: true,
  data: new SlashCommandBuilder()
    .setName(`event`)
    .setDescription(`Track wins and plays of Larry for server events.`)
    .setContexts(0)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  async execute(interaction) {
    await interaction.deferReply();
    const currentEvent = await LarryEvent.findOne({
      where: { guild_id: interaction.guild.id, end_datetime: null },
    });
    const now = new Date();
    const eventContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `# Game Event\n-# **In: ${interaction.guild.name}**`,
        ),
      )
      .addSeparatorComponents((separator) => separator);

    if (!currentEvent) {
      // show message with start button
      interaction.client.application.commands
        .fetch()
        .then(async (aCommands) => {
          const welcomeText = [
            `### There is no current event.`,
            `Press "Start" to begin a new event.`,
            `Events track games until "Stop" is pressed.`,
            `Points will automatically be awarded for:`,
            `> \`Winning (1 player):  \` **3 points**`,
            `> \`Winning (2+ players):\` **2 points (each)**`,
            `> \`Participating:       \` **1 point**`,
            `> \`Clicking GG:         \` **1 point**`,
            `Use the </event:${aCommands.findKey(
              (c) => c.name == `event`,
            )}> command at any time to view the event leaderboard.`,
          ];

          eventContainer.addSectionComponents((section) =>
            section

              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(welcomeText.join(`\n`)),
              )
              .setButtonAccessory((button) =>
                button
                  .setCustomId(`start_event`)
                  .setLabel(`Start`)
                  .setStyle(ButtonStyle.Success),
              ),
          );
        });
    } else {
      // show leaderboard with stop button

      const start = new Date(currentEvent.start_datetime);

      // data should be displayed as { user_id: score }
      // we will sort it manually

      const sortable = [];
      const scoreLines = [`-# Started: ${time(start, `R`)}`, `>>> **Scores**`];
      if (!currentEvent.data) {
        scoreLines.push(`No Data`);
      } else {
        for (const player of Object.keys(currentEvent.data)) {
          sortable.push([player, currentEvent.data[player]]);
        }

        sortable.sort((a, b) => {
          return b[1] - a[1];
        }); // Sort the values, highest will be on top

        // Check for multiple winners
        const theWinners = [sortable[0][0]];

        let i = 1;
        if (sortable.length > 1) {
          while (sortable[i] && sortable[0][1] == sortable[i][1]) {
            theWinners.push(sortable[i][0]);
            i++;
          }
        }

        for (let k = 0; k < 20 && k < sortable.length; k++) {
          const s = sortable[k];
          try {
            scoreLines.push(
              `${k === 0 ? LarryEmoji.first : ``}${k === 1 ? LarryEmoji.second : ``}${k === 2 ? LarryEmoji.third : ``} \`${zeroPad(s[1], 5)}\` ${await displayUser(s[0])}`,
            );
          } catch (sErr) {
            logger.warn(sErr);
          }
        }
      }
      eventContainer
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(scoreLines.join(`\n`)),
        )
        .addSeparatorComponents((separator) => separator)
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(
            new ButtonBuilder()
              .setCustomId(`stop_event`)
              .setLabel(`Stop`)
              .setStyle(ButtonStyle.Danger),
          ),
        );
    }

    await interaction.followUp({
      components: [eventContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    const response = await interaction.fetchReply();

    const collector = await response.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: !testMode ? 120000 : 10000,
    });

    collector.on(`collect`, async (i) => {
      // stuff
      if (i.user.id !== interaction.user.id) {
        i.reply({
          content: `You cannot use this.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      // await i.deferUpdate();

      if (i.customId === `start_event`) {
        // start

        const replyContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.default)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(`Event started!`),
          );

        await LarryEvent.create({
          guild_id: interaction.guild.id,
          host_user_id: interaction.user.id,
          start_datetime: now.getTime(),
        });

        await i.reply({
          components: [replyContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else if (i.customId === `stop_event`) {
        // stop

        // Stop the event and post the final leaderboard
        await currentEvent.update({ end_datetime: now.getTime() });

        const replyContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.default)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(`Event stopped!`),
          );
        await i.reply({
          components: [replyContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      }

      collector.stop();
    });

    collector.on(`end`, async (c) => {
      // other stuff
      if (!currentEvent) {
        // if start button, we want to disable
        eventContainer.components[2].accessory.setDisabled(true);
      } else {
        // if stop button, we can delete
        eventContainer.components.pop();
      }
      await interaction.editReply({ components: [eventContainer] });
    });
  },
};
