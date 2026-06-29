const {
  SlashCommandBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ComponentType,
  StringSelectMenuBuilder,
  ChannelType,
  StringSelectMenuOptionBuilder,
  channelMention,
  ContainerBuilder,
} = require(`discord.js`);

const {
  ucWords,
  shuffle,
  sendHostMsg,
  endGame,
  displayUser,
  gameOverContainer,
  emojiImg,
} = require(`inc/commonFunctions.js`);
const { urls } = require(`data/config`);
const { wwRoles } = require(`data/help`);
const logger = require(`inc/logger.js`);
const { LarryMessages, LarryEmoji, LarryColours } = require(
  `data/LarryImports`,
);
const { PlayerEasterEggs } = require(`inc/database`);
const { giveCoin } = require(`inc/larryCoin`);
const secretUnlocked = require(`inc/secretUnlocked`);
const { getPerks, givePerk } = require("inc/perksManager");
/*
XMAS MODE
- Santa (must stay alive or wolves win)
- Rudolph = Can sacrifice themselves to save last death
- Villagers = Elves
- Wolves = Krampus
*/

const wildcards = {}; // Wildcards are immune from first death (nighttime).
const settings = {
  timeToNominate: 30, // In seconds, default 30
  timeToVote: 30, // In seconds, default 30
  timeForActions: 30, // In seconds, default 30
  wwRoles: [
    `werewolf`,
    `big bad wolf`,
    `wolf necromancer`,
    `white wolf`,
    `cursed wolf father`,
    `wolf shaman`,
  ], // These are rules on WW team
  soloRoles: [`white wolf`, `superspreader`, `bard`, `werehamster`],
  unknownRoles: [`lunatic`, `wolfhound`, `wild child`],
};

const imgBaseUrl = `${urls.web}/img/werewolf/`;

/* WWMSG is used outside the game */
const wwMsg = async (interaction, content) => {
  // Interaction could be a message
  const theGame =
    interaction.channel.type !== ChannelType.DM
      ? interaction.client.activeGames.get(interaction.channel.id)
      : interaction.client.activeGames.find((g) =>
          g.players.includes(
            !interaction.author ? interaction.user.id : interaction.author.id,
          ),
        );

  const theWolves = Object.keys(theGame.playerRoles).filter(
    (player) =>
      settings.wwRoles.includes(theGame.playerRoles[player]) ||
      theGame.roleAbilities.cursedPlayer == player,
  );
  for (let w = 0; w < theWolves.length; w++) {
    await interaction.client.users.send(theWolves[w], content);
  }
};

/** EVERYTHING ABOVE THIS IS THE SAME FOR ALL GAMES */

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  const playerRoles = [
    `villager`, // 0
    `villager`,
    `werewolf`,
    `seer`,
    `half-blood`,
    `witch`, // 5
    `hunter`,
    `thief`,
    `werewolf`,
    `wild child`,
    `pure soul`, // 10
    `maid`,
    `villager`,
    `white wolf`,
    `healer`,
    `amor`, // 15
    `knight`,
    `sibling`,
    `sibling`,
    `big bad wolf`,
    `the old`, // 20
    `werewolf`,
    `wolfhound`,
    `werewolf`,
    `fox`,
    `cousin`, // 25
    `cousin`,
    `cousin`,
    `judge`,
    `bard`,
    `werewolf`, // 30
    `villager`,
    `cursed wolf father`,
    `superspreader`,
    `villager`,
    `troublemaker`, // 35
    `lawyer`,
    `werewolf`,
    `war veteran`,
    `wolfsbane`,
    `occultist`, // 40
    `werewolf`,
    `lunatic`,
    `saboteur`,
    `secretadmirer`,
    `werehamster`, // 45
  ]; // Everything after will alternate villager & werewolf. Shouldn't happen as there is a limit of 25 players at present.

  const orderOfPlay = [
    `nightTime`, // 0
    `thief`, // can alter pure, could steal troublemaker
    `troublemaker`, // can alter pure, thief is no more
    `secretadmirer`, // Could have been changed by thief or troublemaker
    `pure soul`, // Cannot be earlier incase it is stolen or switched
    `wolfhound`, // Pick a side before picking Alpha
    `alphawolf`, // after WH picks a side //5
    `amor`,
    `wild child`, // 8
    `ritualist`, // Not needed before this
    `wolf necromancer`, // Not needed before this
    `seer`, // This could kill werehamster, we don't want witch to be able to save
    `fox`, // 12
    `healer`,
    `saboteur`,
    `werewolf`,
    `cursed wolf father`, // Must be after wolves have chosen, cannot curse big bad's or white wolf's
    `big bad wolf`, // But not first
    `wolf shaman`, // Ability will be used later on, can be at any point
    `white wolf`, // Must be after wolf
    `lunatic`, // Must be after wolf //20
    `bard`, // Must be after wolf
    `superspreader`, // Must be after wolf
    `witch`, // Must be after wolf and lunatic so they can save
    `rudolph`, // Must be after wolf
    `revenant`, // 25
    `dayTime`, // Start daytime
    `knight`, // If a knight was killed the night prior, a wolf dies now
    `processNightDeaths`,
    `checkWolfWin`, // include any solo wins
    `nominations`, // 29 - If moved, adjust judge action from checkWinners
    `maid`, // Has to be after kills during the day.
    `afkPlayers`, // Check AFK players
    `checkVillagerWin`, // inc any solo wins. if judge action, head back to nominations
  ];

  const deathProcessOrder = [
    `wildcard`, // first player is immune
    `knight`, // Knight wounds a wolf
    `sheriff`, // Replace sheriff if needed
    `hunter`, // Hunter adds to kills
    `alphawolf`, // Replace alpha if needed
    `werewolf`, // BBW loses ability
    `wild child`, // Change idol
    `the old`, // Change all specials
    `war veteran`, // Kill a villager
    `lovers`, // kill their lovers
    `end`, // remove from list
  ];
  theGame.wildcardPerk = await getPerks(`ww_wildcard`, theGame.players, true);
  theGame.players = shuffle(theGame.players);
  theGame.timeToNominate = 30; // In seconds, default 30
  theGame.timeToVote = 30; // In seconds, default 30
  theGame.timeForActions = 30; // In seconds, default 30
  theGame.playerRoles = {};
  theGame.awaken = -1; // Which role's turn to awake
  theGame.process = -1; // Which role's turn to process
  theGame.night = 1; // Increases each night
  theGame.dead = {
    wolves: {}, // for resurrection by necromancer. player_id: role
    villagers: {}, // for resurrection by ritualist. player_id: role
  };
  theGame.scores = {}; // As they die, add user_id: night, AFK get 0
  theGame.daytime = true;
  theGame.timeout = false;
  theGame.collector = false;
  theGame.alphaWolf = ``;
  theGame.oldRoles = {};
  theGame.voteSystem = {
    nominees: {},
    votes: {},
    voteCount: {},
  };
  theGame.recentDeaths = [];
  theGame.afkPlayers = [];
  theGame.afkPlayersToDie = [];
  theGame.couples = [];
  theGame.sheriff = ``;
  theGame.roleAbilities = {
    ritualistUsed: false,
    wolfnecroUsed: false,
    foxEnabled: true,
    bigBadWolfEnabled: true,
    knightEffect: false,
    knightUsed: false,
    healerImmune: ``,
    witchPoison: true,
    witchPotion: true,
    wildChildIdol: ``,
    lunaticSide: `villagers`,
    occultistUsed: false,
    cursedPlayer: ``,
    judgeUsed: false,
    judgeTriggered: false,
    judgePhrase: ``,
    lawyerTriggered: false,
    maidUsed: false,
    raiderUsed: false,
    superspreaderInfected: [],
    superspreaderInfectRate: 1,
    bardEnchanted: [],
    saboteurNominated: ``,
    rudolphUsed: false,
    shamanProtected: ``,
    shamanUsed: false,
    revenantUsed: false,
  };
  theGame.wildcardAdded = false;
  theGame.includeLovers =
    interaction.client.activeEvents.has(`valentines`) ||
    (interaction.options.getBoolean(`lovers`) &&
      interaction.options.getBoolean(`lovers`) === true);
  theGame.disableSheriff =
    !interaction.options || !interaction.options.getBoolean(`disable_sheriff`)
      ? false
      : interaction.options.getBoolean(`disable_sheriff`);
  theGame.disableAlpha =
    !interaction.options || !interaction.options.getBoolean(`disable_alpha`)
      ? false
      : interaction.options.getBoolean(`disable_alpha`);
  theGame.ghosts =
    !interaction.options || !interaction.options.getBoolean(`ghosts`)
      ? false
      : interaction.options.getBoolean(`ghosts`);
  theGame.hiddenRoles =
    !interaction.options || !interaction.options.getBoolean(`hide_roles`)
      ? false
      : interaction.options.getBoolean(`hide_roles`);

  const responseTexts = {
    noAbility: `⏰ You ran out of time to use your ability.\n-# Return to ${channelMention(interaction.channel.id)}`,
    return: `-# Return to ${channelMention(interaction.channel.id)}.`, // Replace {channel} with channelMention(channel)
  };

  const sendUserMsg = async (userId, content) => {
    let msg;
    try {
      msg = await interaction.client.users.send(userId, content);
    } catch (e) {
      logger.warn(e);

      const kickUser = await displayUser(userId);
      const dmEmbed = new ContainerBuilder()
        .setAccentColor(LarryColours.error)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `**${kickUser} has been removed from the game as their Direct Messages (DMs) were disabled.**`,
          ),
        );
      delete theGame.playerRoles[userId];
      msg = await interaction.channel.send({
        components: [dmEmbed],
        flags: MessageFlags.IsComponentsV2,
      });
    }
    return msg;
  };

  /*
   * GET LOVERS
   * For the player, get all their lovers in an array.
   */
  const getLovers = async (playerId) => {
    const playerLovers = [];

    if (theGame.couples && theGame.couples.length > 0) {
      for (const couple of theGame.couples) {
        if (
          couple[0] == playerId &&
          !theGame.recentDeaths.includes(couple[1])
        ) {
          playerLovers.push(couple[1]);
        } else if (
          couple[1] == playerId &&
          !theGame.recentDeaths.includes(couple[0])
        ) {
          playerLovers.push(couple[0]);
        }
      }
    }
    return playerLovers;
  };

  /*
   * DROPDOWN FOR PLAYERS
   */
  const getPlayerSelect = async (
    showWolves = false,
    exclude = [],
    withdraw = false, // to withdraw vote
    count = 1, // no need max/min. min would be 0, if someone doesn't pick or doesn't pick enough, they give up their action
    placeholder = `Nobody`, // changes for witch
    id = `nomination`, // witch has 2 dropdowns
  ) => {
    /* If
     * showWolves == 0, only show nonWolfPlayers
     * showWolves == 1, shows only those nominated by wolves
     * showWolves == 2, show everyone alive
     * showWolves == 3, show wolves only
     * showWolves == 4, Shows players to save
     * showWolves == 5, Show dead wolves
     * showWolves == 6, Show dead villagers
     */

    const initRow = new StringSelectMenuBuilder()
      .setCustomId(id)
      .setPlaceholder(placeholder)
      .setMinValues(0)
      .setMaxValues(count);

    let thePlayers = [];

    if (showWolves == 1) {
      // Show only those nominated by wolves
      Object.values(theGame.voteSystem.votes).forEach((player) => {
        if (!thePlayers.includes(player) && !exclude.includes(player)) {
          thePlayers.push(player);
        } // If they don't exist there already, add them
      });
    } else if (showWolves == 4) {
      // Show only those who can be saved
      theGame.recentDeaths.forEach((player) => {
        if (!thePlayers.includes(player) && !exclude.includes(player)) {
          thePlayers.push(player);
        } // If they don't exist there already, add them
      });
    } else if (showWolves == 5) {
      // Show only those who can be saved
      Object.keys(theGame.dead.wolves).forEach((player) => {
        if (!thePlayers.includes(player) && !exclude.includes(player)) {
          thePlayers.push(player);
        } // If they don't exist there already, add them
      });
    } else if (showWolves == 6) {
      // Show only those who can be saved
      Object.keys(theGame.dead.villagers).forEach((player) => {
        if (!thePlayers.includes(player) && !exclude.includes(player)) {
          thePlayers.push(player);
        } // If they don't exist there already, add them
      });
    } else {
      // Show everyone
      // Cycle through the players and see if they match cat 0,2,3 above
      for (const player of Object.keys(theGame.playerRoles)) {
        if (
          showWolves == 3 &&
          settings.wwRoles.includes(theGame.playerRoles[player]) &&
          !thePlayers.includes(player) &&
          !exclude.includes(player)
        ) {
          thePlayers.push(player); // Show only wolves
        } else if (
          showWolves == 0 &&
          !settings.wwRoles.includes(theGame.playerRoles[player]) &&
          !thePlayers.includes(player) &&
          theGame.roleAbilities.cursedPlayer != player &&
          !exclude.includes(player)
        ) {
          thePlayers.push(player); // Show everyone except wolves
        } else if (
          showWolves == 2 &&
          !exclude.includes(player) &&
          !theGame.recentDeaths.includes(player)
        ) {
          thePlayers.push(player); // Show everyone alive
        }
      }
    }

    // Add withdraw option if available
    if (withdraw) {
      initRow.addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel(`Withdraw`)
          .setValue(`withdraw`)
          .setDescription(`Withdraw your nomination`)
          .setEmoji(LarryEmoji.cross)
          .setDefault(false),
      );
    }

    thePlayers = await shuffle(thePlayers); // Shuffle so the same person isn't always on top
    // Add dropdown items
    const dropdownSize = thePlayers.length > 24 ? 24 : thePlayers.length;
    for (let j = 0; j < dropdownSize; j++) {
      const thisUser = await interaction.client.users.cache.get(thePlayers[j]);
      const thisMember = await interaction.channel.guild.members.cache.get(
        thePlayers[j],
      );

      if (thisUser && thisUser.username) {
        const options = new StringSelectMenuOptionBuilder()
          .setLabel(
            thisMember && thisMember.nickname
              ? thisMember.nickname
              : thisUser.username,
          )
          .setValue(thisUser.id)
          .setDescription(`${thisUser.username}`)

          .setDefault(false);

        if (theGame.sheriff == thisUser.id) options.setEmoji(`🚔`);
        // Sheriff won't show if there isn't one
        if (theGame.playerRoles[thisUser.id] == `pure soul`) {
          options.setEmoji(LarryEmoji.innocent);
        }

        initRow.addOptions(options);
      }
    }
    return initRow;
  };

  const startRound = async () => {
    try {
      if (theGame.awaken >= Object.keys(orderOfPlay).length) {
        if (
          theGame.roleAbilities.judgeTriggered &&
          !theGame.roleAbilities.judgeUsed
        ) {
          // It's judge again,
          theGame.awaken = orderOfPlay.indexOf(`nominations`);
          theGame.roleAbilities.judgeUsed = true;
        } else {
          // Reset the nights
          theGame.awaken = 0;
          theGame.night = theGame.night + 1;
        }
      } else {
        theGame.awaken = theGame.awaken + 1;
      }
      // We go through the order of play to complete a round

      if (theGame.awaken >= Object.keys(orderOfPlay).length) {
        startRound(); // Past the end of the list, start again.
      } else {
        // Process each game action
        // If it matches a role, send awaken message.
        const role = orderOfPlay[theGame.awaken];

        const rolePlayer = Object.keys(theGame.playerRoles).find(
          (key) => theGame.playerRoles[key] === orderOfPlay[theGame.awaken],
        );
        // sent to channel
        const roleContainer = new ContainerBuilder().setAccentColor(
          LarryColours.game,
        );
        // send to player
        const playerContainer = new ContainerBuilder().setAccentColor(
          LarryColours.game,
        );

        // Each player action should confirm rolePlayer first. Non-player actions do not.
        switch (role) {
          case `secretadmirer`: // done
            // They only wake on the first night.
            // Select a lover
            // Notify the person they have a secret admirer?
            if (rolePlayer && theGame.night == 1) {
              await sendAwakenMessage(); // Send the message to the channel
              const selectMenu = await getPlayerSelect(2, [rolePlayer]);
              playerContainer
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `**${ucWords(
                      wwRoles[`secretadmirer`].label,
                    )}**, it is time for you to awaken and select who you admire.`,
                  ),
                )
                .addActionRowComponents((actionRow) =>
                  actionRow.setComponents(selectMenu),
                );

              const wildchildMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await wildchildMsg.awaitMessageComponent({
                  time: theGame.timeForActions * 1000,
                });

                if (confirmation.customId === `nomination`) {
                  theGame.couples.push([confirmation.values[0], rolePlayer]);
                  const displayLover = await displayUser(
                    confirmation.values[0],
                  );
                  playerContainer.components.pop();
                  playerContainer.components.pop();
                  playerContainer.addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `You really admire ${displayLover}. You must try and win with them.\n${responseTexts.return}`,
                    ),
                  );

                  await wildchildMsg.edit({
                    components: [playerContainer],
                  });

                  startRound();
                }
              } catch {
                playerContainer.components.pop(); // delete select

                playerContainer.components[0].setContent(
                  `You will not have a lover.\n${responseTexts.return.replace(
                    `{channel}`,
                    channelMention(interaction.channel.id),
                  )}`,
                );

                await wildchildMsg.edit({ components: [playerContainer] });
                startRound();
              }
            } else {
              // Not first round or they are not in game.
              startRound();
            }
            break;
          case `revenant`: // done
            // If they're dead and ability not used.
            if (
              theGame.roleAbilities.revenantUsed == false &&
              Object.values(theGame.dead.villagers).includes(`revenant`) // They haven't died
            ) {
              playerContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles.revenant.label,
                      )}**, would you like to come back and avenge your death? You can only do this once and can choose to do it later instead.`,
                    ),
                  )
                  .setButtonAccessory((button) =>
                    button
                      .setCustomId(`awaken`)
                      .setLabel(`Yes I am ready to awaken`)
                      .setStyle(ButtonStyle.Primary),
                  ),
              );

              const revMsg = await sendUserMsg(rolePlayer, {
                flags: MessageFlags.IsComponentsV2,
                components: [playerContainer],
              });

              try {
                const confirmation = await revMsg.awaitMessageComponent({
                  time: theGame.timeToVote * 1000,
                });

                if (confirmation.customId === `awaken`) {
                  theGame.playerRoles[rolePlayer] = `revenant`;
                  theGame.roleAbilities.revenantUsed = true;
                  delete theGame.dead.villagers[rolePlayer];
                  playerContainer.components.pop();
                  playerContainer.components.pop();
                  playerContainer.addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `You will be returning from the dead. Use this ability wisely.\n${responseTexts.return}`,
                    ),
                  );
                  await revMsg.edit({
                    components: [playerContainer],
                  });

                  const revDisplay = await displayUser(rolePlayer);
                  roleContainer.addSectionComponents((section) =>
                    section
                      .addTextDisplayComponents((textDisplay) =>
                        textDisplay.setContent(
                          `${revDisplay} was the **${ucWords(
                            wwRoles.revenant.label,
                          )}** and used their special abilities to come back to life!`,
                        ),
                      )
                      .setThumbnailAccessory((thumbnail) =>
                        thumbnail.setURL(`${imgBaseUrl}revenant.png`),
                      ),
                  );

                  await interaction.channel.send({
                    components: [roleContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  startRound();
                }
              } catch {
                playerContainer.components.pop();
                playerContainer.components.pop();
                playerContainer.addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(responseTexts.noAbility),
                );
                await revMsg.edit({
                  components: [playerContainer],
                });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `nightTime`: // done
            theGame.daytime = false;

            roleContainer.addSectionComponents((section) =>
              section
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `### 🌜 Night **${theGame.night}**\nThe sun sets and everyone goes to sleep...`,
                  ),
                )
                .setThumbnailAccessory((thumbnail) =>
                  thumbnail.setURL(
                    emojiImg(`<a:Larry_sleep_stretch:1414145458535661630>`),
                  ),
                ),
            );

            await interaction.channel.send({
              components: [roleContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            startRound();

            break;
          case `thief`: // done
            // Thief only happens first night
            if (rolePlayer && theGame.night == 1) {
              await sendAwakenMessage(); // Send the message to the channel
              const selectMenu = await getPlayerSelect(2, [rolePlayer]);
              playerContainer
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `**${ucWords(
                      wwRoles.thief.label,
                    )}**, it is time for you to awaken and choose up a player to steal their role.`,
                  ),
                )
                .addActionRowComponents((actionRow) =>
                  actionRow.setComponents(selectMenu),
                );

              const thiefMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const wi = await thiefMsg.awaitMessageComponent({
                  componentType: ComponentType.StringSelectMenu,
                  time: settings.timeToVote * 1000,
                });

                const newRole = theGame.playerRoles[wi.values[0]]; // This is the role to steal
                theGame.oldRoles[wi.values[0]] = newRole; // Save old role
                theGame.oldRoles[rolePlayer] = `thief`;
                theGame.playerRoles[wi.values[0]] = `villager`; // Make player a villager
                theGame.playerRoles[rolePlayer] = newRole; // Give thief role

                const roleDescription = [
                  `You stole ${await displayUser(
                    wi.values[0],
                  )}'s role. You are now a **${ucWords(newRole)}**.`,
                  wwRoles[newRole].description,
                  ``,
                  responseTexts.return.replace(
                    `{channel}`,
                    channelMention(interaction.channel.id),
                  ),
                ];
                playerContainer.components[0].components[0].setContent(
                  roleDescription.join(`\n`),
                );
                playerContainer.components.pop();

                await interaction.reply({
                  components: [playerContainer],
                });

                playerContainer.components[0].components[0].setContent(
                  `The ${
                    wwRoles.thief.label
                  } stole your role! You are now an ordinary ${
                    !interaction.client.activeEvents.has(`christmas`)
                      ? wwRoles.villager.label
                      : `elf`
                  }.`,
                );
                await sendUserMsg(wi.values[0], {
                  components: [roleContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                startRound();
              } catch {
                playerContainer.components.pop();

                playerContainer.components[0].components[0].setContent(
                  responseTexts.noAbility,
                );
                await thiefMsg.edit({ components: [playerContainer] });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `troublemaker`: // done
            // Troublemaker only happens first night
            if (rolePlayer && theGame.night == 1) {
              await sendAwakenMessage(); // Send the message to the channel
              const troublemakerSelect = await getPlayerSelect(
                2,
                [rolePlayer],
                false,
                2,
              );

              roleContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        ucWords(wwRoles.troublemaker.label),
                      )}**, it is time for you to awaken. Select two (2) players and make them switch roles. You cannot select yourself.`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}troublemaker.png`),
                  ),
              );
              roleContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(troublemakerSelect),
              );

              const tmMsg = await sendUserMsg(rolePlayer, {
                components: [roleContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              theGame.collector = tmMsg.createMessageComponentCollector({
                componentType: ComponentType.StringSelectMenu,
                time: settings.timeToVote * 1000,
              });

              let player1id;
              let player2id;

              theGame.collector.on(`collect`, async (i) => {
                switch (i.customId) {
                  case `nomination`:
                    player1id = i.values[0];
                    break;
                  case `nomination1`:
                    player2id = i.values[0];
                    break;
                }
                await i.reply(`Selected`);
                setTimeout(() => i.deleteReply(), 1000);

                if (player1id && player2id) {
                  theGame.collector.stop();
                }
              });
              theGame.collector.on(`end`, async () => {
                if (player1id && player2id) {
                  const role1 = theGame.playerRoles[player1id];
                  const role2 = theGame.playerRoles[player2id];
                  /* Save to old roles */
                  theGame.oldRoles[player1id] = role1;
                  theGame.oldRoles[player2id] = role2;
                  /* Switch the roles */
                  theGame.playerRoles[player1id] = role2;
                  theGame.playerRoles[player2id] = role1;
                  /* if they were alpha, but no longer wolf, switch that too */
                  roleContainer.components.pop();
                  const switched = [
                    await displayUser(player1id),
                    await displayUser(player2id),
                  ];
                  roleContainer.components[0].components[0].setContent(
                    `The roles for ${switched[0]} and ${switched[1]} have been switched.\n${responseTexts.return.replace(
                      `{channel}`,
                      channelMention(interaction.channel.id),
                    )}`,
                  );

                  await tmMsg.edit({
                    components: [roleContainer],
                  });

                  roleContainer.components[0].components[0].setContent(
                    `The **${ucWords(
                      wwRoles.troublemaker.label,
                    )}** switched your roles with another player!\nYour role is now **${ucWords(
                      wwRoles[theGame.playerRoles[player1id]].label,
                    )}**.\n${
                      wwRoles[theGame.playerRoles[player1id]].description
                    }\n${responseTexts.return.replace(
                      `{channel}`,
                      channelMention(interaction.channel.id),
                    )}`,
                  );
                  roleContainer.components[0].setThumbnailAccessory(
                    (thumbnail) =>
                      thumbnail.setURL(
                        `${imgBaseUrl}${theGame.playerRoles[player1id]}.png`,
                      ),
                  );

                  await sendUserMsg(player1id, {
                    components: [roleContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  roleContainer.components[0].components[0].setContent(
                    `The **${ucWords(
                      wwRoles.troublemaker.label,
                    )}** switched your roles with another player!\nYour role is now **${ucWords(
                      wwRoles[theGame.playerRoles[player2id]].label,
                    )}**.\n${
                      wwRoles[theGame.playerRoles[player2id]].description
                    }\n${responseTexts.return.replace(
                      `{channel}`,
                      channelMention(interaction.channel.id),
                    )}`,
                  );
                  roleContainer.components[0].setThumbnailAccessory(
                    (thumbnail) =>
                      thumbnail.setURL(
                        `${imgBaseUrl}${theGame.playerRoles[player2id]}.png`,
                      ),
                  );

                  await sendUserMsg(player2id, {
                    components: [roleContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  startRound();
                } else {
                  roleContainer.components.pop();

                  roleContainer.components[0].components[0].setContent(
                    responseTexts.noAbility,
                  );
                  await tmMsg.edit({ components: [roleContainer] });
                  startRound();
                }
              });
            } else {
              startRound();
            }
            break;
          case `pure soul`: // done
            if (rolePlayer && theGame.night == 1) {
              // Only mention Pure Soul on first night
              // Pure soul is still visible during hidden role games
              const mentionPureSoul = await displayUser(rolePlayer);
              const psContainer = new ContainerBuilder()
                .setAccentColor(LarryColours.game)
                .addSectionComponents((section) =>
                  section
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `${mentionPureSoul} is the **${ucWords(
                          wwRoles[`pure soul`].label,
                        )}**. An innocent ${
                          !interaction.client.activeEvents.has(`christmas`)
                            ? wwRoles.villager.label
                            : `elf`
                        }.`,
                      ),
                    )
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}puresoul.png`),
                    ),
                );

              await interaction.channel.send({
                components: [psContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              startRound();
            } else {
              startRound();
            }
            break;
          case `wolfhound`: // done
            if (rolePlayer && theGame.night == 1) {
              await sendAwakenMessage(); // Send the message to the channel

              const wolfhoundSelections = new StringSelectMenuBuilder()
                .setCustomId(`nomination`)
                .setPlaceholder(`No role selected`)
                .addOptions(
                  {
                    label: !interaction.client.activeEvents.has(`christmas`)
                      ? ucWords(wwRoles.villager.label)
                      : `Elf`,
                    description: !interaction.client.activeEvents.has(
                      `christmas`,
                    )
                      ? ucWords(wwRoles.villager.label)
                      : `Elf`,
                    value: `villager`,
                  },
                  {
                    label: !interaction.client.activeEvents.has(`christmas`)
                      ? ucWords(wwRoles.werewolf.label)
                      : `Krampus`,
                    description: !interaction.client.activeEvents.has(
                      `christmas`,
                    )
                      ? ucWords(wwRoles.werewolf.label)
                      : `Krampus`,
                    value: `werewolf`,
                  },
                );

              roleContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles.wolfhound.label,
                      )}**, it is time for you to awaken and choose your side. Pick wisely.`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}wolfhound.png`),
                  ),
              );
              roleContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(wolfhoundSelections),
              );

              const wolfhoundMsg = await sendUserMsg(rolePlayer, {
                components: [roleContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await wolfhoundMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                  max: 1,
                });

                if (confirmation.customId === `nomination`) {
                  theGame.playerRoles[rolePlayer] = confirmation.values[0];
                  theGame.oldRoles[rolePlayer] = `wolfhound`;

                  roleContainer.components.pop();
                  roleContainer.components[0].components[0].setContent(
                    `You are now a **${ucWords(
                      wwRoles[theGame.playerRoles[rolePlayer]].label,
                    )}**.\n${responseTexts.return.replace(
                      `{channel}`,
                      channelMention(interaction.channel.id),
                    )}`,
                  );
                  roleContainer.components[0].setThumbnailAccessory(
                    (thumbnail) =>
                      thumbnail.setURL(
                        `${imgBaseUrl}${theGame.playerRoles[rolePlayer]}.png`,
                      ),
                  );

                  await wolfhoundMsg.edit({ components: [roleContainer] });
                  startRound();
                }
              } catch {
                theGame.playerRoles[rolePlayer] = `villager`;
                theGame.oldRoles[rolePlayer] = `wolfhound`;

                roleContainer.components.pop();
                roleContainer.components[0].components[0].setContent(
                  `You are now a **${ucWords(
                    wwRoles[theGame.playerRoles[rolePlayer]].label,
                  )}**.\n${responseTexts.return.replace(
                    `{channel}`,
                    channelMention(interaction.channel.id),
                  )}`,
                );
                roleContainer.components[0].setThumbnailAccessory((thumbnail) =>
                  thumbnail.setURL(
                    `${imgBaseUrl}${theGame.playerRoles[rolePlayer]}.png`,
                  ),
                );

                await wolfhoundMsg.edit({ components: [roleContainer] });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `alphawolf`: // done
            if (
              !theGame.disableAlpha &&
              theGame.night == 1 &&
              Object.keys(theGame.playerRoles).filter(
                (player) =>
                  settings.wwRoles.includes(theGame.playerRoles[player]) ||
                  theGame.roleAbilities.cursedPlayer == player,
              ).length > 1
            ) {
              // Only on first night and if more than 1 wolf

              await newAlphaWolf(true);
              startRound();
            } else {
              startRound();
            }

            break;
          case `amor`: // done
            if (rolePlayer && theGame.night == 1) {
              await sendAwakenMessage(); // Send the message to the channel

              roleContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles.amor.label,
                      )}**, it is time for you to awaken and choose 2 lovers. You should not tell the town who the lovers are.`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}amor.png`),
                  ),
              );
              const amorSelect = await getPlayerSelect(2, [], false, 2);
              roleContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(amorSelect),
              );

              const amorMsg = await sendUserMsg(rolePlayer, {
                components: [roleContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              const couple = [];
              theGame.collector = amorMsg.createMessageComponentCollector({
                componentType: ComponentType.StringSelectMenu,
                time: settings.timeToVote * 1000,
              });

              theGame.collector.on(`collect`, async (i) => {
                switch (i.customId) {
                  case `nomination`:
                    couple[0] = i.values[0];
                    break;
                  case `nomination1`:
                    couple[1] = i.values[0];
                    break;
                }
                await i.reply(`Selected`);
                setTimeout(() => i.deleteReply(), 1000);

                if (couple.length == 2) {
                  theGame.collector.stop();
                }
              });
              theGame.collector.on(`end`, async () => {
                if (couple.length == 2) {
                  theGame.couples.push(couple);
                  const displayCouple = [
                    await displayUser(couple[0]),
                    await displayUser(couple[1]),
                  ];

                  playerContainer.setAccentColor(
                    LarryColours.LuminousVividPink,
                  );
                  playerContainer.addSectionComponents((section) =>
                    section
                      .addTextDisplayComponents((textDisplay) =>
                        textDisplay.setContent(
                          `💕 ${displayCouple[0]} and ${displayCouple[1]}. You have fallen in love! The **${
                            wwRoles.amor.label
                          }** really knew you had an eye on eachother. Together you can eliminate all other players and survive as **Lovers**. Try to protect your lover as best as you can. You will immediately die once they do.\n${responseTexts.return}`,
                        ),
                      )
                      .setThumbnailAccessory((thumbnail) =>
                        thumbnail.setURL(`${imgBaseUrl}amor.png`),
                      ),
                  );

                  couple.forEach(async (player) => {
                    await sendUserMsg(player, {
                      components: [playerContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });
                  });
                  roleContainer.components.pop();
                  roleContainer.components[0].components[0].setContent(
                    `You selected ${displayCouple[0]} and ${displayCouple[1]} to be lovers\n${responseTexts.return.replace(
                      `{channel}`,
                      channelMention(interaction.channel.id),
                    )}`,
                  );

                  await amorMsg.edit({
                    components: [roleContainer],
                  });

                  startRound();
                } else {
                  roleContainer.components.pop();
                  roleContainer.setAccentColor(LarryColours.error);
                  roleContainer.components[0].components[0].setContent(
                    responseTexts.noAbility,
                  );

                  amorMsg.edit({
                    components: [roleContainer],
                  });
                  startRound();
                }
              });
            } else {
              startRound();
            }
            break;
          case `wild child`: // done
            if (rolePlayer && theGame.night == 1) {
              await sendAwakenMessage(); // Send the message to the channel
              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}wildchild.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles[`wild child`].label,
                      )}**, it is time for you to awaken and select an idol.`,
                    ),
                  ),
              );
              const wildSelect = await getPlayerSelect(2, [rolePlayer]);
              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(wildSelect),
              );

              const wildchildMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await wildchildMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                });

                if (confirmation.customId === `nomination`) {
                  theGame.roleAbilities.wildChildIdol = confirmation.values[0]; // This is the idol

                  const displayIdol = await displayUser(confirmation.values[0]);
                  playerContainer.components.pop();
                  playerContainer.components[0].components[0].setContent(
                    `You have made ${displayIdol} your idol. If they die, you will turn into a **${
                      !interaction.client.activeEvents.has(`christmas`)
                        ? ucWords(wwRoles.werewolf.label)
                        : `Krampus`
                    }**.\n${responseTexts.return.replace(
                      `{channel}`,
                      channelMention(interaction.channel.id),
                    )}`,
                  );

                  await wildchildMsg.edit({
                    components: [playerContainer],
                  });

                  startRound();
                }
              } catch {
                playerContainer.components.pop();
                playerContainer.components[0].components[0].setContent(
                  `You will not have an idol.\n${responseTexts.return.replace(
                    `{channel}`,
                    channelMention(interaction.channel.id),
                  )}`,
                );
                await wildchildMsg.edit({ components: [playerContainer] });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `seer`: // done
            if (rolePlayer) {
              await sendAwakenMessage(); // Send the message to the channel

              if (Object.keys(theGame.playerRoles).length <= 2) {
                /* There is only 2 players, reveal the other one */
                let theRole;

                for (const [player, role] of Object.entries(
                  theGame.playerRoles,
                )) {
                  if (player !== rolePlayer) {
                    theRole = role;
                    const revealPlayer = await displayUser(player, false);
                    playerContainer.addSectionComponents((section) =>
                      section
                        .setThumbnailAccessory((thumbnail) =>
                          thumbnail.setURL(`${imgBaseUrl}seer.png`),
                        )
                        .addTextDisplayComponents((textDisplay) =>
                          textDisplay.setContent(
                            `**${ucWords(
                              wwRoles.seer.label,
                            )}**, I will now reveal the role of the other player.\n${revealPlayer}'s role is **${ucWords(
                              wwRoles[theRole].label,
                            )}**.\n${responseTexts.return}`,
                          ),
                        ),
                    );

                    await sendUserMsg(rolePlayer, {
                      components: [playerContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });
                    startRound();
                  }
                }
              } else {
                /* Give the seer the option to select */

                playerContainer.addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}seer.png`),
                    )
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `**${ucWords(
                          wwRoles.seer.label,
                        )}**, it is time for you to awaken and check the role of another player.`,
                      ),
                    ),
                );
                const seerMenu = await getPlayerSelect(2, [rolePlayer]);
                playerContainer.addActionRowComponents((actionRow) =>
                  actionRow.setComponents(seerMenu),
                );
                const seerMsg = await sendUserMsg(rolePlayer, {
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                try {
                  const confirmation = await seerMsg.awaitMessageComponent({
                    time: settings.timeToVote * 1000,
                  });

                  if (confirmation.customId === `nomination`) {
                    const viewRole =
                      theGame.playerRoles[confirmation.values[0]] !=
                      `werehamster`
                        ? theGame.playerRoles[confirmation.values[0]]
                        : `villager`; // If they are werehamster it just shows villager
                    if (
                      theGame.playerRoles[confirmation.values[0]] ==
                        `werehamster` &&
                      !theGame.recentDeaths.includes(confirmation.values[0])
                    ) {
                      theGame.recentDeaths.push(confirmation.values[0]); // But we now kill the werehamster.
                    }

                    playerContainer.components.pop();
                    playerContainer.components[0].components[0].setContent(
                      `You selected ${await displayUser(
                        confirmation.values[0],
                      )} and their role is **${ucWords(
                        ucWords(wwRoles[viewRole].label),
                      )}**.\n${responseTexts.return}`,
                    );

                    await seerMsg.edit({
                      components: [playerContainer],
                    });
                    startRound();
                  }
                } catch {
                  playerContainer.components[0].components[0].setContent(
                    responseTexts.noAbility,
                  );

                  await seerMsg.edit({ components: [playerContainer] });
                  startRound();
                }
              }
            } else {
              startRound();
            }
            break;
          case `fox`: // stop
            if (
              rolePlayer &&
              theGame.roleAbilities.foxEnabled &&
              theGame.roleAbilities.foxEnabled !== false
            ) {
              await sendAwakenMessage(); // Send the message to the channel
              // The ability must be active.

              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}fox.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles.fox.label,
                      )}**, Choose three **3 players**. You will be told if there is a ${
                        !interaction.client.activeEvents.has(`christmas`)
                          ? ucWords(wwRoles.werewolf.label)
                          : `Krampus`
                      } among them. If you do not pick 3, you will waste your turn.`,
                    ),
                  ),
              );

              const foxMenu = await getPlayerSelect(2, [rolePlayer], false, 3);
              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(foxMenu),
              );

              const foxMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              theGame.collector = foxMsg.createMessageComponentCollector({
                componentType: ComponentType.StringSelectMenu,
                time: settings.timeToVote * 1000,
              });
              let thisPlayerId;
              let lastPlayerId;
              let nextPlayerId;
              theGame.collector.on(`collect`, async (i) => {
                await i.deferUpdate(); // stop the message appearing
                switch (i.customId) {
                  case `nomination`:
                    thisPlayerId = i.values[0];
                    break;
                  case `nomination1`:
                    lastPlayerId = i.values[0];
                    break;
                  case `nomination2`:
                    nextPlayerId = i.values[0];
                    break;
                }

                if (thisPlayerId && nextPlayerId && lastPlayerId) {
                  // All 3 done, move on.
                  theGame.collector.stop();
                }
              });
              theGame.collector.on(`end`, async () => {
                playerContainer.components.pop();
                if (lastPlayerId && thisPlayerId && nextPlayerId) {
                  if (
                    settings.wwRoles.includes(
                      theGame.playerRoles[lastPlayerId],
                    ) ||
                    settings.wwRoles.includes(
                      theGame.playerRoles[thisPlayerId],
                    ) ||
                    settings.wwRoles.includes(theGame.playerRoles[nextPlayerId])
                  ) {
                    /* One is a WW */
                    const foxText = `Out of ${await displayUser(
                      thisPlayerId,
                    )}, ${await displayUser(
                      lastPlayerId,
                    )} and ${await displayUser(
                      nextPlayerId,
                    )}}, one of their roles IS **${
                      !interaction.client.activeEvents.has(`christmas`)
                        ? wwRoles.werewolf.label.toUpperCase()
                        : `KRAMPUS`
                    }**.\n${responseTexts.return}`;
                    playerContainer.components[0].components[0].setContent(
                      foxText,
                    );
                    await foxMsg.edit({
                      components: [playerContainer],
                    });

                    startRound();
                  } else {
                    const foxText = `Out of ${await displayUser(
                      lastPlayerId,
                    )}, ${await displayUser(
                      thisPlayerId,
                    )} and ${await displayUser(
                      nextPlayerId,
                    )}, none of their roles is **${
                      !interaction.client.activeEvents.has(`christmas`)
                        ? ucWords(wwRoles.werewolf.label)
                        : `Krampus`
                    }**. You have lost your ability.\n${responseTexts.return}`;
                    playerContainer.components[0].components[0].setContent(
                      foxText,
                    );
                    await foxMsg.edit({
                      components: [playerContainer],
                    });

                    theGame.roleAbilities.foxEnabled = false;
                    startRound();
                  }
                } else {
                  playerContainer.components[0].components[0].setContent(
                    responseTexts.noAbility,
                  );

                  await foxMsg.edit({ components: [playerContainer] });
                  startRound();
                }
              });
            } else {
              startRound();
            }
            break;
          case `healer`: // done
            if (rolePlayer) {
              await sendAwakenMessage(); // Send the message to the channel

              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}healer.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles.healer.label,
                      )}**, it is time for you to awaken and choose a player to protect. _Note: you cannot select the same player as last night._`,
                    ),
                  ),
              );
              const healerMenu = await getPlayerSelect(2, [
                theGame.roleAbilities.healerImmune,
              ]);
              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(healerMenu),
              );
              const healerMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              try {
                const confirmation = await healerMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                  componentType: ComponentType.StringSelect,
                });

                theGame.roleAbilities.healerImmune = confirmation.values[0];

                const healerText = `You selected ${await displayUser(
                  confirmation.values[0],
                )} and they are immune from the **${
                  !interaction.client.activeEvents.has(`christmas`)
                    ? ucWords(wwRoles.werewolf.label)
                    : `Krampus`
                }'s** killing this round.\n${responseTexts.return.replace(
                  `{channel}`,
                  channelMention(interaction.channel.id),
                )}`;
                playerContainer.components.pop();
                playerContainer.components[0].components[0].setContent(
                  healerText,
                );
                await healerMsg.edit({
                  components: [playerContainer],
                });

                startRound();
              } catch {
                playerContainer.components.pop();
                playerContainer.components[0].components[0].setContent(
                  responseTexts.noAbility,
                );

                await healerMsg.edit({ components: [playerContainer] });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `saboteur`: // done
            if (rolePlayer) {
              await sendAwakenMessage(); // Send the message to the channel
              theGame.roleAbilities.saboteurNominated = ``; // Clear last
              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}saboteur.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${wwRoles.saboteur.label}**, it is time for you to awaken and choose a player to be nominated for election during the day.`,
                    ),
                  ),
              );
              const sabMenu = await getPlayerSelect(2); // They can pick themselves
              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(sabMenu),
              );
              const saboteurMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await saboteurMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                  componentType: ComponentType.StringSelect,
                });

                theGame.roleAbilities.saboteurNominated =
                  confirmation.values[0];
                playerContainer.components.pop();
                const sabText = `You selected ${await displayUser(
                  confirmation.values[0],
                )} and they will be the first person nominated in the morning.\n${responseTexts.return}`;
                playerContainer.components[0].components[0].setContent(sabText);

                await saboteurMsg.edit({
                  components: [playerContainer],
                });

                startRound();
              } catch {
                playerContainer.components.pop();
                playerContainer.components[0].components[0].setContent(
                  responseTexts.noAbility,
                );
                await saboteurMsg.edit({
                  components: [playerContainer],
                });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `werewolf`: // done
            // WW always wake. It would be game over already otherwise
            await sendAwakenMessage(); // Send the message to the channel

            const theWolves = Object.keys(theGame.playerRoles).filter(
              (player) =>
                settings.wwRoles.includes(theGame.playerRoles[player]) ||
                theGame.roleAbilities.cursedPlayer == player,
            );

            theGame.voteSystem.votes = {}; // Clear any outstanding votes
            theGame.voteSystem.voteCount = {}; // Clear any outstanding Vote Counts
            theGame.voteSystem.nominees = {}; // Clear any outstanding nominees
            const wolvesNames = [];

            for (const playerId of theWolves) {
              wolvesNames.push(await displayUser(playerId));
            }

            const theMessage = [
              `${wolvesNames.join(`, `)} wake up **${
                theWolves.length > 1
                  ? theWolves.length +
                    ` ` +
                    ucWords(
                      !interaction.client.activeEvents.has(`christmas`)
                        ? wwRoles.werewolf.plural
                        : `Krampus`,
                    )
                  : `lone ${
                      !interaction.client.activeEvents.has(`christmas`)
                        ? ucWords(wwRoles.werewolf.label)
                        : `Krampus`
                    }`
              }**. It is now time choose your victim.`,
            ];

            if (theWolves.length > 1) {
              theMessage.push(
                `_Any message you send here I will share with the other **${ucWords(
                  !interaction.client.activeEvents.has(`christmas`)
                    ? wwRoles.werewolf.plural
                    : `Krampus`,
                )}**._`,
              );
            }

            theMessage.push(
              `The player with the most nominations will be eliminated.`,
            );

            for (const wolf of theWolves) {
              const theLovers = [];
              if (theGame.night == 1) {
                if (wildcards[interaction.channel.id]) {
                  theLovers.push(wildcards[interaction.channel.id]); // Wildcard is exempt.
                }
                if (theGame.wildcardPerk.length > 0) {
                  for (const player of theGame.wildcardPerk) {
                    theLovers.push(player);
                  }
                }
              }
              // If everyone is a wolf, but there is one villager left, then there will be a wolf with nobody to eat

              const wolfMenu = await getPlayerSelect(0, theLovers);

              const wolfContainer = new ContainerBuilder()
                .setAccentColor(LarryColours.game)
                .addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}werewolf.png`),
                    )
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(theMessage.join(`\n`)),
                    ),
                )
                .addActionRowComponents((actionRow) =>
                  actionRow.setComponents(wolfMenu),
                );

              const theMsg = await sendUserMsg(wolf, {
                components: [wolfContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              const wwCollector = theMsg.createMessageComponentCollector({
                componentType: ComponentType.StringSelectMenu,
              });
              // Start a timer for when to progress
              const wwTimer = setTimeout(
                () => {
                  wwCollector.stop();
                },
                (settings.timeForActions + 2) * 1000, // add 2 seconds just for a bit of space
                interaction.channel.id,
              );

              wwCollector.on(`collect`, async (i) => {
                const theLovers = await getLovers(i.user.id);
                if (theLovers && theLovers.includes(i.values[0])) {
                  await i.reply(`💔 You cannot nominate your lover!!`);
                } else {
                  theGame.voteSystem.votes[i.user.id] = i.values[0];

                  const nomText = `${await displayUser(i.user.id)} selected ${await displayUser(
                    i.values[0],
                  )} to be eaten tonight.`;
                  const nomEmbed = new ContainerBuilder()
                    .setAccentColor(LarryColours.game)
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(nomText),
                    );
                  wwMsg(interaction, {
                    components: [nomEmbed],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  await i.reply(
                    `You selected ${await displayUser(
                      i.values[0],
                    )}. You can still change your selection before time runs out or until all other players have selected.`,
                  );

                  if (
                    theWolves.length ===
                    Object.keys(theGame.voteSystem.votes).length
                  ) {
                    // There is an equal amount of wolves and votes, we end it. Plus 1 to count for alpha.
                    clearTimeout(wwTimer);
                    wwCollector.stop();
                  }
                }
              });

              wwCollector.on(`end`, async () => {
                try {
                  theMsg.delete();
                } catch (e) {
                  logger.warn(e);
                }
                // If they're the first wolf, toggle next step
                if (wolf == theWolves[0]) {
                  if (Object.values(theGame.voteSystem.votes).length < 1) {
                    // No nominations means no death
                    const nomText = `The **${ucWords(
                      !interaction.client.activeEvents.has(`christmas`)
                        ? wwRoles.werewolf.plural
                        : `Krampus`,
                    )}** will not be killing anyone tonight.\n${responseTexts.return}`;

                    playerContainer.addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(nomText),
                    );
                    await wwMsg(interaction, {
                      components: [playerContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });
                    startRound();
                  } else {
                    const theNominees = {};
                    // There was at least 1 nomination, so kill the person with the most
                    for (const player of Object.keys(
                      theGame.voteSystem.votes,
                    )) {
                      const nominee = theGame.voteSystem.votes[player]; // ID of the nominated person
                      if (theNominees[nominee]) {
                        theNominees[nominee] =
                          theGame.alphaWolf == player
                            ? theNominees[nominee] + 2
                            : theNominees[nominee] + 1;
                      } else {
                        theNominees[nominee] =
                          theGame.alphaWolf == player ? 2 : 1;
                      }
                    }

                    const theMax = Object.keys(theNominees).filter((x) => {
                      return (
                        theNominees[x] ==
                        Math.max.apply(null, Object.values(theNominees))
                      );
                    });
                    if (theMax.length > 1) {
                      // It was tied
                      const nomText = `The **${ucWords(
                        !interaction.client.activeEvents.has(`christmas`)
                          ? wwRoles.werewolf.plural
                          : `Krampus`,
                      )}** could not work as a team and now **NOBODY** will die tonight.\n${responseTexts.return.replace(
                        `{channel}`,
                        channelMention(interaction.channel.id),
                      )}`;

                      playerContainer.addTextDisplayComponents((textDisplay) =>
                        textDisplay.setContent(nomText),
                      );
                      await wwMsg(interaction, {
                        components: [playerContainer],
                        flags: MessageFlags.IsComponentsV2,
                      });
                      startRound();
                    } else {
                      const nomText = `The **${ucWords(
                        !interaction.client.activeEvents.has(`christmas`)
                          ? wwRoles.werewolf.plural
                          : `Krampus`,
                      )}** have decided that ${await displayUser(
                        theMax[0],
                      )} will die tonight.\n${responseTexts.return.replace(
                        `{channel}`,
                        channelMention(interaction.channel.id),
                      )}`;
                      if (
                        theMax[0] != theGame.roleAbilities.healerImmune &&
                        theGame.playerRoles[theMax[0]] !== `werehamster` &&
                        theGame.playerRoles[theMax[0]] !== `wolfsbane` &&
                        !theGame.recentDeaths.includes(theMax[0])
                      ) {
                        // Only add them to deaths if they're killable
                        theGame.recentDeaths.push(theMax[0]);
                      }
                      playerContainer.addTextDisplayComponents((textDisplay) =>
                        textDisplay.setContent(nomText),
                      );
                      await wwMsg(interaction, {
                        components: [playerContainer],
                        flags: MessageFlags.IsComponentsV2,
                      });
                      startRound();
                    }
                  }
                }
              });
            }

            break;
          case `ritualist`: // done
            if (
              rolePlayer &&
              (Object.keys(theGame.dead.villagers).length > 1 ||
                Object.keys(theGame.dead.wolves).length > 1)
            ) {
              await sendAwakenMessage(); // Send the message to the channel

              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}ritualist.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles[`ritualist`].label,
                      )}**, it is time for you to awaken and choose up a player to resurrect.`,
                    ),
                  ),
              );

              const ritualistMenu = await getPlayerSelect(6);

              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(ritualistMenu),
              );

              const ritualistMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              try {
                const confirmation = await ritualistMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                });

                let rText = `By performing series of rituals and prayers of ancient languages, you resurrect ${await displayUser(
                  confirmation.values[0],
                )}!\n${responseTexts.return.replace(
                  `{channel}`,
                  channelMention(interaction.channel.id),
                )}`;
                theGame.roleAbilities.ritualistUsed = true;
                playerContainer.components.pop();
                playerContainer.components[0].components[0].setContent(rText);
                await ritualistMsg.edit({
                  components: [playerContainer],
                });

                // Add back to players and remove them from the dead list
                if (theGame.dead.villagers[confirmation.values[0]]) {
                  theGame.playerRoles[confirmation.values[0]] =
                    theGame.dead.villagers[confirmation.values[0]];
                  delete theGame.dead.villagers[confirmation.values[0]];
                } else {
                  theGame.playerRoles[confirmation.values[0]] =
                    theGame.dead.wolves[confirmation.values[0]];
                  delete theGame.dead.wolves[confirmation.values[0]];
                }
                playerContainer.components[0].components[0].setContent(
                  `You came back to life as ${ucWords(
                    wwRoles[theGame.playerRoles[confirmation.values[0]]].label,
                  )}!\n${channelMention(interaction.channel.id)}`,
                );
                // Let them know they're back to life

                await sendUserMsg(confirmation.values[0], {
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                rText = `The ritualist brought ${await displayUser(
                  confirmation.values[0],
                )} back to life!`;
                roleContainer.addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}ritualist.png`),
                    )
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(rText),
                    ),
                );

                theGame.dead.villagers = {}; // clear the deaths
                await interaction.channel.send({
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                startRound();
              } catch {
                playerContainer.components.pop();
                playerContainer.components[0].components[0].setContent(
                  responseTexts.noAbility,
                );

                await ritualistMsg.edit({ components: [playerContainer] });
                startRound();
              }
            } else {
              theGame.dead.villagers = {}; // clear the deaths
              startRound();
            }
            break;
          case `cursed wolf father`: // done
            if (
              rolePlayer &&
              theGame.recentDeaths.length >= 1 &&
              theGame.playerRoles[theGame.recentDeaths[0]] !== `werehamster` && // Hamster can't be cursed (it doesn't die from wolves)
              theGame.roleAbilities.cursedPlayer == `` // It hasn't been used yet
            ) {
              // await sendAwakenMessage(); //Send the message to the channel - Does not waken
              const cwfText = `**${ucWords(
                wwRoles[`cursed wolf father`].label,
              )}**, would you like to infect ${await displayUser(
                theGame.recentDeaths[0],
              )} with your curse to join your nightly killings?`;
              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}cursedwolffather.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(cwfText),
                  ),
              );

              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(
                  new ButtonBuilder()
                    .setCustomId(`yes`)
                    .setLabel(`Let them join us`)
                    .setStyle(ButtonStyle.Success),
                  new ButtonBuilder()
                    .setCustomId(`no`)
                    .setLabel(`Leave them to die`)
                    .setStyle(ButtonStyle.Danger),
                ),
              );

              const cwfMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await cwfMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                });

                playerContainer.components.pop();
                let cwfText = ``;
                if (confirmation.customId == `yes`) {
                  theGame.roleAbilities.cursedPlayer = theGame.recentDeaths[0];
                  theGame.recentDeaths.shift(); // Remove first person from deaths
                  cwfText = `You have successfully cursed ${await displayUser(
                    theGame.roleAbilities.cursedPlayer,
                  )}. They will now join the **${ucWords(
                    !interaction.client.activeEvents.has(`christmas`)
                      ? wwRoles.werewolf.plural
                      : `Krampus`,
                  )}** in their killings each night.\n${channelMention(
                    interaction.channel.id,
                  )}`;

                  playerContainer.components[0].components[0].setContent(
                    cwfText,
                  );
                  await cwfMsg.edit({ components: [playerContainer] });

                  // Remove from deaths

                  cwfText = `You have been cursed by the **${
                    wwRoles[`cursed wolf father`].label
                  }**. You will now join in the **${ucWords(
                    !interaction.client.activeEvents.has(`christmas`)
                      ? wwRoles.werewolf.plural
                      : `Krampus`,
                  )}** in their nightly killings.`;

                  if (
                    theGame.playerRoles[theGame.roleAbilities.cursedPlayer] ==
                      `bard` ||
                    theGame.playerRoles[theGame.roleAbilities.cursedPlayer] ==
                      `superspreader`
                  ) {
                    theGame.oldRoles[theGame.roleAbilities.cursedPlayer] =
                      theGame.playerRoles[theGame.roleAbilities.cursedPlayer];
                    theGame.playerRoles[theGame.roleAbilities.cursedPlayer] =
                      `werewolf`;

                    if (
                      theGame.playerRoles[theGame.roleAbilities.cursedPlayer] ==
                        `bard` ||
                      theGame.playerRoles[theGame.roleAbilities.cursedPlayer] ==
                        `superspreader`
                    ) {
                      cwfText += `\nYou have lost your **${ucWords(
                        wwRoles[
                          theGame.playerRoles[
                            theGame.roleAbilities.cursedPlayer
                          ]
                        ].label,
                      )}** powers.`;
                    } else if (
                      theGame.playerRoles[
                        theGame.roleAbilities.cursedPlayer
                      ] !== `villager`
                    ) {
                      cwfText += `\nYou still have your powers as a **${ucWords(
                        wwRoles[
                          theGame.playerRoles[
                            theGame.roleAbilities.cursedPlayer
                          ]
                        ].label,
                      )}**.\n${channelMention(interaction.channel.id)}`;
                    }
                  }
                  cwfText += `\n${channelMention(interaction.channel.id)}`;
                  // this will get sent at the end
                } else {
                  // no was selected
                  cwfText = responseTexts.noAbility;
                }
                playerContainer.components[0].components[0].setContent(cwfText);
                await cwfMsg.edit({ components: [playerContainer] });
                startRound();
              } catch {
                playerContainer.components.pop();
                playerContainer.components[0].components[0].setContent(
                  responseTexts.noAbility,
                );

                await cwfMsg.edit({ components: [playerContainer] });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `big bad wolf`: // done
            const wws = Object.keys(theGame.playerRoles).filter(
              (player) =>
                settings.wwRoles.includes(theGame.playerRoles[player]) ||
                theGame.roleAbilities.cursedPlayer == player,
            );
            if (
              rolePlayer &&
              theGame.roleAbilities.bigBadWolfEnabled &&
              theGame.night > 1 &&
              Object.keys(theGame.playerRoles).length > wws.length
            ) {
              await sendAwakenMessage(); // Send the message to the channel

              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}bigbadwolf.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles[`big bad wolf`].label,
                      )}**, it is time for you to awaken and select another player to kill tonight.`,
                    ),
                  ),
              );

              const bbwMenu = await getPlayerSelect(0);

              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(bbwMenu),
              );
              const bbwMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await bbwMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                });

                if (
                  confirmation.values[0] != `nobody` &&
                  confirmation.values[0] !=
                    theGame.roleAbilities.healerImmune &&
                  theGame.playerRoles[confirmation.values[0]] !==
                    `werehamster` &&
                  theGame.playerRoles[confirmation.values[0]] !== `wolfsbane` &&
                  !theGame.recentDeaths.includes(confirmation.values[0])
                ) {
                  theGame.recentDeaths.push(confirmation.values[0]);
                }

                const bbwText = `You selected ${
                  confirmation.values[0] != `nobody`
                    ? await displayUser(confirmation.values[0])
                    : `NOBODY`
                } to be killed tonight.\n${responseTexts.return.replace(
                  `{channel}`,
                  channelMention(interaction.channel.id),
                )}`;
                playerContainer.components.pop();

                playerContainer.components[0].components[0].setContent(bbwText);

                await bbwMsg.edit({
                  components: [playerContainer],
                });
                startRound();
              } catch {
                // stuff
                playerContainer.components.pop();

                playerContainer.components[0].components[0].setContent(
                  responseTexts.noAbility,
                );
                await bbwMsg.edit({
                  components: [playerContainer],
                });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `wolf necromancer`: // done
            if (rolePlayer && Object.keys(theGame.dead.wolves).length >= 1) {
              await sendAwakenMessage(); // Send the message to the channel
              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}wolfnecromancer.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles[`wolf necromancer`].label,
                      )}**, it is time for you to awaken and choose up a ${
                        !interaction.client.activeEvents.has(`christmas`)
                          ? ucWords(wwRoles.werewolf.label)
                          : `Krampus`
                      } to resurrect.`,
                    ),
                  ),
              );

              const necroMenu = await getPlayerSelect(5);

              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(necroMenu),
              );

              const necroMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await necroMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                });

                theGame.playerRoles[confirmation.values[0]] =
                  theGame.dead.wolves[confirmation.values[0]];

                let wnText = `You used necromancy to bring ${await displayUser(
                  confirmation.values[0],
                )} back to life!\n${responseTexts.return.replace(
                  `{channel}`,
                  channelMention(interaction.channel.id),
                )}`;
                theGame.roleAbilities.wolfnecroUsed = true;
                playerContainer.components.pop();

                playerContainer.components[0].components[0].setContent(wnText);

                await necroMsg.edit({
                  components: [playerContainer],
                });

                wnText = `You came back to life as ${ucWords(
                  wwRoles[theGame.playerRoles[confirmation.values[0]]].label,
                )}!\n${responseTexts.return.replace(
                  `{channel}`,
                  channelMention(interaction.channel.id),
                )}`;
                playerContainer.components[0].components[0].setContent(wnText);
                await sendUserMsg(confirmation.values[0], {
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                theGame.dead.wolves = []; // Clear it
                const rMsg = `The Wolf Necromancer brought ${await displayUser(
                  confirmation.values[0],
                )} back to life!`;
                roleContainer.addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}wolfnecromancer.png`),
                    )
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(rMsg),
                    ),
                );

                await interaction.channel.send({
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                theGame.dead.wolves = {};
                startRound();
              } catch {
                playerContainer.components.pop();

                playerContainer.components[0].components[0].setContent(
                  responseTexts.noAbility,
                );

                await necroMsg.edit({ components: [playerContainer] });
                startRound();
              }
            } else {
              theGame.dead.wolves = {};
              startRound();
            }
            break;
          case `wolf shaman`: // done
            if (
              rolePlayer &&
              theWolves.length > 1 &&
              !theGame.roleAbilities.shamanUsed
            ) {
              // Make sure shaman isn't only wolf
              await sendAwakenMessage(); // Send the message to the channel
              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}wolfshaman.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles[`wolf shaman`].label,
                      )}**, you may protect a wolf from **1** death. **You may only use this ability once**, so choose wisely or don't choose at all.`,
                    ),
                  ),
              );
              const wsMenu = await getPlayerSelect(3, [rolePlayer]);
              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(wsMenu),
              );

              const wsMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await wsMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                });

                theGame.roleAbilities.shamanProtected = confirmation.values[0];

                const wsText = `You selected ${await displayUser(
                  confirmation.values[0],
                )}. They will be immune from one __1__ death.\n${channelMention(
                  interaction.channel.id,
                )}`;

                playerContainer.components.pop();

                playerContainer.components[0].components[0].setContent(wsText);
                wsMsg.edit({
                  components: [playerContainer],
                });
                startRound();
              } catch {
                playerContainer.components.pop();

                playerContainer.components[0].components[0].setContent(
                  responseTexts.noAbility,
                );

                wsMsg.edit({
                  components: [playerContainer],
                });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `white wolf`: // done
            const theWolvesWW = Object.keys(theGame.playerRoles).filter(
              (player) =>
                settings.wwRoles.includes(theGame.playerRoles[player]) ||
                theGame.roleAbilities.cursedPlayer == player,
            );
            const whiteWolfCouple = theGame.couples.find(
              (c) => c[0] === rolePlayer || c[1] === rolePlayer,
            );

            if (
              theWolvesWW.length > 1 &&
              (!whiteWolfCouple ||
                !theWolvesWW.every((ww) => whiteWolfCouple.includes(ww))) &&
              rolePlayer &&
              theGame.night % 2 == 0
            ) {
              // White wolf only happens every second night
              await sendAwakenMessage(); // Send the message to the channel

              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}whitewolf.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles[`white wolf`].label,
                      )}**, it is time for you to awaken and select another **${
                        !interaction.client.activeEvents.has(`christmas`)
                          ? ucWords(wwRoles.werewolf.label)
                          : `Krampus`
                      }** to kill tonight.`,
                    ),
                  ),
              );

              const whitewolfMenu = await getPlayerSelect(3, [rolePlayer]);

              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(whitewolfMenu),
              );

              const bbwMsg = await interaction.client.users.send(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await bbwMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                });

                playerContainer.components.pop();

                if (
                  confirmation.values[0] != `nobody` &&
                  confirmation.values[0] !=
                    theGame.roleAbilities.healerImmune &&
                  theGame.playerRoles[confirmation.values[0]] !==
                    `werehamster` &&
                  theGame.playerRoles[confirmation.values[0]] !== `wolfsbane` &&
                  !theGame.recentDeaths.includes(confirmation.values[0])
                ) {
                  theGame.recentDeaths.push(confirmation.values[0]);
                }
                const whiteText = `You selected ${await displayUser(
                  confirmation.values[0],
                )} to be killed tonight.\n${channelMention(
                  interaction.channel.id,
                )}`;

                playerContainer.components[0].components[0].setContent(
                  whiteText,
                );

                await bbwMsg.edit({
                  components: [playerContainer],
                });
                startRound();
              } catch {
                playerContainer.components.pop();

                playerContainer.components[0].components[0].setContent(
                  responseTexts.noAbility,
                );
                await bbwMsg.edit({
                  components: [playerContainer],
                });
                startRound();
              }
            } else {
              startRound();
            }
            break;
          case `lunatic`: // done
            if (rolePlayer) {
              await sendAwakenMessage(); // Send the message to the channel

              if (theGame.night > 1) {
                /* If NOT first night, choose victim */

                playerContainer.addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}lunatic.png`),
                    )
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `**${ucWords(
                          wwRoles.lunatic.label,
                        )}**, it is time for you to awaken and choose up a player to kill.`,
                      ),
                    ),
                );

                const lunaticMenu = await getPlayerSelect(2);

                playerContainer.addActionRowComponents((actionRow) =>
                  actionRow.setComponents(lunaticMenu),
                );

                const lunaticMsg = await sendUserMsg(rolePlayer, {
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                try {
                  const confirmation = await lunaticMsg.awaitMessageComponent({
                    time: settings.timeForActions * 1000,
                  });

                  if (!theGame.recentDeaths.includes(confirmation.values[0])) {
                    theGame.recentDeaths.push(confirmation.values[0]); // Kill the player
                  }

                  const lunaticText = `You selected ${await displayUser(
                    confirmation.values[0],
                  )} to die tonight.\n${channelMention(
                    interaction.channel.id,
                  )}`;

                  playerContainer.components.pop();

                  playerContainer.components[0].components[0].setContent(
                    lunaticText,
                  );

                  await lunaticMsg.edit({
                    components: [playerContainer],
                  });
                  startRound();
                } catch {
                  playerContainer.components.pop();

                  playerContainer.components[0].components[0].setContent(
                    responseTexts.noAbility,
                  );

                  await lunaticMsg.edit({
                    components: [playerContainer],
                  });
                  startRound();
                }
              } else {
                /* If first night, choose side, else choose victim */
                playerContainer.addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}lunatic.png`),
                    )
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `**${ucWords(
                          wwRoles.lunatic.label,
                        )}**, it is time for you to awaken and choose your side. Pick wisely.`,
                      ),
                    ),
                );
                // Do lunatic action
                const lunaticMenu = new StringSelectMenuBuilder()
                  .setCustomId(`nomination`)
                  .setPlaceholder(`Nobody selected`)
                  .addOptions(
                    {
                      label: !interaction.client.activeEvents.has(`christmas`)
                        ? ucWords(wwRoles.villager.label)
                        : `Elf`,
                      description: !interaction.client.activeEvents.has(
                        `christmas`,
                      )
                        ? ucWords(wwRoles.villager.label)
                        : `Elf`,
                      value: `villager`,
                    },
                    {
                      label: ucWords(wwRoles.werewolf.label),
                      description: ucWords(wwRoles.werewolf.label),
                      value: `werewolf`,
                    },
                  );

                playerContainer.addActionRowComponents((actionRow) =>
                  actionRow.setComponents(lunaticMenu),
                );

                const lunaticMsg = await sendUserMsg(rolePlayer, {
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                try {
                  const li = await lunaticMsg.awaitMessageComponent({
                    componentType: ComponentType.StringSelectMenu,
                    time: settings.timeToVote * 1000,
                  });

                  theGame.roleAbilities.lunaticSide = li.values[0];
                  playerContainer.components.pop();

                  playerContainer.components[0].components[0].setContent(
                    `You are allied with the **${ucWords(
                      wwRoles[li.values[0]].plural,
                    )}**. You will only win if they do.\n${channelMention(
                      interaction.channel.id,
                    )}`,
                  );

                  await lunaticMsg.edit({
                    components: [playerContainer],
                  });

                  startRound();
                } catch {
                  theGame.roleAbilities.lunaticSide = `villager`;
                  playerContainer.components.pop();

                  playerContainer.components[0].components[0].setContent(
                    `You are allied with the **${ucWords(
                      !interaction.client.activeEvents.has(`christmas`)
                        ? wwRoles.villager.plural
                        : `Elf`,
                    )}**.\n${channelMention(interaction.channel.id)}`,
                  );

                  await lunaticMsg.edit({
                    components: [playerContainer],
                  });
                  startRound();
                }
              }
            } else {
              startRound();
            }
            break;
          case `bard`: // done
            if (
              rolePlayer &&
              theGame.roleAbilities.cursedPlayer != rolePlayer // If they're cursed they lost ability
            ) {
              await sendAwakenMessage(); // Send the message to the channel

              roleContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}bard.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `You have been enchanted by the **${ucWords(
                        wwRoles.bard.label,
                      )}**. If they manage to enchant all other players, they win.`,
                    ),
                  ),
              );

              if (
                theGame.roleAbilities.bardEnchanted.length + 2 >=
                Object.keys(theGame.playerRoles).length
              ) {
                playerContainer.addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}bard.png`),
                    )
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `You have enchanted all remaining players. Well done.\n${channelMention(
                          interaction.channel.id,
                        )}`,
                      ),
                    ),
                );

                // Enchant all remaining players
                for (const player of Object.keys(theGame.playerRoles)) {
                  if (!theGame.roleAbilities.bardEnchanted.includes(player)) {
                    theGame.roleAbilities.bardEnchanted.push(player);
                    await sendUserMsg(player, {
                      components: [roleContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });
                  }
                }

                await sendUserMsg(rolePlayer, {
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                startRound();
              } else {
                playerContainer.addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}bard.png`),
                    )
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `**${ucWords(
                          wwRoles.bard.label,
                        )}**, it is time for you to awaken. You can choose up to __2__ players to enchant. You cannot select yourself. Who would you would like to enchant?`,
                      ),
                    ),
                );

                const fluteMenu = await getPlayerSelect(
                  2,
                  theGame.roleAbilities.bardEnchanted,
                  false,
                  2,
                );

                playerContainer.addActionRowComponents((actionRow) =>
                  actionRow.setComponents(fluteMenu),
                );

                /* TEST with multi-select. if works, change spreader, troublemaker & fox too */
                const fluteMsg = await sendUserMsg(rolePlayer, {
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                theGame.collector = fluteMsg.createMessageComponentCollector({
                  componentType: ComponentType.StringSelectMenu,
                  time: settings.timeToVote * 1000,
                });

                const toEnchant = [];
                theGame.collector.on(`collect`, async (i) => {
                  toEnchant.push(i.values[0]);
                  await i.reply(
                    `Selected ${await displayUser(
                      i.values[0],
                    )} to be enchanted.`,
                  );

                  setTimeout(() => i.deleteReply(), 500);

                  if (toEnchant.length > 1) {
                    // They've selected all
                    theGame.collector.stop();
                  }
                });

                theGame.collector.on(`end`, async () => {
                  toEnchant.forEach((player) => {
                    theGame.roleAbilities.bardEnchanted.push(player);
                    sendUserMsg(player, {
                      components: [roleContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });
                  });
                  playerContainer.components.pop();

                  const fluteText =
                    toEnchant.length > 1
                      ? `You have enchanted <@${toEnchant.join(
                          `> and <@`,
                        )}>.\n${channelMention(interaction.channel.id)}`
                      : responseTexts.noAbility;
                  playerContainer.components[0].components[0].setContent(
                    fluteText,
                  );
                  await fluteMsg.edit({
                    components: [playerContainer],
                  });
                  startRound();
                });
              }
            } else {
              startRound();
            }
            break;
          case `superspreader`:
            if (
              rolePlayer &&
              theGame.roleAbilities.cursedPlayer != rolePlayer // If they're cursed they lost their ability
            ) {
              await sendAwakenMessage(); // Send the message to the channel

              roleContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}superspreader.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `You have been infected by the **${ucWords(
                        wwRoles.superspreader.label,
                      )}**. If the infection reaches the whole community, the **${ucWords(
                        wwRoles.superspreader.label,
                      )}** will win.\n${channelMention(
                        interaction.channel.id,
                      )}`,
                    ),
                  ),
              );

              if (
                theGame.roleAbilities.superspreaderInfected.length +
                  theGame.night >=
                Object.keys(theGame.playerRoles).length
              ) {
                // Infect all remaining players
                const infect = [];
                for (const player of Object.keys(theGame.playerRoles)) {
                  if (
                    !theGame.roleAbilities.superspreaderInfected.includes(
                      player,
                    )
                  ) {
                    infect.push(player);
                  }
                }

                playerContainer.addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) => thumbnail.setURL())
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `**${ucWords(
                          wwRoles.superspreader.label,
                        )}**, You have infected all remaining players. Well done.\n${channelMention(
                          interaction.channel.id,
                        )}`,
                      ),
                    ),
                );

                await sendUserMsg(rolePlayer, {
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                // Send messages to each player infected...
                for (const playerId of infect) {
                  theGame.roleAbilities.superspreaderInfected.push(playerId);

                  await sendUserMsg(playerId, {
                    components: [roleContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                }
                startRound();
              } else {
                const toInfect = theGame.night >= 5 ? 5 : theGame.night; // Max 5 a night
                const infected = [];
                const selectUsed = [];
                const exclude = theGame.roleAbilities.superspreaderInfected;
                exclude.push(rolePlayer);

                playerContainer.addSectionComponents((section) =>
                  section
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}superspreader.png`),
                    )
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `**${ucWords(
                          wwRoles.superspreader.label,
                        )}**, it is time for you to awaken. You must choose __${toInfect}__ player${
                          toInfect > 1 ? `s` : ``
                        } to infect. You cannot select yourself. Who is the first person you would like to select?`,
                      ),
                    ),
                );

                const spreaderMenu = await getPlayerSelect(
                  2,
                  exclude,
                  false,
                  toInfect,
                );

                playerContainer.addActionRowComponents((actionRow) =>
                  actionRow.setComponents(spreaderMenu),
                );

                const spreaderMsg = await sendUserMsg(rolePlayer, {
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                theGame.collector = spreaderMsg.createMessageComponentCollector(
                  {
                    componentType: ComponentType.StringSelectMenu,
                    time: settings.timeToVote * 1000,
                  },
                );
                const infectedNames = [];
                theGame.collector.on(`collect`, async (i) => {
                  if (!selectUsed.includes(i.customid)) {
                    infected.push(i.values[0]);
                    selectUsed.push(i.customId);

                    infectedNames.push(await displayUser(i.values[0], false));
                  }

                  await i.reply(
                    `Infected ${await displayUser(i.values[0], false)}`,
                  );

                  setTimeout(() => i.deleteReply(), 1000);

                  if (selectUsed.length == toInfect) {
                    // All done, move on.
                    theGame.collector.stop();
                  }
                });
                theGame.collector.on(`end`, async () => {
                  if (infected.length > 0) {
                    infected.forEach(async (playerId) => {
                      theGame.roleAbilities.superspreaderInfected.push(
                        playerId,
                      );
                      await sendUserMsg(playerId, {
                        components: [roleContainer],
                        flags: MessageFlags.IsComponentsV2,
                      });
                    });

                    const ssText = `You have infected ${infectedNames.join(
                      `, `,
                    )} with your virus.`;

                    playerContainer.components.pop();

                    playerContainer.components[0].components[0].setContent(
                      ssText,
                    );
                    await spreaderMsg.edit({
                      components: [playerContainer],
                    });

                    startRound();
                  } else {
                    playerContainer.components.pop();

                    playerContainer.components[0].components[0].setContent(
                      responseTexts.noAbility,
                    );
                    await spreaderMsg.edit({
                      components: [playerContainer],
                    });

                    startRound();
                  }
                });
              }
            } else {
              startRound();
            }
            break;
          case `witch`: // done
            if (
              rolePlayer && // There is a witch
              ((theGame.roleAbilities.witchPotion == true &&
                theGame.recentDeaths.length > 0) || // They can save someone
                theGame.roleAbilities.witchPoison == true) // They can poison someone
            ) {
              // If no action available, we won't wake up witch anymore.
              await sendAwakenMessage(); // Send the message to the channel

              const witchText = [
                `**${ucWords(
                  wwRoles.witch.label,
                )}**, it is time for you to awaken. You can give a player one of the following **ONCE PER GAME**. You can opt to do nothing and save them for a later night.`,
                `-# **You can give...**`,
              ];

              if (
                theGame.roleAbilities.witchPotion == true &&
                theGame.recentDeaths.length > 0
              ) {
                witchText.push(`> 🧪 Potion to prevent death`);
              }
              if (theGame.roleAbilities.witchPoison == true) {
                witchText.push(
                  `> ${LarryEmoji.skull} Poison to kill another player`,
                );
              }

              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}witch.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(witchText.join(`\n`)),
                  ),
              );

              const actionRows = [];
              if (
                theGame.roleAbilities.witchPotion == true &&
                theGame.recentDeaths.length > 0
              ) {
                actionRows.push(
                  await getPlayerSelect(
                    4,
                    [],
                    false,
                    1,
                    `Player to Save`,
                    `potion`,
                  ),
                );
              }
              if (theGame.roleAbilities.witchPoison == true) {
                actionRows.push(
                  await getPlayerSelect(
                    2,
                    [rolePlayer],
                    false,
                    1,
                    `Player to Poison`,
                    `poison`,
                  ),
                );
              }
              for (const witchActionRow of actionRows) {
                playerContainer.addActionRowComponents((actionRow) =>
                  actionRow.setComponents(witchActionRow),
                );
              }
              const witchMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              theGame.collector = witchMsg.createMessageComponentCollector({
                componentType: ComponentType.StringSelectMenu,
                time: settings.timeToVote * 1000,
              });

              // Run collector until selected matches the witchAbilities.length
              let saved = ``;
              let poisoned = ``;
              theGame.collector.on(`collect`, async (i) => {
                i.deferUpdate();
                if (i.customId == `potion`) {
                  saved = i.values[0];
                } else if (i.customId == `poison`) {
                  poisoned = i.values[0];
                }

                if (
                  (theGame.roleAbilities.witchPotion !== true ||
                    saved !== ``) && // potion used or not available
                  theGame.roleAbilities.witchPoison !== true &&
                  poisoned !== `` // poison used or not available
                ) {
                  theGame.collector.stop(); // End the collector
                }
              });

              theGame.collector.on(`end`, async () => {
                const witchResult = [`**You selected:**`];
                if (saved && saved !== ``) {
                  theGame.roleAbilities.witchPotion = false; // Potion now used
                  const index = theGame.recentDeaths.indexOf(saved);
                  if (index > -1) {
                    // Remove the death.
                    theGame.recentDeaths.splice(index, 1);
                  }
                  witchResult.push(
                    `> - ${await displayUser(saved)} to be saved.`,
                  );
                }

                if (poisoned && poisoned !== ``) {
                  theGame.roleAbilities.witchPoison = false; // Potion now used
                  theGame.recentDeaths.push(poisoned);
                  witchResult.push(
                    `> - ${await displayUser(poisoned)} to be poisoned.`,
                  );
                }

                // If the length of witch Result == 1, then they didn't use any ability
                if (witchResult.length == 1) {
                  witchResult[0] = `${LarryEmoji.alarm} You ran out of time to use your ability.`;
                }

                witchResult.push(responseTexts.return);
                // for (let c = 0; c < witchActionRow.length; c++) {
                //   playerContainer.components.pop();
                // }

                playerContainer.components[0].components[0].setContent(
                  witchResult.join(`\n`),
                );

                await witchMsg.edit({
                  components: [playerContainer],
                });
                startRound();
              });
            } else {
              startRound();
            }
            break;
          case `rudolph`: // done
            if (
              rolePlayer &&
              theGame.recentDeaths.length > 0 &&
              theGame.roleAbilities.rudolphUsed != true
            ) {
              await sendAwakenMessage(); // Send the message to the channel

              playerContainer.addSectionComponents((section) =>
                section
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}rudolph.png`),
                  )
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles.rudolph.label,
                      )}**, it is time for you to awaken and select a player to save and sacrifice yourself instead.`,
                    ),
                  ),
              );

              // use select incase multiple deaths
              const rudolphMenu = await getPlayerSelect(4);

              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(rudolphMenu),
              );

              const witchMsg = await sendUserMsg(rolePlayer, {
                components: [playerContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              // using collector? allows change player
              theGame.collector = witchMsg.createMessageComponentCollector({
                componentType: ComponentType.StringSelectMenu,
                time: settings.timeToVote * 1000,
                max: 1,
              });
              let toSave = ``;
              theGame.collector.on(`collect`, (wi) => {
                toSave = wi.values[0] !== `nobody` ? wi.values[0] : ``;
              });
              theGame.collector.on(`end`, async () => {
                if (!toSave || toSave == ``) {
                  playerContainer.components.pop();
                  playerContainer.components[0].components[0].setContent(
                    responseTexts.noAbility,
                  );
                  await witchMsg.edit({
                    components: [playerContainer],
                  });

                  startRound();
                } else {
                  theGame.roleAbilities.rudolphUUsed = true;
                  const index = theGame.recentDeaths.indexOf(toSave);
                  if (index > -1) {
                    // Remove the death.
                    theGame.recentDeaths.splice(index, 1);
                    if (!theGame.recentDeaths.includes(rolePlayer)) {
                      theGame.recentDeaths.push(rolePlayer); // Kill rudolph instead
                    }
                  }

                  const rudolphText = `You selected ${await displayUser(
                    toSave,
                  )} to be saved. You will be sacrificed.\n${channelMention(
                    interaction.channel.id,
                  )}`;
                  playerContainer.components.pop();
                  playerContainer.components[0].components[0].setContent(
                    rudolphText,
                  );
                  await witchMsg.edit({
                    components: [playerContainer],
                  });

                  startRound();
                }
              });
            } else {
              startRound();
            }
            break;
          case `dayTime`: // done
            const dayDescription = [
              `The night is over; the sun is rising. Everyone, awaken and see ${
                theGame.recentDeaths.length < 1
                  ? `**NOBODY**`
                  : `the following players have`
              } died:`,
            ];
            if (theGame.recentDeaths.length >= 1) {
              for (const deadPlayer of theGame.recentDeaths) {
                const theirRole = theGame.playerRoles[deadPlayer];

                const theLine = [`> `, `- ${await displayUser(deadPlayer)}`];

                if (!theGame.hiddenRoles) {
                  const cursedText =
                    theGame.roleAbilities.cursedPlayer == deadPlayer
                      ? `_cursed_ `
                      : ``;
                  theLine.push(
                    ` the **${cursedText}${ucWords(wwRoles[theirRole].label)}${
                      theGame.oldRoles[deadPlayer]
                        ? ` (originally ` +
                          ucWords(wwRoles[theGame.oldRoles[deadPlayer]].label) +
                          `)`
                        : ``
                    }**`,
                  );
                }

                dayDescription.push(theLine.join(``));
              }
            }
            const daytimeContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.Yellow)
              .addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `### 🌞 Day time\n${dayDescription.join(`\n`)}`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(
                      emojiImg(`<:Larry_waking_up:1414164124870639626>`),
                    ),
                  ),
              );

            await interaction.channel.send({
              components: [daytimeContainer],
              flags: MessageFlags.IsComponentsV2,
            });
            startRound();

            break;
          case `knight`: // done
            // duh, if knight died it won't happen. don't check for a knight
            const kWolves = Object.keys(theGame.playerRoles).filter(
              (player) =>
                settings.wwRoles.includes(theGame.playerRoles[player]) ||
                theGame.roleAbilities.cursedPlayer == player,
            );
            if (
              theGame.roleAbilities.knightEffect &&
              !theGame.roleAbilities.knightUsed &&
              kWolves.length > 0
            ) {
              // Find a random ww and kill them
              theGame.roleAbilities.knightUsed = true;

              // Pick a random ww to kill
              let killWolf =
                kWolves.length > 1
                  ? Math.floor(Math.random() * kWolves.length)
                  : 0;
              while (theGame.recentDeaths.includes(kWolves[killWolf])) {
                killWolf =
                  kWolves.length > 1
                    ? Math.floor(Math.random() * kWolves.length)
                    : 0;
              }

              if (theGame.roleAbilities.shamanProtected == kWolves[killWolf]) {
                // they were a protected wolf, we kill nobody.
                theGame.roleAbilities.shamanProtected = ``;
                roleContainer.addSectionComponents((section) =>
                  section
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `The **${ucWords(
                          wwRoles[theGame.playerRoles[kWolves[killWolf]]].label,
                        )}** diseased by the ${ucWords(
                          wwRoles.knight.label,
                        )}'s rusty sword was protected and won't be killed this round.`,
                      ),
                    )
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}knight.png`),
                    ),
                );
              } else {
                if (!theGame.recentDeaths.includes(kWolves[killWolf])) {
                  theGame.recentDeaths.push(kWolves[killWolf]);
                }
                const theLine = [`${await displayUser(kWolves[killWolf])}`];
                if (!theGame.hiddenRoles) {
                  theLine.push(
                    ` the **${ucWords(
                      wwRoles[theGame.playerRoles[kWolves[killWolf]]].label,
                    )}**`,
                  );
                }
                theLine.push(
                  ` died from the disease caused by the **${ucWords(
                    wwRoles.knight.label,
                  )}**'s rusty sword.`,
                );
                roleContainer.addSectionComponents((section) =>
                  section
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(theLine.join(``)),
                    )
                    .setThumbnailAccessory((thumbnail) =>
                      thumbnail.setURL(`${imgBaseUrl}knight.png`),
                    ),
                );
              }
              await interaction.channel.send({
                components: [roleContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              startRound();
            } else {
              startRound();
            }
            break;
          case `processNightDeaths`: // nothing
            theGame.process = -1;
            processDeaths();
            break;
          case `checkWolfWin`: // nothing
            // Check if wolves have won
            checkWinners();
            break;
          case `nominations`: // done
            // if saboteur nominated, add here. Former "daytimeActions" function
            theGame.daytime = true; // Add daytime now
            theGame.voteSystem.nominees = {};
            theGame.voteSystem.votes = {};
            theGame.voteSystem.voteCount = {};

            if (
              theGame.roleAbilities.saboteurNominated &&
              Object.keys(theGame.playerRoles).includes(
                theGame.roleAbilities.saboteurNominated,
              ) // Deaths are already processed, so they're still alive
            ) {
              theGame.voteSystem.nominees[`saboteur`] =
                theGame.roleAbilities.saboteurNominated;

              roleContainer.setAccentColor(LarryColours.game);
              const displaySab = await displayUser(
                theGame.roleAbilities.saboteurNominated,
              );
              roleContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `✋ ${displaySab} was nominated by the **${ucWords(wwRoles.saboteur.label)}**!`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}saboteur.png`),
                  ),
              );

              theGame.roleAbilities.saboteurNominated = false;
              await interaction.channel.send({
                components: [roleContainer],
                flags: MessageFlags.IsComponentsV2,
              });
            }
            const judgePlayer = Object.keys(theGame.playerRoles).find(
              (key) => theGame.playerRoles[key] == `judge`,
            );
            // If judge is in the game, they can choose to toggle second election now.
            if (judgePlayer && !theGame.roleAbilities.judgeUsed) {
              // await sendAwakenMessage(); //Send the message to the channel
              playerContainer.setAccentColor(LarryColours.game);
              playerContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles.judge.label,
                      )}**, you can now choose to call a second election (this is optional).`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}judge.png`),
                  ),
              );

              const electBtn = new ButtonBuilder()
                .setCustomId(`ww_call_${interaction.channel.id}`) // make it so we can reuse the interaction.channel.id
                .setLabel(`Call another election`)
                .setStyle(ButtonStyle.Primary);

              playerContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(electBtn),
              );

              const judgeMsg = await sendUserMsg(judgePlayer, {
                flags: MessageFlags.IsComponentsV2,
                components: [playerContainer],
              });

              theGame.judgeTimer = setTimeout(() => {
                judgeMsg.delete(); // Delete the whole message after time is up
              }, settings.timeToNominate * 1000);
            }

            const initMessage = [
              `You _may_ now nominate someone to be voted out of the game. **YOU ARE NOT REQUIRED TO SELECT ANYBODY**`,
              `> - If you are on team **${
                !interaction.client.activeEvents.has(`christmas`)
                  ? ucWords(wwRoles.werewolf.label)
                  : `Krampus`
              }** you want to select someone on team **${
                !interaction.client.activeEvents.has(`christmas`)
                  ? wwRoles.villager.label
                  : `Elf`
              }**`,
              `> - If you are on team **${ucWords(
                !interaction.client.activeEvents.has(`christmas`)
                  ? wwRoles.villager.label
                  : `Elf`,
              )}** you want to select someone on team **${
                !interaction.client.activeEvents.has(`christmas`)
                  ? ucWords(wwRoles.werewolf.label)
                  : `Krampus`
              }**.`,
              `-# _Each player can only select **1** person and a MAXIMUM of **4** within the group, so choose wisely._`,
            ];
            const suspentMenu = await getPlayerSelect(2, [], true);
            const suspectContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.game)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(initMessage.join(`\n`)),
              )
              .addActionRowComponents((actionRow) =>
                actionRow.setComponents(suspentMenu),
              );

            const nominationMsg = await interaction.channel.send({
              flags: MessageFlags.IsComponentsV2,
              components: [suspectContainer],
            });

            // Use theGame.collector so the lawyer can object
            theGame.collector = nominationMsg.createMessageComponentCollector({
              componentType: ComponentType.StringSelectMenu,
              // time: 99999999, // the timer will stop before this anyway
            });

            let sneakyTimer = setTimeout(function () {
              theGame.collector.stop();
            }, settings.timeToNominate * 1000); // Timer to end the nomination process

            let addSneakyTime = false; // No extra time needed

            setTimeout(
              function () {
                addSneakyTime = true;
              },
              (settings.timeToNominate - 8) * 1000,
            ); // If a nomination occurs while addSneakyTimer = true, it will give another 15 seconds

            // This is the container which will hold the player responses
            const nominateContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.game)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(`None`),
              );

            theGame.collector.on(`collect`, async (i) => {
              if (
                (theGame.ghosts &&
                  Object.keys(theGame.oldRoles).includes(i.user.id)) ||
                Object.keys(theGame.playerRoles).includes(i.user.id)
              ) {
                /* the player is in the active game */
                const playerLovers = await getLovers(i.user.id);
                let nominationPlaced = false;
                if (i.values[0] == `withdraw`) {
                  if (!theGame.voteSystem.nominees[i.user.id]) {
                    await i.reply({
                      content: `${LarryEmoji.cross} You have no nomination to withdraw.`,
                      flags: MessageFlags.Ephemeral,
                    });
                  } else {
                    theGame.voteSystem.nominees[i.user.id] = ``;
                    delete theGame.voteSystem.nominees[i.user.id];
                    const nominatePlayer = await displayUser(i.user.id);
                    nominateContainer.components[0].setContent(
                      `😅 ${nominatePlayer} has withdrawn their nomination!`,
                    );

                    nominationPlaced = true;

                    await i.reply({
                      components: [nominateContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });
                  }
                } else if (
                  Object.values(theGame.voteSystem.nominees).length > 5
                ) {
                  await i.reply({
                    content: `${LarryEmoji.cross} Number of nominees has been exceeded.`,
                    flags: MessageFlags.Ephemeral,
                  });
                } else if (
                  Object.values(theGame.voteSystem.nominees).includes(
                    i.values[0],
                  )
                ) {
                  await i.reply({
                    content: `${LarryEmoji.cross} ${await displayUser(
                      i.values[0],
                    )} has already been nominated by someone else!`,
                    flags: MessageFlags.Ephemeral,
                  });
                } else if (playerLovers.includes(i.values[0])) {
                  await i.reply({
                    content: `💔 ${await displayUser(
                      i.values[0],
                    )} is your lover. You cannot nominate them!`,
                    flags: MessageFlags.Ephemeral,
                  });
                } else if (
                  !Object.keys(theGame.voteSystem.nominees).includes(i.user.id)
                ) {
                  /* They have no existing nomination */
                  theGame.voteSystem.nominees[i.user.id] = i.values[0];
                  const nominatePlayer = await displayUser(i.user.id);
                  const nominatedPlayer = await displayUser(i.values[0]);
                  nominateContainer.components[0].setContent(
                    `✋ ${nominatePlayer} has put ${nominatedPlayer} up for nomination!`,
                  );

                  nominationPlaced = true;
                  await i.reply({
                    components: [nominateContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });

                  const occultistInGame = Object.keys(theGame.playerRoles).find(
                    (key) => theGame.playerRoles[key] == `occultist`,
                  );
                  if (occultistInGame && !theGame.roleAbilities.occultistUsed) {
                    const playerIsWW = settings.wwRoles.includes(
                      theGame.playerRoles[i.values[0]],
                    )
                      ? true
                      : false;

                    const nominatedPlayer = await displayUser(i.values[0]);
                    playerContainer.addSectionComponents((section) =>
                      section
                        .addTextDisplayComponents((textDisplay) =>
                          textDisplay.setContent(
                            `**${ucWords(
                              wwRoles.occultist.label,
                            )}**, ${nominatedPlayer} was nominated by the community and their role __${
                              playerIsWW ? `IS` : `IS NOT`
                            }__ **${
                              !interaction.client.activeEvents.has(`christmas`)
                                ? ucWords(wwRoles.werewolf.label)
                                : `Krampus`
                            }**.\n${responseTexts.return.replace(
                              `{channel}`,
                              channelMention(interaction.channel.id),
                            )}`,
                          ),
                        )
                        .setThumbnailAccessory((thumbnail) =>
                          thumbnail.setURL(`${imgBaseUrl}occultist.png`),
                        ),
                    );

                    await sendUserMsg(occultistInGame, {
                      components: [playerContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });
                    /* Advise occultist */
                    theGame.roleAbilities.occultistUsed = true; // Resets each day time
                  }
                } else {
                  /* They have already placed a nomination */
                  theGame.voteSystem.nominees[i.user.id] = i.values[0];

                  const nominatePlayer = await displayUser(i.user.id);
                  const nominatedPlayer = await displayUser(i.values[0]);
                  nominateContainer.components[0].setContent(
                    `✋ ${nominatePlayer} has put ${nominatedPlayer} up for nomination instead!`,
                  );

                  nominationPlaced = true;

                  await i.reply({
                    components: [nominateContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                }

                if (nominationPlaced && addSneakyTime) {
                  clearTimeout(sneakyTimer);
                  sneakyTimer = setTimeout(function () {
                    theGame.collector.stop();
                  }, 15000);
                  addSneakyTime = false;
                  roleContainer.addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `⏰ There was a last minute nomination. Another **15 seconds** has been added to the time.`,
                    ),
                  );

                  await interaction.channel.send({
                    components: [roleContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                }
              } else {
                /* player is dead or not in game */

                await i.reply({
                  content: `${LarryEmoji.skull} You are not in the game!`,
                  flags: MessageFlags.Ephemeral,
                });
              }
            });

            theGame.collector.on(`end`, async () => {
              const noDeathEmbed = new ContainerBuilder().setAccentColor(
                LarryColours.game,
              );
              nominationMsg.delete();
              const nominatedPlayers =
                theGame && theGame.voteSystem.nominees
                  ? Object.values(theGame.voteSystem.nominees).filter(
                      (v) => v !== null,
                    )
                  : false;

              if (nominatedPlayers.length < 1) {
                /* Nobody was nominated */
                noDeathEmbed.addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(`😅 No player will be killed today.`),
                );
                await interaction.channel.send({
                  components: [noDeathEmbed],
                  flags: MessageFlags.IsComponentsV2,
                });

                startRound();
              } else if (nominatedPlayers.length == 1) {
                /* only 1 person nominated */
                if (
                  theGame.roleAbilities.shamanProtected == nominatedPlayers[0]
                ) {
                  // they were a protected wolf, we kill nobody.
                  theGame.roleAbilities.shamanProtected = ``;
                  noDeathEmbed.addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(`😅 No player was killed.`),
                  );
                  await interaction.channel.send({
                    components: [noDeathEmbed],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  startRound();
                } else {
                  theGame.recentDeaths.push(nominatedPlayers[0]);

                  startRound(); // Go for maid
                }
              } else {
                theGame.voted = {};
                let sheriffVote = ``;
                const nomPlayers = [];

                for (const playerId of nominatedPlayers) {
                  nomPlayers.push(await displayUser(playerId));
                }

                const voteSelect = new StringSelectMenuBuilder()
                  .setCustomId(`voteSelect`)
                  .setPlaceholder(`Who do you choose?`)
                  .addOptions(
                    new StringSelectMenuOptionBuilder()
                      .setLabel(`Abstain`)
                      .setDescription(`Vote for nobody`)
                      .setValue(`abstain`)
                      .setEmoji(LarryEmoji.cross),
                  );

                // Add dropdown items

                const dropdownSize =
                  nominatedPlayers.length > 24 ? 24 : nominatedPlayers.length;
                for (let j = 0; j < dropdownSize; j++) {
                  const thisUser = await interaction.client.users.cache.get(
                    nominatedPlayers[j],
                  );
                  const thisMember =
                    await interaction.channel.guild.members.cache.get(
                      nominatedPlayers[j],
                    );

                  if (thisUser && thisUser.username) {
                    const options = new StringSelectMenuOptionBuilder()
                      .setLabel(
                        thisMember && thisMember.nickname
                          ? thisMember.nickname
                          : thisUser.username,
                      )
                      .setValue(thisUser.id)
                      .setDescription(thisUser.username)
                      .setDefault(false);

                    if (theGame.sheriff == thisUser.id) {
                      options.setEmoji(LarryEmoji.sheriff);
                    }
                    // If sheriff is disabled, it won't show emoji
                    if (theGame.playerRoles[thisUser.id] == `pure soul`) {
                      options.setEmoji(LarryEmoji.innocent);
                    }

                    voteSelect.addOptions(options);
                  } else {
                    logger.warn(
                      `Unable to add user ${nominatedPlayers[j]} to vote dropdown.`,
                    );
                  }
                }

                /* do something to vote */
                const desc = [
                  `The following players have been nominated to be killed:`,
                  nomPlayers.join(` `),
                  `Use the drop-down to select your vote. _Note: if you do not at least select "Abstain" you will be flagged as AFK and may be removed from the game!_`,
                ];
                if (!theGame.disableSheriff) {
                  desc.push(
                    ``,
                    `-# _Remember: ${await displayUser(
                      theGame.sheriff,
                    )} is the ${ucWords(
                      wwRoles.sheriff.label,
                    )} and will break all ties._`,
                  );
                }
                const voteContainer = new ContainerBuilder()
                  .setAccentColor(LarryColours.game)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(desc.join(`\n`)),
                  )
                  .addActionRowComponents((actionRow) =>
                    actionRow.setComponents(voteSelect),
                  );

                if (theGame.afkPlayers.length > 0) {
                  const theAFKplayers = [];
                  theGame.afkPlayers.forEach((afkPlayer) => {
                    if (Object.keys(theGame.playerRoles).includes(afkPlayer)) {
                      theAFKplayers.push(afkPlayer);
                    }
                  });
                  if (theAFKplayers.length > 0) {
                    const afkNames = [];
                    for (const playerId of theAFKplayers) {
                      afkNames.push(await displayUser(playerId));
                    }
                    voteContainer.addSeparatorComponents(
                      (separator) => separator,
                    );
                    voteContainer.addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `${afkNames.join(
                          `, `,
                        )} This is your last chance to vote. If you do not vote this time you will die.`,
                      ),
                    );
                  }
                }

                const voteMsg = await interaction.channel.send({
                  flags: MessageFlags.IsComponentsV2,
                  components: [voteContainer], // include abstain button
                });

                theGame.collector = voteMsg.createMessageComponentCollector({
                  componentType: ComponentType.StringSelect,
                  time: settings.timeToVote * 1000,
                });
                theGame.collector.on(`collect`, async (i) => {
                  const theLovers = await getLovers(i.user.id);
                  const voteResultContainer =
                    new ContainerBuilder().setAccentColor(LarryColours.game);
                  if (!Object.keys(theGame.playerRoles).includes(i.user.id)) {
                    if (
                      theGame.ghosts &&
                      Object.keys(theGame.oldRoles).includes(i.user.id)
                    ) {
                      i.reply({
                        content: `${LarryEmoji.skull} Ghosts can't vote.`,
                        flags: MessageFlags.Ephemeral,
                      });
                    } else {
                      // You're not in game
                      i.reply({
                        content: `${LarryEmoji.skull} You are not in the game.`,
                        flags: MessageFlags.Ephemeral,
                      });
                    }
                  } else if (theLovers.includes(i.values[0])) {
                    // i.customId
                    i.reply({
                      content: `💔 You cannot vote for your lover!!`,
                      flags: MessageFlags.Ephemeral,
                    });
                  } else if (
                    theGame.voteSystem.votes[i.user.id] &&
                    theGame.voteSystem.votes[i.user.id] == i.values[0] // i.customId
                  ) {
                    i.reply({
                      content: `${LarryEmoji.cross} You have already voted for that person.`,
                      flags: MessageFlags.Ephemeral,
                    });
                    // You've already voted for this person
                  } else {
                    // Save vote
                    let voteText = ``;
                    if (theGame.voteSystem.votes[i.user.id]) {
                      // They're changing a vote
                      voteText = `✋ ${await displayUser(
                        i.user.id,
                      )} changed their vote to ${
                        i.values[0] == `abstain`
                          ? `ABSTAIN`
                          : await displayUser(i.values[0])
                      }`;
                    } else {
                      // It's a new vote
                      voteText = `✋ ${await displayUser(i.user.id)} ${
                        i.values[0] == `abstain`
                          ? `ABSTAINED`
                          : `voted for ` + (await displayUser(i.values[0]))
                      }`;
                    }

                    voteResultContainer.addTextDisplayComponents(
                      (textDisplay) => textDisplay.setContent(voteText),
                    );

                    try {
                      await i.reply({
                        components: [voteResultContainer],
                        flags: MessageFlags.IsComponentsV2,
                      });

                      theGame.voteSystem.votes[i.user.id] = i.values[0];
                      if (theGame.sheriff == i.user.id) {
                        // If no sheriff, this won't happen
                        sheriffVote =
                          i.values[0] == `abstain` ? `` : i.values[0];
                      }
                    } catch (e) {
                      logger.error(e);
                    }
                  }
                });
                theGame.collector.on(`end`, async () => {
                  /* count votes */
                  const votes = {}; // each individual vote
                  voteMsg.delete();
                  /* Loop through each alive player, if they voted, save their vote, if not, add them to AFK */
                  for (const player of Object.keys(theGame.playerRoles)) {
                    if (!theGame.voteSystem.votes[player]) {
                      /* the player did not vote. mark them as AFK */
                      if (!theGame.afkPlayers.includes(player)) {
                        // New AFK
                        theGame.afkPlayers.push(player);
                      } else {
                        // They were marked as AFK before, they're gonna die.
                        theGame.afkPlayersToDie.push(player);
                      }
                    } else {
                      if (theGame.voteSystem.votes[player] != `abstain`) {
                        const nominee = theGame.voteSystem.votes[player]; // ID of the nominated person
                        if (votes[nominee]) {
                          votes[nominee] = votes[nominee] + 1;
                        } else {
                          votes[nominee] = 1;
                        }
                      }
                      if (theGame.afkPlayers.includes(player)) {
                        // They were previously marked as AFK. Remove this.
                        const index = theGame.afkPlayers.indexOf(player);
                        if (index > -1) {
                          // only splice array when item is found
                          theGame.afkPlayers.splice(index, 1); // 2nd parameter means remove one item only
                        }
                      }
                    }
                  }

                  let theMax = Object.keys(votes).filter((x) => {
                    return (
                      votes[x] == Math.max.apply(null, Object.values(votes))
                    );
                  });
                  if (
                    !theGame.disableSheriff &&
                    theMax.length > 1 &&
                    theMax.includes(sheriffVote)
                  ) {
                    // There is a tie, we will add the sheriff vote now
                    // if no sheriff, nothing will happen
                    theMax = [sheriffVote];
                  }

                  const voteResultContainer =
                    new ContainerBuilder().setAccentColor(LarryColours.game);
                  if (Object.keys(votes).length < 1 || theMax.length > 1) {
                    // it is tied, nobody wins
                    voteResultContainer.addTextDisplayComponents(
                      (textDisplay) =>
                        textDisplay.setContent(`😅 Nobody will die today.`),
                    );

                    await interaction.channel.send({
                      components: [voteResultContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });
                    processDeaths();
                  } else {
                    // someone dies
                    const playerToDie = theMax[0];
                    if (theGame.roleAbilities.shamanProtected == playerToDie) {
                      // they were a protected wolf, we kill nobody.
                      theGame.roleAbilities.shamanProtected = ``;

                      voteResultContainer.addTextDisplayComponents(
                        (textDisplay) =>
                          textDisplay.setContent(`😅 No player was killed.`),
                      );

                      await interaction.channel.send({
                        components: [voteResultContainer],
                        flags: MessageFlags.IsComponentsV2,
                      });
                      processDeaths();
                    } else {
                      if (!theGame.recentDeaths.includes(playerToDie)) {
                        theGame.recentDeaths.push(playerToDie);
                      }

                      startRound(); // Go for maid
                    }
                  }
                });
              }
            });

            break;
          case `maid`: // done
            if (
              rolePlayer && // The role exists
              !theGame.roleAbilities.maidUsed && // Haven't used action
              !theGame.recentDeaths.includes(rolePlayer) && // THey're not dead
              theGame.recentDeaths.length > 0 // there is a death
            ) {
              await sendAwakenMessage();

              roleContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `One of your children have died! Would you like to take on their role?`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}maid.png`),
                  ),
              );
              roleContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(
                  new ButtonBuilder()
                    .setCustomId(`yes`)
                    .setLabel(`YES`)
                    .setStyle(ButtonStyle.Success),
                  new ButtonBuilder()
                    .setCustomId(`no`)
                    .setLabel(`NO`)
                    .setStyle(ButtonStyle.Danger),
                ),
              );

              const maidMsg = await sendUserMsg(rolePlayer, {
                components: [roleContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              try {
                const confirmation = await maidMsg.awaitMessageComponent({
                  time: settings.timeForActions * 1000,
                });

                if (confirmation.customId === `yes`) {
                  theGame.oldRoles[rolePlayer] = `maid`;
                  theGame.playerRoles[rolePlayer] =
                    theGame.playerRoles[theDead];
                  theGame.oldRoles[theDead] = `hidden`;
                  theGame.playerRoles[theDead] = `maid`;
                  theGame.roleAbilities.maidUsed = true;
                  roleContainer.components.pop();
                  roleContainer.components[0].components[0].setContent(
                    `You have selected to take their role. You are now a **${ucWords(
                      wwRoles[theGame.playerRoles[rolePlayer]].label,
                    )}**.\n${
                      wwRoles[theGame.playerRoles[rolePlayer]].description
                    }\n${responseTexts.return}`,
                  );
                  roleContainer.components[0].setThumbnailAccessory(
                    (thumbnail) =>
                      thumbnail.setURL(
                        `${imgBaseUrl}${theGame.playerRoles[rolePlayer]}.png`,
                      ),
                  );

                  await maidMsg.edit({
                    flags: MessageFlags.IsComponentsV2,
                    components: [roleContainer],
                  });

                  // do something
                  theGame.process = -1;
                  // Announce dead
                  const theDead = theGame.recentDeaths[0];
                  const theLine = [
                    `The community has spoken and decided that ${await displayUser(
                      theDead,
                    )}`,
                  ];
                  if (!theGame.hiddenRoles) {
                    theLine.push(
                      ` the **${ucWords(
                        wwRoles[theGame.playerRoles[theDead]].label,
                      )} ${
                        theGame.oldRoles[theDead]
                          ? ` (originally ` +
                            ucWords(wwRoles[theGame.oldRoles[theDead]].label) +
                            `)`
                          : ``
                      }**`,
                    );
                  }
                  theLine.push(` shall die today.`);
                  playerContainer
                    .setAccentColor(LarryColours.game)
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `### Voting Completed!\n${theLine.join(``)}`,
                      ),
                    );

                  if (Object.values(theGame.voteSystem.nominees).length < 2) {
                    // There wasn't a vote, so we skip afkPlayers phase
                    theGame.awaken = theGame.awaken + 1;
                  }
                  await interaction.channel.send({
                    components: [playerContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  processDeaths();
                } else {
                  roleContainer.components.pop();
                  roleContainer.components[0].components[0].setContent(
                    `You have selected NOT to take their role.\n${responseTexts.return}`,
                  );

                  await maidMsg.edit({
                    components: [roleContainer],
                  });
                  theGame.process = -1;

                  const theDead = theGame.recentDeaths[0];
                  const theLine = [
                    `The community has spoken and decided that ${await displayUser(
                      theDead,
                    )}`,
                  ];

                  if (!theGame.hiddenRoles) {
                    theLine.push(
                      ` the **${ucWords(
                        wwRoles[theGame.playerRoles[theDead]].label,
                      )} ${
                        theGame.oldRoles[theDead]
                          ? ` (originally ` +
                            ucWords(wwRoles[theGame.oldRoles[theDead]].label) +
                            `)`
                          : ``
                      }**`,
                    );
                  }

                  theLine.push(` shall die today.`);

                  playerContainer
                    .setAccentColor(LarryColours.game)
                    .addTextDisplayComponents((textDisplay) =>
                      textDisplay.setContent(
                        `### ${LarryEmoji.check} Voting Completed\n${theLine.join(``)}`,
                      ),
                    );

                  if (Object.values(theGame.voteSystem.nominees).length < 2) {
                    // There wasn't a vote, so we skip afkPlayers phase
                    theGame.awaken = theGame.awaken + 1;
                  }
                  await interaction.channel.send({
                    components: [playerContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  processDeaths();
                }
              } catch {
                roleContainer.components.pop();
                roleContainer.components[0].components[0].setContent(
                  `${responseTexts.noAbility}`,
                );

                await maidMsg.edit({ components: [roleContainer] });

                theGame.process = -1;
                // Announce dead
                const theDead = theGame.recentDeaths[0];
                const theLine = [
                  `The community has spoken and decided that ${await displayUser(
                    theDead,
                  )}`,
                ];

                if (!theGame.hiddenRoles) {
                  theLine.push(
                    ` the **${ucWords(
                      wwRoles[theGame.playerRoles[theDead]].label,
                    )} ${
                      theGame.oldRoles[theDead]
                        ? ` (originally ` +
                          ucWords(wwRoles[theGame.oldRoles[theDead]].label) +
                          `)`
                        : ``
                    }**`,
                  );
                }
                theLine.push(` shall die today.`);

                playerContainer
                  .setAccentColor(LarryColours.game)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `### ${LarryEmoji.check} Voting Completed\n${theLine.join(``)}`,
                    ),
                  );

                if (Object.values(theGame.voteSystem.nominees).length < 2) {
                  // There wasn't a vote, so we skip afkPlayers phase
                  theGame.awaken = theGame.awaken + 1;
                }
                await interaction.channel.send({
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                processDeaths();
              }
            } else {
              theGame.process = -1;
              // announce dead
              if (theGame.recentDeaths.length >= 1) {
                const theDead = theGame.recentDeaths[0];

                const theLine = [
                  `The community has spoken and decided that ${await displayUser(
                    theDead,
                  )}`,
                ];
                if (!theGame.hiddenRoles) {
                  theLine.push(
                    ` the **${ucWords(
                      wwRoles[theGame.playerRoles[theDead]].label,
                    )} ${
                      theGame.oldRoles[theDead]
                        ? ` (originally ` +
                          ucWords(wwRoles[theGame.oldRoles[theDead]].label) +
                          `)`
                        : ``
                    }**`,
                  );
                }

                theLine.push(` shall die today.`);
                playerContainer
                  .setAccentColor(LarryColours.game)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `### ${LarryEmoji.check} Voting Completed\n${theLine.join(``)}`,
                    ),
                  );

                if (Object.values(theGame.voteSystem.nominees).length < 2) {
                  // There wasn't a vote, so we skip afkPlayers phase
                  theGame.awaken = theGame.awaken + 1;
                }
                await interaction.channel.send({
                  components: [playerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                processDeaths();
              } else {
                startRound(); // no deaths, just move on
              }
            }
            break;
          case `afkPlayers`: // done
            if (theGame.afkPlayers.length < 1) {
              // no afk players to be concerned about

              startRound();
            } else {
              roleContainer.setAccentColor(LarryColours.error);

              const theAFKplayers = []; // These ones are getting warnings
              for (const afkPlayer of theGame.afkPlayers) {
                if (
                  Object.keys(theGame.playerRoles).includes(afkPlayer) &&
                  !theGame.recentDeaths.includes(afkPlayer) &&
                  !theGame.afkPlayersToDie.includes(afkPlayer)
                ) {
                  theAFKplayers.push(afkPlayer);
                }
              }

              const afkDescription = [
                `### 😴 Player${theAFKplayers.length === 1 ? `` : `s`} Inactive`,
              ];

              if (theAFKplayers.length > 0) {
                const afkNames = [];
                for (const playerId of theAFKplayers) {
                  afkNames.push(await displayUser(playerId));
                }
                afkDescription.push(
                  `${afkNames.join(
                    `, `,
                  )} you did not vote. You will be killed if you do not vote next time!`,
                );
              }
              if (theGame.afkPlayersToDie.length >= 1) {
                afkDescription.push(
                  `-# The following player(s) die as they failed to vote 2 rounds in a row:\n`,
                );
                for (const player of theGame.afkPlayersToDie) {
                  if (
                    !theGame.recentDeaths.includes(player) &&
                    theGame.playerRoles[player] &&
                    wwRoles[theGame.playerRoles[player]]
                  ) {
                    theGame.recentDeaths.push(player);
                    const theLine = [`${await displayUser(player)}`];

                    if (!theGame.hiddenRoles) {
                      theLine.push(
                        ` the **${ucWords(
                          wwRoles[theGame.playerRoles[player]].label,
                        )} ${
                          theGame.oldRoles[player]
                            ? ` (originally ` +
                              ucWords(wwRoles[theGame.oldRoles[player]].label) +
                              `)`
                            : ``
                        }**`,
                      );
                    }
                    afkDescription.push(theLine.join(``));
                    // They were previously marked as AFK. Remove this.
                    let index = theGame.afkPlayers.indexOf(player);
                    if (index > -1) {
                      theGame.afkPlayers.splice(index, 1); // They're dead, we can remove them from AFK list now
                    }
                    index = theGame.afkPlayersToDie.indexOf(player);
                    if (index > -1) {
                      theGame.afkPlayersToDie.splice(index, 1); // They're dead, we can remove them from AFK list now
                    }
                  }
                }
              }
              if (afkDescription && afkDescription.length >= 1) {
                roleContainer.addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(afkDescription.join(`\n`)),
                );

                await interaction.channel.send({
                  components: [roleContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                if (theGame.afkPlayersToDie.length >= 1) {
                  theGame.afkPlayersToDie = [];

                  processDeaths();
                } else {
                  startRound();
                }
              } else {
                startRound();
              }
            }

            break;
          case `checkVillagerWin`: // nothing
            checkWinners();
            break;
        }
      }
    } catch (err) {
      logger.error(err, `Werewolf error`);
      const errorEmbed = new ContainerBuilder()
        .setAccentColor(LarryColours.error)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `${LarryEmoji.skull} An unknown error occurred and the game was cancelled.`,
          ),
        );
      await interaction.channel.send({
        components: [errorEmbed],
        flags: MessageFlags.IsComponentsV2,
      });
      endGame(interaction);
    }
  };

  const checkWinners = async () => {
    let winners = [];
    const winnerLine = [`### Game Over!`];
    let nobodyWon = false;
    const wwPlayerRoles = [];
    settings.wwRoles.forEach((role) => {
      wwPlayerRoles.push(role);
    }); // All ww roles are on ww side
    const wwSide = [];
    const villagerSide = [];

    for (const [playerId, role] of Object.entries(theGame.playerRoles)) {
      // Hamster, lunatic and half-blood are on both sides for now
      if (role == `werehamster`) {
        wwSide.push(playerId);
        villagerSide.push(playerId);
      } else if (role == `lunatic`) {
        // Will only win with wolves if wolves win and all other villagers die
        // will only win with villagers if all wolves die
        wwSide.push(playerId);
        villagerSide.push(playerId);
      } else if (role == `half-blood`) {
        // If half-blood we add to both sides for now (they only win with wolves )
        villagerSide.push(playerId);
        wwSide.push(playerId);
      } else if (
        !settings.wwRoles.includes(role) &&
        // role !== "half-blood" && //Put half-blood on villager side for now.
        role !== `lunatic` &&
        playerId !== theGame.roleAbilities.cursedPlayer
      ) {
        villagerSide.push(playerId); // All other non-wolf, werehamster is on both sides
      } else {
        wwSide.push(playerId);
      }
    }

    if (
      !theGame || // There is no game
      !theGame.playerRoles || // THere are no alive players
      Object.keys(theGame.playerRoles).length < 1 // The number of alive players is < 1
    ) {
      /* Nobody won, no roles to show */
      winnerLine.push(`${LarryEmoji.skull} Everybody died`);
      nobodyWon = true;
    } else {
      /* We have some players left */
      // 0. Lovers
      // 1. check if flute alive and everyone else is enchanted
      // 2. check if spreader alive and everyone else is infected
      // 3. check solo wins (White wolf, ww, villager)
      // 4. check for villager win - all wolves died, no werehamster
      // 5. check for WW win, all nonWolves died, no werehamster
      // 6. Werehamster win
      //
      // wild child would have turned already for ww win, else they villager
      // half blood only wins with ww, so if they're alive with villager win, no win for them
      // lunatic if chosen ww side, they win with them, else they win with villagers
      // if someone was cursed they are no longer in the nonWolfPlayers, so they win with the WW anyway.

      const bardInGame = Object.keys(theGame.playerRoles).find(
        (key) => theGame.playerRoles[key] == `bard`,
      );
      const superspreaderInGame = Object.keys(theGame.playerRoles).find(
        (key) => theGame.playerRoles[key] == `superspreader`,
      );
      // 1. LOVERS WIN
      // For lover win, check lovers of first alive and see if it has same lovers as alive players
      let theLovers = await getLovers(Object.keys(theGame.playerRoles)[0]);
      if (theLovers) {
        theLovers.push(Object.keys(theGame.playerRoles)[0]); // Add the player into the group
      }
      theLovers = !theLovers
        ? [Object.keys(theGame.playerRoles)[0]]
        : theLovers;
      if (
        interaction.client.activeEvents.has(`christmas`) &&
        !Object.values(theGame.playerRoles).includes(`santa`)
      ) {
        // Santa is dead, Krampus win
        winnerLine.push(
          `:santa: ${wwRoles[
            `santa`
          ].label.toUpperCase()} HAS DIED, KRAMPUS win!`,
        );

        Object.keys(theGame.playerRoles).forEach((player) => {
          if (
            settings.wwRoles.includes(theGame.playerRoles[player]) ||
            player == `half-blood`
          ) {
            winners.push(player);
          }
        });
      } else if (
        Object.keys(theGame.playerRoles).length > 1 &&
        Object.keys(theGame.playerRoles).every((player) =>
          theLovers.includes(player),
        ) // Every alive player is in the lover group
      ) {
        /* Lover win, only they survived */
        winnerLine.push(`### 💕 The LOVERS won!`);

        winners = Object.keys(theGame.playerRoles);
      } else if (
        bardInGame &&
        Object.keys(theGame.playerRoles).every((player) =>
          theGame.roleAbilities.bardEnchanted.includes(player),
        )
      ) {
        // 2. bard WINS
        winnerLine.push(`### The ${wwRoles.bard.label.toUpperCase()} won!`);
        winners = [bardInGame];
        const theLovers = await getLovers(bardInGame);
        winners = winners.concat(theLovers);
      } else if (
        superspreaderInGame &&
        Object.keys(theGame.playerRoles).every((player) =>
          theGame.roleAbilities.superspreaderInfected.includes(player),
        )
      ) {
        // 3. SPREADER WINS
        winnerLine.push(
          `### The ${wwRoles.superspreader.label.toUpperCase()} won!`,
        );
        winners = [superspreaderInGame];
        const theLovers = await getLovers(superspreaderInGame);
        winners = winners.concat(theLovers);
      } else if (Object.keys(theGame.playerRoles).length == 1) {
        // 4. SOLO WIN
        const playerId = Object.keys(theGame.playerRoles)[0];
        const playerRole =
          playerId == theGame.roleAbilities.cursedPlayer
            ? `_Cursed_ ` +
              wwRoles[theGame.playerRoles[playerId]].label.toUpperCase()
            : wwRoles[theGame.playerRoles[playerId]].label.toUpperCase();
        winnerLine.push(`### The LONE ${playerRole} won!`);

        winners = [playerId];
      } else if (
        Object.keys(theGame.playerRoles).every(
          (player) =>
            wwSide.includes(player) ||
            theGame.playerRoles[player] == `werehamster`,
        ) // In the game players, every role is in wwSide or hamster
      ) {
        // 5. WW WIN
        const werehamsterInGame = Object.keys(theGame.playerRoles).find(
          (key) => theGame.playerRoles[key] == `werehamster`,
        );
        if (
          werehamsterInGame &&
          Object.values(theGame.playerRoles).includes(`werehamster`)
        ) {
          winnerLine.push(
            `### The ${wwRoles.werehamster.label.toUpperCase()} won!`,
          );
          winners = [werehamsterInGame];
        } else {
          winnerLine.push(
            `### The ${
              !interaction.client.activeEvents.has(`christmas`)
                ? wwRoles.werewolf.plural.toUpperCase()
                : `KRAMPUS`
            } won!`,
          );

          for (const player of Object.keys(theGame.playerRoles)) {
            if (theGame.playerRoles[player] !== `white wolf`) {
              winners.push(player);
            } // White wolf doesnt win
            if (theGame.playerRoles[player] == `lunatic`) {
              winnerLine.push(
                `-# The **${ucWords(wwRoles.lunatic.label)}** won alongside the ${
                  !interaction.client.activeEvents.has(`christmas`)
                    ? ucWords(wwRoles.werewolf.label)
                    : `Krampus`
                }!`,
              );
            }

            if (theGame.playerRoles[player] == `half-blood`) {
              winnerLine.push(
                `-# The **${ucWords(
                  wwRoles[`half-blood`].label,
                )}** won alongside the ${
                  !interaction.client.activeEvents.has(`christmas`)
                    ? ucWords(wwRoles.werewolf.label)
                    : `Krampus`
                }!`,
              );
            }
          }
        }
      } else if (
        Object.keys(theGame.playerRoles).every((player) =>
          villagerSide.includes(player),
        )
      ) {
        // 6. VILLAGER WIN
        const werehamsterInGame = Object.keys(theGame.playerRoles).find(
          (key) => theGame.playerRoles[key] == `werehamster`,
        );
        if (werehamsterInGame) {
          winnerLine.push(
            `### The ${wwRoles.werehamster.label.toUpperCase()} won!`,
          );

          winners = [werehamsterInGame];
        } else {
          winnerLine.push(
            `### Team ${
              !interaction.client.activeEvents.has(`christmas`)
                ? wwRoles.villager.plural.toUpperCase()
                : `ELF`
            } won!`,
          );
          for (const player of Object.keys(theGame.playerRoles)) {
            if (
              theGame.playerRoles[player] !== `werehamster` && // not werehamster
              theGame.playerRoles[player] !== `half-blood` // not halfblood
            ) {
              if (
                theGame.playerRoles[player] === `lunatic` &&
                theGame.roleAbilities.lunaticSide !== `villager`
              ) {
                // They didn't win
              } else {
                winners.push(player);
              }
            }
          }
        }
      }
    }
    // Check for winner

    if (winners.length >= 1 || nobodyWon) {
      // Game has ended

      if (winners.length >= 1) {
        // Only show if players remain
        winnerLine.push(``, `-# I will now reveal the winning players' roles:`);
        for (const playerId of winners) {
          // Update them to be a win

          if (theGame.playerRoles[playerId]) {
            const cursed =
              theGame.roleAbilities.cursedPlayer == playerId ? true : false;

            let roleLabel = wwRoles[theGame.playerRoles[playerId]].label;
            roleLabel =
              interaction.client.activeEvents.has(`christmas`) &&
              theGame.playerRoles[playerId] === `werewolf`
                ? `krampus`
                : roleLabel;
            roleLabel =
              interaction.client.activeEvents.has(`christmas`) &&
              theGame.playerRoles[playerId] === `villager`
                ? `elf`
                : roleLabel;
            let oldLabel = theGame.oldRoles[playerId]
              ? wwRoles[theGame.oldRoles[playerId]].label
              : null;
            oldLabel =
              oldLabel &&
              theGame.oldRoles[playerId] === `villager` &&
              interaction.client.activeEvents.has(`christmas`)
                ? `elf`
                : oldLabel;
            oldLabel =
              oldLabel &&
              theGame.oldRoles[playerId] === `werewolf` &&
              interaction.client.activeEvents.has(`christmas`)
                ? `krampus`
                : oldLabel;
            winnerLine.push(
              `- ${await displayUser(playerId, true)} - **${
                cursed ? `_cursed_ ` : ``
              }${ucWords(roleLabel)}${
                theGame.oldRoles[playerId]
                  ? ` (originally ` + ucWords(oldLabel) + `)`
                  : ``
              }**`,
            );
          }
        }

        if (winners.length !== Object.keys(theGame.playerRoles).length) {
          // There were players who did not win
          winnerLine.push(
            ``,
            `**There were also players who did not meet their winning goals:**`,
          );
          for (const [playerId, theirRole] of Object.entries(
            theGame.playerRoles,
          )) {
            if (!winners.includes(playerId)) {
              const cursed =
                theGame.roleAbilities.cursedPlayer == playerId ? true : false;

              winnerLine.push(
                `- ${await displayUser(playerId)} - **${
                  cursed ? `_cursed_ ` : ``
                }${ucWords(wwRoles[theirRole].label)}${
                  theGame.oldRoles[playerId]
                    ? ` (originally: ` +
                      ucWords(wwRoles[theGame.oldRoles[playerId]].label) +
                      `)`
                    : ``
                }**`,
              );
            }
          }
        }

        // If nobody won, then it was said in the title.

        const gameoverContainer = await gameOverContainer(
          interaction,
          winnerLine.join(`\n`),
        );
        // If hidden roles, show button so host can reveal roles?

        await interaction.channel.send({
          components: [gameoverContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        // It has been determined there is a winner
        theGame.winners = winners;
        // winners get the current night + 5 as points...
        for (let w = 0; w < theGame.winners.length; w++) {
          theGame.scores[theGame.winners[w]] = theGame.night + 5;
        }
        // now we go through the scores and make them sortable
        const sortable = [];
        for (let p = 0; p < Object.keys(theGame.scores).length; p++) {
          const player = Object.keys(theGame.scores)[p];
          sortable.push([player, theGame.scores[player]]);
        }

        if (winners.length === 1) {
          // Only 1 winner
          // eslint-disable-next-line no-unused-vars
          const [easterEgg, created] = await PlayerEasterEggs.findOrCreate({
            where: {
              user_id: winners[0],
              ee_name: `solo-ww`,
            },
          });

          if (created) {
            // They earned it
            const amount = await secretUnlocked(`solo-ww`, interaction);

            await giveCoin([winners[0]], amount, interaction.guild.id);
          }
        }

        endGame(interaction);

        // nothing more to do
      } else {
        // If nobody won, then it was said in the title.
        const gameoverContainer = await gameOverContainer(
          interaction,
          winnerLine.join(`\n`),
        );

        await interaction.channel.send({
          components: [gameoverContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        theGame.winners = winners;
        endGame(interaction);

        // nothing more to do
      }
    } else {
      startRound(); // continue round
    }
  };

  const processDeaths = async () => {
    if (theGame.recentDeaths.length < 1 || theGame.recentDeaths[0] == null) {
      theGame.voteSystem.nominees = {};
      theGame.voteSystem.votes = {};
      theGame.voteSystem.voteCount = {};

      startRound();
    } else {
      const thePlayer = theGame.recentDeaths[0];

      if (theGame.process >= Object.keys(deathProcessOrder).length) {
        // Reset the nights
        theGame.process = 0;
      } else {
        theGame.process = theGame.process + 1;
      }
      const roleNum = theGame.process; // Determine current action
      // We know there is a death at this point.

      const deathContainer = new ContainerBuilder().setAccentColor(
        LarryColours.game,
      );
      try {
        switch (deathProcessOrder[roleNum]) {
          case `wildcard`:
            if (!theGame.wildcardAdded) {
              await givePerk(`ww_wildcard`, thePlayer);
              // wildcards[interaction.channel.id] = thePlayer;

              theGame.wildcardAdded = true;
              const theWildcard = await displayUser(thePlayer);

              const wildcardContent = [
                `### 🃏 Wildcards!`,
                `-# The following player has been granted a wildcard and will be immune from first death next game:**`,
                `> ${theWildcard}`,
              ];
              if (theGame.wildcardPerk.length > 0) {
                const wildcardPings = [];
                for (const player of theGame.wildcardPerk) {
                  wildcardPings.push(await displayUser(player, false));
                }
                wildcardContent.push(
                  `-# The following player${theGame.wildcardPerk.length === 1 ? ` has` : `s have`} used a saved wildcard:**`,
                  `> ${wildcardPings.join(`, `)}`,
                );
              }
              deathContainer.addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(wildcardContent.join(`\n`)),
              );

              await interaction.channel.send({
                components: [deathContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              processDeaths();
            } else {
              processDeaths();
            }
            break;
          case `sheriff`:
            if (
              theGame.disableSheriff ||
              theGame.sheriff !== thePlayer ||
              Object.keys(theGame.playerRoles).length < 2
            ) {
              processDeaths();
            } else {
              deathContainer.setAccentColor(LarryColours.game);
              deathContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `The **${ucWords(
                        wwRoles.sheriff.label,
                      )}** has died and must select a successor...`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}sheriff.png`),
                  ),
              );

              const msg = await interaction.channel.send({
                components: [deathContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              if (Object.keys(theGame.playerRoles).length < 3) {
                // Only 2 players, make the other person sheriff.
                if (Object.keys(theGame.playerRoles).length < 2) {
                  processDeaths();
                } else {
                  theGame.sheriff =
                    thePlayer == Object.keys(theGame.playerRoles)[0]
                      ? Object.keys(theGame.playerRoles)[1]
                      : Object.keys(theGame.playerRoles)[0];

                  // We have the new sheriff, let everyone know.
                  const lastPlayer = await displayUser(theGame.sheriff);
                  deathContainer.components[0].components[0].setContent(
                    `The last player, ${lastPlayer} was automatically selected to be the **${ucWords(
                      wwRoles.sheriff.label,
                    )}**.\n${responseTexts.return.replace(
                      `{channel}`,
                      channelMention(interaction.channel.id),
                    )}`,
                  );

                  await sendUserMsg(thePlayer, {
                    components: [deathContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  deathContainer.components[0].components[0].setContent(
                    `${lastPlayer} has been selected as the new **${ucWords(
                      wwRoles.sheriff.label,
                    )}**.`,
                  );

                  await interaction.channel.send({
                    components: [deathContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });

                  msg.delete();
                  processDeaths();
                }
              } else {
                deathContainer.components[0].components[0].setContent(
                  `**${ucWords(
                    wwRoles.sheriff.label,
                  )}**, you have died. The community cannot be unprotected. You must select a replacement.`,
                );
                const selectMenu = await getPlayerSelect(2, [thePlayer]);
                deathContainer.addActionRowComponents((actionRow) =>
                  actionRow.setComponents(selectMenu),
                );

                const sheriffMsg = await sendUserMsg(thePlayer, {
                  components: [deathContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                theGame.collector = sheriffMsg.createMessageComponentCollector({
                  componentType: ComponentType.StringSelectMenu,
                  time: settings.timeToVote * 1000,
                  max: 1,
                });
                theGame.collector.on(`collect`, (wi) => {
                  theGame.sheriff =
                    wi.values[0] !== `nobody` ? wi.values[0] : ``;
                });
                theGame.collector.on(`end`, async () => {
                  if (theGame.sheriff == thePlayer || theGame.sheriff == ``) {
                    // no selection, pick random
                    deathContainer.components.pop();
                    deathContainer.setAccentColor(LarryColours.error);
                    deathContainer.components[0].components[0].setContent(
                      `${LarryEmoji.alarm} You ran out of time to select. One will be chosen at random.\n${responseTexts.return.replace(
                        `{channel}`,
                        channelMention(interaction.channel.id),
                      )}`,
                    );

                    await sheriffMsg.edit({
                      components: [deathContainer],
                    });
                    let newSheriff = Math.floor(
                      Math.random() * Object.keys(theGame.playerRoles).length,
                    );
                    while (
                      thePlayer == Object.keys(theGame.playerRoles)[newSheriff]
                    ) {
                      newSheriff = Math.floor(
                        Math.random() * Object.keys(theGame.playerRoles).length,
                      );
                    }
                    theGame.sheriff = Object.keys(theGame.playerRoles)[
                      newSheriff
                    ];
                    const displaySheriff = await displayUser(theGame.sheriff);
                    deathContainer.components[0].components[0].setContent(
                      `${displaySheriff} has been selected as the new **${ucWords(
                        wwRoles.sheriff.label,
                      )}**.`,
                    );
                    deathContainer.setAccentColor(LarryColours.game);

                    await interaction.channel.send({
                      components: [deathContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });

                    msg.delete();
                    processDeaths();
                  } else {
                    deathContainer.components.pop();
                    let displayPlayer = await displayUser(theGame.sheriff);
                    deathContainer.components[0].components[0].setContent(
                      `You selected ${displayPlayer} to be the **${ucWords(
                        wwRoles.sheriff.label,
                      )}**.\n${responseTexts.return.replace(
                        `{channel}`,
                        channelMention(interaction.channel.id),
                      )}`,
                    );

                    await sheriffMsg.edit({
                      components: [deathContainer],
                    });

                    displayPlayer = await displayUser(theGame.sheriff);
                    deathContainer.components[0].components[0].setContent(
                      `${displayPlayer} has been selected as the new **${ucWords(
                        wwRoles.sheriff.label,
                      )}**.`,
                    );

                    await interaction.channel.send({
                      components: [deathContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });

                    msg.delete();
                    processDeaths();
                  }
                });
              }
            }
            break;
          case `hunter`:
            if (
              theGame.playerRoles[thePlayer] != `hunter` ||
              Object.keys(theGame.playerRoles).length < 3
            ) {
              processDeaths(); // not a hunter or less than 3 players left. If 2 players left, hunter doesn't use ability.
            } else {
              deathContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `With their last ounce of strength, the **${ucWords(
                        wwRoles.hunter.label,
                      )}** tries to __${
                        wwRoles.hunter.ability
                      }__ to kill another player...`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}hunter.png`),
                  ),
              );

              await interaction.channel.send({
                components: [deathContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              deathContainer.components[0].components[0].setContent(
                `**${ucWords(
                  wwRoles.hunter.label,
                )}**, you have died. With your last ounce of strength you __${
                  wwRoles.hunter.ability
                }__ to kill another player.`,
              );
              const hunterMenu = await getPlayerSelect(2, [thePlayer]);
              deathContainer.addActionRowComponents((actionRow) =>
                actionRow.setComponents(hunterMenu),
              );

              const hunterMsg = await sendUserMsg(thePlayer, {
                components: [deathContainer],
                flags: MessageFlags.IsComponentsV2,
              });

              theGame.collector = hunterMsg.createMessageComponentCollector({
                max: 1,
                componentType: ComponentType.StringSelectMenu,
                time: settings.timeToVote * 1000,
              });
              let theSelected = ``;
              theGame.collector.on(`collect`, async (wi) => {
                theSelected = wi.values[0] !== `nobody` ? wi.values[0] : ``;
              });
              theGame.collector.on(`end`, async () => {
                if (!theSelected || theSelected == ``) {
                  // Nobody
                  deathContainer.components.pop();
                  deathContainer.setAccentColor(LarryColours.error);
                  deathContainer.components[0].components[0].setContent(
                    `${LarryEmoji.alarm} You ran out of time to select. Someone will be chosen at random.\n${responseTexts.return.replace(
                      `{channel}`,
                      channelMention(interaction.channel.id),
                    )}`,
                  );
                  hunterMsg.edit({
                    components: [deathContainer],
                  });
                  deathContainer.components[0].components[0].setContent(
                    `:sweat_smile: The ${ucWords(
                      wwRoles.hunter.label,
                    )} did not hit a target.`,
                  );

                  await interaction.channel.send({
                    components: [deathContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  processDeaths();
                } else {
                  const displaySelected = await displayUser(theSelected);
                  deathContainer.components[0].components[0].setContent(
                    `You selected ${displaySelected} to be killed.\n${responseTexts.return.replace(
                      `{channel}`,
                      channelMention(interaction.channel.id),
                    )}`,
                  );
                  await hunterMsg.edit({
                    flags: MessageFlags.IsComponentsV2,
                    components: [deathContainer],
                  });

                  if (theGame.roleAbilities.shamanProtected == theSelected) {
                    // they were a protected wolf, we kill nobody.
                    theGame.roleAbilities.shamanProtected = ``; // clear it

                    deathContainer.components[0].components[0].setContent(
                      `😅 The player hit by the ${ucWords(
                        wwRoles.hunter.label,
                      )} was protected and will not be killed.`,
                    );
                  } else {
                    if (!theGame.recentDeaths.includes(theSelected)) {
                      theGame.recentDeaths.push(theSelected);
                    }

                    deathContainer.components[0].components[0].setContent(
                      `The ${ucWords(
                        wwRoles.hunter.label,
                      )} selected ${displaySelected} the **${ucWords(
                        theGame.playerRoles[theSelected],
                      )}** to die with them.`,
                    );
                  }
                  await interaction.channel.send({
                    components: [deathContainer],
                    flags: MessageFlags.IsComponentsV2,
                  });
                  processDeaths();
                }
              });
            }

            break;
          case `knight`:
            if (
              theGame.playerRoles[thePlayer] !== `knight` || // They weren't knight
              theGame.daytime || // It was daytime
              theGame.roleAbilities.knightEffect // affect has already been applied.
            ) {
              processDeaths();
            } else {
              theGame.roleAbilities.knightEffect = true;
              deathContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(`The **${ucWords(wwRoles.knight.label)}** wounded one of the 
                **${ucWords(
                  wwRoles.werewolf.plural,
                )}** with their Rusty Sword before dying.`),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}knight.png`),
                  ),
              );

              await interaction.channel.send({
                components: [deathContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              processDeaths();
            }
            break;
          case `alphawolf`:
            if (theGame.disableAlpha || theGame.alphaWolf !== thePlayer) {
              processDeaths();
            } else {
              const theWolves = Object.keys(theGame.playerRoles).filter(
                (player) =>
                  settings.wwRoles.includes(theGame.playerRoles[player]) ||
                  theGame.roleAbilities.cursedPlayer == player,
              );
              if (theWolves.length < 2) {
                // one or none, clear the alpha and have none
                theGame.alphaWolf = ``;

                processDeaths();
              } else {
                await newAlphaWolf(false);

                processDeaths();
              }
            }
            break;
          case `werewolf`:
            if (
              !settings.wwRoles.includes(theGame.playerRoles[thePlayer]) || // they weren't a ww
              !Object.values(theGame.playerRoles).includes(`big bad wolf`) || // no big bad in game
              theGame.playerRoles[thePlayer] == `big bad wolf` // the player WAS big bad
            ) {
              processDeaths();
            } else {
              const bbwInGame = Object.keys(theGame.playerRoles).find(
                (key) => theGame.playerRoles[key] == `big bad wolf`,
              );
              deathContainer.setAccentColor(LarryColours.error);
              deathContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `A ${
                        !interaction.client.activeEvents.has(`christmas`)
                          ? ucWords(wwRoles.werewolf.label)
                          : `Krampus`
                      } has died. You have lost your ability.`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}bigbadwolf.png`),
                  ),
              );

              theGame.roleAbilities.bigBadWolfEnabled = false;

              await sendUserMsg(bbwInGame, {
                components: [deathContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              processDeaths();
            }

            break;
          case `wild child`:
            if (
              !Object.values(theGame.playerRoles).includes(`wild child`) ||
              theGame.roleAbilities.wildChildIdol != thePlayer
            ) {
              processDeaths();
            } else {
              /* If it was the idol who died, Wild Child changes to WW */
              const wildChild = Object.keys(theGame.playerRoles).find(
                (key) => theGame.playerRoles[key] == `wild child`,
              );
              theGame.playerRoles[wildChild] = `werewolf`;
              theGame.oldRoles[wildChild] = `wild child`;
              deathContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `Your idol has died. Your role has changed to **${ucWords(
                        !interaction.client.activeEvents.has(`christmas`)
                          ? wwRoles.werewolf.label
                          : `krampus`,
                      )}**.\n${wwRoles.werewolf.description}.\n${channelMention(
                        interaction.channel.id,
                      )}`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}werewolf.png`),
                  ),
              );

              await sendUserMsg(wildChild, {
                components: [deathContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              processDeaths();
            }
            break;
          case `the old`:
            if (theGame.playerRoles[thePlayer] !== `the old`) {
              processDeaths();
            } else {
              deathContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `**${ucWords(
                        wwRoles[`the old`].label,
                      )}** has died. You are now an ordinary **${
                        !interaction.client.activeEvents.has(`christmas`)
                          ? wwRoles.villager.label
                          : `elf`
                      }** 😢`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}wiseelder.png`),
                  ),
              );
              for (const thisPlayerId of Object.keys(theGame.playerRoles)) {
                const thisRole = theGame.playerRoles[thisPlayerId];
                if (thisRole && !settings.wwRoles.includes(thisRole)) {
                  // The player was not a wolf, they lose their power
                  if (
                    theGame.playerRoles[thisPlayerId] != `villager` &&
                    !theGame.recentDeaths.includes(thisPlayerId)
                  ) {
                    theGame.oldRoles[thisPlayerId] =
                      theGame.playerRoles[thisPlayerId];
                    theGame.playerRoles[thisPlayerId] = `villager`;

                    await sendUserMsg(thisPlayerId, {
                      components: [deathContainer],
                      flags: MessageFlags.IsComponentsV2,
                    });
                  }
                }
              }
              processDeaths();
            }
            break;
          case `war veteran`:
            if (
              theGame.playerRoles[thePlayer] == `war veteran` &&
              theGame.daytime
            ) {
              /* the war veteran died during day. shoot a villager. */
              let randomVillagerNo = Math.floor(
                Math.random() * Object.keys(theGame.playerRoles).length,
              );

              let randomVillager = Object.keys(theGame.playerRoles)[
                randomVillagerNo
              ];
              const randomLovers = await getLovers(thePlayer);

              while (
                theGame.recentDeaths.includes(randomVillager) && // stop repeat if they're not dead
                Object.keys(theGame.playerRoles).length > 0 && // stop repeat if less than 0
                Object.keys(theGame.playerRoles).length !=
                  randomLovers.length && // stop repeat if the lovers length is the same
                randomLovers.includes(randomVillager) // stop repeat if the selected is not a lover
              ) {
                // Repeat incase they're already dead
                randomVillagerNo = Math.floor(
                  Math.random() * Object.keys(theGame.playerRoles).length,
                );
                randomVillager = Object.keys(theGame.playerRoles)[
                  randomVillagerNo
                ];
              }
              theGame.recentDeaths.push(randomVillager);

              const extraDeath = await displayUser(randomVillager);
              deathContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `The **${ucWords(
                        wwRoles[`war veteran`].label,
                      )}** was lynched by the community. A random ${ucWords(
                        wwRoles[theGame.playerRoles[randomVillager]].label,
                      )}, ${extraDeath} was killed.`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(`${imgBaseUrl}warveteran.png`),
                  ),
              );

              await interaction.channel.send({
                components: [deathContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              processDeaths();
            } else {
              processDeaths();
            }

            break;
          case `lovers`:
            const playerLovers = await getLovers(theGame.recentDeaths[0]);
            if (
              playerLovers &&
              playerLovers.length > 0 &&
              playerLovers.every((p) =>
                Object.keys(theGame.playerRoles).includes(p),
              )
            ) {
              // has a lover

              const loverList = [];
              for (const lId of playerLovers) {
                if (
                  Object.keys(theGame.playerRoles).includes(lId) &&
                  !theGame.recentDeaths.includes(lId)
                ) {
                  // Only send if the lover is alive
                  theGame.recentDeaths.push(lId);
                }

                if (
                  theGame.playerRoles[lId] &&
                  wwRoles[theGame.playerRoles[lId]].label
                ) {
                  loverList.push(
                    `${await displayUser(lId)} the **${ucWords(
                      wwRoles[theGame.playerRoles[lId]].label,
                    )}${
                      theGame.oldRoles[lId]
                        ? ` (originally ` +
                          ucWords(wwRoles[theGame.oldRoles[lId]].label) +
                          `)`
                        : ``
                    }**`,
                  );
                } else {
                  logger.warn(
                    `${channelMention(
                      interaction.channel.id,
                    )} - ${await displayUser(lId)} died as ${await displayUser(
                      theGame.recentDeaths[0],
                    )}'s lover but their role could not be determined.`,
                    `warning`,
                  );
                }
              }

              const displayLover = await displayUser(theGame.recentDeaths[0]);
              deathContainer.setAccentColor(LarryColours.LuminousVividPink);
              deathContainer.addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `:hearts: ${displayLover}'s lover${
                        playerLovers.length > 1 ? `s` : ``
                      }, could not live on and also died...\n${loverList.join(
                        `\n`,
                      )}`,
                    ),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(
                      `https://cdn.discordapp.com/emojis/1413445102025572422.gif`,
                    ),
                  ),
              );

              await interaction.channel.send({
                components: [deathContainer],
                flags: MessageFlags.IsComponentsV2,
              });
              processDeaths();
            } else {
              processDeaths();
            }

            break;
          case `end`:
            if (settings.wwRoles.includes(theGame.playerRoles[thePlayer])) {
              // They were a wolf
              theGame.dead.wolves[thePlayer] = theGame.playerRoles[thePlayer];
            } else {
              theGame.dead.villagers[thePlayer] =
                theGame.playerRoles[thePlayer];
            }
            theGame.recentDeaths.splice(0, 1); // Remove from recent deaths
            delete theGame.playerRoles[thePlayer]; // Remove from alive players
            theGame.scores[thePlayer] = theGame.night;
            deathContainer.setAccentColor(LarryColours.game);
            deathContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `### 😭 You have died!\n **Please do not communicate with other players until the end of the game.\n**${channelMention(
                  interaction.channel.id,
                )}`,
              ),
            );

            await sendUserMsg(thePlayer, {
              flags: MessageFlags.IsComponentsV2,
              components: [deathContainer],
            });
            theGame.process = -1; // reset back to

            processDeaths();

            break;
          default:
        }
      } catch (e) {
        logger.error(e);
        interaction.channel.send(LarryMessages.gameCrash);
        endGame(interaction);
      }
    }
  };

  const newAlphaWolf = async (start = false) => {
    const theWolves = Object.keys(theGame.playerRoles).filter(
      (player) =>
        settings.wwRoles.includes(theGame.playerRoles[player]) ||
        theGame.roleAbilities.cursedPlayer == player,
    );
    let alphaNo = Math.floor(Math.random() * theWolves.length);
    if (!start) {
      while (theGame.recentDeaths.includes(theWolves[alphaNo])) {
        // Keep looping if the selected person is dead
        alphaNo = Math.floor(Math.random() * theWolves.length);
      }
    }
    theGame.alphaWolf = theWolves[alphaNo];
    const mentionWolves = [];

    for (const playerId of theWolves) {
      mentionWolves.push(await displayUser(playerId));
    }

    const welcomeMsg = !start
      ? `The ALPHA has died!`
      : `${mentionWolves.join(
          `, `,
        )}, you can now talk to eachother in this chat. Messages you send here I will send to the rest of the group.`;

    const newAlpha = await displayUser(theGame.alphaWolf);
    const alphaContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `${welcomeMsg}\n${newAlpha} has been randomly selected as the new **ALPHA ${wwRoles.werewolf.label.toUpperCase()}**. Their vote will break all ties.\n${responseTexts.return.replace(
            `{channel}`,
            channelMention(interaction.channel.id),
          )}`,
        ),
      );

    await wwMsg(interaction, {
      flags: MessageFlags.IsComponentsV2,
      components: [alphaContainer],
    });
  };

  const sendAwakenMessage = async () => {
    const role = orderOfPlay[theGame.awaken];

    let label = wwRoles[role].plural
      ? ucWords(wwRoles[role].plural)
      : ucWords(wwRoles[role].label);
    label =
      interaction.client.activeEvents.has(`christmas`) && role === `werewolf`
        ? `Krampus`
        : label;
    const theDescription = [
      `**${label}** awaken and check your [Direct Messages (DMs)](https://discordapp.com/channels/@me/).`,
    ];
    const roleEmbed = new ContainerBuilder()

      .setAccentColor(
        role !== `maid` ? LarryColours.DarkBlue : LarryColours.Yellow,
      ) // Maid happens during the day
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(theDescription.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(`${imgBaseUrl}${role.replaceAll(` `, ``)}.png`),
          ),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`role_info_${role.replaceAll(` `, `_`)}`)
            .setLabel(`What is this role?`)
            .setStyle(ButtonStyle.Secondary),
        ),
      );
    const channelMsg = await interaction.channel.send({
      components: [roleEmbed],
      flags: MessageFlags.IsComponentsV2,
    });

    const collector = await channelMsg.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: settings.timeForActions * 1000,
    });

    collector.on(`collect`, async (h) => {
      let role = h.customId.replace(`role_info_`, ``);
      role = role.replaceAll(`_`, ` `);

      if (role && wwRoles[role]) {
        const helpContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `**${wwRoles[role].label}**\n> -# ${wwRoles[role].description}`,
                ),
              )
              .setThumbnailAccessory((thumbnail) =>
                thumbnail.setURL(
                  `${imgBaseUrl}${role.replaceAll(` `, ``)}.png`,
                ),
              ),
          );
        await h.reply({
          components: [helpContainer],
          flags: [MessageFlags.Ephemeral, MessageFlags.IsComponentsV2],
        });
      } else {
        await h.reply({
          content: `No help available`,
          flags: MessageFlags.Ephemeral,
        });
      }
    });

    /*
    await setTimeout(() => {
      channelMsg.delete();
    }, theGame.timeForActions * 1000);
    */
  };

  /* START OF GAME */

  const introText = [
    ` A small aircraft is returning to the U.S. from Cozumel late at Night, when it encounters a fierce, unexpected storm, and is forced down into the Gulf of Mexico.`,
    ` The plane crashes near a small island, and the passengers manage to swim to the tiny body of land. Taking shelter in a small cave near the shore, most of the survivors are unharmed, but one is gravely wounded from the crash. Delirious with pain, the injured man moans incoherently, "...on the plane...","...vicious!...", "...only at Night...", "...kill us all...", "...Werewolf!...", then falls unconscious. Unable to help the man, the exhausted survivors eventually fall asleep beneath the thundering skies.`,
    ` In the morning, as the storm begins to clear, the survivors are horrified to discover that the injured man has been murdered - savagely torn limb from limb, as if by awild animal! Recalling the stranger's warnings, the remaining passengers come to the shocking conclusion that his words were more than just deranged rambling. At least one of them, maybe more, is a Werewolf - transforming at Night into a half-man, half-wolf monstrosity driven by an instinctive urge to kill.`,
    ` With no idea how long it will be until they are rescued, the fearful survivors make a chilling pact. Until the Night killings stop, they agree to hold adrum-head trial each Day and execute the one among them they deem most likely to be a Werewolf.`,
    ` Will mob justice find and eliminate the threat lurking in their midst, or will the craft Werewolf elude discovery long enough to massacre the rest of the stranded Humans? Will anyone survive the curse of the Werewolf?...`,
  ];
  const setupContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.DarkNavy)
    .addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `### ${LarryEmoji.loading} Assigning Roles...\nCheck your Direct Messages (DMs) for your role and it's description`,
          ),
        )
        .setButtonAccessory((button) =>
          button
            .setLabel(`Check DMs`)
            .setStyle(ButtonStyle.Link)
            .setURL(`https://discordapp.com/channels/@me/`),
        ),
    )
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(`>>> -# _${introText.join(`_\n-# _`)}_`),
    );

  await interaction.channel.send({
    components: [setupContainer],
    flags: MessageFlags.IsComponentsV2,
  });

  // Send a test message incase DMs are off
  const welcomeContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.game)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `**Welcome to ${
          !interaction.client.activeEvents.has(`christmas`)
            ? ucWords(wwRoles.werewolf.label)
            : `Krampus`
        }!**\nYour role will be sent in a moment.`,
      ),
    );

  for (const userId of theGame.players) {
    await sendUserMsg(userId, {
      components: [welcomeContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  }

  // Classic mode will do in this order. Default is randomised.
  // If within 1 week of valentines day, make sure there is a secret admirer and amor

  const rolesToUse =
    !interaction.options ||
    !interaction.options.getBoolean(`disable_random_roles`) ||
    interaction.options.getBoolean(`disable_random_roles`) !== true
      ? shuffle(playerRoles)
      : playerRoles; // Shuffle if not classic mode
  const addWolf = false;
  const addSanta = !interaction.client.activeEvents.has(`christmas`)
    ? false
    : true;
  while (theGame.players.length !== rolesToUse.length) {
    if (theGame.players.length > rolesToUse.length) {
      rolesToUse.push(addWolf ? `werewolf` : `villager`);
      // There are more players than roles, we will add more wolves and villagers
    } else if (theGame.players.length < rolesToUse.length) {
      // Remove any roles which exceed the number of players
      const amountToRemove = rolesToUse.length - theGame.players.length;
      rolesToUse.splice(amountToRemove * -1, amountToRemove);
    }
  }

  // RolesToUse should match number of players.

  // If there is no WW, we replace any non-villager for WW until we have at least 1,
  // We don't count special wolves. we always want at least 1 normal ww.
  if (!rolesToUse.includes(`werewolf`)) {
    const toChange = rolesToUse.find((r) => r !== `villager`); // Don't change any villagers
    rolesToUse[rolesToUse.indexOf(toChange)] = `werewolf`;
  }

  if (!rolesToUse.includes(`villager`)) {
    const toChange = rolesToUse.find((r) => r !== `werewolf`);

    rolesToUse[rolesToUse.indexOf(toChange)] = `villager`;
  }

  if (addSanta) {
    // replace first non-wolf with santa
    // if 2nd non-wolf, replace with rudolph
    let toChange = rolesToUse.find((r) => r !== `werewolf`);

    rolesToUse[rolesToUse.indexOf(toChange)] = `santa`;
    toChange = rolesToUse.find((r) => r !== `werewolf` && r !== `santa`);
    if (toChange) {
      rolesToUse[rolesToUse.indexOf(toChange)] = `rudolph`;
    }
    const valContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.Green)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `### Happy Holidays!\nThe Krampus have taken over.`,
        ),
      );

    await interaction.channel.send({
      components: [valContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  }

  // If its valentines week, make sure amor and secret admirer are included.

  if (theGame.includeLovers) {
    // It's valentines week!
    const valContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.LuminousVividPink)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `### Happy Valentines!\nThere will be even more love in the air.`,
        ),
      );

    await interaction.channel.send({
      components: [valContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    let r = rolesToUse.length - 1;
    while (!rolesToUse.includes(`amor`) && r >= 0) {
      // Amor is removed, lets add it as either last or second last

      if (
        rolesToUse[r] !== `secretadmirer` &&
        rolesToUse[r] !== `werewolf` &&
        rolesToUse[r] !== `villager`
      ) {
        rolesToUse[r] = `amor`;
      }
      r--;
    }

    r = rolesToUse.length - 1;
    while (!rolesToUse.includes(`secretadmirer`) && r >= 0) {
      // Admirer is removed, lets add it as either last or second last
      if (
        rolesToUse[r] !== `amor` &&
        rolesToUse[r] !== `werewolf` &&
        rolesToUse[r] !== `villager`
      ) {
        rolesToUse[r] = `secretadmirer`;
      }
      r--;
    }

    for (let l = 0; l < theGame.players.length; l++) {
      const first = theGame.players[l];
      l++;
      const second = theGame.players[l] ? theGame.players[l] : ``;

      if (second != ``) {
        theGame.couples.push([first, second]);
      } else {
        // Send anyone loverless a message
        const noLoverContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.LuminousVividPink)

          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(`💔 You have no lover. How tragic.`),
          );

        await sendUserMsg(first, {
          components: [noLoverContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      }
    }

    // Lovers have been created
    // Now we send all couples their lovers
    for (const couple of theGame.couples) {
      const displayCouple = [
        await displayUser(couple[0]),
        await displayUser(couple[1]),
      ];
      const coupleContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.LuminousVividPink)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `💕 ${displayCouple[0]} and ${displayCouple[1]} you are lovers. Together you must try win.`,
          ),
        );

      await sendUserMsg(couple[0], {
        components: [coupleContainer],
        flags: MessageFlags.IsComponentsV2,
      });
      await sendUserMsg(couple[1], {
        components: [coupleContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    }
  }

  // If there are less than 2 siblings, change to villager
  // If there are less than 2 cousins, change to villager
  const counts = {};

  rolesToUse.forEach((role, key) => {
    if (!counts[role]) counts[role] = [];
    counts[role].push(key);
  });

  for (let r = 0; r < rolesToUse.length; r++) {
    if (
      rolesToUse[r] == `sibling` &&
      rolesToUse.filter((role) => role == `sibling`).length < 2
    ) {
      rolesToUse[r] = `villager`;
    }
    if (
      rolesToUse[r] == `cousin` &&
      rolesToUse.filter((role) => role == `cousin`).length < 2
    ) {
      rolesToUse[r] = `villager`;
    }
  }

  let characterId = 0;
  for (const playerId of theGame.players) {
    const playerContainer = new ContainerBuilder().setAccentColor(
      LarryColours.game,
    );
    let theRole = rolesToUse[characterId];
    if (!wwRoles[theRole]) {
      logger.warn(`Missing WW role: ${theRole}`);
    } else {
      if (
        interaction.options &&
        interaction.options.getBoolean(`huntergame`) &&
        interaction.options.getBoolean(`huntergame`) == true
      ) {
        // If hunter game, all non-wolf roles are hunter, all other roles are werewolf
        theRole = settings.wwRoles.includes(theRole) ? `werewolf` : `hunter`;
      }
      theGame.playerRoles[playerId] = theRole; // Assign role ONLY

      const roleDescription = [
        `You are a **${ucWords(wwRoles[theRole].label)}**`,
        ``,
        wwRoles[theRole].description,
        ``,
        responseTexts.return.replace(
          `{channel}`,
          channelMention(interaction.channel.id),
        ),
      ];

      playerContainer.addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(roleDescription.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(`${imgBaseUrl}${theRole.replaceAll(` `, ``)}.png`),
          ),
      );

      if (theRole == `sibling`) {
        const siblingText = [];
        for (const s of Object.keys(theGame.playerRoles).filter(
          (p) => theGame.playerRoles[p] == `sibling`,
        )) {
          siblingText.push(await displayUser(s));
        }
        playerContainer.addSeparatorComponents((separator) => separator);
        playerContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **Your siblings:**\n>>> - ${siblingText.join(`\n- `)}`,
          ),
        );
      } else if (theRole == `cousin`) {
        const siblingText = [];
        for (const s of Object.keys(theGame.playerRoles).filter(
          (p) => theGame.playerRoles[p] == `cousin`,
        )) {
          siblingText.push(await displayUser(s));
        }
        playerContainer.addSeparatorComponents((separator) => separator);
        playerContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **Your cousins:**\n>>> - ${siblingText.join(`\n- `)}`,
          ),
        );
      }
      await sendUserMsg(playerId, {
        components: [playerContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    }
    characterId++;
  }
  // Roles set and DMs sent.

  /* If there is a superspreader, infect them */
  const superspreaderInGame = Object.keys(theGame.playerRoles).find(
    (key) => theGame.playerRoles[key] == `superspreader`,
  );
  if (superspreaderInGame) {
    theGame.roleAbilities.superspreaderInfected.push(superspreaderInGame);
  }

  /* If there is a flute, enchant them */
  const bardInGame = Object.keys(theGame.playerRoles).find(
    (key) => theGame.playerRoles[key] == `bard`,
  );
  if (bardInGame) theGame.roleAbilities.bardEnchanted.push(bardInGame);

  // Send message of roles in game with select menu to get info
  const uniqueRoles = [];
  const roleMenu = new StringSelectMenuBuilder()
    .setCustomId(`role_info`)
    .setPlaceholder(`View a role`);
  for (const role of Object.values(theGame.playerRoles)) {
    let label = wwRoles[role].label;
    label =
      interaction.client.activeEvents.has(`christmas`) && role === `werewolf`
        ? `Krampus`
        : label;
    label =
      interaction.client.activeEvents.has(`christmas`) && role === `villager`
        ? `Elf`
        : label;
    if (!uniqueRoles.includes(role)) {
      uniqueRoles.push(role);
      roleMenu.addOptions(
        new StringSelectMenuOptionBuilder().setLabel(label).setValue(role),
      );
    }
  }

  const roleInGameMsg = new ContainerBuilder()
    .setAccentColor(LarryColours.DarkNavy)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `-# **Roles in game**\n${uniqueRoles
          .map((r) => {
            let label = wwRoles[r].label;
            label =
              interaction.client.activeEvents.has(`christmas`) &&
              r === `werewolf`
                ? `Krampus`
                : label;
            label =
              interaction.client.activeEvents.has(`christmas`) &&
              r === `villager`
                ? `Elf`
                : label;
            return `> - ${label}`;
          })
          .join(`\n`)}\n-# _Use the menu below to see role information_`,
      ),
    )
    .addActionRowComponents((actionRow) => actionRow.setComponents(roleMenu));

  const theRIGmsg = await interaction.channel.send({
    components: [roleInGameMsg],
    flags: MessageFlags.IsComponentsV2,
  });

  // collector
  const rigCollector = await theRIGmsg.createMessageComponentCollector({
    componentType: ComponentType.StringSelect,
    time: 30000,
  });

  rigCollector.on(`collect`, async (h) => {
    let role = h.values[0].replace(`role_info_`, ``);
    role = role.replaceAll(`_`, ` `);

    if (role && wwRoles[role]) {
      let roleLabel = wwRoles[role].label;
      roleLabel =
        interaction.client.activeEvents.has(`christmas`) && role === `werewolf`
          ? `Krampus`
          : roleLabel;
      roleLabel =
        interaction.client.activeEvents.has(`christmas`) && role === `villager`
          ? `Elf`
          : roleLabel;

      await h.reply({
        content: `**${roleLabel}**\n> -# ${wwRoles[role].description}`,
        flags: MessageFlags.Ephemeral,
      });
    } else {
      await h.reply({
        content: `No help available`,
        flags: MessageFlags.Ephemeral,
      });
    }
  });

  rigCollector.on(`end`, () => {
    roleInGameMsg.components.pop();
    theRIGmsg.edit({ components: [roleInGameMsg] });
  });

  /* Define & Notify of Sheriff */
  if (!theGame.disableSheriff) {
    const sheriffNo = Math.floor(Math.random() * theGame.players.length);
    theGame.sheriff = theGame.players[sheriffNo];
    const sheriffDescription = [
      `You have been randomly selected as the **${wwRoles.sheriff.label}**. Your vote will break all ties.`,
      ``,
      responseTexts.return.replace(
        `{channel}`,
        channelMention(interaction.channel.id),
      ),
    ];

    const sheriffEmbed = new ContainerBuilder()
      .setAccentColor(LarryColours.Blue)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(sheriffDescription.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(`${imgBaseUrl}sheriff.png`),
          ),
      );

    await sendUserMsg(theGame.sheriff, {
      components: [sheriffEmbed],
      flags: MessageFlags.IsComponentsV2,
    });

    sheriffEmbed.components.pop();
    const sheriffDisplay = await displayUser(theGame.sheriff, true);
    sheriffEmbed.addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `${sheriffDisplay} has been chosen at random to be the **${
              wwRoles.sheriff.label
            }**. They will have the deciding vote.\n\n-# _Remember, anyone can be sheriff. Even werewolves!_`,
          ),
        )
        .setThumbnailAccessory((thumbnail) =>
          thumbnail.setURL(`${imgBaseUrl}sheriff.png`),
        ),
    );

    await interaction.channel.send({
      components: [sheriffEmbed],
      flags: MessageFlags.IsComponentsV2,
    });

    theGame.awaken = -1;
    theGame.process = -1;

    startRound();
  } else {
    theGame.awaken = -1;
    theGame.process = -1;

    startRound();
  }
};

// Each round commences at nighttime, concludes at the end of daytime

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`ww`)
    .setDescription(`The game of Werewolf`)
    .setContexts(0)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`How many minutes before game starts?`)
        .setRequired(false),
    )
    .addIntegerOption((option) =>
      option
        .setName(`max_players`)
        .setMinValue(2)
        .setDescription(
          `Maximum number of players which can join (can not exceed any default)`,
        )
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`lovers`)
        .setDescription(
          `Give players lovers - when their lover dies, so do they (default FALSE)`,
        )
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`huntergame`)
        .setDescription(
          `Hunters vs Wolves only - voids random_roles option. (default FALSE)`,
        )
        .setRequired(false),
    )

    .addBooleanOption((option) =>
      option
        .setName(`disable_random_roles`)
        .setDescription(`Disable randomising the roles (default FALSE)`)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`hide_roles`)
        .setDescription(`Hide player roles until end (default false)`)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`ghosts`)
        .setDescription(
          `Dead players return as ghosts who can nominate but not vote (default false)`,
        )
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`disable_sheriff`)
        .setDescription(
          `Disable sheriff so nobody dies on vote tie (default false)`,
        )
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName(`disable_alpha`)
        .setDescription(
          `Disable alpha wolf so nobody dies on vote tie (default false)`,
        )
        .setRequired(false),
    ),
  async execute(interaction) {
    sendHostMsg(interaction, startGame, {
      lovers:
        interaction.options && interaction.options.getBoolean(`lovers`)
          ? true
          : false,
      huntergame:
        interaction.options && interaction.options.getBoolean(`huntergame`)
          ? true
          : false,
      disable_random_roles:
        interaction.options &&
        interaction.options.getBoolean(`disable_random_roles`)
          ? true
          : false,
      hidden_roles:
        interaction.options && interaction.options.getBoolean(`hide_roles`)
          ? interaction.options.getBoolean(`hide_roles`)
          : false,
      ghosts:
        interaction.options && interaction.options.getBoolean(`ghosts`)
          ? interaction.options.getBoolean(`ghosts`)
          : false,
      disable_sheriff:
        interaction.options && interaction.options.getBoolean(`disable_sheriff`)
          ? interaction.options.getBoolean(`disable_sheriff`)
          : false,
      disable_alpha:
        interaction.options && interaction.options.getBoolean(`disable_alpha`)
          ? interaction.options.getBoolean(`disable_alpha`)
          : false,
    });
  },

  wwMsg: wwMsg,
};
