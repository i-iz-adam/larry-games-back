const cron = require(`node-cron`);
const { checkLottoDraws } = require(`inc/lottoManager`);
const farmNotifications = require(`inc/farmNotifications`);
const { removeExpired, checkTops } = require(`inc/unlockManager`);
const { setBotEvents, updateBio } = require(`inc/commonFunctions.js`);
const { checkAutoGames } = require(`inc/autoGames`);
const logger = require(`inc/logger`);
const { Op } = require(`sequelize`);
const { Games } = require(`inc/database.js`);
const { doPurgeGuilds } = require(`data/config`);
const { doInfinityReminders, checkInfinityReset } = require(
  `inc/infinityGames`,
);

const purgeGuilds = async (client) => {
  logger.info(`** Checking guild activity`);
  const lastYear = new Date();
  lastYear.setFullYear(lastYear.getFullYear() - 1);

  for (const [guildId, guild] of client.guilds.cache.filter(
    (g) =>
      new Date(g.joinedAt).getTime() < lastYear.getTime() &&
      g.memberCount < 500,
  )) {
    const count = await Games.count({
      where: {
        guild_id: guildId,
        createdAt: {
          [Op.gt]: lastYear,
        },
      },
    });

    if (count < 1) {
      logger.warn(
        `No games in ${guild.name}(${guild.id}) within 12 months. Member count ${guild.memberCount}. Leaving...`,
      );
      if (doPurgeGuilds) await guild.leave();
    }
  }

  logger.info(`** Guild activity check completed.`);
};

module.exports = (client) => {
  const startupTasks = async (sendAnnounce = true) => {
    try {
      logger.info(`** Running startup tasks...`);
      removeExpired();
      setBotEvents(client, sendAnnounce);
      checkTops(client);
      purgeGuilds(client);
      // updateBio(client);
      checkLottoDraws(client);
      logger.info(`** Startup tasks completed.`);
    } catch (e) {
      logger.error(e, `Error running startup tasks`);
    }
  };

  const dailyTasks = async (sendAnnounce = true) => {
    try {
      logger.info(`** Running daily tasks...`);
      await startupTasks(client, sendAnnounce);
      checkInfinityReset(client);
      logger.info(`** Daily tasks completed.`);
    } catch (e) {
      logger.error(e, `Error running daily tasks`);
    }
  };

  const notificationTasks = async () => {
    try {
      logger.info(`** Running notification tasks...`);
      farmNotifications(client);
      doInfinityReminders(client);
      checkAutoGames(client);
      logger.info(`** Notification tasks completed.`);
    } catch (e) {
      logger.error(e, `Error running notification tasks`);
    }
  };

  const weeklyTasks = () => {
    try {
      logger.info(`** Running weekly tasks...`);
      checkInfinityReset(client, `weekly`);
      logger.info(`** Weekly tasks completed.`);
    } catch (e) {
      logger.error(e, `Error running weekly tasks`);
    }
  };

  const monthlyTasks = () => {
    try {
      logger.info(`** Running monthly tasks...`);
      checkInfinityReset(client, `monthly`);
      logger.info(`** Monthly tasks completed.`);
    } catch (e) {
      logger.error(e, `Error running monthly tasks`);
    }
  };

  cron.schedule(`0 0 * * *`, () => {
    dailyTasks(client);
  });
  cron.schedule(`0 0 * * 0`, () => {
    weeklyTasks(client);
  });
  cron.schedule(`0 0 1 * *`, () => {
    monthlyTasks(client);
  });
  cron.schedule(`*/5 * * * *`, () => {
    notificationTasks(client);
  });

  startupTasks(false);
  notificationTasks(false);
};
