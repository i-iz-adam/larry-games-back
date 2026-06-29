const {
  SlashCommandBuilder,
  ContainerBuilder,

  MessageFlags,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
  time,
  ComponentType,
  ActionRowBuilder,
} = require(`discord.js`);
const {
  PlayerFarms,
  LarryCoin,
  PlayerPerks,
  FarmNotifications,
  PlayerEasterEggs,
} = require(`inc/database`);
const { emojiImg, ucWords, displayUser } = require(`inc/commonFunctions`);

const { LarryColours, LarryEmoji } = require(`data/LarryImports`);

const logger = require(`inc/logger`);
const { urls } = require(`data/config`);
const { giveCoin } = require(`inc/larryCoin`);
const secretUnlocked = require(`inc/secretUnlocked`);
const { updateEventCount } = require("inc/eventManager");

const farmImg = `${urls.web}/img/werewolf/villager.png`;
// items "expire" time / 2 unless provided
// nicename is ucWords(name) unless provided
// reward_label is cost (coin) unless provided
const farmItems = [
  {
    name: `weeds`,
    emote: LarryEmoji.farm_weeds,
    cost: 0,
    reward: 1,
    time: [45],
    enabled: false, // Cannot plant, only harvest
  },
  {
    name: `perfection`,
    emote: LarryEmoji.farm_perfection,
    cost: 2,
    reward: 5,
    time: [90],
    enabled: true,
    cooldown: [30, 0],
  },
  {
    name: `tomacco`,
    emote: LarryEmoji.farm_tomacco,
    cost: 15,
    reward: 75,
    time: [0, 30],
    enabled: true,
    cooldown: [0, 7],
  },
  {
    name: `gmopotato`,
    emote: LarryEmoji.farm_gmopotato,
    nicename: `Potatoes`,
    cost: 35,
    reward: 100,
    time: [0, 0, 2],
    cooldown: [0, 30],
    enabled: true,
  },

  {
    name: `silvertongue`,
    emote: LarryEmoji.farm_silvertongue,
    cost: 55,
    reward: 175,
    time: [0, 0, 8],
    cooldown: [0, 45],
    enabled: true,
  },

  {
    name: `triffids`,
    emote: LarryEmoji.farm_triffids,
    cost: 80,
    reward: 250,
    reward_label: `End of Humanity`,
    time: [0, 0, 12],
    cooldown: [0, 0, 1],
    enabled: true,
  },

  {
    name: `moonshine`,
    emote: LarryEmoji.farm_moonshine,
    cost: 150,
    reward: 350,
    time: [0, 0, 24],
    cooldown: [0, 0, 2],
    enabled: true,
  },
  {
    name: `corn`,
    emote: LarryEmoji.farm_corn,
    nicename: `Corn. Actual Corn`,
    cost: 900,
    reward: 4500,
    time: [0, 0, 0, 90],
    cooldown: [0, 0, 0, 7],
    expires: `7d`,
    enabled: true,
  },
];

const startFarming = async (interaction) => {
  // start farming
  const response = await interaction.deferReply({ withResponse: true });

  const playerFarm = await PlayerFarms.findOne({
    where: {
      user_id: interaction.user.id,
      harvested: null,
    },
  });
  // Update their last used farm channel
  const [playerFarmNotifs] = await FarmNotifications.findOrCreate({
    where: { user_id: interaction.user.id },
  });
  await playerFarmNotifs.update({ farm_channel_id: interaction.channel.id });
  const [playerBoosts] = await PlayerPerks.findOrCreate({
    where: {
      user_id: interaction.user.id,
      perk: `farm_fertiliser`,
    },
  });

  const displayPlayer = await displayUser(interaction.user.id, false);

  const farmOutput = [
    `### Old Farmer Larry`,
    `-# **Assisted by:** ${displayPlayer}`,
  ];
  let farmMenu;
  let showFarmMenu = false;
  if (!playerFarm) {
    const [playerCoin] = await LarryCoin.findOrCreate({
      where: { user_id: interaction.user.id },
    });

    farmMenu = new StringSelectMenuBuilder()
      .setCustomId(`start_farming`)
      .setPlaceholder(`Select a crop to farm`);
    // They can farm
    farmOutput.push(
      `What would you like to farm today?`,
      `-# **You have:** **${parseInt(playerCoin.current_amount)}** ${LarryEmoji.larry_gold}`,
      ``,
    );
    for (const farmItem of farmItems.filter((i) => i.enabled === true)) {
      if (farmItem.cost < playerCoin.current_amount) {
        showFarmMenu = true;
        farmMenu.addOptions(
          new StringSelectMenuOptionBuilder()
            .setValue(farmItem.name)
            .setLabel(
              !farmItem.nicename ? ucWords(farmItem.name) : farmItem.nicename,
            )
            .setEmoji(farmItem.emote)
            .setDescription(
              `⏰${farmItem.time[0] === 0 ? `` : farmItem.time[0] + `s`}${!farmItem.time[1] || farmItem.time[1] === 0 ? `` : farmItem.time[1] + `m`}${!farmItem.time[2] || farmItem.time[2] === 0 ? `` : farmItem.time[2] + `h`}${!farmItem.time[3] || farmItem.time[3] === 0 ? `` : farmItem.time[3] + `d`} /💲${farmItem.cost} / 🪙${!farmItem.reward_label ? farmItem.reward : farmItem.reward_label}`,
            ),
        );
      }
      farmOutput.push(
        `${farmItem.emote} **${!farmItem.nicename ? ucWords(farmItem.name) : farmItem.nicename}**`,
        `> -# \`Time:  \` ${farmItem.time[0] === 0 ? `` : farmItem.time[0] + `s`}${!farmItem.time[1] || farmItem.time[1] === 0 ? `` : farmItem.time[1] + `m`}${!farmItem.time[2] || farmItem.time[2] === 0 ? `` : farmItem.time[2] + `h`}${!farmItem.time[3] || farmItem.time[3] === 0 ? `` : farmItem.time[3] + `d`}`,
        `> -# \`Cost:  \` **${farmItem.cost}** ${LarryEmoji.larry_gold}`,
        `> -# \`Reward:\` ${!farmItem.reward_label ? `**` + farmItem.reward + `** ` + LarryEmoji.larry_gold : farmItem.reward_label}`,
      );
    }

    const farmContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.DarkOrange)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(farmOutput.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) => thumbnail.setURL(farmImg)),
      )
      .addSeparatorComponents((separator) => separator);
    if (!showFarmMenu) {
      farmContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`You cannot afford to plant any crops.`),
      );
    } else {
      farmContainer.addActionRowComponents((actionRow) =>
        actionRow.setComponents(farmMenu),
      );
    }

    await interaction.followUp({
      components: [farmContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    // Do stuff to start farming

    const collectorFilter = (i) => {
      i.deferUpdate();
      return i.user.id === interaction.user.id;
    };
    try {
      const i = await response.resource.message.awaitMessageComponent({
        filter: collectorFilter,
        componentType: ComponentType.StringSelect,
        time: 30000,
      });

      farmContainer.components.pop(); // remove select
      farmContainer.components.pop(); // remove section

      farmContainer.components[0].components[0].setContent(
        farmOutput.slice(0, 2).join(`\n`),
      );
      farmContainer.addSeparatorComponents((separator) => separator);
      const farmItem = farmItems.find((item) => item.name === i.values[0]);

      const expiry = new Date(); // The time it is ready to harvest

      if (farmItem.time[0] && farmItem.time[0] > 0) {
        expiry.setSeconds(expiry.getSeconds() + farmItem.time[0]);
      }
      if (farmItem.time[1] && farmItem.time[1] > 0) {
        expiry.setMinutes(expiry.getMinutes() + farmItem.time[1]);
      }
      if (farmItem.time[2] && farmItem.time[2] > 0) {
        expiry.setHours(expiry.getHours() + farmItem.time[2]);
      }
      if (farmItem.time[3] && farmItem.time[3] > 0) {
        expiry.setDate(expiry.getDate() + farmItem.time[3]);
      }
      try {
        await LarryCoin.increment(
          {
            current_amount: farmItem.cost * -1,
          },
          { where: { user_id: interaction.user.id } },
        );

        await PlayerFarms.create({
          user_id: interaction.user.id,
          item: farmItem.name,
          expiry: expiry,
        });

        const itemOutput = [
          `**${!farmItem.nicename ? ucWords(farmItem.name) : farmItem.nicename}**`,
          `_Planted_`,
          `> -# \`Ends:  \` ${time(expiry, `R`)}`,
          `> -# \`Reward:\` ${!farmItem.reward_label ? `**` + farmItem.reward + `** ` + LarryEmoji.larry_gold : farmItem.reward_label}`,
          ``,
          `-# _Be sure to come back and harvest in time, otherwise your **${!farmItem.nicename ? ucWords(farmItem.name) : farmItem.nicename}** will turn to **Weeds**_.`,
        ];

        farmContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(itemOutput.join(`\n`)),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(emojiImg(farmItem.emote)),
            ),
        );
      } catch (err) {
        logger.error(err, `Farm action error`);
        farmContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`There was an error.`),
        );
      }
      interaction.editReply({ components: [farmContainer] });
    } catch (e) {
      logger.error(e, `Farm button collector error`);
      farmContainer.components.pop(); // remove buttons
      interaction.editReply({ components: [farmContainer] });
    }
  } else {
    // They already have farm, show status and button if they can harvest
    let farmItem = farmItems.find((i) => i.name === playerFarm.item);
    const now = new Date();
    const expiry = new Date(playerFarm.expiry); // The time it is ready to harvest
    const turnsToWeeds = new Date(playerFarm.expiry); // The time it started, then will add how long it takes to find when it would be weeds
    if (farmItem.cooldown[0] && farmItem.cooldown[0] > 0) {
      turnsToWeeds.setSeconds(turnsToWeeds.getSeconds() + farmItem.cooldown[0]);
    }
    if (farmItem.cooldown[1] && farmItem.cooldown[1] > 0) {
      turnsToWeeds.setMinutes(turnsToWeeds.getMinutes() + farmItem.cooldown[1]);
    }
    if (farmItem.cooldown[2] && farmItem.cooldown[2] > 0) {
      turnsToWeeds.setHours(turnsToWeeds.getHours() + farmItem.cooldown[2]);
    }
    if (farmItem.cooldown[3] && farmItem.cooldown[3] > 0) {
      turnsToWeeds.setDate(turnsToWeeds.getDate() + farmItem.cooldown[3]);
    }

    farmItem = turnsToWeeds.getTime() < now.getTime() ? farmItems[0] : farmItem;

    let itemStatus =
      turnsToWeeds.getTime() < now.getTime()
        ? `Your crop turned to weeds`
        : `Ready to harvest`;

    itemStatus = now.getTime() < expiry.getTime() ? `Not ready` : itemStatus;

    let itemOutput = [
      `**${!farmItem.nicename ? ucWords(farmItem.name) : farmItem.nicename}**`,
      `_${itemStatus}_`,
      `> -# \`Ends:  \` ${time(expiry, `R`)}`,
      `> -# \`Reward:\` ${!farmItem.reward_label ? `**` + farmItem.reward + `** ` + LarryEmoji.larry_gold : farmItem.reward_label}`,
    ];

    const farmContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.DarkOrange)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(farmOutput.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) => thumbnail.setURL(farmImg)),
      )
      .addSeparatorComponents((separator) => separator)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(itemOutput.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(emojiImg(farmItem.emote)),
          ),
      )
      .addSeparatorComponents((separator) => separator);

    if (now.getTime() > new Date(playerFarm.expiry).getTime()) {
      farmContainer.addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`harvest`)
            .setLabel(`Harvest`)
            .setStyle(ButtonStyle.Primary),
        ),
      );
    } else {
      farmContainer.addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`apply_fertiliser`)
            .setLabel(`Apply Fertiliser`)
            .setEmoji(LarryEmoji.fertiliser)
            .setDisabled(playerBoosts.quantity < 1 ? true : false)
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`cancel`)
            .setLabel(`Destroy`)
            .setEmoji(LarryEmoji.skull)
            .setStyle(ButtonStyle.Danger),
        ),
      );
    }

    const response = await interaction.followUp({
      components: [farmContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    // start a collector

    const collectorFilter = (i) => {
      i.deferUpdate();
      return i.user.id === interaction.user.id;
    };
    try {
      const i = await response.awaitMessageComponent({
        filter: collectorFilter,
        componentType: ComponentType.Button,
        time: 30000,
      });

      if (i.customId === `cancel`) {
        // send confirmation
        farmContainer.components.pop(); // remove buttons
        interaction.editReply({ components: [farmContainer] });

        const confirmBtn = new ButtonBuilder()
          .setCustomId(`yes_cancel`)
          .setLabel(`Yes`)
          .setStyle(ButtonStyle.Success);
        const cancelBtn = new ButtonBuilder()
          .setCustomId(`no_cancel`)
          .setLabel(`No`)
          .setStyle(ButtonStyle.Danger);
        const row = new ActionRowBuilder().addComponents(cancelBtn, confirmBtn);

        const confirmReply = await response.reply({
          content: `Are you sure you want to destroy this crop? You will lose the ${LarryEmoji.larry_gold} you spent to plant it.`,
          components: [row],
          withResponse: true,
        });
        const collectorFilter = (i) => i.user.id === interaction.user.id;
        try {
          const confirmation = await confirmReply.awaitMessageComponent({
            filter: collectorFilter,
            time: 60_000,
          });
          if (confirmation.customId === `yes_cancel`) {
            await playerFarm.update({ harvested: new Date() });
            await confirmation.update({
              content: `${!farmItem.nicename ? ucWords(farmItem.name) : farmItem.nicename} crop has been destroyed.`,
              components: [],
            });
          } else if (confirmation.customId === `no_cancel`) {
            await confirmation.update({
              content: `Crop not destroyed.`,
              components: [],
            });
          }
        } catch {
          await confirmReply.delete();
        }
      } else if (i.customId === `apply_fertiliser`) {
        try {
          const currentExpiry = new Date(playerFarm.expiry);
          if (farmItem.time[0] > 0) {
            currentExpiry.setSeconds(
              currentExpiry.getSeconds() - farmItem.time[0] / 10,
            );
          }
          if (farmItem.time[1] > 0) {
            currentExpiry.setMinutes(
              currentExpiry.getMinutes() - farmItem.time[1] / 10,
            );
          }
          if (farmItem.time[2] > 0) {
            currentExpiry.setHours(
              currentExpiry.getHours() - farmItem.time[2] / 10,
            );
          }
          if (farmItem.time[3] > 0) {
            currentExpiry.setDate(
              currentExpiry.getDate() - farmItem.time[3] / 10,
            );
          }

          // update the time
          await playerFarm.update({ expiry: currentExpiry });
          await playerFarm.reload();
          // remove the fertiliser
          await playerBoosts.increment({ quantity: -1 });
          await playerBoosts.reload();
          // reload the container

          farmContainer.components.pop(); // remove buttons

          const itemOutput = [
            `**${!farmItem.nicename ? ucWords(farmItem.name) : farmItem.nicename}**`,
            `_Growing_`,
            `> -# \`Ends:  \` ${time(currentExpiry, `R`)}`,
            `> -# \`Reward:\` ${!farmItem.reward_label ? `**` + farmItem.reward + `** ` + LarryEmoji.larry_gold : farmItem.reward_label}`,
          ];
          farmContainer.components[2].components[0].setContent(
            itemOutput.join(`\n`),
          );
          await interaction.editReply({ components: [farmContainer] });
        } catch (e) {
          logger.error(e, `Apply fertilizer error`);
          await i.followUp(`${LarryEmoji.skull} There was an error`);
        }
      } else if (i.customId === `harvest`) {
        // just harvest
        try {
          await LarryCoin.increment(
            { current_amount: farmItem.reward },
            {
              where: {
                user_id: interaction.user.id,
              },
            },
          );
          await playerFarm.update({ harvested: new Date() });

          farmContainer.components.pop(); // remove buttons
          itemOutput[1] = `_Harvested_`;
          itemOutput.splice(2, 1); // remove expiry

          if (farmItem.name === `corn`) {
            const [secret] = await PlayerEasterEggs.findOrCreate({
              where: { user_id: interaction.user.id, ee_name: `amaizing` },
              defaults: { step_num: 0 },
            });
            await secret.increment({ step_num: 1 });
            await secret.reload();
            if (secret.step_num == 3) {
              const amount = await secretUnlocked(`amaizing`, interaction);

              await giveCoin(
                [interaction.user.id],
                amount,
                interaction.guild.id,
              );
            }
          }
        } catch (e) {
          logger.error(e, `Farm secret error`);
          itemOutput = [`There was an error.`];
        }

        farmContainer.components[2].components[0].setContent(
          itemOutput.join(`\n`),
        );
        await interaction.editReply({ components: [farmContainer] });

        if (interaction.client.activeEvents.has(`farm`)) {
          await updateEventCount(`farm_${farmItem.name}`, [
            interaction.user.id,
          ]);
        }
      }
    } catch {
      farmContainer.components.pop(); // remove buttons
      await interaction.editReply({ components: [farmContainer] });
    }
  }
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`farm`)
    .setDescription(`🌽 Farm and harvest with Old Farmer Larry`)
    .setContexts(0),

  async execute(interaction) {
    startFarming(interaction);
  },
  farmItems: farmItems,
};
