const { LarryCoin, PremiumGuilds } = require(`inc/database`);
const { client } = require(`../index`);
const { supportGuildId } = require(`data/config`);
const { Op } = require(`sequelize`);
const { LarryEmoji } = require(`data/LarryImports`);
const logger = require(`inc/logger`);

const roleBonuses = {
  "1445970423358685245": 0.05,
  "1216231312223113246": 0.05,
  "1215799446122795018": 0.05,
  "1390114158531575818": 0.05,
};
const partnerBonus = 1.05;

const giveCoin = async (players = [], amount = 1, guild_id = false) => {
  // Players is usually theGame.players or theGame.winners or [host] and an array
  // For each player, make sure they exist
  // Increment all
  const bonuses = [];
  if (!Array.isArray(players) || players.length < 1) {
    logger.warn(`Cannot give coins as Players is not an array`);
    return [false, `Players must be an array.`];
  } else {
    try {
      const larryPartner = await PremiumGuilds.findOne({
        where: { guild_id: guild_id, end_datetime: null },
      });

      if (larryPartner) {
        bonuses.push(`partner`);
      }
      const actualAmount = !larryPartner ? amount : amount * partnerBonus;
      let publicAmount = actualAmount;
      if (players.length > 0) {
        for (const player of players) {
          await LarryCoin.findOrCreate({
            where: { user_id: player },
          });
        }

        // increment all first

        await LarryCoin.increment(
          { current_amount: actualAmount },
          {
            where: {
              user_id: {
                [Op.in]: players,
              },
            },
          },
        );

        // Then check for role bonues

        const larryLand = await client.guilds.cache.get(supportGuildId);

        for (const player of players) {
          const llMember = larryLand.members.cache.get(player);
          if (llMember) {
            for (const roleBonus of Object.keys(roleBonuses)) {
              if (llMember.roles.cache.has(roleBonus)) {
                bonuses.push(roleBonus);
                publicAmount = publicAmount + amount * roleBonuses[roleBonus];
                await LarryCoin.increment(
                  { current_amount: amount * roleBonuses[roleBonus] },
                  {
                    where: {
                      user_id: player,
                    },
                  },
                );
              }
            }
          }

          if (client.activeBirthdays.includes(player)) {
            bonuses.push(`birthday`);
            publicAmount = publicAmount + amount * 0.05;
            await LarryCoin.increment(
              { current_amount: amount * 0.05 },
              {
                where: {
                  user_id: player,
                },
              },
            );
          }
        }
      }
      return [
        true,
        players.length > 1 ? actualAmount : publicAmount,
        players.length,
        bonuses,
      ];
    } catch (e) {
      logger.error(e, `Coin add error`);

      return [false, `An error occurred while adding ${LarryEmoji.larry_gold}`];
    }
  }
};
const takeCoin = async (user_id = ``, amount = 1) => {
  // Take can only be done one at a time
  try {
    const [player, created] = await LarryCoin.findOrCreate({
      where: { user_id: user_id },
    });

    if (!created) {
      const actualAmount =
        amount > player.current_amount ? player.current_amount : amount;
      await player.increment({ current_amount: actualAmount * -1 });
      return [true, actualAmount];
    } else {
      return [false, `Insufficient ${LarryEmoji.larry_gold}`];
    }
  } catch (e) {
    logger.error(e, `Coin remove error`);
    return [false, `An error occurred while removing ${LarryEmoji.larry_gold}`];
  }
};
const getCoin = async (user_id = ``) => {
  try {
    const [player] = await LarryCoin.findOrCreate({
      where: { user_id: user_id },
    });
    return [true, player.current_amount];
  } catch (e) {
    logger.error(e, `Coin get error`);
    return [false, `An error occurred while getting ${LarryEmoji.larry_gold}`];
  }
};
const getAllCoins = async () => {
  try {
    const allLarryCoin = await LarryCoin.findAll();
    return [true, allLarryCoin];
  } catch (e) {
    logger.error(e, `Coin get all error`);
    return [false, `An error occurred while getting ${LarryEmoji.larry_gold}`];
  }
};

const resetCoin = async (user_id = ``) => {
  try {
    const [player] = await LarryCoin.findOrCreate({
      where: { user_id: user_id },
    });

    const actualAmount = player.current_amount;
    await player.update({ current_amount: 0 });
    return [true, actualAmount];
  } catch (e) {
    logger.error(e, `Coin reset error`);
    return [
      false,
      `An error occurred while resetting user's ${LarryEmoji.larry_gold}`,
    ];
  }
};

module.exports = {
  giveCoin: giveCoin,
  takeCoin: takeCoin,
  getCoin: getCoin,
  getAllCoins: getAllCoins,
  resetCoin: resetCoin,
};
