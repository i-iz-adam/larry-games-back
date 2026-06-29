const { Events } = require(`discord.js`);

const logger = require(`inc/logger.js`);

module.exports = {
  name: Events.Error,
  async execute(m) {
    logger.error(m, `Error Event`);
  },
};
