const {
  SlashCommandBuilder,
  ContainerBuilder,
  ChannelType,
  MessageFlags,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require(`discord.js`);
const {
  getInfinityChannel,
  createInfinityChannel,
  newRound,
  resetInfinityGame,
  unstickInfinity,
} = require(`inc/infinityGames`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { supportGuildId, roles, urls } = require(`data/config`);
const logger = require(`inc/logger`);
const { PremiumGuilds } = require(`inc/database`);

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`infinity`)
    .setContexts(0)
    .setDescription(`Start an infinity game`)
    // .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`start`)
        .setDescription(`Start a game`)
        .addStringOption((option) =>
          option
            .setName(`mode`)
            .setRequired(true)
            .setDescription(`Change mode (optional)`)
            .addChoices(
              { name: `Basic Math (1,2,3 / +,-)`, value: `math_basic` },
              {
                name: `Complex Math (1,2,3 / +,-,÷,x)`,
                value: `math_complex`,
              },
              { name: `Roman Math (I,V,X / +,-)`, value: `math_roman` },
              { name: `Time Math (00:00 / +,-)`, value: `math_time` },
              { name: `Word Chain (Larry > Yellow > Words)`, value: `words` },
              { name: `Higher Lower`, value: `higherlower` },
              {
                name: `Counting Numbers (1, 2, 3 ...)`,
                value: `counting_numbers`,
              },
              {
                name: `Counting Letters (a, b, c ...)`,
                value: `counting_letters`,
              },
              {
                name: `Counting Roman (i, ii, iii ...)`,
                value: `counting_roman`,
              },
            ),
        ),
    )

    .addSubcommand((subcommand) =>
      subcommand
        .setName(`config`)
        .setDescription(
          `Game configuration (All fields optional. Partner or Patreon required)`,
        )
        .addStringOption((option) =>
          option
            .setName(`correct_emoji`)
            .setDescription(
              `Set emoji for CORRECT answers. I must have access to the emoji (enter REMOVE to remove)`,
            )
            .setRequired(false),
        )
        .addStringOption((option) =>
          option
            .setName(`incorrect_emoji`)
            .setDescription(
              `Set emoji for INCORRECT answers. I must have access to the emoji (enter REMOVE to remove)`,
            )
            .setRequired(false),
        )
        .addStringOption((option) =>
          option
            .setName(`warning_emoji`)
            .setDescription(
              `Set emoji for WARNING messages. I must have access to the emoji (enter REMOVE to remove)`,
            )
            .setRequired(false),
        )
        .addStringOption((option) =>
          option
            .setName(`idle_ping`)
            .setDescription(`Ping a role when no answer in an hour`)
            .setRequired(false),
        )
        .addChannelOption((option) =>
          option
            .setName(`channel`)
            .setRequired(false)
            .setDescription(`Move channel (optional)`)
            .addChannelTypes(ChannelType.GuildText),
        )
        .addStringOption((option) =>
          option
            .setName(`reset_period`)
            .setDescription(`Automatically reset over period`)
            .addChoices(
              { name: `Daily (at midnight)`, value: `daily` },
              { name: `Weekly (on Sunday)`, value: `weekly` },
              { name: `Monthly (on the 1st)`, value: `monthly` },
              { name: `Never (cancel any resets)`, value: `never` },
            ),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName(`unstick`).setDescription(`Unstick game`),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName(`stop`).setDescription(`Stop game`),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`reset`)
        .setDescription(`Reset game scores but keep settings`),
    ),
  async execute(interaction) {
    await interaction.deferReply();

    const providedChannel =
      !interaction.options || !interaction.options.getChannel(`channel`)
        ? interaction.channel
        : interaction.options.getChannel(`channel`);
    const activeChannel = await getInfinityChannel(providedChannel);

    if (interaction.options.getSubcommand() === `start`) {
      if (interaction.client.activeGames.has(providedChannel.id)) {
        const responseContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.error)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${LarryEmoji.skull} You cannot play Infinity while there are other Larry games being played.`,
            ),
          );
        await interaction.followUp({
          components: [responseContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else if (!activeChannel) {
        try {
          await interaction.followUp(`Starting...`);

          await createInfinityChannel(
            providedChannel.id,
            interaction.options.getString(`mode`),
          );
          interaction.client.activeGames.set(providedChannel.id, {
            game: `infinity`,
          });
          newRound(providedChannel, interaction.client);
        } catch (e) {
          logger.error(e, `Error starting infinity.`);
          await interaction.followUp(
            `${LarryEmoji.skull} There was an error starting Infinity`,
          );
        }
      } else {
        const responseContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.error)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${LarryEmoji.skull} There is already a game in the channel.`,
            ),
          );
        await interaction.followUp({
          components: [responseContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      }
    } else if (interaction.options.getSubcommand() === `unstick`) {
      await interaction.followUp(`Unsticking...`);
      unstickInfinity(interaction);
    } else if (!activeChannel) {
      const responseContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.error)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `${LarryEmoji.skull} There is no game to update.`,
          ),
        );
      await interaction.followUp({
        components: [responseContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    } else if (
      interaction.options.getSubcommand() === `stop` ||
      interaction.options.getSubcommand() === `reset`
    ) {
      const confirmContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.default)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            interaction.options.getSubcommand() !== `stop`
              ? `This will clear all player history and reset the game to default. Settings will remain. Are you sure you want to proceed?`
              : `This will clear all player history and game data. Are you sure you want to stop the game?`,
          ),
        )
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(
            new ButtonBuilder()
              .setCustomId(`confirm`)
              .setLabel(`Proceed`)
              .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
              .setCustomId(`cancel`)
              .setLabel(`Cancel`)
              .setStyle(ButtonStyle.Danger),
          ),
        );

      const response = await interaction.followUp({
        components: [confirmContainer],
        flags: MessageFlags.IsComponentsV2,
        withResponse: true,
      });

      const collectorFilter = (i) => i.user.id === interaction.user.id;
      try {
        const confirmation = await response.awaitMessageComponent({
          filter: collectorFilter,
          componentType: ComponentType.Button,
          time: 60000,
        });
        if (confirmation.customId === `confirm`) {
          await resetInfinityGame(
            interaction.channel,
            interaction.options.getSubcommand() === `stop` ? true : false,
          );
          if (interaction.options.getSubcommand() !== `stop`) {
            newRound(interaction.channel, interaction.client);
          } else {
            interaction.client.activeGames.delete(interaction.channel.id);
          }
          response.delete();
        } else if (confirmation.customId === `cancel`) {
          await response.delete();
        }
      } catch {
        await response.delete();
      }
    } else if (interaction.options.getSubcommand() === `config`) {
      // update game

      const configContainer = new ContainerBuilder().setAccentColor(
        LarryColours.config,
      );
      const larryLand =
        await interaction.client.guilds.cache.get(supportGuildId);
      if (!larryLand) {
        logger.warn(`Unable to locate LarryLand`);
      }

      let supportMember;
      try {
        supportMember = await larryLand.members.fetch(interaction.user.id);
        const partner = await PremiumGuilds.findOne({
          where: { guild_id: interaction.guild.id, end_datetime: null },
        });
        const userIsSponsor =
          !partner &&
          (!supportMember ||
            (!supportMember.roles.cache.find((r) => r.id === roles.sponsor) &&
              !supportMember.roles.cache.find((r) => r.id === roles.booster)))
            ? false
            : true;

        if (!userIsSponsor) {
          configContainer.setAccentColor(LarryColours.error);
          configContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${LarryEmoji.skull} Sorry the server must be a Larry Partner, [Larry Patreon subscriber](<${urls.patreon}>) or [Larry Land booster](<${urls.guildInvite}>) to use this command.`,
            ),
          );
          await interaction.followUp({
            components: [configContainer],
            flags: MessageFlags.IsComponentsV2,
          });
          return;
        } else {
          const theUpdate = {};
          let channelChanged = false;
          if (interaction.options.getString(`idle_ping`)) {
            theUpdate[`reminder_role_id`] = !interaction.options.getString(
              `idle_ping`,
            )
              ? interaction.options.getString(`idle_ping`)
              : interaction.options.getString(`idle_ping`);
          }
          if (interaction.options.getString(`reset_period`)) {
            theUpdate[`reset_period`] =
              interaction.options.getString(`reset_period`);
          }
          if (interaction.options.getChannel(`channel`)) {
            const confirmChannel = interaction.options.getChannel(`channel`);

            if (await getInfinityChannel(confirmChannel)) {
              configContainer.setAccentColor(LarryColours.error);
              configContainer.addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `${LarryEmoji.skull} There is already a game in ${confirmChannel}.`,
                ),
              );
              await interaction.followUp({
                components: [configContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              return;
            } else {
              theUpdate[`channel_id`] = confirmChannel.id;
              channelChanged = true;
            }
          }
          if (interaction.options.getString(`mode`)) {
            // update emoji
            theUpdate[`mode`] = interaction.options.getString(`mode`);
          }

          if (interaction.options.getString(`correct_emoji`)) {
            // update emoji
            theUpdate[`correct_emoji`] =
              interaction.options.getString(`correct_emoji`).toLowerCase() ===
              `remove`
                ? null
                : interaction.options.getString(`correct_emoji`);
          }
          if (interaction.options.getString(`incorrect_emoji`)) {
            // update emoji
            theUpdate[`incorrect_emoji`] =
              interaction.options.getString(`incorrect_emoji`).toLowerCase() ===
              `remove`
                ? null
                : interaction.options.getString(`incorrect_emoji`);
          }

          if (interaction.options.getString(`warning_emoji`)) {
            // update emoji
            theUpdate[`warning_emoji`] =
              interaction.options.getString(`warning_emoji`).toLowerCase() ===
              `remove`
                ? null
                : interaction.options.getString(`warning_emoji`);
          }

          try {
            await activeChannel.update(theUpdate);
            configContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `${LarryEmoji.check} Game updated. If changing mode or equation type, it will take effect after the next question.`,
              ),
            );
            await interaction.followUp({
              components: [configContainer],
              flags: MessageFlags.IsComponentsV2,
            });
            if (channelChanged) {
              // send the question
              const confirmChannel = interaction.options.getChannel(`channel`);
              const newChannel = await interaction.client.channels.cache.get(
                confirmChannel.id,
              );

              newRound(newChannel, interaction.client);
            }
            return;
          } catch (e) {
            logger.error(e, `Infinity math update error`);
            configContainer.setAccentColor(LarryColours.error);
            configContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `${LarryEmoji.skull} There was an error updating the game. Error has been logged.`,
              ),
            );
            await interaction.followUp({
              components: [configContainer],
              flags: MessageFlags.IsComponentsV2,
            });
            return;
          }
        }
      } catch {
        // Not a member
        const configContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.error)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${LarryEmoji.skull} Sorry you must be a [Larry Patreon subscriber](<${urls.patreon}>) or [Larry Land booster](<${urls.guildInvite}>) to use this command. `,
            ),
          );
        await interaction.followUp({
          components: [configContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        return;
      }
    }

    // more stuff
  },
};
