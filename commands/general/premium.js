const { supportGuildId, roles, urls, botAdmins } = require("data/config");
const { LarryEmoji } = require("data/LarryImports");
const { SlashCommandBuilder } = require(`discord.js`);
const logger = require(`inc/logger`);
const {
  premiumUser,
  premiumGuild,
  linkGuildUser,
} = require("inc/premiumManager");

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`premium`)
    .setContexts(0)
    .setDescription(`Toggle Larry Premium`)
    .addStringOption((option) =>
      option
        .setName(`guild_id`)
        .setRequired(false)
        .setDescription(
          `ID of the server you which to toggle (leave blank for this one)`,
        ),
    )
    .addBooleanOption((option) =>
      option
        .setName(`remove`)
        .setRequired(false)
        .setDescription(`Disable premium if enabled`),
    ),
  async execute(interaction) {
    await interaction.deferReply();

    const larryLand = interaction.client.guilds.cache.get(supportGuildId);
    try {
      const llMember = larryLand.members.cache.get(interaction.user.id);

      if (
        !botAdmins.includes(interaction.user.id) &&
        (!llMember || !llMember.roles.cache.has(roles.sponsor))
      ) {
        // cannot do
        await interaction.followUp(
          `${LarryEmoji.skull} You must be a [Larry Patreon Subscriber](${urls.patreon}) to use this.`,
        );
        return;
      } else {
        // check if they have any
        const toggleGuildId = !interaction.options.getString(`guild_id`)
          ? interaction.guild.id
          : interaction.options.getString(`guild_id`);
        if (!interaction.options.getBoolean(`remove`)) {
          const userPremiumGuilds = await premiumUser(interaction.user.id);
          const activePremiumGuilds = userPremiumGuilds.filter(
            (g) => !g.end_datetime || g.end_datetime === null,
          );
          if (
            !botAdmins.includes(interaction.user.id) &&
            ((!llMember.roles.cache.has(roles.gold_sponsor) &&
              activePremiumGuilds.length > 0) ||
              (llMember.roles.cache.has(roles.gold_sponsor) &&
                activePremiumGuilds.length > 1))
          ) {
            await interaction.followUp(
              `${LarryEmoji.skull} You cannot have any more premium guilds.${!llMember.roles.cache.has(roles.gold_sponsor) ? ` [Upgrade to a Gold VIP](${urls.patreon}) to unlock another.` : ``}`,
            );
            return;
          } else {
            // it's ok to do

            const toggleGuild =
              interaction.client.guilds.cache.get(toggleGuildId);
            if (!toggleGuild) {
              await interaction.followUp(
                `${LarryEmoji.skull} Either the guild ID is incorrect or I am not in that guild.`,
              );
              return;
            } else {
              // still good
              const result = await premiumGuild(toggleGuild.id);

              if (!result) {
                const premiumGuild = await linkGuildUser(
                  interaction.user.id,
                  toggleGuild.id,
                );
                if (!premiumGuild) {
                  await interaction.followUp(
                    `${LarryEmoji.skull} An error occurred.`,
                  );
                  return;
                } else {
                  await interaction.followUp(
                    `${LarryEmoji.check} Premium enabled. You can now enjoy more of Larry's benefits.`,
                  );
                  return;
                }
              } else {
                await interaction.followUp(
                  `${LarryEmoji.skull} That guild already has premium.`,
                );
                return;
              }
            }
          }
        } else {
          const theGuild = await premiumGuild(toggleGuildId);
          if (
            !botAdmins.includes(interaction.user.id) &&
            !theGuild.user_id !== interaction.user.id
          ) {
            await interaction.followUp(
              `${LarryEmoji.skull} The premium on this server does not belong to you.`,
            );
            return;
          } else {
            await premiumGuild(toggleGuildId, true);
            await interaction.followUp(
              `${LarryEmoji.check} Premium on this server has been removed.`,
            );
            return;
          }
        }
      }
    } catch (e) {
      logger.error(e, `Toggle Premium error`);
      await interaction.followUp(
        `${LarryEmoji.skull} An unknown error occurred.`,
      );
      return;
    }
  },
};
