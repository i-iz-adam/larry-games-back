const { Events, time, ContainerBuilder, MessageFlags } = require(`discord.js`);
const { LarryColours } = require(`data/LarryImports`);
const { displayUser } = require(`inc/commonFunctions.js`);
const logger = require(`inc/logger.js`);
// For privacy reasons we will stop saying the guild info.

const { channels, supportGuildId, urls, testMode } = require(`data/config`);

module.exports = {
  name: Events.GuildCreate,
  async execute(guild) {
    logger.info(`Invited to __${guild.name}__(${guild.id}).`);
    if (!testMode) {
      try {
        const supportGuild =
          await guild.client.guilds.cache.get(supportGuildId);

        const sChannel = await supportGuild.channels.cache.get(
          channels.gameLogs,
        );

        const guildInfo = [
          `-# _${guild.description}_`,
          `\`Owner:  \` ${await displayUser(guild.ownerId)}`,
          `\`Created:\` ${time(guild.createdAt, `D`)}`,
          `\`Members:\` ${guild.memberCount}`,
        ];

        const thumbnailImg = guild.iconURL({ dynamic: true });
        const partnerContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.DarkGreen)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `### Joined ${
                !guild.vanityURLCode
                  ? guild.name
                  : `[` +
                    guild.name +
                    `](https://discord.gg/` +
                    guild.vanityURLCode +
                    `)`
              }\n-# Server number: **${guild.client.guilds.cache.size}**`,
            ),
          )
          .addSeparatorComponents((separator) => separator);
        if (!thumbnailImg) {
          partnerContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(guildInfo.join(`\n`)),
          );
        } else {
          partnerContainer.addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(guildInfo.join(`\n`)),
              )
              .setThumbnailAccessory((thumbnail) =>
                thumbnail.setURL(guild.iconURL({ dynamic: true })),
              ),
          );
        }
        sChannel.send({
          components: [partnerContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } catch (e) {
        logger.error(e, `New Server message error`);
      }
    }

    // Is this DM still needed? perhaps not?
    try {
      await guild.client.users.send(
        guild.ownerId,
        `Thank you for inviting me to your server. To get started, ensure my permissions are set to __View Channel__, __Send Messages__, __Add Reactions__ and __Embed Links__ in any channel you wish me to access, then use the \`/help\` command. If you get stuck at any time, you can always join [my support server](<${urls.guildInvite}>).`,
      );
    } catch (e) {
      logger.error(e, `New Server DM error`);
    }
  },
};
