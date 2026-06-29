const {
  Events,
  ContainerBuilder,
  MessageFlags,
  userMention,
} = require("discord.js");
const { supportGuildId, roles, channels, urls } = require("data/config");
const logger = require("inc/logger");
const { LarryColours } = require("data/LarryImports");
const { premiumUser } = require("inc/premiumManager");
const { removeUnlock, giveUnlock } = require("inc/unlockManager");

module.exports = {
  name: Events.GuildMemberUpdate,
  async execute(oldMember, newMember) {
    if (
      oldMember.guild.id !== supportGuildId ||
      newMember.guild.id !== supportGuildId
    )
      return;

    const updatedRoles = {
      added: newMember.roles.cache
        .map((r) => r.id)
        .filter((r) => !oldMember.roles.cache.find((or) => or.id === r)),
      removed: oldMember.roles.cache
        .map((r) => r.id)
        .filter((r) => !newMember.roles.cache.find((or) => or.id === r)),
    };

    logger.info(
      updatedRoles,
      `Roles updated for ${newMember.user.id}:${updatedRoles.added.length ? ` +++${updatedRoles.added.join(`/`)}` : ""}${updatedRoles.removed.length ? ` ---${updatedRoles.removed.join(`/`)}` : ""}`,
    );
    try {
      const promoteChannel = newMember.guild.channels.cache.get(
        channels.botSpam,
      );

      const promoteContainer = new ContainerBuilder().setAccentColor(
        LarryColours.default,
      );

      const messageContent = [
        `### Thank you ${userMention(newMember.user.id, true)}!`,
      ];

      // Check tags
      if (
        newMember.user.primaryGuild &&
        newMember.user.primaryGuild.identityGuildId === supportGuildId &&
        newMember.user.primaryGuild.identityEnabled === true &&
        !newMember.roles.cache.has(roles.tag) &&
        !updatedRoles.added.includes(roles.tag)
      ) {
        // Add the role
        await newMember.roles.add(roles.tag);

        messageContent.push(
          `By adding the **LRRY** tag you're helping promote the server! You get a special role and new flair to display next to your name.`,
          `-# To view your flair, use **/profile** and select **Unlockables**`,
        );

        promoteContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(messageContent.join("\n")),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(
                "https://cdn.discordapp.com/emojis/1414165267482935348.gif",
              ),
            ),
        );
        logger.info(`Tag role ADDED to ${newMember.user.id}`);

        promoteChannel.send({
          components: [promoteContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        giveUnlock(144, newMember.user.id);
      } else if (
        newMember.roles.cache.has(roles.tag) &&
        (newMember.user.primaryGuild.identityGuildId !== supportGuildId ||
          newMember.user.primaryGuild.identityEnabled !== true)
      ) {
        // remove the role
        await newMember.roles.remove(roles.tag);
        logger.info(`Tag role REMOVED from ${newMember.user.id}`);
        removeUnlock(144, false, newMember.user.id);
      } else if (updatedRoles.added.includes(roles.booster)) {
        promoteContainer.setAccentColor(LarryColours.LuminousVividPink);
        messageContent.push(
          `Boosting the server helps make the server more fun for everyone. You have access to some more channels as well as access to more flair.`,
        );
        promoteContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(messageContent.join("\n")),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(
                "https://cdn.discordapp.com/emojis/1414165267482935348.gif",
              ),
            ),
        );
        logger.info(`${newMember.user.id} started BOOSTING`);
        promoteChannel.send({
          components: [promoteContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        giveUnlock(132, newMember.user.id);
        giveUnlock(139, newMember.user.id);
        giveUnlock(140, newMember.user.id);
      } else if (updatedRoles.removed.includes(roles.booster)) {
        logger.info(`${newMember.user.id} is no longer BOOSTING`);
        removeUnlock(132, false, newMember.user.id);
        removeUnlock(139, false, newMember.user.id);
        removeUnlock(140, false, newMember.user.id);
      } else if (updatedRoles.added.includes(roles.sponsor)) {
        promoteContainer.setAccentColor(LarryColours.Purple);
        messageContent.push(
          `Your Patreon subscription will not go unnoticed. You have access to some more channels, more flair and other special treats. Speak to Mark to know more.\n\n-# [Join the Larry Patreon to help keep the bot running and available to everyone](${
            urls.patreon
          }).`,
        );
        promoteContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(messageContent.join("\n")),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(
                "https://cdn.discordapp.com/emojis/1414165267482935348.gif",
              ),
            ),
        );
        logger.info(`${newMember.user.id} started SPONSORING`);
        promoteChannel.send({
          components: [promoteContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        giveUnlock(131, newMember.user.id);
      } else if (updatedRoles.removed.includes(roles.sponsor)) {
        await premiumUser(newMember.user.id, true);
        for (const vipRole of roles.vip) {
          if (newMember.roles.cache.has(vipRole)) {
            newMember.roles.remove(vipRole);
          }
        }
        logger.info(`${newMember.user.id} is no longer SPONSORING`);
        removeUnlock(132, false, newMember.user.id);
      }
    } catch (err) {
      logger.error(err, "Unable to process role updates");
    }
  },
};
