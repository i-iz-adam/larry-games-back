const { Events } = require(`discord.js`);

const logger = require(`inc/logger.js`);

module.exports = {
  name: Events.Warn,
  async execute(m) {
    logger.warn(m);
  },
};
