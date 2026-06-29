const {
  SlashCommandBuilder,
  InteractionContextType,
  ButtonStyle,
  MessageFlags,
  ContainerBuilder,
  ButtonBuilder,
  ComponentType,
} = require(`discord.js`);
const { PlayerFish } = require(`inc/database`);
const logger = require(`inc/logger.js`);
const { urls } = require(`data/config`);
const { giveCoin } = require(`inc/larryCoin`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const fishTrades = {
  boot: [2, `tyre`],
  tyre: [4, `fish`],
  fish: [10, `shark`],
  shark: [20, `mark`],
};

module.exports = {
  premiumCommand: true,
  data: new SlashCommandBuilder()

    .setName(`fishtrader`)
    .setDescription(`Trade fish and other items`)
    .setContexts(InteractionContextType.Guild),
  async execute(interaction) {
    // Crazy Larry’s exotic aquatic emporium
    await interaction.deferReply();

    const [playerFish] = await PlayerFish.findOrCreate({
      where: { user_id: interaction.user.id },
    });

    const getStoreContainer = async () => {
      await playerFish.reload();
      return new ContainerBuilder()
        .setAccentColor(LarryColours.default)
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `## Crazy Larry's Exotic Aquatic Emporium\n-# Trade your fish here.\n\n**Your current stock:**`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail
                .setDescription(`Crazy Larry's Exotic Aquatic Emporium`)
                .setURL(`${urls.web}/img/1764915552679_1.png`),
            ),
        )
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `> ### ${LarryEmoji.boot} \`Boots   \` ${playerFish.boot}\n> -# **2**x${LarryEmoji.boot} can be traded for **1**x${LarryEmoji.tyre}`,
              ),
            )
            .setButtonAccessory(
              new ButtonBuilder()
                .setCustomId(`boot`)
                .setLabel(`Trade`)
                .setEmoji(LarryEmoji.boot)
                .setStyle(ButtonStyle.Primary)
                .setDisabled(playerFish.boot >= 2 ? false : true),
            ),
        )
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `> ### ${LarryEmoji.tyre} \`Tyres   \` ${playerFish.tyre}\n> -# **4**x${LarryEmoji.tyre} can be traded for **1**x🐟`,
              ),
            )
            .setButtonAccessory(
              new ButtonBuilder()
                .setCustomId(`tyre`)
                .setEmoji(LarryEmoji.tyre)
                .setLabel(`Trade`)
                .setStyle(ButtonStyle.Primary)
                .setDisabled(playerFish.tyre >= 4 ? false : true),
            ),
        )
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `> ### 🐟 \`Fish    \` ${playerFish.fish}\n> -# **10**x🐟 can be traded for **1**x🦈`,
              ),
            )
            .setButtonAccessory(
              new ButtonBuilder()
                .setCustomId(`fish`)
                .setEmoji(`🐟`)
                .setLabel(`Trade`)
                .setStyle(ButtonStyle.Primary)
                .setDisabled(playerFish.fish >= 10 ? false : true),
            ),
        )
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `> ### 🦈 \`Sharks  \` ${playerFish.shark}\n> -# **20**x🦈 can be traded for **250** ${LarryEmoji.larry_gold}`,
              ),
            )
            .setButtonAccessory(
              new ButtonBuilder()
                .setCustomId(`shark`)
                .setEmoji(`🦈`)
                .setLabel(`Trade`)
                .setStyle(ButtonStyle.Primary)
                .setDisabled(playerFish.shark >= 20 ? false : true),
            ),
        );
    };

    let storeContainer = await getStoreContainer();

    const response = await interaction.followUp({
      components: [storeContainer],
      flags: MessageFlags.IsComponentsV2,
      withResponse: true,
    });

    const collectorFilter = (i) => i.user.id === interaction.user.id;
    const collector = await response.createMessageComponentCollector({
      collectorFilter,
      componentType: ComponentType.Button,
      time: 120000,
    });
    let tradeInProgress = false;
    collector.on(`collect`, async (i) => {
      if (tradeInProgress) return; // do nothing if already in progress
      tradeInProgress = true;

      // do stuff
      await i.deferUpdate();
      try {
        const incrementAmounts = {};
        incrementAmounts[i.customId] = -1 * fishTrades[i.customId][0];
        if (fishTrades[i.customId][1] !== `mark`) {
          incrementAmounts[fishTrades[i.customId][1]] = 1;
        } else {
          await giveCoin([interaction.user.id], 250, interaction.guild.id);
        }

        await playerFish.increment(incrementAmounts);
        storeContainer = await getStoreContainer();
        await interaction.editReply({ components: [storeContainer] });
        tradeInProgress = false;
      } catch (e) {
        logger.error(e, `Fish trader error`);
        i.followUp(`There was an error processing your trade.`);
      }
    });

    collector.on(`end`, async () => {
      // disable all buttons, they're in sections, so can't be removed.
      // just delete the message for now
      await interaction.deleteReply();
    });
  },
};
