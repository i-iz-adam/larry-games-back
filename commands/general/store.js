const {
  SlashCommandBuilder,
  ContainerBuilder,
  MessageFlags,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  channelMention,
} = require(`discord.js`);
const { supportGuildId, roles, channels, testMode } = require(`data/config`);
const gamePerks = require(`data/gamePerks.json`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { LarryCoin, PlayerPerks, Unlock, PlayerUnlock } = require(
  `inc/database`,
);
const { giveUnlock } = require(`inc/unlockManager`);
const logger = require(`inc/logger`);
const { urls } = require(`data/config`);
const { displayUser, ucWords } = require(`inc/commonFunctions`);
const { help } = require(`data/help`);
const { Op } = require("sequelize");
const shoppables = {
  general: [
    {
      key: `worms`,
      label: `2 Worms`,
      description: `Required for fishing`,
      cost: 5,
      emote: LarryEmoji.worms,
    },
    {
      key: `worms_bucket`,
      label: `Bucket of 25 Worms`,
      description: `Required for fishing`,
      cost: 50,
      emote: LarryEmoji.worms,
    },
    {
      key: `worms_barrel`,
      label: `Barrel of 100 Worms`,
      description: `Required for fishing`,
      cost: 100,
      emote: LarryEmoji.worms,
    },
    {
      key: `fertiliser`,
      label: `Fertiliser`,
      description: `Reduce farming time by 10%`,
      cost: 100,
      emote: LarryEmoji.fertiliser,
    },
    {
      key: `quote`,
      label: `Winner quote (random)`,
      description: `Quote displayed when you win a game`,
      cost: 250,
      emote: `💬`,
    },
    {
      key: `join`,
      label: `Join message (random)`,
      description: `Displayed when you join a game`,
      cost: 500,
      emote: `🎲`,
    },
    {
      key: `gg`,
      label: `GG (random)`,
      description: `Displayed when 'Click me''`,
      cost: 1000,
      emote: `<a:gg_regular:1264775156950372382>`,
    },
    {
      key: `flair`,
      label: `Flair (random)`,
      description: `Emote displayed next to your name in games`,
      cost: 2500,
      emote: `💫`,
    },
  ],
  seasonal_wares: [
    {
      key: `quote`,
      label: `Winner quote (seasonal)`,
      description: `Quote displayed when you win a game`,
      cost: 250,
      emote: `💬`,
    },
    {
      key: `join`,
      label: `Join message (seasonal)`,
      description: `Displayed when you join a game`,
      cost: 500,
      emote: `🎲`,
    },
    {
      key: `gg`,
      label: `GG (seasonal)`,
      description: `Displayed when 'Click me''`,
      cost: 1000,
      emote: `<a:gg_regular:1264775156950372382>`,
    },
    {
      key: `flair`,
      label: `Flair (seasonal)`,
      description: `Emote displayed next to your name in games`,
      cost: 2000,
      emote: `💫`,
    },
  ],
  mega: [
    {
      key: `perm_pack`,
      label: `LarryLand Perm Pack role (permanent)`,
      description: `Allows posting of images & use of special ! commands.`,
      cost: 5000,
      emote: `⭐`,
    },
    {
      key: `autoreact`,
      label: `LarryLand Auto-React (1 month)`,
      description: `Larry will react with an emote when you're mentioned.`,
      cost: 5000,
      emote: `✨`,
    },
    {
      key: `channel`,
      label: `LarryLand Private Channel (1 month)`,
      description: `For fishing or farming in private`,
      cost: 5000,
      emote: `🔒`,
    },
    {
      key: `role`,
      label: `LarryLand Role & Colours (1 month)`,
      description: `Have your own role with gradient colours.`,
      cost: 10000,
      emote: `🎨`,
    },
    {
      key: `custom_title`,
      label: `Custom Title (1 month)`,
      description: `Displayed after your name`,
      cost: 100000,
      emote: `👑`,
    },
    {
      key: `quote`,
      label: `Custom winner quote (1 month)`,
      description: `Quote displayed when you win a game`,
      cost: 2500,
      emote: `💬`,
    },
    {
      key: `join`,
      label: `Custom join message (1 month)`,
      description: `Displayed when you join a game`,
      cost: 5000,
      emote: `🎲`,
    },
    {
      key: `gg`,
      label: `Custom GG (1 month)`,
      description: `Displayed when 'Click me''`,
      cost: 7500,
      emote: `<a:gg_regular:1264775156950372382>`,
    },
    {
      key: `flair`,
      label: `Custom Flair (1 month)`,
      description: `Emote displayed next to your name in games`,
      cost: 10000,
      emote: `💫`,
    },
  ],
  "in-game": [],
};

for (const perk of gamePerks) {
  if (perk.active && perk.active === true) {
    shoppables[`in-game`].push({
      key: perk.key,
      label: perk.description,
      description: `**${!help[perk.game] ? ucWords(perk.game) : help[perk.game].nicename}** In-game ability (single use)`,
      cost: !perk.cost ? 500 : perk.cost,
      emote: LarryEmoji[`game_${perk.game}`],
    });
  }
}

const doShop = async (interaction) => {
  let shopPage = `general`; // could be general, holiday or mega

  await interaction.deferReply();

  let [shopper] = await LarryCoin.findOrCreate({
    where: { user_id: interaction.user.id },
  });
  const [playerWorms] = await PlayerPerks.findOrCreate({
    where: { user_id: interaction.user.id, perk: `fish_worms` },
  });
  const [playerFertiliser] = await PlayerPerks.findOrCreate({
    where: { user_id: interaction.user.id, perk: `farm_fertiliser` },
  });

  let supportMember = false;
  try {
    const larryLand = await interaction.client.guilds.cache.get(supportGuildId);
    supportMember = await larryLand.members.fetch(interaction.user.id);
  } catch (err) {
    if (testMode) logger.error(err, `No member`);
  }

  // Patreon = 50% discount
  const userIsPatreon =
    !supportMember ||
    !supportMember.roles.cache.find((r) => r.id === roles.sponsor)
      ? false
      : true;

  // Booster = 25% discount
  const userIsBooster =
    !supportMember ||
    !supportMember.roles.cache.find((r) => r.id === roles.booster)
      ? false
      : true;

  const activeEvents = Array.from(interaction.client.activeEvents.keys());
  const holidayWares =
    activeEvents.length < 1
      ? 0
      : await Unlock.count({
          where: {
            event: {
              [Op.in]: activeEvents,
            },
          },
        });

  const getShopContainer = async (disableBtns = false) => {
    await shopper.reload();

    const shopPageButtons = [
      new ButtonBuilder()
        .setCustomId(`page_general`)
        .setLabel(`General Store`)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disableBtns || shopPage === `general` ? true : false),
    ];

    if (interaction.client.activeEvents.size > 0 && holidayWares.length > 0) {
      shopPageButtons.push(
        new ButtonBuilder()
          .setCustomId(`page_seasonal_wares`)
          .setLabel(`Seasonal Wares`)
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(
            disableBtns || shopPage === `seasonal_wares` ? true : false,
          ),
      );
    }

    if (interaction.guild.id === supportGuildId) {
      shopPageButtons.push(
        new ButtonBuilder()
          .setCustomId(`page_mega`)
          .setLabel(`Mega Store`)
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(disableBtns || shopPage === `mega` ? true : false),
      );
    }

    shopPageButtons.push(
      new ButtonBuilder()
        .setCustomId(`page_in-game`)
        .setLabel(`In-Game Abilities`)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disableBtns || shopPage === `in-game` ? true : false),
    );

    const shopContainer = new ContainerBuilder().setAccentColor(
      LarryColours.default,
    );

    shopContainer
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `### Larry ${shopPage.toUpperCase().replace(`_`, ` `)} Store${interaction.guild.id === supportGuildId && shopPage !== `general` ? `\n-# _These items are only available in LarryLand!_` : ``}\n> -# You have **${parseInt(shopper.current_amount)}** ${LarryEmoji.larry_gold}`,
        ),
      )
      .addSeparatorComponents((separator) => separator);

    for (const option of shoppables[shopPage]) {
      let actualCost =
        option.cost < 1 || !userIsPatreon
          ? option.cost
          : option.cost - Math.round(option.cost / 2);
      actualCost =
        userIsPatreon || !userIsBooster
          ? actualCost
          : actualCost - Math.round(actualCost / 4);

      shopContainer.addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${!option.emote ? `` : option.emote + ` `}**${option.label}**\n> -# ${option.description}`,
            ),
          )
          .setButtonAccessory(
            new ButtonBuilder()
              .setCustomId(`purchase_${option.key}`)
              .setLabel(actualCost.toString())
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(
                disableBtns ||
                  !shopper.current_amount ||
                  shopper.current_amount < actualCost
                  ? true
                  : false,
              )
              .setEmoji(LarryEmoji.larry_gold),
          ),
      );
    }
    if (userIsBooster || userIsPatreon) {
      shopContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          !userIsPatreon
            ? `-# Booster **25%** discount applied`
            : `-# Patreon subscriber **50%** discount applied`,
        ),
      );
    }
    shopContainer.addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        shopPage !== `mega`
          ? interaction.guild.id !== supportGuildId
            ? `-# _Visit the mega store in [LarryLand](<${urls.guildInvite}>) to find more bargains!_`
            : `-# _Use buttons below to switch stores._`
          : `-# _All custom items must be SFW and must be approved by staff. No refunds will be given if your request was rejected._`,
      ),
    );

    shopContainer
      .addSeparatorComponents((separator) => separator)
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(shopPageButtons),
      );
    return shopContainer;
  };

  const response = await interaction.followUp({
    components: [await getShopContainer()],
    flags: MessageFlags.IsComponentsV2,
    withResponse: true,
  });

  const collector = response.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: 120000,
  });
  collector.on(`collect`, async (i) => {
    if (i.user.id === interaction.user.id) {
      await i.deferUpdate();
      if (i.customId.includes(`page_`)) {
        // change page
        shopPage = i.customId.replace(`page_`, ``);
        await interaction.editReply({
          components: [await getShopContainer()],
        });
      } else {
        // its a purchase
        const displayName = await displayUser(interaction.user.id, true);
        const shopItem = shoppables[shopPage].find(
          (o) => o.key === i.customId.replace(`purchase_`, ``),
        );
        let actualCost =
          shopItem.cost < 1 || !userIsPatreon
            ? shopItem.cost
            : shopItem.cost - Math.round(shopItem.cost / 2);
        actualCost =
          userIsPatreon || !userIsBooster
            ? actualCost
            : actualCost - Math.round(actualCost / 4);

        const responseContainer = new ContainerBuilder().setAccentColor(
          LarryColours.default,
        );
        if (!shopItem) {
          responseContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${LarryEmoji.skull} ${displayName}, You cannot purchase that`,
            ),
          );
          await i.followUp({
            components: [responseContainer],
            flags: MessageFlags.IsComponentsV2,
          });
        } else if (shopper.current_amount < actualCost) {
          responseContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `${LarryEmoji.skull} ${displayName}, You cannot afford that`,
            ),
          );
          await i.followUp({
            components: [responseContainer],
            flags: MessageFlags.IsComponentsV2,
          });
        } else {
          try {
            if (i.customId.includes(`worms`)) {
              // they're buying worms
              let addAmount = i.customId.includes(`worms_bucket`) ? 25 : 2;
              addAmount = i.customId.includes(`worms_barrel`) ? 100 : addAmount;

              await shopper.increment({
                current_amount: shopItem.cost * -1,
              });
              await playerWorms.increment({ quantity: addAmount });
              await playerWorms.reload();

              responseContainer.addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `${LarryEmoji.check} ${displayName}, Purchase complete. You now have **${playerWorms.quantity}** worms. Reloading store...`,
                ),
              );
              await i.followUp({
                components: [responseContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              await response.edit({
                components: [await getShopContainer()],
              });
            } else if (i.customId.includes(`fertiliser`)) {
              // they're buying fertiliser

              const addAmount = 1;

              await shopper.increment({
                current_amount: shopItem.cost * -1,
              });
              await playerFertiliser.increment({ quantity: addAmount });
              await playerFertiliser.reload();

              responseContainer.addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `${LarryEmoji.check} ${displayName}, Purchase complete. You now have **${playerFertiliser.quantity}** fertiliser. Reloading store...`,
                ),
              );
              await i.followUp({
                components: [responseContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              await response.edit({
                components: [await getShopContainer()],
              });
            } else if (shopPage === `in-game`) {
              // stuff

              const [playerPerk] = await PlayerPerks.findOrCreate({
                where: {
                  user_id: i.user.id,
                  perk: i.customId.replace(`purchase_`, ``),
                },
              });

              await playerPerk.increment({ quantity: 1 });
              await shopper.increment({
                current_amount: shopItem.cost * -1,
              });

              responseContainer.addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `${LarryEmoji.check} ${displayName}, Your purchase is complete. You now have **${playerPerk.quantity + 1}** of **${shopItem.label}**`,
                ),
              );
              await i.followUp({
                components: [responseContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              await response.edit({
                components: [await getShopContainer()],
              });
            } else if (shopPage !== `mega`) {
              const allUnlocks = await Unlock.findAll({
                where: {
                  type:
                    i.customId === `purchase_flair`
                      ? `display`
                      : i.customId.replace(`purchase_`, ``),
                  event:
                    shopPage === `seasonal_wares`
                      ? { [Op.in]: activeEvents }
                      : null,
                },
              });
              const playerUnlocks = await PlayerUnlock.findAll({
                where: { user_id: interaction.user.id },
              });

              const availableUnlocks = allUnlocks.filter(
                (m) => !playerUnlocks.some((p) => p.UnlockId == m.id),
              );

              if (!availableUnlocks || availableUnlocks.length < 1) {
                responseContainer.addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `${LarryEmoji.skull} ${displayName}, There are no more ${i.customId.replace(`purchase_`, ``).toUpperCase()} available for you. Stay tuned for more.`,
                  ),
                );
                await i.followUp({
                  components: [responseContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
              } else {
                const random = Math.floor(
                  Math.random() * availableUnlocks.length,
                );

                const given = await giveUnlock(
                  availableUnlocks[random].id,
                  interaction.user.id,
                );

                if (!given) {
                  responseContainer.addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `${LarryEmoji.skull} Sorry ${displayName}, there was an issue and I could not process your purchase.`,
                    ),
                  );
                  await i.followUp({
                    components: [responseContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                } else {
                  await shopper.increment({
                    current_amount: shopItem.cost * -1,
                  });
                  shopper = await LarryCoin.findOne({
                    where: { user_id: interaction.user.id },
                  });
                  responseContainer.addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `${LarryEmoji.check} ${displayName}, Your purchase is complete. You have unlocked:\n> ${given[1].value}\nThank you for shopping at Larry's Store.\n\n-# _For flair, quote, join and GG purchases, use **/profile** and click **Unlocks** to set._`,
                    ),
                  );
                  await i.followUp({
                    components: [responseContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  await response.edit({
                    components: [await getShopContainer()],
                  });
                }
              }
            } else {
              await shopper.increment({ current_amount: actualCost * -1 });
              shopper = await LarryCoin.findOne({
                where: { user_id: interaction.user.id },
              });

              const larryLand =
                interaction.client.guilds.cache.get(supportGuildId);

              if (
                i.customId.includes(`perm_pack`) ||
                i.customId.includes(`counting`)
              ) {
                try {
                  const member = larryLand.members.fetch(i.user.id);
                  if (
                    member &&
                    !member.roles.cache.has(
                      roles[i.customId.replace(`purchase_`, ``)],
                    )
                  ) {
                    member.roles.add(i.customId.replace(`purchase_`, ``));
                  }
                } catch {
                  (pe) => {
                    logger.warn(pe, `Shop role error`);
                  };
                }
                responseContainer.addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `${LarryEmoji.check} ${displayName}, Your purchase is complete. The role should be added, otherwise open a ticket in ${channelMention(channels.support)}.`,
                  ),
                );
              } else {
                responseContainer.addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `${LarryEmoji.check} ${displayName}, Your purchase is complete. You will need to open a ticket in ${channelMention(channels.support)} to claim.`,
                  ),
                );

                try {
                  const shopChannel = larryLand.channels.cache.get(
                    channels.todo,
                  );
                  logger.info(
                    `Purchase of ${i.customId.replace(`purchase_`, ``)} by ${i.user.id}`,
                  );
                  if (shopChannel) {
                    shopChannel.send(
                      `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}\n-# <@&${roles.staff}>\n<@${i.user.id}>(${i.user.id}) just purchased:\n> ${i.customId.replace(`purchase_`, ``)}\n\n-# _Delete this message once actioned._\n${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
                    );
                  }
                } catch (err) {
                  logger.error(err, `Store purchase message error`);
                }
              }
              await i.followUp({
                components: [responseContainer],
                flags: MessageFlags.IsComponentsV2,
              });
            }
          } catch (e) {
            logger.error(e, `Store purchase error`);
            responseContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `${LarryEmoji.skull} Sorry ${displayName}, there was an issue with your purchase`,
              ),
            );
            await i.followUp({
              components: [responseContainer],
              flags: MessageFlags.IsComponentsV2,
            });
          }
        }
      }
    } else {
      i.reply({
        content: `${LarryEmoji.skull}, These buttons aren't for you!`,
        flags: MessageFlags.Ephemeral,
      });
    }
  });
  collector.on(`end`, async () => {
    await response.edit({
      components: [await getShopContainer(true)],
    });

    // response.delete();
  });
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`store`)
    .setContexts(0)
    .setDescription(`Larry's Store`),
  async execute(interaction) {
    doShop(interaction);
  },
};
