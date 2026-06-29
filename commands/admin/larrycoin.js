const {
  SlashCommandBuilder,
  ContainerBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require(`discord.js`);
const { giveCoin, takeCoin, getCoin, resetCoin } = require(`inc/larryCoin`);
const { displayUser } = require(`inc/commonFunctions`);
const { botAdmins } = require(`data/config`);
const { LarryColours, LarryEmoji } = require("data/LarryImports");

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`larrycoin`)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(0)
    .setDescription(`Adjust Larry Coin`)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`view`)
        .setDescription(`View Larry Coin`)
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setRequired(false)
            .setDescription(`The user to view`),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`give`)
        .setDescription(`Give Larry Coin`)
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setRequired(true)
            .setDescription(`The user to give coin to`),
        )

        .addIntegerOption((option) =>
          option
            .setName(`amount`)
            .setDescription(`Amount to give`)
            .setMinValue(0)
            .setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`take`)
        .setDescription(`Take Larry Coin`)
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setRequired(true)
            .setDescription(`The user to take coin from`),
        )
        .addIntegerOption((option) =>
          option
            .setName(`amount`)
            .setMinValue(0)
            .setDescription(`Amount to take`)
            .setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`reset`)
        .setDescription(`Reset Larry Coin`)
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setRequired(true)
            .setDescription(`The user to reset`),
        ),
    ),
  async execute(interaction) {
    await interaction.deferReply();
    const theUser = !interaction.options.getUser(`user`)
      ? interaction.user
      : interaction.options.getUser(`user`);
    const resultContainer = new ContainerBuilder().setAccentColor(
      LarryColours.admin,
    );
    if (interaction.options.getSubcommand() === `give`) {
      if (
        !botAdmins.includes(interaction.user.id) &&
        interaction.options.getInteger.amount > 100
      ) {
        interaction.followUp(
          `${LarryEmoji.skull} Non-admins can only give up to 100 ${LarryEmoji.larry_gold}`,
        );
        return;
      } else {
        const result = await giveCoin(
          [theUser.id],
          interaction.options.getInteger(`amount`),
          interaction.guild.id,
        );
        if (result[0] && result[0] === true) {
          const content = `**${result[1]}** ${LarryEmoji.larry_gold} given to ${await displayUser(theUser.id, true)}`;
          resultContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(content),
          );
        } else {
          resultContainer
            .setAccentColor(LarryColours.admin)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(result[1]),
            );
        }
      }
    } else if (interaction.options.getSubcommand() === `take`) {
      if (
        !botAdmins.includes(interaction.user.id) &&
        interaction.options.getInteger.amount > 100
      ) {
        interaction.followUp(
          `${LarryEmoji.skull} Non-admins cannot take away ${LarryEmoji.larry_gold}`,
        );
        return;
      } else {
        const result = await takeCoin(
          theUser.id,
          interaction.options.getInteger(`amount`),
        );
        if (result[0] && result[0] === true) {
          const content = `**${result[1]}** ${LarryEmoji.larry_gold} removed from ${await displayUser(theUser.id, true)}`;
          resultContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(content),
          );
        } else {
          resultContainer
            .setAccentColor(LarryColours.admin)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(result[1]),
            );
        }
      }
    } else if (interaction.options.getSubcommand() === `reset`) {
      if (
        !botAdmins.includes(interaction.user.id) &&
        interaction.options.getInteger.amount > 100
      ) {
        interaction.followUp(
          `${LarryEmoji.skull} Non-admins cannot reset ${LarryEmoji.larry_gold}`,
        );
        return;
      } else {
        const result = await resetCoin(theUser.id);

        if (result[0] && result[0] === true) {
          const content = `${await displayUser(theUser.id, true)}'s ${LarryEmoji.larry_gold} has been reset.`;
          resultContainer
            .setAccentColor(LarryColours.success)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(content),
            );
        } else {
          resultContainer
            .setAccentColor(LarryColours.error)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(result[1]),
            );
        }
      }
    } else {
      const result = await getCoin(theUser.id);
      if (result[0] && result[0] === true) {
        const gAmount =
          result[1] && result[1] > 0
            ? parseInt(result[1].toFixed(2).split(`.`)[0])
            : 0;

        const sAmount =
          result[1] && result[1] > 0
            ? parseInt(result[1].toFixed(2).split(`.`)[1])
            : 0;
        const sAmountString =
          sAmount > 0 ? ` **${sAmount}** ${LarryEmoji.larry_silver}` : ``;
        const gAmountString =
          gAmount == 0 && sAmount > 0
            ? ``
            : ` **${gAmount}** ${LarryEmoji.larry_gold}`;
        const content = `${await displayUser(theUser.id, true)} has${gAmountString}${sAmountString}`;
        resultContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(content),
        );
      } else {
        resultContainer
          .setAccentColor(LarryColours.error)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(result[1]),
          );
      }
    }

    await interaction.followUp({
      components: [resultContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  },
};
