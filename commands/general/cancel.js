const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ContainerBuilder,
  ButtonStyle,
  MessageFlags,
} = require(`discord.js`);
const { cancelGame } = require(`inc/commonFunctions.js`);
const { botAdmins, urls } = require(`data/config`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const logger = require(`inc/logger.js`);

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`cancel`)
    .setDescription(`❌ Cancel any active games.`)
    .setContexts(0),

  async execute(interaction) {
    await interaction.deferReply();

    if (interaction.client.activeGames.has(interaction.channel.id)) {
      try {
        const theGame = interaction.client.activeGames.get(
          interaction.channel.id,
        );
        if (
          theGame.host !== interaction.user.id &&
          !interaction.channel
            .permissionsFor(interaction.member)
            .has(PermissionFlagsBits.ManageMessages) &&
          !botAdmins.includes(interaction.user.id)
        ) {
          interaction.followUp({
            content: `${LarryEmoji.skull} Only host or channel manager can do this.`,
          });
          return;
        } else {
          const gameCancelled = await cancelGame(interaction);
          if (gameCancelled) {
            const cancelContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.config)
              .addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `${LarryEmoji.skull} Game cancelled.`,
                    ),
                  )
                  .setButtonAccessory((button) =>
                    button
                      .setStyle(ButtonStyle.Link)
                      .setLabel(`Report Issue`)
                      .setURL(urls.guildInvite),
                  ),
              );
            await interaction.followUp({
              components: [cancelContainer],
              flags: MessageFlags.IsComponentsV2,
            });
          } else {
            await interaction.followUp({
              content: `${LarryEmoji.skull} There was an error while cancelling the game`,
            });
          }
        }
      } catch (e) {
        interaction.followUp({
          content: `${LarryEmoji.skull} There was an error while cancelling the game`,
        });

        logger.error(e, `cancel game error`);
      }
    } else {
      interaction.followUp({
        content: `${LarryEmoji.skull} There is no game to cancel.`,
      });
    }
  },
};
