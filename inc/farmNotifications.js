const { displayUser } = require(`inc/commonFunctions`);
const { PlayerFarms, FarmNotifications, Players, Friendships } = require(
  `inc/database`,
);
const { Op } = require(`sequelize`);
const logger = require(`inc/logger`);
const { urls, channels, testMode } = require(`data/config`);
const { channelMention, time } = require(`discord.js`);

module.exports = async (client) => {
  // do stuff
  // look for jobs which have completed within last 5 minutes
  // send notification

  const start = new Date();
  start.setMinutes(start.getMinutes() - 3);
  const end = new Date();

  const allFarms = await PlayerFarms.findAll({
    where: {
      harvested: null,
      expiry: {
        [Op.lt]: end,
        [Op.gt]: start,
      },
    },
  });
  const allFarmNotifications = await FarmNotifications.findAll();

  if (allFarms.length > 0) {
    for (const farm of allFarms) {
      const msgUserNotifications = allFarmNotifications.find(
        (u) => u.user_id === farm.user_id,
      );
      if (msgUserNotifications && msgUserNotifications.send_dm === true) {
        const msgContent = [
          `${await displayUser(farm.user_id, true)}, your **${farm.item.toUpperCase()}** is ready to harvest.`,
          `-# Head to ${channelMention(channels.farm)} to do that now.`,
        ];

        await client.users
          .send(farm.user_id, msgContent.join(`\n`))
          .catch((e) => {
            logger.error(e, `Unable to send farm message to ${farm.user_id}`);
          });
      }

      if (msgUserNotifications && msgUserNotifications.send_channel === true) {
        try {
          const msgContent = [
            `${await displayUser(farm.user_id, true)}, your **${farm.item.toUpperCase()}** is ready to harvest.`,
          ];

          const pingChannel = client.channels.cache.get(
            !testMode ? `1474314791878131763` : `1335771719029489795`,
          );

          await pingChannel.send(msgContent.join(`\n`));
        } catch (e) {
          logger.error(e, `Unable to send farm message`);
        }
      }
    }
  }

  /* Vote Reminders 
  const lastVoteEnd = new Date();
  const lastVoteStart = new Date();
  lastVoteStart.setHours(lastVoteStart.getHours() - 12);
  lastVoteStart.setMinutes(lastVoteStart.getMinutes() - 2);
  lastVoteEnd.setHours(lastVoteEnd.getHours() - 12);

  // If they last voted between the start and end, send reminder
  const allVotes = await Players.findAll({
    where: {
      vote_last: {
        [Op.not]: null,
        [Op.lt]: lastVoteEnd,
        [Op.gt]: lastVoteStart,
      },
    },
  });

  const voteReminders = allFarmNotifications.filter(
    (n) =>
      n.vote_reminder === true &&
      allVotes.map((u) => u.user_id).includes(n.user_id),
  );

  if (voteReminders && voteReminders.length > 0) {
    for (const vote of voteReminders) {
      const msgContent = [
        `${await displayUser(vote.user_id, true)}, you can now vote again.`,
        `> [Click here to vote now](${urls.vote})`,
        `-# You can disable these messages in your /profile**`,
      ];

      await client.users
        .send(vote.user_id, msgContent.join(`\n`))
        .catch((e) => {
          logger.error(
            e,
            `Unable to send vote notification to ${vote.user_id}`,
          );
        });
    }
  }
*/
  const pokeReminders = allFarmNotifications.filter(
    (n) => n.poke_reminder === true,
  );
  const firstStart = new Date();
  firstStart.setMinutes(firstStart.getMinutes() - 62);
  const firstEnd = new Date();
  firstEnd.setMinutes(firstEnd.getMinutes() - 59);
  const secondDate = new Date();
  secondDate.setMinutes(secondDate.getMinutes() - 60);
  // Find friendships where primary_user_id is in above, primary_last_vote between 22h58m and 23h1m ago and secondary_last_vote within 24h OR secondary_user_id is in above, seconday_last_vote between 22h58m and 23h1m ago and primary_last_vote within 24h
  const friendships = await Friendships.findAll({
    where: {
      [Op.or]: [
        {
          [Op.and]: [
            {
              primary_user_id: {
                [Op.in]: pokeReminders.map((r) => r.user_id),
              },
            },
            {
              primary_last_poke: {
                [Op.between]: [firstStart, firstEnd],
              },
            },
            {
              secondary_last_poke: {
                [Op.gte]: secondDate,
              },
            },
          ],
        },

        {
          [Op.and]: [
            {
              secondary_user_id: {
                [Op.in]: pokeReminders.map((r) => r.user_id),
              },
            },
            {
              secondary_last_poke: {
                [Op.between]: [firstStart, firstEnd],
              },
            },
            {
              primary_last_poke: {
                [Op.gte]: secondDate,
              },
            },
          ],
        },
      ],
    },
  });
  // for each friendship,
  // send notification to whoever is has the earlier last_poke
  for (const friendship of friendships) {
    const cd = new Date();
    cd.setHours(cd.getHours() + 1);
    if (
      friendship.secondary_last_poke < friendship.primary_last_poke &&
      allFarmNotifications.find(
        (n) =>
          n.user_id === friendship.secondary.user_id &&
          n.poke_reminder === true,
      )
    ) {
      // send to secondary
      client.users.send(
        friendship.secondary_user_id,
        `${await displayUser(friendship.secondary_user_id, true)}, you need to poke ${await displayUser(friendship.primary_user_id, true)} before it's too late! Use the **/poke** command in any Larry channel. Time ends ${time(cd, `R`)}`,
      );
      logger.info(friendship.secondary_user_id, `Secondary poke reminder sent`);
    } else if (
      friendship.primary_last_poke < friendship.secondary_last_poke &&
      allFarmNotifications.find(
        (n) =>
          n.user_id === friendship.primary.user_id && n.poke_reminder === true,
      )
    ) {
      // send to primary
      client.users.send(
        friendship.secondary_user_id,
        `${await displayUser(friendship.primary_user_id, true)}, you need to poke ${await displayUser(friendship.secondary_user_id, true)} before it's too late! Use the **/poke** command in any Larry channel. Time ends ${time(cd, `R`)}`,
      );
      logger.info(friendship.primary_user_id, `Primary poke reminder sent`);
    }
  }
};
