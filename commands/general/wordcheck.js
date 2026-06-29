const { SlashCommandBuilder } = require(`discord.js`);
const wordChecker = require(`inc/wordChecker.js`);

module.exports = {
  premiumCommand: true,
  data: new SlashCommandBuilder()
    .setName(`wordcheck`)
    .addStringOption((option) =>
      option
        .setName(`word`)
        .setRequired(true)
        .setDescription(`The word to check`),
    )
    .setDescription(`Check if a word is in Larry's dictionary`),
  async execute(interaction) {
    const checked = await wordChecker(interaction.options.getString(`word`));
    await interaction.reply(
      `**${interaction.options.getString(`word`)}** was ${!checked ? `NOT ` : ``} found.${
        !checked ? `` : `\n> _${checked}_`
      }`,
    );
  },
};
