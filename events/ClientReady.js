const { Events } = require(`discord.js`);
const { supportGuildId } = require(`data/config`);
const logger = require(`inc/logger.js`);
const { syncTables } = require(`inc/database.js`);
// const { AutoPoster } = require(`topgg-autoposter`);
// const { createDjsClient } = require(`discordbotlist`);
const { refreshInfinityGames } = require(`inc/infinityGames`);
const { updateStatus } = require(`inc/commonFunctions`);
const { syncEvents } = require(`inc/eventManager`);

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    await syncTables();

    // Fetch server members to prepare cache
    const larryLand = await client.guilds.fetch(supportGuildId);
    await larryLand.members.fetch();
    await syncEvents(client);
    /*
    if (!testMode) {
      // Discord Bot Lists
      logger.info(`** Posted to Discord Bot Lists`);
      try {
        const dbl = createDjsClient(dblToken, client);
        dbl.startPosting();

        // Update commands...
        const commandList = [];
        for (const c of client.commands.filter(
          (c, name) => name !== `larry` && name !== `test`,
        )) {
          commandList.push({
            name: c[1].data.name,
            description: c[1].data.description,
          });
        }
        dbl.postBotCommands(commandList);
      } catch (e) {
        logger.error(e, `Discord bot list error`);
      }

      // Top.GG
      logger.info(`** Enabling Top.GG posting...`);
      try {
        const ap = AutoPoster(topggToken, client);
        ap.on(`posted`, () => {
          logger.info(`** Posted stats to Top.gg`);
        });
      } catch (e) {
        logger.error(e, `Top.GG error`);
      }
    }
*/
    require(`inc/cron`)(client);
    await refreshInfinityGames(client);

    logger.info(`** Logged in as ${client.user.username}`);
    client.maintenance = false;
    updateStatus(client);

    logger.info(
      `** Maintenence mode set to ${client.maintenance.toString().toUpperCase()}`,
    );
  },
};
