const { MessageFlags } = require(`discord.js`);
const { ContainerBuilder } = require(`discord.js`);
const secrets = require(`data/easterEggs.json`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const { PlayerEasterEggs } = require(`inc/database`);
const { emojiImg } = require(`inc/commonFunctions`);

const secretLevels = {
  100: [`Common`, LarryEmoji.common], // common
  70: [`Uncommon`, LarryEmoji.uncommon], // uncommon
  50: [`Rare`, LarryEmoji.rare], // rare,
  30: [`Epic`, LarryEmoji.epic], // epic
  10: [`Legendary`, LarryEmoji.legendary], // epic
};

module.exports = async (secret, interaction) => {
  if (secret) {
    const collectedSecrets = await PlayerEasterEggs.findAndCountAll({
      group: `ee_name`,
    });

    const sortedSecrets = {};
    for (let i = 0; i < collectedSecrets.rows.length; i++) {
      const collectedSecret = collectedSecrets.rows[i];
      sortedSecrets[collectedSecret.dataValues.ee_name] =
        collectedSecrets.count[i].count;
    }

    const playerCount = await PlayerEasterEggs.count({
      distinct: true,
      col: `user_id`,
    });

    const levelRate = ((sortedSecrets[secret] / playerCount) * 100).toFixed(2);
    let level = 100;

    if (
      isNaN(levelRate) ||
      !sortedSecrets[secret] ||
      playerCount < 1 ||
      parseFloat(levelRate) <= 10
    ) {
      level = 10;
    } else if (parseFloat(levelRate) <= 30) {
      level = 30;
    } else if (parseFloat(levelRate) <= 50) {
      level = 50;
    } else if (parseFloat(levelRate) <= 70) {
      level = 70;
    } else {
      level = 100;
    }

    const secretContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.Gold)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `### Secret Found!\n> -# ${secrets[secret].description}\nHere's **${secrets[secret].reward}** ${LarryEmoji.larry_gold} as a reward.`,
            ),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(emojiImg(secretLevels[level][1])),
          ),
      );
    await interaction.channel.send({
      components: [secretContainer],
      flags: MessageFlags.IsComponentsV2,
    });
    return secrets[secret].reward;
  } else {
    return;
  }
};
