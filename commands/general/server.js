const {
  SlashCommandBuilder,
  time,
  MessageFlags,
  ContainerBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  LabelBuilder,
  RoleSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionsBitField,
  FileUploadBuilder,
  roleMention,
} = require(`discord.js`);
const { Games, AlertChannels } = require(`inc/database`);
const { help } = require(`data/help`);
const { supportGuildId, urls, token, testMode } = require(`data/config`);
const logger = require(`inc/logger.js`);
const { Op } = require(`sequelize`);
const { FileReader } = require(`undici`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const { zeroPad, displayUser } = require(`inc/commonFunctions`);
const { premiumGuild } = require("inc/premiumManager");

const processServerOptions = async (interaction) => {
  // do stuff
  await interaction.deferReply();
  try {
    const partner = await premiumGuild(interaction.channel.guild.id);

    if (!partner) {
      await interaction.followUp({
        content: `${LarryEmoji.skull} Cannot update server profile.`,
        flags: MessageFlags.Ephemeral,
      });
    } else {
      const [viewAlerts] = await AlertChannels.findOrCreate({
        where: { guild_id: interaction.guild.id },
      });
      // let userAlert = interaction.fields.getStringSelectValues("userAlert");
      const staffRole = interaction.fields.getSelectedRoles(`staffRole`);
      const roleAlert = interaction.fields.getSelectedRoles(`roleAlert`);

      await partner.update({
        staff_role_id:
          !staffRole || staffRole.length < 1
            ? ``
            : staffRole.map((r) => r.id)[0],
      });

      const eventGames = interaction.fields.getStringSelectValues(`eventGames`);
      if (
        (partner.event_games === true && eventGames !== `true`) ||
        (partner.event_games !== true && eventGames === `true`)
      ) {
        await partner.update({
          event_games: eventGames !== `true` ? false : true,
        });
      }

      const avatar = interaction.fields.getStringSelectValues(`avatar`);
      let base64data;

      const banner = interaction.fields.getUploadedFiles(`banner`);

      if (
        (avatar && avatar.length > 0 && avatar !== ``) ||
        (banner && banner.url)
      ) {
        const fetchContent = {};
        if (avatar[0] && avatar[0] !== ``) {
          fetchContent[`avatar`] =
            avatar[0] == `none` ? `` : `${urls.web}/img/${avatar[0]}`;
        }
        if (banner && banner.url) {
          try {
            const bResponse = await fetch(banner.url, {
              method: `GET`,
            });
            const blob = await bResponse.blob();

            const reader = new FileReader();
            reader.readAsDataURL(blob);
            reader.onloadend = () => {
              base64data = reader.result;
              fetchContent[`banner`] = base64data;
            };
          } catch (e) {
            logger.warn(e, `Update banner error`);
          }
        }

        try {
          await fetch(
            `https://discord.com/api/guilds/${interaction.guild.id}/members/@me`,
            {
              method: `PATCH`,
              headers: {
                "Content-Type": `application/json`,
                Authorization: `Bot ${token}`,
              },
              body: JSON.stringify(fetchContent),
              // can do the same for banner
            },
          );
        } catch (err) {
          logger.error(err, `Client Member update error`);
        }
      }

      await viewAlerts.update({
        // alert_players: userAlert != "true" ? false : true,
        alert_role:
          !roleAlert || roleAlert.length < 1
            ? ``
            : roleAlert.map((r) => r.id)[0],
      });

      await interaction.followUp({
        content: `Server profile updated.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  } catch (e) {
    await interaction.followUp({
      content: `There was an error updating server profile.`,
      flags: MessageFlags.Ephemeral,
    });
    logger.error(e, `Guild Profile update error`);
  }
};

const getServerProfile = async (interaction) => {
  let serverPage = `stats`; // profile, permissions
  await interaction.deferReply();

  let partner = await premiumGuild(interaction.channel.guild.id);
  const recentGames = await Games.findAll({
    where: { guild_id: interaction.guild.id },
    order: [[`createdAt`, `DESC`]],
  });

  const getServerOptions = async (i) => {
    partner = await premiumGuild(interaction.channel.guild.id);

    const modal = new ModalBuilder()
      .setCustomId(`serverOptions`)
      .setTitle(`Server Options`);

    const eventGamesSelect = new StringSelectMenuBuilder()
      .setCustomId(`eventGames`)
      .setPlaceholder(`Event game versions on/off`)
      .setRequired(false)
      .addOptions(
        // String select menu options
        new StringSelectMenuOptionBuilder()
          .setLabel(`On`)
          .setDescription(`Games will use event versions when available`)
          .setDefault(!partner || partner.event_games !== true ? false : true)
          .setValue(`true`),
        new StringSelectMenuOptionBuilder()
          .setLabel(`Off`)
          .setDescription(`Games will NOT use event versions when available`)
          .setDefault(!partner || partner.event_games !== true ? true : false)
          .setValue(`false`),
      );
    const eventGamesLabel = new LabelBuilder()
      .setLabel(`Games event versions?`)
      .setDescription(`Games will use their event versions when available`)
      .setStringSelectMenuComponent(eventGamesSelect);

    // Alerts
    const roleAlertSelect = new RoleSelectMenuBuilder()
      .setCustomId(`roleAlert`)
      .setPlaceholder(`Role alerts on/off`)
      .setMinValues(1)
      .setMaxValues(1)
      .setRequired(false);
    const roleAlertLabel = new LabelBuilder()
      .setLabel(`Ping a role on new games?`)
      .setDescription(`Not selecting anything will clear any existing.`)
      .setRoleSelectMenuComponent(roleAlertSelect);

    const staffRoleSelect = new RoleSelectMenuBuilder()
      .setCustomId(`staffRole`)
      .setPlaceholder(`Staff role`)
      .setMinValues(1)
      .setMaxValues(1)
      .setRequired(false);
    const staffRoleLabel = new LabelBuilder()
      .setLabel(`Staff role`)
      .setDescription(
        `If selected, only members with this role will be able to host games.`,
      )
      .setRoleSelectMenuComponent(staffRoleSelect);

    // Avatar
    const avatarSelect = new StringSelectMenuBuilder()
      .setCustomId(`avatar`)
      .setPlaceholder(`Bot avatar`)
      .setRequired(false)
      .addOptions(
        // String select menu options
        new StringSelectMenuOptionBuilder()
          .setLabel(`Larry Default`)
          .setValue(`larry.png`),
        new StringSelectMenuOptionBuilder()
          .setLabel(`Larry Classic`)
          .setValue(`larry-classic.png`),
        new StringSelectMenuOptionBuilder()
          .setLabel(`Larry Talbot`)
          .setValue(`larry-talbot.png`),
        new StringSelectMenuOptionBuilder().setLabel(`None`).setValue(`none`),
      );
    const avatarLabel = new LabelBuilder()
      .setLabel(`Custom Larry Avatar`)
      .setDescription(`Select 'None' to use the bot current.`)
      .setStringSelectMenuComponent(avatarSelect);
    // Banner
    const bannerUpload = new FileUploadBuilder()
      .setCustomId(`banner`)
      .setRequired(false)
      .setMinValues(1)
      .setMaxValues(1);
    const bannerLabel = new LabelBuilder()
      .setLabel(`Custom Larry Banner`)
      .setDescription(`Will be displayed on Larry's profile`)
      // Set file upload as component of the label
      .setFileUploadComponent(bannerUpload);

    modal.addLabelComponents(roleAlertLabel, staffRoleLabel);
    if (
      interaction.guild.id !== supportGuildId &&
      (!partner ||
        !partner.end_date ||
        partner.end_date >= new Date().getTime())
    ) {
      // do nothing
    } else {
      modal.addLabelComponents(eventGamesLabel, avatarLabel, bannerLabel);
    }
    await i.showModal(modal);
    const modalFilter = (mi) => mi.user.id === i.user.id;
    i.awaitModalSubmit({ time: 120000, modalFilter })
      .then((modalInteraction) => {
        processServerOptions(modalInteraction);
      })
      .catch((err) => {
        if (testMode) {
          logger.error(err, `Guild profile modal error`);
        }
      });
  };

  const getProfileContainer = async (showButtons = true) => {
    const joined = new Date(interaction.channel.guild.joinedTimestamp);

    const headerText = {
      header: [
        `# ${interaction.channel.guild.name}${
          !interaction.channel.guild.description
            ? ``
            : `\n_` + interaction.channel.guild.description + `_`
        }`,
      ],
      profile: [
        `> \`Members:   \` ${interaction.channel.guild.memberCount}`,
        `> \`Created:   \` ${time(interaction.channel.guild.createdAt, `D`)}`,
        `> \`Joined:    \` ${time(joined, `D`)}`,
        `> \`Partner:   \` ${
          !partner ? LarryEmoji.cross : time(partner.createdAt, `D`)
        }`,
        `> \`My roles:  \` ${interaction.guild.members.me.roles.cache.filter((role) => role.name !== `@everyone`).map((role) => role)}`,
        `> \`Staff role:\` ${!partner || !partner.staff_role_id ? `None` : roleMention(partner.staff_role_id)}`,
      ],
      stats: [],
      permissions: [],
    };

    const now = new Date();
    now.setHours(0);
    now.setMinutes(0);
    now.setSeconds(0);
    now.setMilliseconds(0);
    const games = {
      overall: await Games.count({
        where: {
          guild_id: interaction.channel.guild.id,
        },
      }),
      today: await Games.count({
        where: {
          guild_id: interaction.channel.guild.id,
          createdAt: { [Op.gt]: now },
        },
      }),
    };
    now.setDate(now.getDate() - 7);
    games[`week`] = await Games.count({
      where: {
        guild_id: interaction.channel.guild.id,
        createdAt: { [Op.gt]: now },
      },
    });

    now.setDate(1);
    games[`month`] = await Games.count({
      where: {
        guild_id: interaction.channel.guild.id,
        createdAt: { [Op.gt]: now },
      },
    });
    now.setDate(1);
    now.setMonth(0);
    games[`year`] = await Games.count({
      where: {
        guild_id: interaction.channel.guild.id,
        createdAt: { [Op.gt]: now },
      },
    });

    headerText.permissions = [
      `-# **Permissions in <#${interaction.channel.id}>**`,
      `> ${
        !interaction.guild.members.me
          .permissionsIn(interaction.channel)
          .has([PermissionsBitField.Flags.ViewChannel])
          ? LarryEmoji.cross
          : LarryEmoji.check
      } \`ViewChannel      \``,
      `> ${
        !interaction.guild.members.me
          .permissionsIn(interaction.channel)
          .has([PermissionsBitField.Flags.SendMessages])
          ? LarryEmoji.cross
          : LarryEmoji.check
      } \`SendMessages     \``,
      `> ${
        !interaction.guild.members.me
          .permissionsIn(interaction.channel)
          .has([PermissionsBitField.Flags.EmbedLinks])
          ? LarryEmoji.cross
          : LarryEmoji.check
      } \`EmbedLinks       \``,
      `> ${
        !interaction.guild.members.me
          .permissionsIn(interaction.channel)
          .has([PermissionsBitField.Flags.AddReactions])
          ? LarryEmoji.cross
          : LarryEmoji.check
      } \`AddReactions     \``,
      `> ${
        !interaction.guild.members.me
          .permissionsIn(interaction.channel)
          .has([PermissionsBitField.Flags.UseExternalEmojis])
          ? LarryEmoji.cross
          : LarryEmoji.check
      } \`UseExternalEmojis\``,
      `> ${
        !interaction.guild.members.me
          .permissionsIn(interaction.channel)
          .has([PermissionsBitField.Flags.AttachFiles])
          ? LarryEmoji.cross
          : LarryEmoji.check
      } \`AttachFiles      \``,
    ];

    headerText.stats = [
      `-# **Hosting stats in ${interaction.guild.name}**`,
      `> \`OVERALL:   \` ${games.overall}`,
      `> \`Today:     \` ${games.today}`,
      `> \`This week: \` ${games.week}`,
      `> \`This month:\` ${games.month}`,
      `> \`This year: \` ${games.year}`,
    ];

    if (recentGames && recentGames.length > 0) {
      headerText.stats.push(
        ``,
        `-# **Last 10 games in ${interaction.guild.name}**`,
        `> \`Game      \`${LarryEmoji.line_down}\`Time     \`${LarryEmoji.line_down}\`Host     \``,
      );

      if (!recentGames || recentGames.length < 1) {
        headerText.stats.push(`> None`);
      } else {
        for (const game of recentGames.splice(0, 10)) {
          if (help[game.game]) {
            headerText.stats.push(
              `> \`${zeroPad(game.game.toUpperCase(), 10)}\`${LarryEmoji.line_down}${time(
                new Date(game.createdAt),
                `R`,
              )}${LarryEmoji.line_down}${await displayUser(game.game_host, false)}`,
            );
          }
        }
      }
    }

    const serverContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(headerText.header.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail
              .setDescription(interaction.guild.name)
              .setURL(interaction.guild.iconURL({ dynamic: true })),
          ),
      )
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(headerText[serverPage].join(`\n`)),
      );
    if (showButtons) {
      const buttonRow = [];

      if (serverPage !== `stats`) {
        buttonRow.push(
          new ButtonBuilder()
            .setCustomId(`viewStats`)
            .setLabel(`Stats`)
            .setEmoji(`📊`)
            .setStyle(ButtonStyle.Secondary),
        );
      }
      if (serverPage !== `profile`) {
        buttonRow.push(
          new ButtonBuilder()
            .setCustomId(`viewProfile`)
            .setLabel(`Profile`)
            .setEmoji(`📋`)
            .setStyle(ButtonStyle.Secondary),
        );
      }
      if (serverPage !== `permissions`) {
        buttonRow.push(
          new ButtonBuilder()
            .setCustomId(`viewPermissions`)
            .setLabel(`Permissions`)
            .setEmoji(`🛡️`)
            .setStyle(ButtonStyle.Secondary),
        );
      }

      if (
        interaction.member.permissions.has(
          PermissionsBitField.Flags.ManageGuild,
        )
      ) {
        buttonRow.push(
          new ButtonBuilder()
            .setCustomId(`viewServerOptions`)
            .setLabel(`Options`)
            .setEmoji(`⚙️`)
            .setStyle(ButtonStyle.Secondary),
        );
      }
      serverContainer
        .addSeparatorComponents((separator) => separator)
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(buttonRow),
        );
    }

    return serverContainer;
  };

  const serverContainer = await getProfileContainer();
  const response = await interaction.followUp({
    components: [serverContainer],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: {},
    withResponse: true,
  });

  const collector = await response.createMessageComponentCollector({
    time: !testMode ? 120000 : 30000,
  });

  collector.on(`collect`, async (i) => {
    if (i.user.id !== interaction.user.id) {
      await i.reply({
        content: `${LarryEmoji.skull} This is not for you.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    if (i.customId === `viewServerOptions`) {
      await getServerOptions(i);
    } else if (i.customId === `viewStats`) {
      serverPage = `stats`;
      await i.update({ components: [await getProfileContainer()] });
    } else if (i.customId === `viewProfile`) {
      serverPage = `profile`;
      await i.update({ components: [await getProfileContainer()] });
    } else if (i.customId === `viewPermissions`) {
      serverPage = `permissions`;
      await i.update({ components: [await getProfileContainer()] });
    }
  });

  collector.on(`end`, async () => {
    await response.edit({ components: [await getProfileContainer(false)] });
  });
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`server`)
    .setContexts(0)
    .setDescription(`View information about Larry, the server & channel.`),

  async execute(interaction) {
    getServerProfile(interaction);
  },
};
