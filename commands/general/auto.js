const { SlashCommandBuilder, PermissionFlagsBits } = require(`discord.js`);
const { scheduleGame, getScheduledGame } = require(`inc/autoGames`);
const { AutoGames, PremiumGuilds } = require(`inc/database`);
const { LarryEmoji } = require(`data/LarryImports`);
const { roles, supportGuildId, botAdmins, botStaff, urls, testMode } = require(
  `data/config`,
);

module.exports = {
  premiumCommand: true,
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`auto`)
    .setDescription(`Auto game scheduler`)
    .setContexts(0)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`schedule`)
        .setDescription(`Schedule a game`)
        .addStringOption((option) =>
          option
            .setName(`game`)
            .setDescription(`The game to schedule`)
            .setRequired(true)
            .addChoices(
              { name: `Dice Attack`, value: `attack` },
              { name: `Larry's Last Stand`, value: `ls` },
            ),
        )
        .addIntegerOption((option) =>
          option
            .setName(`players`)
            .setDescription(
              `How many players should join before start (optional)`,
            )
            .setMinValue(!testMode ? 10 : 1)
            .setMaxValue(50),
        )
        .addStringOption((option) =>
          option
            .setName(`time_schedule`)
            .setDescription(
              `How long should pass before starting the game (can be in m or h. eg 30m or 24h) (optional)`,
            ),
        )
        .addRoleOption((option) =>
          option
            .setName(`notify_role`)
            .setDescription(`Role to notify on new games (optional)`),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName(`cancel`).setDescription(`Cancel a schedule`),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  async execute(interaction) {
    await interaction.deferReply();

    const partner = await PremiumGuilds.findOne({
      where: { guild_id: interaction.guild.id, end_datetime: null },
    });

    const larryLand = await interaction.client.guilds.cache.get(supportGuildId);

    const supportMember = await larryLand.members
      .fetch(interaction.user.id)
      .catch(() => {
        // not a member
      });

    const userIsSponsor =
      !supportMember ||
      !supportMember.roles.cache.find((r) => r.id === roles.sponsor)
        ? false
        : true;

    if (
      !partner &&
      !userIsSponsor &&
      interaction.guild.id !== supportGuildId &&
      !botAdmins.includes(interaction.user.id) &&
      !botStaff.includes(interaction.user.id)
    ) {
      await interaction.followUp({
        content: `${LarryEmoji.skull} This command is restricted to Larry Partner Servers, [Patreon Subscribers](<${urls.patreon}>) and [Larry Staff](<${urls.guildInvite}>).`,
      });
    } else if (interaction.options.getSubcommand() === `schedule`) {
      if (
        !interaction.options.getInteger(`players`) &&
        !interaction.options.getString(`time_schedule`)
      ) {
        interaction.followUp({
          content: `${LarryEmoji.skull} You must provide either time_schedule or players`,
        });
        return;
      } else if (
        interaction.options.getInteger(`players`) &&
        interaction.options.getString(`time_schedule`)
      ) {
        interaction.followUp({
          content: `${LarryEmoji.skull} You can only schedule with time OR players. Not both.`,
        });
        return;
      } else if (await getScheduledGame(interaction.channel.id)) {
        interaction.followUp({
          content: `${LarryEmoji.skull} There is already a game scheduled in this channel!`,
        });
        return;
      } else if (interaction.options.getString(`time_schedule`)) {
        // decode the time
        const cleanedString = interaction.options
          .getString(`time_schedule`)
          .toLowerCase()
          .replace(` `, ``);
        const timeAdjustment = cleanedString.at(-1);
        const timeAmount = parseInt(cleanedString.slice(0, -1));
        if (
          timeAdjustment !== `h` &&
          timeAdjustment !== `m` &&
          timeAdjustment !== `d`
        ) {
          interaction.followUp({
            content: `${LarryEmoji.skull} Incorrect time format. Must be in m, h or d. Eg. 30m or 1h`,
          });
          return;
        } else if (timeAmount < 1) {
          interaction.followUp({
            content: `${LarryEmoji.skull} Incorrect time. Must be more than 0.`,
          });
          return;
        } else if (timeAdjustment === `h` && timeAmount > 24) {
          interaction.followUp({
            content: `${LarryEmoji.skull} Time cannot be more than 24h`,
          });
          return;
        } else if (timeAdjustment === `m` && timeAmount > 60) {
          interaction.followUp({
            content: `${LarryEmoji.skull} Time cannot be more than 60m`,
          });
          return;
        } else if (timeAdjustment === `d` && timeAmount > 7) {
          interaction.followUp({
            content: `${LarryEmoji.skull} Time cannot be more than 7d`,
          });
          return;
        }
      } else {
        const activeGame = await scheduleGame(interaction);

        if (!activeGame) {
          interaction.followUp({
            content: `${LarryEmoji.skull} There was an error scheduling your game.`,
          });
          return;
        } else {
          interaction.followUp({
            content: `${LarryEmoji.check} Game scheduled successfully.`,
          });
          return;
        }
      }
    } else {
      // cancel

      const activeGame = await getScheduledGame(interaction.channel.id);

      if (!activeGame) {
        interaction.followUp({
          content: `${LarryEmoji.skull} There is no game here.`,
        });
        return;
      } else {
        const gameMsg = await interaction.channel.messages.fetch(
          activeGame.message_id,
        );
        await gameMsg.delete();

        await AutoGames.destroy({
          where: { channel_id: interaction.channel.id },
        });
        interaction.client.activeGames.delete(interaction.channel.id);
        interaction.followUp({
          content: `${LarryEmoji.check} Game schedule cancelled.`,
        });
        return;
      }
    }
  },
};
