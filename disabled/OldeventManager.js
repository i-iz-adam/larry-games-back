// if they reach the goal, send message to to-do give them the event flair
// keep manual for now, incase we want to change it each time?

const {
  ContainerBuilder,
  LarryColours,
  MessageFlags,
  GuildScheduledEventEntityType,
  GuildScheduledEventPrivacyLevel,
} = require(`discord.js`);
const { PlayerEvents, PlayerUnlock, FriendshipDaily } = require(`inc/database`);
const { giveUnlock } = require(`inc/unlockManager`);

const { Op } = require(`sequelize`);
const botEvents = require(`data/weeklyEvents`);
const secretUnlocked = require(`inc/secretUnlocked`);
const { emojiImg, ucWords, displayUser } = require(`inc/commonFunctions`);
const logger = require(`inc/logger`);
const { supportGuildId, channels } = require(`data/config`);
const dayjs = require(`dayjs`);
const weekOfYear = require(`dayjs/plugin/weekOfYear`);
dayjs.extend(weekOfYear);

const checkEvents = async (client, clearFriendships = false) => {
  if (clearFriendships) {
    await FriendshipDaily.destroy({ truncate: true });
  }
  if (!testMode) {
    const larryLand = client.guilds.cache.get(supportGuildId);
    const allEvents = await larryLand.scheduledEvents.fetch();

    // create the next event

    let w = 0;
    let weekDiff = 0;
    for (let eventCount = 0; eventCount < 5; eventCount++) {
      let nextEvent = false;
      while (!nextEvent) {
        if (w > 52) w = 1;

        if (botEvents.find((e) => e.weeks.includes(w))) {
          nextEvent = botEvents.find((e) => e.weeks.includes(w));
        } else {
          weekDiff++;
        }
        w++;
      }
      if (nextEvent) {
        // make sure it's in the calendar
        const eventStart = new Date();
        eventStart.setDate(
          eventStart.getDate() + ((1 + 7 - eventStart.getDay()) % 7 || 7),
        );
        eventStart.setDate(eventStart.getDate() + 7 * weekDiff);
        eventStart.setHours(0);
        eventStart.setMilliseconds(0);
        eventStart.setMinutes(0);
        eventStart.setSeconds(0);

        const eventEnd = new Date(eventStart);
        eventEnd.setDate(eventEnd.getDate() + 7);

        const foundGuildEvent = allEvents.find(
          (e) =>
            e.name === nextEvent.label &&
            e.scheduledStartTimestamp == eventStart.getTime(),
        );

        if (!foundGuildEvent) {
          // create it
          const theChannel = larryLand.channels.cache.get(
            !testMode ? nextEvent.channel : `1483731049937633293`,
          );
          larryLand.scheduledEvents
            .create({
              description: `${ucWords(nextEvent.type)} event`,
              entityType: GuildScheduledEventEntityType.External,
              image: emojiImg(nextEvent.emote.split(`>`)[0] + `>`),
              name: nextEvent.label,
              privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
              scheduledStartTime: eventStart,
              scheduledEndTime: eventEnd,
              entityMetadata: {
                location: theChannel.url,
              },
            })
            .then((event) => {
              logger.info(event, `Server event created`);
            })
            .catch((err) => {
              logger.error(err, `Could not create event`);
            });
        }
        weekDiff++;
      }
    }
  }
};

const checkEventGoal = async (client, userId, amount = 1) => {
  if (
    !client.activeBotEvent ||
    !client.activeBotEvent.flair ||
    client.activeBotEvent.flair < 0
  ) {
    return false;
  }

  for (const player of userId) {
    await PlayerEvents.findOrCreate({
      where: { user_id: player, event: client.activeBotEvent.key },
    });
  }

  await PlayerEvents.increment(
    {
      amount: amount,
    },
    {
      where: {
        user_id: {
          [Op.in]: userId,
        },
      },
    },
  );

  const reachedPlayers = await PlayerEvents.findAll({
    where: {
      event: client.activeBotEvent.key,
      amount: {
        [Op.gte]: client.activeBotEvent.goal,
      },
    },
  });

  for (const reachedPlayer of reachedPlayers) {
    const playerUnlock = await PlayerUnlock.findOne({
      where: { user_id: reachedPlayer, UnlockId: client.activeBotEvent.flair },
    });

    if (!playerUnlock) {
      // create
      const response = await giveUnlock(
        client.activeBotEvent.flair,
        reachedPlayer,
      );

      if (response && response[1]) {
        const theChannel = await client.channels.cache.get(channels.votes);
        const playerDisplay = await displayUser(reachedPlayer, true);

        const textContent = [
          `${playerDisplay} reached the goal for **${client.activeBotEvent.label}** and unlocked the flair.`,
        ];

        const announceContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.Gold)
          .addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(textContent.join(`\n`)),
              )
              .setThumbnailAccessory((thumbnail) =>
                thumbnail.setURL(
                  emojiImg(`<:Larry_excited:1413095289954369547>`),
                ),
              ),
          );
        const theMsg = await theChannel.send({
          components: [announceContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        let farmEvents = botEvents.filter((e) => e.type === `farm` && e.flair);
        let playerAllUnlocks = await PlayerUnlock.findAll({
          where: {
            user_id: reachedPlayer,
            UnlockId: {
              [Op.in]: farmEvents,
            },
          },
        });

        if (farmEvents.every((e) => playerAllUnlocks.find((u) => u.id === e))) {
          // They have them all
          await giveUnlock(121, reachedPlayer, 0);
          await secretUnlocked(`farm-events`, theMsg);
        }
        farmEvents = botEvents.filter((e) => e.flair);
        playerAllUnlocks = await PlayerUnlock.findAll({
          where: {
            user_id: reachedPlayer,
            UnlockId: {
              [Op.in]: farmEvents,
            },
          },
        });
        if (farmEvents.every((e) => playerAllUnlocks.find((u) => u.id === e))) {
          // They have them all
          await giveUnlock(122, reachedPlayer, 0);
          await secretUnlocked(`year-events`, theMsg);
        }
      }
    }
  }
};

module.exports = {
  checkEventGoal: checkEventGoal,
  checkEvents: checkEvents,
};
