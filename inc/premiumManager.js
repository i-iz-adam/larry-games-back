const { token } = require("data/config");
const { PremiumGuilds } = require(`inc/database`);
const logger = require(`inc/logger`);

module.exports = {
  premiumGuild: async (guild_id, disable = false) => {
    try {
      // get guild's premium status
      // disable if true
      // Only end_datetime so it can easily be re-enabled later if they want
      if (disable) {
        await PremiumGuilds.update(
          {
            end_datetime: new Date(),
          },
          {
            where: {
              guild_id: guild_id,
            },
          },
        );

        await fetch(`https://discord.com/api/guilds/${guild_id}/members/@me`, {
          method: `PATCH`,
          headers: {
            "Content-Type": `application/json`,
            Authorization: `Bot ${token}`,
          },
          body: JSON.stringify({
            avatar: null,
            banner: null,
          }),
          // can do the same for banner
        }).catch((err) => {
          logger.error(err, `Client Member update error`);
        });
      }

      return await PremiumGuilds.findOne({
        where: {
          guild_id: guild_id,
          end_datetime: null,
        },
      });
    } catch (e) {
      logger.error(e, `Guild toggle error`);
      return false;
    }
  },
  premiumUser: async (user_id, disable = false) => {
    // list users premium guilds, disable all if true
    const premiumGuilds = await PremiumGuilds.findAll({
      where: {
        user_id: user_id,
        end_datetime: null,
      },
    });
    if (disable) {
      await PremiumGuilds.update(
        {
          end_datetime: new Date(),
        },
        {
          where: {
            user_id: user_id,
          },
        },
      );
      await premiumGuilds.reload();
      for (const guild of premiumGuilds) {
        await fetch(
          `https://discord.com/api/guilds/${guild.guild_id}/members/@me`,
          {
            method: `PATCH`,
            headers: {
              "Content-Type": `application/json`,
              Authorization: `Bot ${token}`,
            },
            body: JSON.stringify({
              avatar: null,
              banner: null,
            }),
            // can do the same for banner
          },
        ).catch((err) => {
          logger.error(err, `Client Member update error`);
        });
      }
    }
    return premiumGuilds;
  },
  linkGuildUser: async (user_id, guild_id, enable = true) => {
    // create or update link
    const [activeGuild, created] = await PremiumGuilds.findOrCreate({
      where: { guild_id: guild_id },
      defaults: { user_id: user_id },
    });
    if (!activeGuild) {
      return null;
    } else {
      await activeGuild.update({
        user_id: user_id,
        end_datetime: !enable && !created ? activeGuild.end_datetime : null,
      });
      await activeGuild.reload();
      return activeGuild;
    }
  },
};
