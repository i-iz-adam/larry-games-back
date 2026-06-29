const { Events, time, ContainerBuilder, MessageFlags } = require(`discord.js`);
const { updateStatus, displayUser } = require(`inc/commonFunctions.js`);
const { channels, supportGuildId } = require(`data/config`);
const { Games } = require(`inc/database`);
const { LarryColours } = require(`data/LarryImports`);
const logger = require(`inc/logger.js`);

module.exports = {
  name: Events.GuildDelete,
  async execute(guild) {
    // check active games and delete any from that server
    for (const [channel_id, theGame] of guild.client.activeGames) {
      const channel = await guild.client.channels.cache.get(channel_id);
      if (!channel || channel.guild.id === guild.id) {
        if (theGame.collector) {
          theGame.collector.stop();
        }
        if (theGame.joinCollector) {
          theGame.joinCollector.stop();
        }
        if (theGame.roundCollector) {
          theGame.roundCollector.stop();
        }
        clearTimeout(theGame.remindTimer); // If there is a reminder
        clearInterval(theGame.joinTimer);
        clearTimeout(theGame.joinTimer); // If there is a join timer
        clearTimeout(theGame.timeout); // If there is a MR timer
        guild.client.activeGames.delete(channel_id);
        logger.info(
          `Deleted active game from ${guild.name} (bot removed from server)`,
        );
      }
    }

    const supportGuild = await guild.client.guilds.cache.get(supportGuildId);
    try {
      const games = await Games.findAll({
        where: { guild_id: guild.id },
        order: [[`createdAt`, `DESC`]],
      });

      const sChannel = await supportGuild.channels.cache.get(channels.gameLogs);
      const guildIcon = guild.iconURL({ dynamic: true });
      const guildInfo = [
        `-# _${guild.description}_`,
        `\`Owner:    \` ${await displayUser(guild.ownerId)}`,
        // `\`Created:  \` ${time(guild.createdAt, "D")}`,
        // `\`Joined:   \` ${time(guild.joinedAt, "R")}`,
        `\`Members:  \` ${guild.memberCount}`,
        `\`Last Game:\` ${!games || games.length < 1 || !games[0] || !games[0].game ? `Never` : games[0].game.toUpperCase()} ${!games || games.length < 1 || !games[0] || !games[0].game ? `` : time(games[0].createdAt, `R`)}`,
      ];

      const partnerContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.DarkRed)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `### Left ${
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

      if (guildIcon) {
        partnerContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(guildInfo.join(`\n`)),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(guild.iconURL({ dynamic: true })),
            ),
        );
      } else {
        partnerContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(guildInfo.join(`\n`)),
        );
      }

      sChannel.send({
        components: [partnerContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    } catch (e) {
      logger.error(e, `Guild Delete error`);
    }
    updateStatus(guild.client);

    logger.info(`Removed from __${guild.name}__(${guild.id}).`);
  },
};
