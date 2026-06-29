const { SlashCommandBuilder } = require(`discord.js`);
const { afkUsers } = require("inc/database");

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`afk`)
    .setContexts(0)
    .setDescription(`Enable/Disable AFK`)
    .addStringOption((option) =>
      option
        .setName(`message`)
        .setDescription(`A message to send when someone tags you.`)
        .setRequired(false),
    ),
  async execute(interaction) {
    // eslint-disable-next-line no-unused-vars
    const [afkUser, newAfkUser] = await afkUsers.findOrCreate({
      where: { user_id: interaction.user.id },
      defaults: {
        reason: !interaction.options.getString(`message`)
          ? null
          : interaction.options.getString(`message`),
      },
    });
    if (!newAfkUser) {
      await afkUsers.destroy({ where: { user_id: interaction.user.id } });
      await interaction.reply(`You are no longer AFK.`);
    } else {
      await interaction.reply(
        `You are now AFK.${!interaction.options.getString(`message`) ? `` : `\n> ${interaction.options.getString(`message`)}`}`,
      );
    }
  },
};
