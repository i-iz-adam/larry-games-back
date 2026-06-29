const { PlayerPerks } = require(`inc/database`);
const { Op } = require(`sequelize`);
const logger = require(`inc/logger`);

module.exports = {
  getPerks: async (perk, players = [], remove = false) => {
    const allPerks = await PlayerPerks.findAll({
      where: {
        perk: perk,
        quantity: {
          [Op.gt]: 0,
        },
        user_id: {
          [Op.in]: players,
        },
      },
    });

    if (remove && remove === true) {
      await PlayerPerks.increment(
        {
          quantity: -1,
        },
        {
          where: {
            perk: perk,
            user_id: {
              [Op.in]: players,
            },
            quantity: {
              [Op.gt]: 0,
            },
          },
        },
      );
    }

    return allPerks.map((p) => p.user_id);
  },
  givePerk: async (perk, player) => {
    try {
      const [playerPerk] = await PlayerPerks.findOrCreate({
        where: {
          player: player,
          perk: perk,
        },
      });
      await playerPerk.increment({ quantity: 1 });
      return true;
    } catch (e) {
      logger.error(e, `Perk add error`);
      return false;
    }
  },
};
