const { ContainerBuilder, MessageFlags } = require(`discord.js`);
const { Unlock, PlayerUnlock, Specials, Games } = require(`inc/database`);
const { LarryColours } = require(`data/LarryImports`);
const logger = require(`inc/logger.js`);
const { Op } = require(`sequelize`);
const { displayUser } = require(`inc/commonFunctions`);
const { channels, supportGuildId, roles, testMode } = require(`data/config`);
/*
 * - Custom unlocks should be stored as event "custom"
 * - Add option to be able to give/remove a certain unlock
 * - Add option to enable/disable certain unlock from one/all
 */

const checkTops = async (client, sendAnnounce = true) => {
  try {
    logger.info(`** Checking for top players**`);
    const fetchedData = await Games.findAll();

    // with fetched data, we want to make it sortable
    const playerCounts = {};

    for (const row of fetchedData) {
      const gamePlayers = !testMode
        ? JSON.parse(row.game_players)
        : [...row.game_players];
      const gameWinners = !testMode
        ? JSON.parse(row.game_winners)
        : !row.game_winners
          ? []
          : [...row.game_winners];
      if (gamePlayers && (testMode || (!testMode && gamePlayers.length > 4))) {
        for (const player of gamePlayers) {
          if (!playerCounts[player]) {
            playerCounts[player] = {
              id: player,
              plays: 1,
              wins: 0,
              hosts: 0,
            };
          } else {
            playerCounts[player].plays = playerCounts[player].plays + 1;
          }
          if (gameWinners && gameWinners.includes(player)) {
            playerCounts[player].wins = playerCounts[player].wins + 1;
          }
        }

        // keep host separate incase the host left the game
        if (row.game_host !== client.user.id) {
          if (!playerCounts[row.game_host]) {
            playerCounts[row.game_host] = {
              id: row.game_host,
              plays: 0,
              wins: 0,
              hosts: 1,
            };
          } else {
            playerCounts[row.game_host].hosts =
              playerCounts[row.game_host].hosts + 1;
          }
        }
      }
    }

    // data is set, now we sort and display
    // use object.values to sort (id is [0])

    const sortableData = Object.values(playerCounts);
    if (sortableData && sortableData.length > 0) {
      sortableData.sort((a, b) => b.plays - a.plays);
      const topPlayer = sortableData[0];

      // check if topPlayer has the unlock, if not, remove from whoever has it
      const topPlayerUnlock = await Unlock.findOne({
        where: { event: `top_player` },
      });
      const topPlayersUnlocks = await PlayerUnlock.findAll({
        where: { user_id: topPlayer.id },
      });
      if (
        topPlayerUnlock &&
        !topPlayersUnlocks.find((u) => u.UnlockId === topPlayerUnlock.id)
      ) {
        // They don't have it
        // remove from whoever does
        await removeUnlock(topPlayerUnlock.id, false);
        // give to new top
        await giveUnlock(topPlayerUnlock.id, topPlayer.id);
        // send a message

        if (sendAnnounce) {
          const displayName = await displayUser(topPlayer.id, false);
          const announceContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.DarkGold)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `${displayName} is now Larry's #1 player! They get access to a special Flair.`,
              ),
            );
          const theChannel = await client.channels.cache.get(channels.botSpam);
          theChannel.send({
            components: [announceContainer],
            flags: MessageFlags.IsComponentsV2,
          });
        }
      }

      sortableData.sort((a, b) => b.wins - a.wins);
      const topWinner = sortableData[0];

      // check if topPlayer has the unlock, if not, remove from whoever has it
      const topWinnerUnlock = await Unlock.findOne({
        where: { event: `top_winner` },
      });
      const topWinnerUnlocks = await PlayerUnlock.findAll({
        where: { user_id: topWinner.id },
      });
      if (
        topWinnerUnlock &&
        !topWinnerUnlocks.find((u) => u.UnlockId === topWinnerUnlock.id)
      ) {
        // They don't have it
        // remove from whoever does
        await removeUnlock(topWinnerUnlock.id, false);
        // give to new top
        await giveUnlock(topWinnerUnlock.id, topWinner.id);
        // send a message
        if (sendAnnounce) {
          const displayName = await displayUser(topWinner.id, false);
          const announceContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.DarkGold)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `${displayName} is now Larry's #1 winner! They get access to a special Flair.`,
              ),
            );
          const theChannel = await client.channels.cache.get(channels.botSpam);
          theChannel.send({
            components: [announceContainer],
            flags: MessageFlags.IsComponentsV2,
          });
        }
      }

      sortableData.sort((a, b) => b.hosts - a.hosts);
      const topHost = sortableData[0];

      // check if topPlayer has the unlock, if not, remove from whoever has it
      const topHostUnlock = await Unlock.findOne({
        where: { event: `top_host` },
      });
      const topHostsUnlocks = await PlayerUnlock.findAll({
        where: { user_id: topHost.id },
      });
      if (
        topHostUnlock &&
        !topHostsUnlocks.find((u) => u.UnlockId === topHostUnlock.id)
      ) {
        // They don't have it
        // remove from whoever does
        await removeUnlock(topHostUnlock.id, false);
        // give to new top
        await giveUnlock(topHostUnlock.id, topHost.id);
        // send a message
        if (sendAnnounce) {
          const displayName = await displayUser(topHost.id, false);
          const announceContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.DarkGold)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `${displayName} is now Larry's #1 player! They get access to a special Flair.`,
              ),
            );
          const theChannel = await client.channels.cache.get(channels.botSpam);
          theChannel.send({
            components: [announceContainer],
            flags: MessageFlags.IsComponentsV2,
          });
        }
      }
    }
  } catch (e) {
    logger.error(e, `Updating tops error`);
  }

  try {
    logger.info(`** Updating VIP Unlocks`);
    // find the booster & patreon unlocks
    const vipUnlocks = await Unlock.findAll({
      where: {
        event: {
          [Op.in]: [`patreon`, `booster`],
        },
      },
    });

    const unlockUsers = await PlayerUnlock.findAll({
      where: {
        UnlockId: {
          [Op.in]: vipUnlocks.filter((u) => u.id),
        },
      },
    });

    if (
      vipUnlocks &&
      vipUnlocks.length > 0 &&
      unlockUsers &&
      unlockUsers.length > 0
    ) {
      // check the users roles

      const larryLand = client.guilds.cache.get(supportGuildId);
      for (const unlockUser of unlockUser) {
        const serverMember = await larryLand.members
          .fetch(unlockUser.user_id)
          .catch(
            async (err) =>
              logger.warn(
                err,
                `Unable to find member ${unlockUser.user_id}. Deleting unlocks`,
              ),
            await PlayerUnlock.destroy({
              where: {
                user_id: unlockUser.user_id,
                UnlockId: {
                  [Op.in]: vipUnlocks.filter((u) => u.id),
                },
              },
            }).catch((dbErr) => logger.warn(dbErr, `Unable to delete unlocks`)),
          );

        if (!serverMember) {
          // do nothing
        } else {
          // check members roles
          if (!serverMember.roles.cache.has(roles.booster)) {
            // no booster
            const bUnlock = vipUnlocks.find((u) => u.event === `booster`);
            const removed = await removeUnlock(
              bUnlock.id,
              false,
              serverMember.user.id,
            );
            if (!removed) {
              logger.warn(
                `Unable to remove booster unlock from ${serverMember.user.id}`,
              );
            } else {
              logger.warn(
                `Booster unlock removed from ${serverMember.user.id}`,
              );
            }
          }
          if (!serverMember.roles.cache.has(roles.sponsor)) {
            // no spnsor
            const bUnlock = vipUnlocks.find((u) => u.event === `patreon`);
            const removed = await removeUnlock(
              bUnlock.id,
              false,
              serverMember.user.id,
            );
            if (!removed) {
              logger.warn(
                `Unable to remove Patreon unlock from ${serverMember.user.id}`,
              );
            } else {
              logger.warn(
                `Patreon unlock removed from ${serverMember.user.id}`,
              );
            }
          }
        }
      }
    }
  } catch (e) {
    logger.error(e, `Update VIP unlocks error`);
  }
};

const createUnlock = async (value, type, event = null, expiry = 0) => {
  // create an unlock
  // send confirm
  try {
    const [unlock, created] = await Unlock.findOrCreate({
      where: {
        value: value,
        type: type,
        event: event,
      },
    });

    if (expiry && expiry > 0) {
      const expDate = new Date();
      expDate.setDate(expDate.getDate() + expiry);
      await unlock.update({
        expiry: expDate,
      });
    }

    return !unlock ? false : [unlock, created];
  } catch (e) {
    logger.error(e, `Create Unlock error`);
    return false;
  }
};

const giveUnlock = async (unlockId, userId, days = 0) => {
  const unlock = await Unlock.findOne({ where: { id: parseInt(unlockId) } });
  if (!unlock) {
    logger.warn(`Could not find unlock ${unlockId}`);
    return false;
  }
  try {
    const exp = new Date();
    if (days > 0) {
      exp.setDate(exp.getDate() + days);
    }
    const playerUnlock = await PlayerUnlock.create({
      user_id: userId,
      enabled: false,
      UnlockId: unlock.id,
      end_date: days > 0 ? exp : null,
    });
    return [playerUnlock, unlock];
  } catch (e) {
    logger.error(e, `Give Unlock error`);
    return false;
  }
};

const removeUnlock = async (unlockId, del = false, userId = null) => {
  const unlock = await Unlock.findOne({ where: { id: unlockId } });
  if (!unlock) {
    logger.warn(`Could not find unlock ${unlockId}`);
    return false;
  }
  try {
    const theWhere = {
      UnlockId: unlock.id,
    };
    if (userId !== null) {
      theWhere[`user_id`] = userId;
    }
    await PlayerUnlock.destroy(theWhere);
    if (del && del === true) {
      await unlock.destroy();
    }
    return true;
  } catch (e) {
    logger.error(e, `Remove Unlock error`);
    return false;
  }

  // remove from all players
  // delete the unlock
  // send confirm
};

const toggleUnlock = async (unlockId, userId) => {
  const unlock = await Unlock.findOne({ where: { id: unlockId } });
  if (!unlock) {
    logger.warn(`Could not find unlock ${unlockId}`);
    return false;
  }

  const playerUnlock = await PlayerUnlock.findOne({
    where: { user_id: userId, UnlockId: unlockId },
  });
  if (!playerUnlock) {
    logger.warn(`Player ${userId} does not have unlock ${unlockId}`);
    return false;
  }
  await PlayerUnlock.update(
    { enabled: false, type: unlock.type },
    {
      where: { user_id: userId },
    },
  );
  await playerUnlock.update({ enabled: true });
  return [unlock, playerUnlock];
};

const removeExpired = async () => {
  logger.info(`- Removing expired unlocks...`);
  let allExpired = await PlayerUnlock.findAll({
    where: {
      enabled: true,
      end_date: {
        [Op.lt]: new Date(),
      },
    },
  });

  await PlayerUnlock.destroy({
    where: {
      id: {
        [Op.in]: allExpired.map((e) => e.id),
      },
    },
  });
  logger.info(`- ${allExpired.length} expired unlocks deleted.`);
  logger.info(`- Removing expired specials...`);
  allExpired = await Specials.findAll({
    where: {
      expiry: {
        [Op.not]: null,
        [Op.lt]: new Date(),
      },
    },
  });

  await Specials.destroy({
    where: {
      id: {
        [Op.in]: allExpired.map((e) => e.id),
      },
    },
  });
  logger.info(`- ${allExpired.length} expired specials deleted.`);
};

module.exports = {
  createUnlock: createUnlock,
  giveUnlock: giveUnlock,
  removeUnlock: removeUnlock,
  toggleUnlock: toggleUnlock,
  removeExpired: removeExpired,
  checkTops: checkTops,
};
