const { botAdmins } = require("data/config");
const { LarryEmoji } = require("data/LarryImports");
const { SlashCommandBuilder, MessageFlags } = require(`discord.js`);
const { sendCasinoMessage } = require(`inc/casinoManager`);
const { displayUser } = require("inc/commonFunctions");
const { PlayerCasino } = require("inc/database");

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`casino`)
    .setDescription(`Send casino actions`)
    .setContexts(0)
    .addSubcommand((subcommand) =>
      subcommand.setName(`send`).setDescription(`Send casino message`),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`reset`)
        .setDescription(`Reset Casino cooldowns`)
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setDescription(`The user to reset`)
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName(`item`)
            .setDescription(`The command to reset`)
            .setRequired(true)
            .addChoices(
              { name: `Active`, value: `active` },
              { name: `Cards`, value: `cards` },
              { name: `Dice`, value: `dice` },
              { name: `Race`, value: `race` },
              { name: `Roulette`, value: `roulette` },
              { name: `Scratch`, value: `scratch` },
              { name: `Slots`, value: `slots` },
            ),
        ),
    ),

  async execute(interaction) {
    if (interaction.options.getSubcommand() === `reset`) {
      if (!botAdmins.includes(interaction.user.id)) {
        await interaction.reply({
          content: `${LarryEmoji.skull} Only bot admins can do this.`,
          flags: MessageFlags.Ephemeral,
        });
      } else {
        const theUser = interaction.options.getUser(`user`);
        const casinoPlayer = await PlayerCasino.findOne({
          where: { user_id: theUser.id },
        });

        if (!casinoPlayer) {
          interaction.reply(
            `${LarryEmoji.skull} ${await displayUser(theUser.id, false)} has not used the casino.`,
          );
          return;
        } else if (interaction.options.getString() !== `active`) {
          const theUpdate = {};
          theUpdate[`last_${interaction.options.getString(`item`)}`];
          await casinoPlayer.update(theUpdate);
          interaction.reply(
            `${LarryEmoji.check} ${await displayUser(theUser.id, false)}'s **${interaction.options.getString(`item`).toUpperCase()}** cooldown has been cleared.`,
          );
          return;
        } else if (interaction.client.activeCasino.has(theUser.id)) {
          interaction.client.activeCasino.delete(theUser.id);
          interaction.reply(
            `${LarryEmoji.check} ${await displayUser(theUser.id, false)}'s active casino has been cleared.`,
          );
          return;
        }
      }
    } else {
      const msg = await interaction.reply({
        content: `Sending...`,
        flags: MessageFlags.Ephemeral,
      });

      sendCasinoMessage(interaction.channel);
      msg.delete();
    }
  },
};
