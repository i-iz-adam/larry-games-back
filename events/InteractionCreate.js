const {
  Events,
  MessageFlags,
  PermissionsBitField,
  PermissionFlagsBits,
  Collection,
} = require(`discord.js`);

const {
  botAdmins,
  botStaff,
  urls,
  supportGuildId,
  bannedUsers,
  clientId,
} = require(`data/config`);
const logger = require(`inc/logger.js`);
const { LarryEmoji } = require(`data/LarryImports`);
const { processAAModal } = require(`commands/games/aa`);
const { processRandomModal } = require(`commands/games/says`);
const { processNotesModal } = require(`commands/games/whodunnit`);
const { onAutoButtonClick } = require(`inc/autoGames`);
const { processCasinoAction } = require(`inc/casinoManager`);
const { processLottoActions } = require(`inc/lottoManager`);
const { PremiumGuilds } = require(`inc/database`);
const { premiumGuild } = require("inc/premiumManager");
// const { setup20Q } = require("commands/games/20q");

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    // Check Tag and add role if needed

    if (interaction.user.bot || interaction.client.user.id !== clientId) return;
    if (bannedUsers.includes(interaction.user.id)) {
      await interaction.reply({
        content: `You are blocked from using this app. You will need to [join the support server](${urls.guildInvite}) to request it be fixed.`,
        flags: MessageFlags.Ephemeral,
      });
      logger.warn(
        `Banned user ${interaction.user.id} attempted to use ${interaction.commandName}`,
      );
    } else if (
      interaction.channel &&
      interaction.guild &&
      !interaction.guild.members.me
        .permissionsIn(interaction.channel)
        .has([
          PermissionsBitField.Flags.ViewChannel,
          PermissionsBitField.Flags.SendMessages,
          PermissionsBitField.Flags.EmbedLinks,
          PermissionsBitField.Flags.AddReactions,
          PermissionsBitField.Flags.UseExternalEmojis,
          PermissionsBitField.Flags.AttachFiles,
        ]) &&
      (interaction.commandName !== `infinity` ||
        (interaction.commandName === `infinity` &&
          !interaction.guild.members.me
            .permissionsIn(interaction.channel)
            .has([PermissionsBitField.Flags.ManageMessages])))
    ) {
      // Check if bot has permissions

      await interaction.reply({
        flags: MessageFlags.Ephemeral,
        content: `${LarryEmoji.skull} I either cannot view this channel or cannot send messages here. Please ensure permissions are updated before trying again. Permissions required: VIEW_CHANNEL, SEND_MESSAGES, EMBED_LINKS, ADD_REACTIONS, USE_EXTERNAL_EMOJIS, ATTACH_FILES${interaction.commandName === `infinity` ? `, MANAGE_MESSAGES` : ``}`,
      });
    } else if (interaction.isAutocomplete()) {
      const command = interaction.client.commands.get(interaction.commandName);

      if (!command) {
        logger.warn(
          `No command matching ${interaction.commandName} was found for autocomplete.`,
        );
        return;
      }

      try {
        await command.autocomplete(interaction);
      } catch (error) {
        logger.error(error, `Autocomplete error`);
      }
      return;
    } else if (
      interaction.customId &&
      interaction.customId.includes(`lotto_`)
    ) {
      processLottoActions(interaction);
    } else if (interaction.customId && interaction.customId.includes(`auto_`)) {
      onAutoButtonClick(interaction);
    } else if (
      interaction.customId &&
      interaction.customId.includes(`casino_`)
    ) {
      processCasinoAction(interaction);
    } else if (interaction.isModalSubmit()) {
      if (interaction.customId === `provideacronym`) {
        processAAModal(interaction);
      } else if (interaction.customId === `providewordmodal`) {
        processRandomModal(interaction);
      } else if (interaction.customId === `notesModal`) {
        processNotesModal(interaction);
      }
    } else if (interaction.isChatInputCommand() && interaction.commandName) {
      const command = interaction.client.commands.get(interaction.commandName);
      let startGame = true;
      if (!command) {
        logger.warn(
          `No command matching ${interaction.commandName} was found for interaction.`,
        );

        return;
      }
      if (
        interaction.commandName !== `cancel` &&
        interaction.client.maintenance &&
        interaction.client.maintenance === true &&
        !botAdmins.includes(interaction.user.id)
      ) {
        await interaction.reply({
          content: `${LarryEmoji.skull} Sorry, the bot is currently undergoing maintenance and new games cannot be started at this time. Please try again later.`, // In the meantime, please [Vote for Larry Games](<${urls.vote})`, // < > to avoid embed
          flags: MessageFlags.Ephemeral,
        });

        return;
      }

      // Proceed

      try {
        // Does the user have the required roles in support server?

        if (
          command.premiumCommand &&
          command.premiumCommand == true &&
          supportGuildId !== interaction.channel.guild.id &&
          !botStaff.includes(interaction.user.id) &&
          !botAdmins.includes(interaction.user.id)
        ) {
          // Premium Commands are for partner guilds

          const serverIsPartner = await premiumGuild(interaction.guild.id);

          if (!serverIsPartner || serverIsPartner.length < 1) {
            await interaction.reply({
              content: `${LarryEmoji.skull} Sorry, this can only be used in Premium servers or LarryLand`, // < > to avoid embed
              flags: MessageFlags.Ephemeral,
            });
            startGame = false;
            return;
          }
        }

        if (
          command.adminCommand &&
          command.adminCommand == true &&
          !botAdmins.includes(interaction.user.id)
        ) {
          await interaction.reply({
            content: `${LarryEmoji.skull} Sorry, this can only be used by Larry Admins.`, // < > to avoid embed
            flags: MessageFlags.Ephemeral,
          });
          startGame = false;
          return;
        }

        if (startGame) {
          if (
            interaction.commandName !== `larry` &&
            interaction.commandName !== `cancel` &&
            interaction.commandName !== `infinity` &&
            interaction.client.activeGames.has(interaction.channel.id)
          ) {
            await interaction.reply({
              content: `${LarryEmoji.skull} Sorry, this can not be used while there is an active game.`,
              flags: MessageFlags.Ephemeral,
            });

            return;
          } else {
            if (command.isGame && command.isGame === true) {
              const partner = await PremiumGuilds.findOne({
                where: { guild_id: interaction.guild.id, end_datetime: null },
              });
              if (
                partner &&
                partner.staff_role_id &&
                partner.staff_role_id !== `` &&
                partner.staff_role_id !== null &&
                !interaction.member.roles.cache.has(partner.staff_role_id) &&
                !botAdmins.includes(interaction.user.id) &&
                !botStaff.includes(interaction.user.id) &&
                !interaction.member
                  .permissionsIn(interaction.channel)
                  .has(PermissionFlagsBits.ManageGuild)
              ) {
                await interaction.reply({
                  content: `${LarryEmoji.skull} Sorry command is restricted for server staff.`, // < > to avoid embed
                  flags: MessageFlags.Ephemeral,
                });
                startGame = false;
                return;
              }
            }

            if (!interaction.client.commandCooldowns.has(command.data.name)) {
              interaction.client.commandCooldowns.set(
                command.data.name,
                new Collection(),
              );
            }
            const now = Date.now();
            const timestamps = interaction.client.commandCooldowns.get(
              command.data.name,
            );
            const cooldownAmount = 3000;
            if (timestamps.has(interaction.user.id)) {
              const expirationTime =
                timestamps.get(interaction.user.id) + cooldownAmount;
              if (now < expirationTime) {
                const expiredTimestamp = Math.round(expirationTime / 1_000);
                return interaction.reply({
                  content: `${LarryEmoji.loading} Please wait, you are on a cooldown for \`/${command.data.name}\`. You can use it again <t:${expiredTimestamp}:R>.`,
                  flags: MessageFlags.Ephemeral,
                });
              }
            }
            timestamps.set(interaction.user.id, now);
            setTimeout(
              () => timestamps.delete(interaction.user.id),
              cooldownAmount,
            );
            const options = [];
            for (const o of interaction.options._hoistedOptions) {
              options.push(`${o.name}=${o.value}`);
            }

            const logMessage = `[${interaction.commandName.toUpperCase()}${
              interaction.options && interaction.options._group
                ? ` ` + interaction.options.getSubcommandGroup().toUpperCase()
                : ``
            }${
              interaction.options && interaction.options._subcommand
                ? ` ` + interaction.options.getSubcommand().toUpperCase()
                : ``
            }]${
              options && options.length > 0
                ? ` [` + options.join(`, `) + `]`
                : ``
            } BY ${interaction.user.username}(${interaction.user.id}) IN ${
              interaction.channel && interaction.channel.name
                ? interaction.channel.name
                : `(DM)`
            }(${interaction.channel.id})${
              interaction.channel.guild
                ? ` OF ` +
                  interaction.channel.guild.name +
                  `(` +
                  interaction.channel.guild.id +
                  `)`
                : ``
            }`;
            logger.info(logMessage);

            await command.execute(interaction);
            return;
          }
        }
      } catch (error) {
        logger.error(error, `Interaction error`);

        await interaction.reply({
          content: `There was an error while executing this command!`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
    }
  },
};
