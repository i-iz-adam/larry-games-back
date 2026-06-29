// Poke a friend for coins
const { SlashCommandBuilder, time, ContainerBuilder, MessageFlags } = require(
  `discord.js`,
);
const { displayUser } = require(`inc/commonFunctions`);
const { Friendships, FriendshipDaily } = require(`inc/database`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const { giveCoin } = require(`inc/larryCoin`);
const { Op } = require(`sequelize`);
const logger = require(`inc/logger`);
// find friendship where primary or secondary is interaction.user and given.user
// create if not exist
// if they poked within 24h, they can't poke again
// if the other person has not poked in 24h, then it resets poke count
// increase count
// if both pokes were within 24h, add coins equal to poke count
// if poke count more than best, update best

module.exports = {
  premiumCommand: true,
  data: new SlashCommandBuilder()
    .setName(`poke`)
    .setContexts(0)
    .setDescription(`Poke a friend. If they poke back, you get coins`)
    .addUserOption((option) =>
      option
        .setName(`friend`)
        .setDescription(`Who would you like to poke?`)
        .setRequired(true),
    ),
  async execute(interaction) {
    // stuff
    const friend = interaction.options.getUser(`friend`);

    if (friend.bot) {
      interaction.reply({
        content: `${LarryEmoji.skull} You can't poke bots!`,
        flags: MessageFlags.Ephemeral,
      });
    } else if (friend.id === interaction.user.id) {
      interaction.reply({
        content: `${LarryEmoji.skull} You can't poke yourself!`,
        flags: MessageFlags.Ephemeral,
      });
    } else {
      await interaction.deferReply();
      await interaction.followUp({
        content: `${LarryEmoji.loading} Loading...`,
      });
      try {
        const dailyCount = await FriendshipDaily.findOrCreate({
          where: { user_id: interaction.user.id },
        });
        const pokeText = [];
        if (dailyCount.count >= 10) {
          // they've exceeded
          pokeText.push(
            `You've poked enough people for today. Try again tomorrow.`,
          );
          const friendshipContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.default)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(pokeText.join(`\n`)),
            );
          await interaction.editReply({
            content: null,
            components: [friendshipContainer],
            flags: MessageFlags.IsComponentsV2,
          });
        } else {
          let friendship = await Friendships.findOne({
            where: {
              [Op.or]: [
                {
                  [Op.and]: [
                    { primary_user_id: interaction.user.id },
                    { secondary_user_id: friend.id },
                  ],
                },
                {
                  [Op.and]: [
                    { primary_user_id: friend.id },
                    { secondary_user_id: interaction.user.id },
                  ],
                },
              ],
            },
          });
          if (!friendship) {
            friendship = await Friendships.create({
              primary_user_id: interaction.user.id,
              secondary_user_id: friend.id,
            });
          }

          const userIsPrimary =
            !friendship.primary_user_id ||
            friendship.primary_user_id === interaction.user.id
              ? true
              : false;

          const pastTime = new Date();
          pastTime.setHours(pastTime.getHours() - 24);
          const primaryLastPoke = !friendship.primary_last_poke
            ? null
            : new Date(friendship.primary_last_poke);
          const secondaryLastPoke = !friendship.secondary_last_poke
            ? null
            : new Date(friendship.secondary_last_poke);

          const friendshipContainer = new ContainerBuilder().setAccentColor(
            LarryColours.default,
          );

          if (
            (userIsPrimary &&
              (!primaryLastPoke ||
                primaryLastPoke.getTime() < pastTime.getTime())) ||
            (!userIsPrimary &&
              (!secondaryLastPoke ||
                secondaryLastPoke.getTime() < pastTime.getTime()))
          ) {
            // They can poke
            // if not primary, and primary hasn't poked in 24h, reset
            // if primary and secondary hasn't poked in 24h, reset

            const resetPoke =
              (!userIsPrimary &&
                primaryLastPoke &&
                primaryLastPoke.getTime() < pastTime.getTime()) ||
              (userIsPrimary &&
                secondaryLastPoke &&
                secondaryLastPoke.getTime() < pastTime.getTime())
                ? true
                : false;

            const pokeBack =
              (!userIsPrimary &&
                primaryLastPoke &&
                primaryLastPoke.getTime() > pastTime.getTime()) ||
              (userIsPrimary &&
                secondaryLastPoke &&
                secondaryLastPoke.getTime() > pastTime.getTime())
                ? true
                : false;

            pokeText.push(
              `${await displayUser(!userIsPrimary ? friendship.secondary_user_id : friendship.primary_user_id, true)} poked ${await displayUser(!userIsPrimary ? friendship.primary_user_id : friendship.secondary_user_id, true)} ${!pokeBack ? `` : `back`}!`,
            );
            const theUpdate = {};
            if (!pokeBack) {
              pokeText.push(
                `If they poke each other within **24 hours**, they will increase their count and get ${LarryEmoji.larry_gold}`,
              );
            } else {
              const pokeCount = !pokeBack
                ? friendship.poke_count
                : !resetPoke
                  ? friendship.poke_count + 1
                  : 1;
              theUpdate[`poke_count`] = pokeCount;
              pokeText.push(
                `That's **${pokeCount}** in a row, giving them **${pokeCount}** ${LarryEmoji.larry_gold}`,
              );
              if (pokeCount > friendship.best_count) {
                theUpdate[`best_count`] = pokeCount;
                pokeText.push(`-# It's their personal best`);
              } else {
                pokeText.push(
                  `-# Their best count was **${friendship.best_count}** in a row.`,
                );
              }
              await giveCoin(
                [friendship.primary_user_id, friendship.secondary_user_id],
                pokeCount,
                interaction.guild.id,
              );
            }
            friendshipContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(pokeText.join(`\n`)),
            );
            await interaction.editReply({
              content: null,
              components: [friendshipContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            if (!userIsPrimary) {
              theUpdate[`secondary_last_poke`] = new Date();
            } else {
              theUpdate[`primary_last_poke`] = new Date();
            }
            await Friendships.update(theUpdate, {
              where: { id: friendship.id },
            });
            await FriendshipDaily.increment(
              { count: 1 },
              { where: { user_id: interaction.user.id } },
            );
          } else {
            const nextTime = !userIsPrimary
              ? new Date(friendship.secondary_last_poke)
              : new Date(friendship.primary_last_poke);
            nextTime.setHours(nextTime.getHours() + 24);
            pokeText.push(
              `You can't poke right now. You can poke again ${time(nextTime, `R`)}`,
            );
            friendshipContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(pokeText.join(`\n`)),
            );
            await interaction.editReply({
              content: null,
              components: [friendshipContainer],
              flags: MessageFlags.IsComponentsV2,
            });
          }
        }
      } catch (err) {
        logger.error(err, `Poke error`);
        await interaction.editReply({
          content: `${LarryEmoji.skull} There was an error`,
        });
      }
    }
  },
};
