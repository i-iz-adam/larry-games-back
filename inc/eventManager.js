const {
  GuildScheduledEventEntityType,
  GuildScheduledEventPrivacyLevel,
} = require("discord.js");
const { emojiImg, ucWords } = require(`inc/commonFunctions`);
const weeklyEvents = require(`data/weeklyEvents`);
const { supportGuildId, channels, testMode } = require(`data/config`);
const logger = require(`inc/logger`);
const dayjs = require(`dayjs`);
const weekOfYear = require(`dayjs/plugin/weekOfYear`);
const { PlayerEvents } = require(`inc/database`);
const { Op } = require("sequelize");
const { giveUnlock } = require(`inc/unlockManager`);

dayjs.extend(weekOfYear);

const getEventList = () => {
  const allEvents = [];
  // Store as [`event.emoji event.label`, day, month]
  for (const event of weeklyEvents) {
    if (event.date) {
      allEvents.push([
        `${!event.emote ? `` : event.emote} ${event.label}`,
        event.date[0],
        event.date[1],
      ]);
    } else if (event.weeks) {
      const now = new Date();
      let startDate = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      let endDate = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);

      if (event.weeks.length > 1) {
        // there are multiple weeks, they should always be consecutive
        startDate = dayjs(startDate).week(event.weeks[0]).day(0);
        endDate = dayjs(endDate).week(event.weeks[1]).day(6);
      } else {
        // just one week
        startDate = dayjs(startDate).week(event.weeks[0]).day(0);
        endDate = dayjs(endDate).week(event.weeks[0]).day(6);
      }

      const diff = endDate.diff(startDate, `day`);

      for (let d = 0; d < diff; d++) {
        const eventDate = startDate.add(d, "day");
        allEvents.push([
          `${!event.emote ? `` : event.emote} ${event.label}`,
          eventDate.date(),
          eventDate.month(),
        ]);
      }
    }
  }
  return allEvents;
};

const syncEvents = async (client) => {
  logger.info(`** Starting Event Sync`);
  const larryLand = client.guilds.cache.get(supportGuildId);
  await larryLand.scheduledEvents.fetch(); // Make sure the cache is up to date

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const thisWeekNum = dayjs(now).week();
  logger.info(
    `- ${larryLand.scheduledEvents.cache.size} events in cache - ${larryLand.scheduledEvents.cache.map((e) => e.name).join(`/`)}`,
  );
  // Toggle active server events
  larryLand.scheduledEvents.cache.map((event) => {
    const eventData = weeklyEvents.filter((e) => e.label == event.name)[0];
    const startDate = new Date(event.scheduledStartTimestamp);
    const endDate = new Date(event.scheduledEndTimestamp);
    if (!eventData) {
      logger.warn(`Could not find event ${event.name} data!`);
    } else if (
      startDate.getTime() < new Date().getTime() &&
      endDate.getTime() > new Date().getTime()
    ) {
      logger.info(`- Event ${eventData.key} ENABLED`);
      client.activeEvents.set(eventData.key, eventData);
    } else {
      logger.info(
        `- Event ${eventData.key} IGNORED [${startDate}///${endDate}]`,
      );
    }
  });

  // Get current active events
  const activeStoredEvents = weeklyEvents.filter(
    (e) =>
      (e.weeks && e.weeks.includes(thisWeekNum)) ||
      (e.date &&
        (dayjs(
          new Date(now.getFullYear(), e.date[1], e.date[0], 0, 0, 0, 0),
        ).week() === thisWeekNum ||
          dayjs(
            new Date(now.getFullYear(), e.date[1], e.date[0], 0, 0, 0, 0),
          ).week() ===
            thisWeekNum - 1 ||
          dayjs(
            new Date(now.getFullYear(), e.date[1], e.date[0], 0, 0, 0, 0),
          ).week() ===
            thisWeekNum + 1)),
  );

  // remove all active events which are not on
  client.activeEvents.sweep(
    (e) => !activeStoredEvents.find((se) => se.key === e.key),
  );

  // Create events for next 5 weeks (provided they don't exist)

  for (let weekNum = thisWeekNum; weekNum < thisWeekNum + 5; weekNum++) {
    const foundEvents = weeklyEvents.filter(
      (e) =>
        (e.weeks && e.weeks.includes(weekNum)) ||
        (e.date &&
          dayjs(
            new Date(now.getFullYear(), e.date[1], e.date[0], 0, 0, 0, 0),
          ).week() === weekNum),
    );

    for (const event of foundEvents) {
      if (
        !larryLand.scheduledEvents.cache.find((e) => e.name === event.label)
      ) {
        logger.info(`Attempting to create ${event.label}`);
        let startDate = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
        let endDate = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);

        if (event.date) {
          // do stuff for date
          startDate.setDate(event.date[0]);
          startDate.setMonth(event.date[1]);
          startDate.setDate(startDate.getDate() - 7);
          endDate.setDate(event.date[0]);
          endDate.setMonth(event.date[1]);
          endDate.setDate(endDate.getDate() + 7);
        } else if (event.weeks) {
          // do stuff for weeks

          if (event.weeks.length > 1) {
            // there are multiple weeks, they should always be consecutive
            startDate = dayjs(startDate).week(event.weeks[0]).day(0);
            endDate = dayjs(endDate).week(event.weeks[1]).day(6);
          } else {
            // just one week
            startDate = dayjs(startDate).week(event.weeks[0]).day(0);
            endDate = dayjs(endDate).week(event.weeks[0]).day(6);
          }
        }

        if (dayjs().diff(startDate) > 0) {
          startDate = dayjs().add(1, `minute`);
        }
        if (!testMode) {
          try {
            const newEvent = await larryLand.scheduledEvents.create({
              description: `${ucWords(event.type)} event`,
              entityType: GuildScheduledEventEntityType.External,
              image: !event.emote ? null : emojiImg(event.emote),
              name: event.label,
              privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
              scheduledStartTime: startDate.toISOString(),
              scheduledEndTime: endDate.toISOString(),
              entityMetadata: {
                location: `<#${!event.channel ? channels.botSpam : event.channel}>`,
              },
            });

            logger.info(`Event created: ${newEvent.name}`);
          } catch (err) {
            logger.error(err, `Could not create event: ${event.event}`);
          }
        } else {
          logger.info(`Skipping event creation (TESTMODE)`);
        }
      } else {
        logger.info(`Event ${event.label} already found.`);
      }
    }
  }
  logger.info(`** Enabled ${client.activeEvents.size} events`);
  return;
};

const updateEventCount = async (event, players = [], amount = 1) => {
  try {
    if (players.length > 1) {
      let allPlayers = await PlayerEvents.findAll({
        where: {
          event: event.split(`_`)[0],
          user_id: {
            [Op.in]: players,
          },
        },
      });

      const createPlayers = players.filter(
        (p) => !allPlayers.find((ap) => ap.user_id === p),
      );

      const bulkCreate = [];
      for (const player of createPlayers) {
        bulkCreate.push({ user_id: player, event: event.split(`_`)[0] });
      }

      await PlayerEvents.bulkCreate(bulkCreate);
      allPlayers = await PlayerEvents.findAll({
        where: {
          event: event.split(`_`)[0],
          user_id: {
            [Op.in]: players,
          },
        },
      });

      await allPlayers.increment({ amount: amount });
      logger.info(
        `Increased EVENT count ${event} /// ${JSON.stringify(players)}`,
      );
      return true;
    } else {
      const [player] = await PlayerEvents.findOrCreate({
        where: {
          user_id: players[0],
          event: event.split(`_`)[0],
        },
      });
      await player.increment({ amount: amount });

      if (event.includes(`fish_`)) {
        // update their data
        const fishData = { ...player.data };
        fishData[event.replace(`fish_`, ``)] = !fishData[
          event.replace(`fish_`, ``)
        ]
          ? 1
          : fishData[event.replace(`fish_`, ``)] + 1;

        await player.update({ data: fishData });
      } else if (event.includes(`farm_`)) {
        // update their data
        const fishData = { ...player.data };
        fishData[event.replace(`farm_`, ``)] = !fishData[
          event.replace(`farm_`, ``)
        ]
          ? 1
          : fishData[event.replace(`fish_`, ``)] + 1;

        await player.update({ data: fishData });
      }
      logger.info(
        `Increased EVENT count ${event} /// ${JSON.stringify(players)}`,
      );

      // Check event count if anyone has reached goal but no reward
      const eventData = weeklyEvents.find((e) => e.key === event);
      if (eventData && eventData.goal && eventData.flair) {
        const rewardPlayers = await PlayerEvents.findAll({
          where: {
            user_id: {
              [Op.in]: players,
            },
            event: event,
            rewarded: false,
            amount: {
              [Op.gte]: eventData.goal,
            },
          },
        });
        if (rewardPlayers && rewardPlayers.length > 0) {
          // give reward to these players
          for (const rewardPlayer of rewardPlayers) {
            await giveUnlock(eventData.flair, rewardPlayer.user_id, 0);
            await PlayerEvents.update(
              {
                rewarded: true,
              },
              {
                where: { id: rewardPlayer.id },
              },
            );
          }
        }
      }
      return true;
    }
  } catch (e) {
    logger.error(e, `Update event count error`);
    return false;
  }
};

module.exports = {
  syncEvents: syncEvents,
  updateEventCount: updateEventCount,
  getEventList: getEventList,
};
