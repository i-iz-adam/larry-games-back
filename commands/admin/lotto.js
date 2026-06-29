const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require(
  `discord.js`,
);
const { LarryEmoji } = require("data/LarryImports");
const { LottoDraws } = require(`inc/database`);
const {
  createLottoDraw,
  sendLottoMsg,
  stopLottoDraw,
  processLottoDraw,
  getLottoHistory,
} = require(`inc/lottoManager`);
const { Op } = require(`sequelize`);

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`lotto`)
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(0)
    .setDescription(`Larry Lotto`)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`start`)
        .setDescription(`Start Lotto`)
        .addRoleOption((role) =>
          role
            .setName(`ping_role`)
            .setDescription(`Role to ping for draws`)
            .setRequired(false),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName(`stop`).setDescription(`Stop Lotto`),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName(`history`).setDescription(`View History`),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName(`force`).setDescription(`Force start draw`),
    ),
  async execute(interaction) {
    await interaction.deferReply();
    if (interaction.options.getSubcommand() === `start`) {
      const currentDraw = await LottoDraws.findOne({
        where: {
          channel_id: interaction.channel.id,
          draw_datetime: {
            [Op.gt]: new Date(),
          },
          numbers: null,
        },
      });

      if (!currentDraw) {
        // create draw
        await interaction.followUp({
          content: `Creating...`,
          flags: MessageFlags.Ephemeral,
        });
        createLottoDraw(interaction);
        const response = await interaction.fetchReply();
        await response.delete();
      } else {
        // send a new message
        await interaction.followUp({
          content: `Re-sending message...`,
          flags: MessageFlags.Ephemeral,
        });

        sendLottoMsg(interaction);
        const response = await interaction.fetchReply();
        await response.delete();
      }
    } else if (interaction.options.getSubcommand() === `stop`) {
      const currentDraw = await LottoDraws.findOne({
        where: {
          channel_id: interaction.channel.id,
          draw_datetime: {
            [Op.gt]: new Date(),
          },
        },
      });

      if (!currentDraw) {
        await interaction.reply({
          content: `${LarryEmoji.skull} There is no lotto game here.`,
          flags: MessageFlags.Ephemeral,
        });
      } else {
        // stop the draw
        stopLottoDraw(interaction, currentDraw);
      }
    } else if (interaction.options.getSubcommand() === `force`) {
      const currentDraw = await LottoDraws.findOne({
        where: {
          channel_id: interaction.channel.id,
          draw_datetime: {
            [Op.gt]: new Date(),
          },
          numbers: null,
        },
      });
      if (!currentDraw) {
        await interaction.followUp(`Draw not found.`);
        const response = await interaction.fetchReply();
        setTimeout(() => response.delete(), 5000);
      } else {
        await interaction.followUp({
          content: `Starting draw...`,
          flags: MessageFlags.Ephemeral,
        });

        processLottoDraw(interaction.client, currentDraw.id);
        const response = await interaction.fetchReply();
        await response.delete();
      }
    } else {
      // history
      getLottoHistory(interaction);
    }
  },
};
