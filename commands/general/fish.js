const {
  SlashCommandBuilder,
  InteractionContextType,
  ComponentType,
  ButtonBuilder,
  MessageFlags,
  ButtonStyle,
  ContainerBuilder,
} = require(`discord.js`);
const dayjs = require(`dayjs`);
const weekOfYear = require(`dayjs/plugin/weekOfYear`);
dayjs.extend(weekOfYear);
const {
  Players,
  PlayerFish,
  Games,
  FishingComp,
  FishingCompPlayers,
  PlayerEasterEggs,
  PlayerPerks,
} = require(`inc/database`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { Op } = require(`sequelize`);
const { supportGuildId, urls, botAdmins, roles, botStaff } = require(
  `data/config`,
);
const { emojiImg } = require(`inc/commonFunctions`);
const secretUnlocked = require(`inc/secretUnlocked`);
const { giveCoin } = require(`inc/larryCoin`);
const { updateEventCount } = require("inc/eventManager");

const defaultMinPlays = 10;
const playRestrictions = {
  "1445970423358685245": 1.5,
  "1216231312223113246": 3,
  "1347401305517457499": 6,
  "1215799446122795018": 0,
};

const getPossibleCatches = async (
  userIsBooster = false,
  userIsSponsor = false,
  userIsAdmin = false,
  comp = false,
) => {
  const fishables = [
    {
      id: `nothing`,
      chance: comp
        ? 10
        : userIsAdmin
          ? 0
          : userIsSponsor
            ? 5
            : userIsBooster
              ? 7
              : 10,
      name: `Nothing!`,
      quote: `The hook was empty.`,
      emote: LarryEmoji.hook,
      imgURL: emojiImg(LarryEmoji.hook),
    },
    {
      id: `boot`,
      chance: comp ? 10 : userIsBooster ? 7 : userIsSponsor ? 5 : 10,
      name: `a boot`,
      quote: `Where's the other one?`,
      emote: LarryEmoji.boot,
      imgURL: emojiImg(LarryEmoji.boot),
    },
    {
      id: `tyre`,
      chance: comp ? 20 : userIsBooster ? 15 : userIsSponsor ? 10 : 20,
      name: `a tyre`,
      quote: `They usually come as a set of 4 don't they?`,
      emote: LarryEmoji.tyre,
      imgURL: emojiImg(LarryEmoji.tyre),
    },
    {
      id: `fish`,
      chance: comp ? 40 : userIsBooster ? 30 : userIsSponsor ? 20 : 40,
      name: `a fish`,
      quote: `What else would you expect?`,
      emote: LarryEmoji.fish,
      imgURL: emojiImg(LarryEmoji.fish),
    },
    {
      id: `shark`,
      chance: comp ? 80 : userIsBooster ? 60 : userIsSponsor ? 40 : 80,
      name: `a shark`,
      quote: `Oh boy, what a catch!`,
      emote: LarryEmoji.shark,
      imgURL: emojiImg(LarryEmoji.shark),
    },
    {
      id: `electric_eel`,
      coins: 150,
      chance: userIsBooster ? 160 : userIsSponsor ? 80 : 240,
      special: true,
      name: `Electric Eel`,
      quote: `That's shocking!`,
      emote: LarryEmoji.eel,
      imgURL: emojiImg(LarryEmoji.eel),
    },
    {
      id: `whale`,
      chance: userIsBooster ? 160 : userIsSponsor ? 80 : 240,
      coins: 200,
      special: true,
      name: `Whale`,
      quote: `What bait are you using?`,
      emote: LarryEmoji.whale,
      imgURL: emojiImg(LarryEmoji.whale),
    },
    {
      id: `clown_fish`,
      coins: 100,
      chance: userIsBooster ? 160 : userIsSponsor ? 80 : 240,
      special: true,
      name: `Clown Fish`,
      quote: `Tell me a joke`,
      emote: LarryEmoji.clownfish,
      imgURL: emojiImg(LarryEmoji.clownfish),
    },
  ];

  const odds = fishables.map((o) =>
    o.chance > 0 ? Math.ceil((1 / parseFloat(o.chance)) * 100) : 0,
  );
  odds.forEach((e, j) => (odds[j] = j == 0 ? e : e + odds[j - 1]));

  const maxDraw = odds[odds.length - 1];

  // Draw
  const drawnNumber = Math.floor(Math.random() * maxDraw);
  let winner = -1;

  odds.forEach((e, j) => {
    if (winner < 0 && drawnNumber <= odds[j]) winner = j;
  });
  return fishables[winner];
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`fish`)
    .setDescription(`Fish in Larry's pond for bonuses`)
    .setContexts(InteractionContextType.Guild),
  async execute(interaction) {
    // check if they've played enough
    await interaction.deferReply();

    await Players.findOrCreate({
      where: { user_id: interaction.user.id },
    });
    const [playerBoosts] = await PlayerPerks.findOrCreate({
      where: { user_id: interaction.user.id, perk: `fish_worms` },
    });

    const fishingComp = await FishingComp.findOne({
      where: { guild_id: interaction.channel.guild.id, end: null },
    });

    const [fishingCompPlayer] = !fishingComp
      ? [null, null]
      : await FishingCompPlayers.findOrCreate({
          where: {
            user_id: interaction.user.id,
            FishingCompId: fishingComp.id,
          },
        });

    const larryLand = await interaction.client.guilds.cache.get(supportGuildId);

    const guildMember = larryLand.members.cache.find(
      (m) => m.user.id == interaction.user.id,
    );

    let playerRestrictions = !botAdmins.includes(interaction.user.id)
      ? defaultMinPlays
      : 0;
    if (guildMember) {
      for (const role of Object.keys(playRestrictions)) {
        // Check each role if the player has it, and if their current restriction is higher
        if (
          guildMember.roles.cache.has(role) &&
          playerRestrictions > playRestrictions[role]
        ) {
          playerRestrictions = playRestrictions[role];
        }
      }
    }

    // remove restrictions during comps
    // playerRestrictions = !fishingComp ? playerRestrictions : 0;

    // get the date last monday, midnight
    const prevMonday = new Date();
    prevMonday.setDate(prevMonday.getDate() - ((prevMonday.getDay() + 6) % 7));
    prevMonday.setHours(0);
    prevMonday.setMinutes(0);
    prevMonday.setSeconds(0);
    prevMonday.setMilliseconds(0);

    const weekNum = dayjs(prevMonday).week();
    // if its an odd number, keep that date
    // if its an even number, use the week before
    if (weekNum % 2 == 0) {
      prevMonday.setDate(prevMonday.getDate() - 7);
    }

    // Count the games since prevMonday
    const allGames = await Games.findAll({
      where: {
        createdAt: {
          [Op.gte]: prevMonday,
        },
      },
    });
    const playerGames = allGames.filter(
      (g) =>
        g.game_host == interaction.user.id ||
        (g.game_players && g.game_players.includes(interaction.user.id)),
    );

    if (playerGames < playerRestrictions) {
      // They need to play more

      const textContent = [
        `You need to play **${
          playerRestrictions - playerGames.length
        }** more game${
          playerRestrictions - playerGames.length == 1 ? `` : `s`
        } before you can fish.`,
        ``,
        `-# [Join and boost LarryLand for a reduced amount](<${urls.guildInvite}>) _or_`,
        `-# [Subscribe to Larry's Patreon for none](<${urls.patreon}>)`,
      ];
      const marksContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.error)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(textContent.join(`\n`)),
        );

      await interaction.followUp({
        components: [marksContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      return;
    } else if (playerBoosts.quantity < 1) {
      // they need more worms
      const aCommands = await interaction.client.application.commands.fetch();

      const cmd = aCommands.findKey((c) => c.name === `store`);
      const marksContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.error)
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### You need worms!\n-# **You can't fish without bait, right?**\n\n**Worms** can be purchased in the Larry ${!cmd ? `**/store**` : `</store:` + cmd + `>`}.`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(emojiImg(LarryEmoji.worms)),
            ),
        );
      await interaction.followUp({
        components: [marksContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    } else {
      let fishCompleted = false;
      let currentButton = `fish`;
      const theButtons = {
        catch: new ButtonBuilder()
          .setCustomId(`catch`)
          .setStyle(ButtonStyle.Primary)
          .setDisabled(!fishCompleted ? false : true)
          .setEmoji(LarryEmoji.hook),
        miss: new ButtonBuilder()
          .setCustomId(`miss`)
          .setStyle(ButtonStyle.Primary)
          .setDisabled(true)
          .setEmoji(LarryEmoji.cross),
        fish: new ButtonBuilder()
          .setCustomId(`fish`)
          .setStyle(ButtonStyle.Primary)
          .setDisabled(!fishCompleted ? false : true)
          .setEmoji(LarryEmoji.fish),
      };

      const bonusLine = [];
      if (guildMember && guildMember.roles.cache.has(roles.booster)) {
        bonusLine.push(`[BOOSTER](<${urls.guildInvite}>)`);
      }
      if (guildMember && guildMember.roles.cache.has(roles.sponsor)) {
        bonusLine.push(`[VIP](<${urls.patreon}>)`);
      }
      if (botStaff.includes(interaction.user.id)) {
        bonusLine.push(`[STAFF](<${urls.guildInvite}>)`);
      }
      if (botAdmins.includes(interaction.user.id)) {
        bonusLine.push(`[ADMIN](<${urls.guildInvite}>)`);
      }
      const fishingContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.DarkAqua)
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### Welcome to Larry's Pond\n-# No Swimming. No dumping.\n\n${
                  currentButton === `miss`
                    ? `Too late. The fish got away!`
                    : `Click the button when you see the ${LarryEmoji.hook} and see what you catch.`
                }${!guildMember ? `` : `\n-# **Bonuses:** ` + bonusLine.join(`, `)}`,
              ),
            )
            .setButtonAccessory(theButtons[currentButton]),
        );

      const response = await interaction.followUp({
        components: [fishingContainer],
        allowedMentions: {},
        flags: MessageFlags.IsComponentsV2,
        withResponse: true,
      });

      const collector = await response.createMessageComponentCollector({
        componentType: ComponentType.Button,
      });

      const fishTime = Math.floor(Math.random() * (20 - 7 + 1) + 7); // Anywhere between 5 and 20 seconds it will tigger

      const catchTime = 4; // Once triggered they get 4 seconds to click?

      const fishTimer = setTimeout(async () => {
        currentButton = `catch`;

        fishingContainer.components[0].setButtonAccessory(
          theButtons[currentButton],
        );

        await interaction.editReply({ components: [fishingContainer] });
      }, fishTime * 1000);
      const catchTimer = setTimeout(
        async () => {
          currentButton = `miss`;

          fishingContainer.components[0].setButtonAccessory(
            theButtons[currentButton],
          );

          await interaction.editReply({ components: [fishingContainer] });
          collector.stop();
        },
        (fishTime + catchTime) * 1000,
      );

      collector.on(`collect`, async (i) => {
        if (interaction.user.id != i.user.id) {
          await i.reply({
            content: `This isn't your fish.`,
            flags: MessageFlags.Ephemeral,
          });
        } else {
          clearTimeout(catchTimer);
          clearTimeout(fishTimer); // Just in case
          fishCompleted = true;

          if (i.customId == `fish`) {
            // To early, missed
            currentButton = `miss`;

            fishingContainer.components.pop();

            fishingContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(`You clicked too early. You get nothing!`),
            );

            await interaction.editReply({ components: [fishingContainer] });
          } else if (i.customId == `miss`) {
            // To late, missed

            fishingContainer.components.pop();

            fishingContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(`Too late. The fish got away!`),
            );

            await interaction.editReply({ components: [fishingContainer] });
          } else if (i.customId == `catch`) {
            // Work out what they catch
            await i.deferUpdate();
            const theCatch = await getPossibleCatches(
              !guildMember || !guildMember.roles.cache.has(roles.booster)
                ? false
                : true,
              !guildMember || !guildMember.roles.cache.has(roles.sponsor)
                ? false
                : true,
              !botAdmins.includes(i.user.id) ? false : true,
              !fishingComp ? false : true,
            );
            const messageText = [
              `Congratulations!`,
              `-# You caught...`,
              `# ${theCatch.name}`,
              `> ${theCatch.quote}`,
            ];
            fishingContainer.components.pop();
            fishingContainer.addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(messageText.join(`\n`)),
                )
                .setThumbnailAccessory((thumbnail) =>
                  thumbnail
                    .setDescription(theCatch.name)
                    .setURL(theCatch.imgURL),
                ),
            );

            await interaction.editReply({ components: [fishingContainer] });

            // add the items to the db.
            const [fisher] = await PlayerFish.findOrCreate({
              where: {
                user_id: interaction.user.id,
              },
            });

            await fisher.increment({
              week_total: 1,
              month_total: 1,
              year_total: 1,
              overall_total: 1,
            });

            if (interaction.client.activeEvents.has(`fish`)) {
              await updateEventCount(`fish_${theCatch.id}`, [
                interaction.user.id,
              ]);
            }

            if (theCatch.coins && theCatch.coins > 0) {
              // give coins

              giveCoin(
                [interaction.user.id],
                theCatch.coins,
                interaction.guild.id,
              );
              // eslint-disable-next-line no-unused-vars
              const [easterEgg, created] = await PlayerEasterEggs.findOrCreate({
                where: {
                  user_id: interaction.user.id,
                  ee_name: `fished-up`,
                },
              });
              if (created) {
                const amount = await secretUnlocked(`fished-up`, interaction);

                await giveCoin(
                  [interaction.user.id],
                  amount,
                  interaction.guild.id,
                );
              }
            } else if (theCatch.id !== `nothing`) {
              await playerBoosts.increment({ quantity: -1 });
              if (!theCatch.special) {
                const theInc = {};
                theInc[theCatch.id] = 1;
                await fisher.increment(theInc);
              } else {
                const others = { ...fishingCompPlayer.others };

                others[theCatch.id] = !others[theCatch.id]
                  ? 1
                  : others[theCatch.id] + 1;
                await fisher.update({ others: others });
              }
            }
          }
        }
      });
    }
  },
};
