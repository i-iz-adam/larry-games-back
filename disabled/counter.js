const { SlashCommandBuilder, PermissionFlagsBits } = require(`discord.js`);
const { LarryPartner } = require(`inc/database`);
const { roles, supportGuildId, botAdmins, botStaff, urls } = require(
  `data/config`,
);
const { startCounter } = require(`inc/countManager`);
const { LarryEmoji } = require(`data/LarryImports`);

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`counter`)
    .setDescription(`Game counter. Award points for wins.`)
    .setContexts(0)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`start`)
        .setDescription(`Start a counter`)
        .addChannelOption((option) =>
          option
            .setName(`channel`)
            .setDescription(
              `Restrict counting to this channel only. If null, will be server-wide`,
            )
            .setRequired(false),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName(`stop`).setDescription(`Cancel a counter`),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  async execute(interaction) {
    await interaction.deferReply();

    const partner = await LarryPartner.findOne({
      where: { guild_id: interaction.user.id },
    });

    const larryLand = await interaction.client.guilds.cache.get(supportGuildId);

    let supportMember;
    try {
      supportMember = await larryLand.members.fetch(interaction.user.id);
    } catch (e) {
      // not a LL member.
    }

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
    } else if (interaction.options.getSubcommand() === `start`) {
      const result = startCounter(interaction);

      if (result) {
        interaction.reply(`Counter started.`);
      } else {
        interaction.reply(`There was an error starting counter.`);
      }
    } else {
      const result = startCounter(interaction);
      if (result) {
        interaction.reply(`Counter started.`);
      } else {
        interaction.reply(`There was an error starting counter.`);
      }
    }
  },
};
