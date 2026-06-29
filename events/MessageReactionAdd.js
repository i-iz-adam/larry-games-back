const { Events } = require(`discord.js`);
const { supportGuildId } = require(`data/config`);
const { PlayerEasterEggs } = require(`inc/database`);
const secretUnlocked = require(`inc/secretUnlocked`);
const { giveCoin } = require(`inc/larryCoin`);

module.exports = {
  name: Events.MessageReactionAdd,
  async execute(reaction, user) {
    if (reaction.message.guild.id !== supportGuildId || user.bot) return;

    if (reaction.emoji !== `❤️`) return;
    const partnerChannel = reaction.message.client.channels.cache.get(``);
    if (!partnerChannel) return;
    const thread = partnerChannel.threads.cache.find(
      (x) => x.id === reaction.message.channel.id,
    );
    if (!thread) return;
    // eslint-disable-next-line no-unused-vars
    const [easterEgg, created] = await PlayerEasterEggs.findOrCreate({
      where: {
        user_id: user.id,
        ee_name: `love-thy-partner`,
      },
    });
    if (created) {
      const amount = await secretUnlocked(`love-thy-partner`, reaction.message);

      await giveCoin([user.id], amount, reaction.message.guild.id);
    }
  },
};
