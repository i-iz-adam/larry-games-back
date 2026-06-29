const { channels } = require("data/config");
const { SlashCommandBuilder } = require(`discord.js`);
const { displayUser } = require(`inc/commonFunctions.js`);

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`submit`)
    .setContexts(0)
    .setDescription(`Submit a quote or join message for approval. Must be SFW.`)
    .addStringOption((option) =>
      option
        .setName(`type`)
        .setDescription(`Type of message`)
        .addChoices(
          { name: `Winner Quote`, value: `quote` },
          { name: `Join Message`, value: `join` },
        )
        .setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName(`message`)
        .setDescription(`The quote or message`)
        .setRequired(true),
    ),
  async execute(interaction) {
    await interaction.reply({
      content: `Thank you ${await displayUser(interaction.user.id, true)} for submitting the following **${interaction.options.getString(`type`).toUpperCase()}**:\n> _${interaction.options.getString(`message`)}_`,
    });
    const todoChannel = interaction.client.channels.cache.get(channels.todo);
    todoChannel.send({
      content: `${await displayUser(interaction.user.id, true)} submitted a **${interaction.options.getString(`type`).toUpperCase()}**:\n> _${interaction.options.getString(`message`)}_`,
    });
  },
};
