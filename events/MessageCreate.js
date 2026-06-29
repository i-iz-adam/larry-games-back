const {
  Events,
  ChannelType,
  time,
  ContainerBuilder,
  PermissionsBitField,
  MessageFlags,
} = require(`discord.js`);
const { wwMsg } = require(`commands/games/ww.js`);
const { teamMsg } = require(`commands/games/boats.js`);
const { PlayerEasterEggs, Games, PremiumGuilds, afkUsers } = require(
  `inc/database`,
);
const { bannedUsers, botAdmins, botStaff } = require(`data/config`);
const { wwRoles } = require(`data/help`);
const { giveCoin } = require(`inc/larryCoin`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const { displayUser, cancelGame } = require(`inc/commonFunctions`);
const secretUnlocked = require(`inc/secretUnlocked`);
const { Op } = require(`sequelize`);
const { processInfinityAnswer } = require(`inc/infinityGames`);

const responses = [
  `It is certain`,
  `It is decidedly so`,
  `Without a doubt`,
  `Most likely`,
  `Outlook good`,
  `Yes`,
  `Signs point to yes`,
  `Don't count on it`,
  `My reply is no`,
  `My sources say no`,
  `Outlook not so good`,
  `Very doubtful`,
  `You know I can't answer that.`,
  `Reply hazy, try again`,
  `Ask again later`,
  `Better not tell you now`,
  `Cannot predict now`,
  `Concentrate and ask again`,
];

module.exports = {
  name: Events.MessageCreate,
  async execute(message) {
    const activeGame = !message.client.activeGames.has(message.channel.id)
      ? null
      : message.client.activeGames.get(message.channel.id);

    if (message.author.bot || bannedUsers.includes(message.author.id)) {
      return; // Ignore all bot and banned member messages
    } else if (
      message.content.toLowerCase().includes(message.client.user.id) &&
      message.content.toLowerCase().includes(`can i have coins`)
    ) {
      const easterEgg = await PlayerEasterEggs.findOne({
        where: {
          user_id: message.author.id,
          ee_name: `ask`,
        },
      });

      if (!easterEgg) {
        message.reply(`Perhaps ask nicer.`);
      }
      return;
    } else if (
      message.content.toLowerCase().includes(message.client.user.id) &&
      message.content.toLowerCase().includes(`can i please have coins`)
    ) {
      // eslint-disable-next-line no-unused-vars
      const [easterEgg, created] = await PlayerEasterEggs.findOrCreate({
        where: {
          user_id: message.author.id,
          ee_name: `ask`,
        },
      });

      if (created) {
        const amount = await secretUnlocked(`ask`, message);

        const response = await giveCoin(
          [message.author.id],
          amount,
          message.guild.id,
        );

        if (response[0] === true) {
          message.reply(
            `Well, seeing you asked nicely, heres some ${LarryEmoji.larry_gold}.`,
          );
        } else {
          message.reply(`Sorry, I can't do that right now.`);
        }
      }
      return;
    } else if (
      (botAdmins.includes(message.author.id) ||
        botStaff.includes(message.author.id)) &&
      message.content
        .toLowerCase()
        .split(` `)[0]
        .includes(message.client.user.id)
    ) {
      const command = message.content.toLowerCase().split(` `)[1];
      if (command === `listen`) {
        // return with ping
        message.reply(`I'm listening...`);
      } else if (command === `game`) {
        // respond with game info
        const theGame = message.client.activeGames.get(message.channel.id);
        if (!theGame) {
          message.reply(`There is no game here.`);
        } else {
          const now = new Date(theGame.start);
          now.setSeconds(now.getSeconds() + theGame.startIn);
          message.reply(
            `**${theGame.game.toUpperCase()}** (${theGame.players.length} player${theGame.players.length === 1 ? `` : `s`}), hosted by ${await displayUser(theGame.host, false)} ${!theGame.started ? `starts` : `created`} ${time(now, `R`)}`,
          );
        }
      } else if (command === `server`) {
        // respond server info

        const partner = await PremiumGuilds.findOne({
          where: { guild_id: message.channel.guild.id, end_datetime: null },
        });
        const serverContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.default)
          .addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `# ${message.channel.guild.name}${
                    !message.channel.guild.description
                      ? ``
                      : `\n_` + message.channel.guild.description + `_`
                  }`,
                ),
              )
              .setThumbnailAccessory((thumbnail) =>
                thumbnail
                  .setDescription(message.guild.name)
                  .setURL(message.guild.iconURL({ dynamic: true })),
              ),
          );

        const now = new Date();
        now.setHours(0);
        now.setMinutes(0);
        now.setSeconds(0);
        now.setMilliseconds(0);
        const games = {
          overall: await Games.count({
            where: {
              guild_id: message.channel.guild.id,
            },
          }),
          today: await Games.count({
            where: {
              guild_id: message.channel.guild.id,
              createdAt: { [Op.gt]: now },
            },
          }),
        };
        now.setDate(now.getDate() - 7);
        games[`week`] = await Games.count({
          where: {
            guild_id: message.channel.guild.id,
            createdAt: { [Op.gt]: now },
          },
        });

        now.setDate(1);
        games[`month`] = await Games.count({
          where: {
            guild_id: message.channel.guild.id,
            createdAt: { [Op.gt]: now },
          },
        });
        now.setDate(1);
        now.setMonth(0);
        games[`year`] = await Games.count({
          where: {
            guild_id: message.channel.guild.id,
            createdAt: { [Op.gt]: now },
          },
        });

        const joined = new Date(message.channel.guild.joinedTimestamp);
        const desc = [
          `-# **Server Info**`,
          `\`Members:           \` ${message.channel.guild.memberCount}`,
          `\`Created:           \` ${time(message.channel.guild.createdAt, `D`)}`,
          `\`Owner:             \` ${await displayUser(message.channel.guild.ownerId, false)}`,
          `\`Partner?           \` ${
            !partner
              ? LarryEmoji.cross
              : `Since ` + time(partner.createdAt, `D`)
          }`,
          ``,
          `-# **Bot Info**`,
          `\`Joined:            \` ${time(joined, `D`)}`,
          `\`Roles:             \` ${message.guild.members.me.roles.cache.filter((role) => role.name !== `@everyone`).map((role) => role)}`,
          `\`Permissions in:    \` <#${message.channel.id}>`,
          `\`- ViewChannel      \` ${
            !message.guild.members.me
              .permissionsIn(message.channel)
              .has([PermissionsBitField.Flags.ViewChannel])
              ? LarryEmoji.cross
              : LarryEmoji.check
          }`,
          `\`- SendMessages     \` ${
            !message.guild.members.me
              .permissionsIn(message.channel)
              .has([PermissionsBitField.Flags.SendMessages])
              ? LarryEmoji.cross
              : LarryEmoji.check
          }`,
          `\`- EmbedLinks       \` ${
            !message.guild.members.me
              .permissionsIn(message.channel)
              .has([PermissionsBitField.Flags.EmbedLinks])
              ? LarryEmoji.cross
              : LarryEmoji.check
          }`,
          `\`- AddReactions     \` ${
            !message.guild.members.me
              .permissionsIn(message.channel)
              .has([PermissionsBitField.Flags.AddReactions])
              ? LarryEmoji.cross
              : LarryEmoji.check
          }`,
          `\`- UseExternalEmojis\` ${
            !message.guild.members.me
              .permissionsIn(message.channel)
              .has([PermissionsBitField.Flags.UseExternalEmojis])
              ? LarryEmoji.cross
              : LarryEmoji.check
          }`,
          `\`- AttachFiles      \` ${
            !message.guild.members.me
              .permissionsIn(message.channel)
              .has([PermissionsBitField.Flags.AttachFiles])
              ? LarryEmoji.cross
              : LarryEmoji.check
          }`,
          ``,
          `-# **Hosting Stats**`,
          `\`OVERALL:           \` ${games.overall}`,
          `\`Today:             \` ${games.today}`,
          `\`This week:         \` ${games.week}`,
          `\`This month:        \` ${games.month}`,
          `\`This year:         \` ${games.year}`,
        ];

        // Permissions

        serverContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(desc.join(`\n`)),
        );
        message.reply({
          components: [serverContainer],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: {},
        });
      } else if (command === `cancel`) {
        // cancel game

        if (activeGame) {
          cancelGame(message);
        } else {
          message.reply({
            content: `${LarryEmoji.skull} There is no game to cancel.`,
          });
        }
      } else if (message.content.toLowerCase().at(-1) === `?`) {
        message.reply(responses[Math.floor(Math.random() * responses.length)]);
      }
      return;
    } else if (
      message.channel.type === ChannelType.DM &&
      message.client.activeGames.find(
        (g) => g.players && g.players.includes(message.author.id),
      )
    ) {
      const thisGame = message.client.activeGames.find(
        (g) => g.players && g.players.includes(message.author.id),
      );
      if (thisGame.game == `ww`) {
        const theWolves = Object.keys(thisGame.playerRoles).filter(
          (player) =>
            Object.keys(wwRoles).includes(thisGame.playerRoles[player]) ||
            thisGame.roleAbilities.cursedPlayer == player,
        );
        if (theWolves && theWolves.includes(message.author.id)) {
          wwMsg(
            message,
            `-# **${!message.author.displayName ? message.author.username : message.author.displayName}:**\n>>> ${message.content}`,
          );
        }
        return;
      } else if (thisGame.game == `boats`) {
        // it is boats

        teamMsg(
          message,
          `**${message.author.username}:** ${message.content}`,
          thisGame,
        );
        return;
      } else {
        return;
      }
    } else if (activeGame && activeGame.game === `infinity`) {
      processInfinityAnswer(message);
    } else {
      const currentAfkUsers = await afkUsers.findAll();
      if (currentAfkUsers.find((u) => u.user_id === message.author.id)) {
        await afkUsers.destroy({ where: { user_id: message.author.id } });
        await message.reply(`You are no longer AFK.`);
      } else {
        for (const afkUser of currentAfkUsers) {
          if (!message.content.includes(`<@${afkUser.user_id}>`)) {
            continue;
          } else {
            await message.reply(
              `${await displayUser(afkUser.user_id, true)} is AFK (since ${time(new Date(afkUser.createdAt), "R")}).${!afkUser.reason ? `` : `\n> _${afkUser.reason}_`}`,
            );
          }
        }
      }
    }
    return;
  },
};
