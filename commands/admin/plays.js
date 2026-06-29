const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ContainerBuilder,
  AttachmentBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  time,
} = require(`discord.js`);
const { Games } = require(`inc/database`);
const { help } = require(`data/help`);
const { Op } = require(`sequelize`);
const {
  CategoryScale,
  Chart,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
} = require(`chart.js`);
const ChartJSTrendline = require(`chartjs-plugin-trendline`);
const Canvas = require(`@napi-rs/canvas`);
const logger = require(`inc/logger`);
const { dSort } = require(`inc/commonFunctions`);
const { LarryColours, LarryEmoji } = require("data/LarryImports");
const { testMode } = require("data/config");

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`plays`)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(0)
    .setDescription(`Game Play Stats`)
    .addStringOption((option) =>
      option
        .setName(`guild`)
        .setDescription(`Filter to a specific guild ID`)
        .setAutocomplete(true)
        .setRequired(false),
    ),
  async autocomplete(interaction) {
    const focusedValue = interaction.options.getFocused();

    const filtered = interaction.client.guilds.cache.filter((c) =>
      c.name.toLowerCase().includes(focusedValue.toLowerCase()),
    );
    const options = filtered.length > 20 ? filtered.slice(0, 20) : filtered;

    await interaction.respond(
      options.map((choice) => ({
        name: choice.name, // Only return first 20 characters
        value: choice.id, // Value will always be a number so should be small enough
      })),
    );
  },
  async execute(interaction) {
    const response = await interaction.deferReply({ withResponse: true });
    let displayType = `all`;
    let displayGuild = null;
    const startDate = new Date();
    startDate.setFullYear(startDate.getFullYear() - 1);

    const theWhere = {
      UpdatedAt: {
        [Op.gt]: startDate,
      },
    };
    if (interaction.options.getString(`guild`)) {
      theWhere.guild_id = interaction.options.getString(`guild`);
      displayGuild = interaction.options.getString(`guild`);
    }

    const allGames = await Games.findAll({
      where: theWhere,
      order: [[`createdAt`, `DESC`]],
    });
    const attachments = [];

    const getChartContainer = async (showMenus = true) => {
      const months = [
        `Jan`,
        `Feb`,
        `Mar`,
        `Apr`,
        `May`,
        `Jun`,
        `Jul`,
        `Aug`,
        `Sep`,
        `Oct`,
        `Nov`,
        `Dec`,
      ];
      const gameCounts = {};
      for (const game of allGames) {
        if (displayType === `all` || displayType === game.game) {
          const month = new Date(game.updatedAt);
          gameCounts[months[month.getMonth()]] = !gameCounts[
            months[month.getMonth()]
          ]
            ? 1
            : gameCounts[months[month.getMonth()]] + 1;
        }
      }

      Chart.register([
        CategoryScale,
        LineController,
        LineElement,
        LinearScale,
        PointElement,
        ChartJSTrendline,
      ]);

      const canvas = Canvas.createCanvas(400, 300);
      const context = canvas.getContext(`2d`);

      const chart = new Chart(context, {
        type: `line`,
        data: {
          labels: Object.keys(gameCounts),
          datasets: [
            {
              label: `# of Plays`,
              data: Object.values(gameCounts),
              borderColor: `rgb(52,166,244)`,
              trendlineLinear: {
                colorMin: "red",
                colorMax: "green",
                lineStyle: "dashed",
                width: 2,
              },
            },
          ],
        },

        options: {
          devicePixelRatio: 1, // Important for consistent buffer sizing
          animation: false, // Disable for instant rendering
        },
      });
      if (attachments.length > 0) {
        attachments.pop();
      }
      attachments.push(
        new AttachmentBuilder(canvas.toBuffer(`image/png`), {
          name: `chart.png`,
        }),
      );
      chart.destroy();

      const textContent = [
        `### Plays by Month${!displayGuild ? `` : ` (${interaction.client.guilds.cache.get(displayGuild)?.name || `Unknown Guild`})`}`,
        !allGames || allGames.length < 1
          ? `No data.`
          : `-# Last play: ${time(allGames.filter((g) => displayType === `all` || displayType === g.game)[0].createdAt, `D`)}`,
      ];

      const returnContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.admin)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(textContent.join(`\n`)),
        )
        .addMediaGalleryComponents((mediaGallery) =>
          mediaGallery.addItems((mediaGalleryItem) =>
            mediaGalleryItem.setURL(`attachment://chart.png`),
          ),
        );

      const menuOptions = [];
      const games = Object.keys(help).filter(
        (g) => !help[g].active || help[g].active !== false,
      );

      const aCommands = await interaction.client.application.commands.fetch();

      const cmds = aCommands.filter(
        (c) => games.includes(c.name) && help[c.name].active !== false,
      );

      const sortable = [];
      for (const cmd of cmds) {
        sortable.push([cmd[1].name, cmd]);
      }
      sortable.sort((a, b) => {
        return dSort(a[0], b[0]);
      });
      for (const item of sortable) {
        const cmd = item[1];

        if (
          help[cmd[1].name] &&
          (!help[cmd[1].name].active || help[cmd[1].name].active !== false)
        ) {
          const option = new StringSelectMenuOptionBuilder()
            .setValue(cmd[1].name)
            .setLabel(help[cmd[1].name].nicename)
            .setDefault(displayType === cmd[1].name ? true : false);

          if (LarryEmoji[`game_${cmd[1].name}`]) {
            option.setEmoji(LarryEmoji[`game_${cmd[1].name}`]);
          }
          menuOptions.push(option);
        }
      }

      let addAll = true;
      let m = 0;
      while (menuOptions.length > 0) {
        const optionsToAdd = menuOptions.splice(0, 20);
        if (addAll) {
          optionsToAdd.unshift(
            new StringSelectMenuOptionBuilder()
              .setValue(`all`)
              .setLabel(`All Games`)
              .setDefault(displayType === `all` ? true : false),
          );
          addAll = false;
        }

        const gameMenu = new StringSelectMenuBuilder()
          .setCustomId(`select_game_${m}`)
          .setPlaceholder(`Individual Game options`)
          .setDisabled(showMenus && showMenus === true ? false : true)
          .addOptions(optionsToAdd);
        returnContainer.addActionRowComponents((actionRow) =>
          actionRow.setComponents(gameMenu),
        );
        m++;
      }

      return returnContainer;
    };

    let chartContainer = await getChartContainer();

    try {
      await interaction.followUp({
        files: attachments,
        flags: MessageFlags.IsComponentsV2,
        components: [chartContainer],
      });
      const { message } = response.resource;

      const collectorFilter = (i) => i.user.id === interaction.user.id;
      const collector = message.createMessageComponentCollector({
        collectorFilter,
        time: !testMode ? 120000 : 30000,
      });

      collector.on(`collect`, async (i) => {
        // stuff
        await i.deferUpdate();
        displayType = i.values[0];
        chartContainer = await getChartContainer();
        await interaction.editReply({
          files: attachments,
          components: [chartContainer],
        });
      });
      collector.on(`end`, async () => {
        chartContainer = await getChartContainer(false);
        await interaction.editReply({
          files: attachments,
          components: [chartContainer],
        });
      });
    } catch (e) {
      logger.error(e, `Chart error`);
      // await interaction.editReply({ content: `An error occurred.` });
    }
  },
};
