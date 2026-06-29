const { emojiImg, displayUser } = require(`inc/commonFunctions`);
const logger = require(`inc/logger`);
const { supportGuildId, channels, testMode } = require(`data/config`);
const { Events, PlayerEvents } = require(`inc/database`);
const dayjs = require(`dayjs`);
const weekOfYear = require(`dayjs/plugin/weekOfYear`);
const {
  GuildScheduledEventEntityType,
  GuildScheduledEventPrivacyLevel,
} = require("discord.js");
const { Op } = require("sequelize");
const { giveUnlock } = require(`inc/unlockManager`);
dayjs.extend(weekOfYear);

// Refresh events weekly and on startup
const refreshEvents = async (client) => {
  if (!testMode) {
    // Ignore in test
    const larryLand = client.guilds.cache.get(supportGuildId);
    await larryLand.scheduledEvents.fetch(); // Make sure the cache is up to date

    const now = new Date(0, 0, 0, 0, 0, 0, 0);
    now.setDate(now.getDate() + (7 - now.getDay()));
    const thisWeekNum = dayjs(now).week();

    const allEvents = await Events.findAll();
    const nextEventList = [];
    for (let i = 0; i < 5; i++) {
      nextEventList.push(thisWeekNum + i);
    }
    const nextEvents = await allEvents.filter((e) => {
      !testMode
        ? JSON.parse(e.weeks).any((ei) => nextEventList.includes(ei))
        : e.weeks.any((ei) => nextEventList.includes(ei));
    });

    if (nextEvents.length > 0) {
      for (const event of nextEvents) {
        const eventStart = new Date(0, 0, 0, 0, 0, 0, 0);
        const matchingWeek = !testMode
          ? JSON.parse(event.weeks).find((ei) => nextEventList.includes(ei))
          : event.weeks.find((ei) => nextEventList.includes(ei));

        const addWeeks = parseInt(matchingWeek) - thisWeekNum;
        eventStart.setDate(eventStart.getDate() + 7 * addWeeks);
        const eventEnd = new Date(eventStart);
        eventEnd.setDate(eventEnd.getDate() + 6);

        if (
          !larryLand.scheduledEvents.find((e) => {
            e.scheduledStartTimestamp == eventStart.getTime() &&
              e.name === event.label;
          })
        ) {
          const theChannel = larryLand.channels.cache.get(
            testMode || !event.channel ? `1483731049937633293` : event.channel,
          );
          larryLand.scheduledEvents
            .create({
              description: `${event.event} event`,
              entityType: GuildScheduledEventEntityType.External,
              image: !event.emoji ? null : emojiImg(event.emoji),
              name: event.label,
              privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
              scheduledStartTime: eventStart,
              scheduledEndTime: eventEnd,
              entityMetadata: {
                location: theChannel.url,
              },
            })
            .then((createdEvent) => {
              logger.info(createdEvent, `Event created: ${event.event}`);
            })
            .catch((err) => {
              logger.error(err, `Could not create event: ${event.event}`);
            });
        } else {
          continue;
        }
      }
    }
  }
};

const getActiveEvents = async () => {
  const eventStart = new Date();
  eventStart.setSeconds(0);
  eventStart.setMinutes(0);
  eventStart.setHours(0);
  eventStart.setMilliseconds(0);
  if (eventStart.getDay() > 0) {
    eventStart.setDate(eventStart.getDate() - eventStart.getDay());
  }
  const eventWeek = dayjs(eventStart).week();
  const allEvents = await Events.findAll();
  return allEvents.filter((e) =>
    !testMode
      ? JSON.parse(e.weeks).includes(eventWeek)
      : e.weeks.includes(eventWeek),
  );
};

const updatePlayerEvents = async (event, players, interaction) => {
  const serverEvent = await Events.findOne({ where: { event: event } });
  let foundPlayers = await PlayerEvents.findAll({
    where: {
      user_id: {
        [Op.in]: players,
      },
      event: event,
    },
  });
  if (foundPlayers.length !== players.length) {
    // Add missing players
    const missingPlayers = players.filter(
      (p) => !foundPlayers.find((fp) => fp.user_id === p.id),
    );
    await PlayerEvents.bulkCreate(
      missingPlayers.map((p) => {
        return { user_id: p.user_id, event: event };
      }),
    );
  }
  // refresh the players
  foundPlayers = await PlayerEvents.findAll({
    where: {
      user_id: {
        [Op.in]: players,
      },
      event: event,
    },
  });

  // increment player counts
  await PlayerEvents.increment(
    { amount: 1 },
    {
      where: {
        user_id: {
          [Op.in]: players,
        },
        event: event,
      },
    },
  );
  if (serverEvent.goal > 0) {
    const exceededPlayers = foundPlayers.filter(
      (p) => p.amount >= serverEvent.goal && p.id,
    );
    const playersToClaim = await PlayerEvents.findAll({
      event: event,
      amount: {
        [Op.gte]: serverEvent.goal,
      },
      user_id: {
        [Op.notIn]: exceededPlayers,
      },
    });

    if (playersToClaim.length > 0) {
      // Award these players with event.UnlockId
      for (const player of playersToClaim) {
        const result = await giveUnlock(serverEvent.UnlockId, player);
        // send some message
        if (result && result !== false) {
          interaction.channel.send(
            `-# **For reaching ${serverEvent.goal} in ${serverEvent.label}, ${await displayUser(player, true)} just unlocked:**\n> ${result[1].value}`,
          );
        }
      }
    }
  }

  // find any players who have just exceeded the amount
};

module.exports = {
  refreshEvents: refreshEvents,
  getActiveEvents: getActiveEvents,
  updatePlayerEvents: updatePlayerEvents,
};
