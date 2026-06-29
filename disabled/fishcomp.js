// Start a fishing competition
const {
  SlashCommandBuilder,
  ContainerBuilder,
  PermissionsBitField,
  ButtonStyle,
  MessageFlags,
  ButtonBuilder,
  ComponentType,
} = require(`discord.js`);
const { FishingComp, LarryPartner } = require(`inc/database`);
const { supportGuildId, roles, botAdmins, urls } = require(`data/config`);
const { displayUser, zeroPad } = require(`inc/commonFunctions`);
const logger = require(`inc/logger`);
const { LarryColours, LarryEmoji } = require("data/LarryImports");

const fishingPoints = {
  boot: 1,
  fish: 4,
  shark: 8,
  tyre: 2,
  others: 20,
};

const doFishingComp = async (interaction) => {
  await interaction.deferReply();
  const currentComp = await FishingComp.findOne({
    where: {
      guild_id: interaction.channel.guild.id,
      end: null,
    },
  });
  const fishingPlayers = !currentComp
    ? []
    : await currentComp.getFishingCompPlayers();

  let lbDisplay = `points`;

  const getLeaderboard = async () => {
    // if (fishingPlayers.length > 0) {
    //      await fishingPlayers.reload();
    //  }

    const sortablePlayers = [];
    for (const player of fishingPlayers) {
      const others = { ...player.others };
      let otherCount = 0;
      if (others && Object.keys(others).length > 0) {
        for (const fish of Object.keys(others)) {
          otherCount = otherCount + others[fish];
        }
      }
      let points = 0;
      points = points + player.boot * fishingPoints.boot;
      points = points + player.tyre * fishingPoints.tyre;
      points = points + player.fish * fishingPoints.fish;
      points = points + player.shark * fishingPoints.shark;
      points = points + otherCount * fishingPoints.others;

      sortablePlayers.push({
        id: player.user_id,
        boot: player.boot,
        fish: player.fish,
        tyre: player.tyre,
        shark: player.shark,
        others: otherCount,
        points: points,
      });
    }

    sortablePlayers.sort((a, b) => b[lbDisplay] - a[lbDisplay]);

    const lbContent = [
      `\`Player\``,
      `> \`${lbDisplay === `points` ? zeroPad(`Points`, 6) : ` 🥾 \` \` 🛞 \` \` 🐟 \` \` 🦈 \` \` ⭐ `}\``,
    ];
    for (const player of sortablePlayers.slice(0, 20)) {
      if (lbDisplay === `points`) {
        lbContent.push(
          `${await displayUser(player.id, false)}`,
          `> \`${zeroPad(player[lbDisplay], 6)}\``,
        );
      } else {
        lbContent.push(
          `${await displayUser(player.id, false)}`,
          `> \`${zeroPad(player.boot, 4)}\` \`${zeroPad(player.tyre, 4)}\` \`${zeroPad(player.fish, 4)}\` \`${zeroPad(player.shark, 4)}\` \`${zeroPad(player.others, 4)}\``,
        );
      }
    }
    const fishingContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `### Fishing Comp Leaderboard\n${lbContent.length < 2 ? `No data` : lbContent.join(`\n`)}`,
            ),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(`${urls.web}/img/1764915552679_1.png`),
          ),
      )
      .addSeparatorComponents((separator) => separator)
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`display_points`)
            .setLabel(`Points`)
            .setEmoji(`⭐`)

            .setStyle(ButtonStyle.Secondary)
            .setDisabled(lbDisplay === `points` ? true : false),
          new ButtonBuilder()
            .setCustomId(`display_catches`)
            .setLabel(`Catches`)
            .setEmoji(`🪝`)
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(lbDisplay === `catches` ? true : false),
        ),
      );

    if (
      interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)
    ) {
      // add option to start
      fishingContainer
        .addSeparatorComponents((separator) => separator)
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `Would you like to stop the fishing competition?`,
              ),
            )
            .setButtonAccessory((button) =>
              button
                .setCustomId(`stop_comp`)
                .setLabel(`Stop Fishing`)
                .setStyle(ButtonStyle.Danger),
            ),
        );
    }

    return fishingContainer;
  };

  const collectorFilter = (i) => i.user.id === interaction.user.id;

  if (!currentComp) {
    // no comp, if has manage server, offer to start
    const fishingContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.warning)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `There is currently no fishing competition on this server.`,
            ),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(`${urls.web}/img/1764915552679_1.png`),
          ),
      );
    if (
      interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)
    ) {
      // add option to start
      fishingContainer
        .addSeparatorComponents((separator) => separator)
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `Would you like to start a fishing competition?`,
              ),
            )
            .setButtonAccessory((button) =>
              button
                .setCustomId(`start_comp`)
                .setLabel(`Start Fishing`)
                .setStyle(ButtonStyle.Success),
            ),
        );
    }

    await interaction.followUp({
      components: [fishingContainer],
      flags: MessageFlags.IsComponentsV2,
    });
    if (
      interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)
    ) {
      const response = await interaction.fetchReply();

      try {
        const confirmation = await response.awaitMessageComponent({
          filter: collectorFilter,
          time: 60_000,
        });

        if (confirmation.customId === `start_comp`) {
          await FishingComp.create({
            guild_id: interaction.channel.guild.id,
            start: new Date(),
          });

          fishingContainer.components.pop();
          fishingContainer.components.pop();
          fishingContainer.components[0].components[0].setContent(
            `### Fishing Competition Started\nMembers can use the **/fish** command to test their fishing skills. Points will be awarded for their catches.\n\n-# View the leaderboard at any time with the **/fishcomp** command.`,
          );

          await interaction.editReply({
            components: [fishingContainer],
          });
        }
      } catch (e) {
        logger.warn(e, `Fishing comp error`);
        fishingContainer.components.pop();
        fishingContainer.components.pop();
        await interaction.editReply({
          components: [fishingContainer],
        });
      }
    }
  } else {
    // there is a comp, show LB,
    const fishingContainer = await getLeaderboard();
    await interaction.followUp({
      components: [fishingContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    const response = await interaction.fetchReply();

    const collector = await response.createMessageComponentCollector({
      collectorFilter,
      componentType: ComponentType.Button,
      time: 60000,
    });

    collector.on(`collect`, async (i) => {
      await i.deferUpdate();
      if (
        i.member.permissions.has(PermissionsBitField.Flags.ManageGuild) &&
        i.customId === `stop_comp`
      ) {
        await currentComp.update({
          end: new Date(),
        });

        fishingContainer.components[4].components[0].setContent(
          `Competition ended.`,
        );

        fishingContainer.components[4].accessory.setDisabled(true);

        await response.edit({
          components: [fishingContainer],
        });
      } else if (i.customId.includes(`display_`)) {
        lbDisplay = i.customId.replace(`display_`, ``);
        const fishingContainer = await getLeaderboard();
        await response.edit({
          components: [fishingContainer],
        });
      }
    });

    collector.on(`end`, async (collected) => {
      // stuff
      fishingContainer.components.pop();
      fishingContainer.components.pop();
      fishingContainer.components.pop();
      fishingContainer.components.pop();
      await response.edit({
        components: [fishingContainer],
      });
    });
  }

  // Channel for LB updates? or a command? Maybe check perms to display buttons only
  // check if event active
  // if NO
  // send message explaining the comp
  // button to start
  // if YES
  // send message with LB
  // button to stop
  // fishing comp won't count trades
  // LB pages for each catch type
  // types converted to points also 1,2,5,10 ?
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`fishcomp`)
    // .setDefaultMemberPermissions(PermissionFlagsBits.ManageServer)
    .setContexts(0)
    .setDescription(`Start a fishing competition`),
  async execute(interaction) {
    const serverIsPartner = await LarryPartner.findOne({
      where: { guild_id: interaction.guild.id, end_date: null },
    });

    const larryLand = await interaction.client.guilds.cache.get(supportGuildId);

    let supportMember;
    try {
      supportMember = await larryLand.members.fetch(interaction.user.id);
    } catch (e) {
      // not a LL member.
    }

    const userIsSponsor =
      !supportMember ||
      !supportMember.roles.cache.find((r) => r.id === roles.sponsor)
        ? false
        : true;

    if (
      !userIsSponsor &&
      !botAdmins.includes(interaction.user.id) &&
      !serverIsPartner
    ) {
      await interaction.reply({
        content: `${LarryEmoji.skull} Sorry, this can only be used in LarryLand, Partner servers or by Larry Staff and Subscribers`, // < > to avoid embed
        flags: MessageFlags.Ephemeral,
      });

      return;
    } else {
      doFishingComp(interaction);
    }
  },
};
