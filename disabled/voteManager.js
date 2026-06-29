const { ContainerBuilder, MessageFlags, ButtonStyle, ButtonBuilder } = require(
  `discord.js`,
);
const { Players, FarmNotifications } = require(`inc/database`);
const { urls, supportGuildId, channels } = require(`data/config`);
const { displayUser } = require(`inc/commonFunctions`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { giveCoin } = require(`inc/larryCoin`);
const logger = require(`inc/logger`);

const voteReactions = {
  69: `😏`,
  100: `💯`,
  666: `😈`,
};

const saveVote = async (vote, client) => {
  const userId = vote.user;
  const voteGain = 50;
  const [player] = await Players.findOrCreate({
    where: { user_id: userId },
  });
  const [playerNotifications] = await FarmNotifications.findOrCreate({
    where: { user_id: userId },
  });

  const cooldown = new Date();
  cooldown.setHours(cooldown.getHours() - 6);

  if (new Date(player.vote_last).getTime() >= cooldown.getTime()) {
    return;
  } else {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);

    const theUpdate = {
      vote_count: player.vote_count + 1,
    };

    const lastVote = new Date(player.vote_last);
    if (
      yesterday.getTime() > lastVote.getTime() && // vote was since midnight yesterday
      lastVote.getTime() < today.getTime() // but before today midnight
    ) {
      // reset streak
      theUpdate[`vote_streak`] = 1;
    } else {
      theUpdate[`vote_streak`] = player.vote_streak + 1;
    }
    if (theUpdate.vote_streak > player.vote_streak_high) {
      theUpdate[`vote_streak_high`] = theUpdate[`vote_streak`];
    }
    theUpdate.vote_last = new Date();
    await player.update(theUpdate);

    const theChannel = await client.channels.cache.get(channels.votes);
    const playerDisplay = await displayUser(userId, true);

    const result = await giveCoin([userId], voteGain, supportGuildId);

    const textContent = [
      `${playerDisplay} voted for ${client.user.displayName} and recieves **${!result[0] ? 0 : result[1]}** ${LarryEmoji.larry_gold}!`,
      `> \`Total votes:   \` \`${player.vote_count}\``,
      `> \`Current streak:\` \`${player.vote_streak}\` days`,
      `> \`Best streak:   \` \`${player.vote_streak_high}\` days`,
      ``,
      `Click below to vote and earn Larry Coin`,
    ];

    const voteContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(textContent.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(`${urls.web}/img/larryland/IMG_4071.gif`),
          ),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Link)
            .setLabel(`Vote for Larry`)
            .setURL(urls.vote),
        ),
      );

    const voteMsg = await theChannel.send({
      components: [voteContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    for (const reaction of Object.keys(voteReactions)) {
      if (player.vote_count.toString().includes(reaction)) {
        voteMsg.react(voteReactions[reaction]);
      }
    }

    const voteContent = [
      `Thank you for voting ${playerDisplay}! As a reward I have given you **${!result[0] ? 0 : result[1]}** ${LarryEmoji.larry_gold}.`,
      ``,
      `-# Vote reminders are turned **${!playerNotifications.vote_reminder ? `OFF` : `ON`}**. This can be adjusted in your **/profile**.`,
    ];
    // send a DM to thank also
    voteContainer.components[0].components[0].setContent(
      voteContent.join(`\n`),
    );
    voteContainer.addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`Click the button to toggle vote reminders.`),
        )
        .setButtonAccessory((button) =>
          button
            .setCustomId(`toggle_reminders`)
            .setStyle(ButtonStyle.Primary)
            .setLabel(
              `Turn ${!playerNotifications.vote_reminder ? `ON` : `OFF`}`,
            ),
        ),
    );
    try {
      const msg = await client.users.send(userId, {
        components: [voteContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      try {
        const i = await msg.awaitMessageComponent({
          time: 60_000,
        });
        await i.deferUpdate();
        await playerNotifications.update({
          vote_reminder: !playerNotifications.vote_reminder,
        });
        await playerNotifications.reload();

        voteContainer.components.pop();
        voteContent[2] = `-# Vote reminders are turned **${!playerNotifications.vote_reminder ? `OFF` : `ON`}**.`;
        voteContainer.components[0].components[0].setContent(
          voteContent.join(`\n`),
        );
        await msg.edit({
          components: [voteContainer],
        });
        return;
      } catch {
        voteContainer.components.pop();
        await msg.edit({
          components: [voteContainer],
        });
      }
    } catch (e) {
      logger.error(e, `Vote DM error`);
      return;
    }
  }
  return;
};

const getVotes = async (userId) => {
  const [player] = await Players.findOrCreate({
    where: { user_id: userId },
  });

  return {
    total: player.vote_count,
    streak: player.player.vote_streak,
    highest_streak: player.vote_streak_high,
    last_vote: player.vote_last,
  };
};

module.exports = {
  saveVote: saveVote,
  getVotes: getVotes,
};
