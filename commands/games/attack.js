/*
 * DICE ATTACK!
 *
 * - everyone joins
 * - Shuffle players
 * - Start with player 0 v 1
 * - player 0 rolls 3 dice, player 1 rolls 2
 * - winner stays on and plays against player 3, loser loses a life
 * - lose 3 lives and you're out
 * - when only 1 person remains they win.
 */

const { SlashCommandBuilder, ContainerBuilder, MessageFlags } = require(
  `discord.js`,
);

const {
  shuffle,
  displayUser,
  endGame,
  sendHostMsg,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);

const { LarryColours, LarryEmoji } = require("data/LarryImports");
const { getPerks } = require("inc/perksManager");

const startRound = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  theGame.battleNum = theGame.battleNum + 1;
  // Mix up the players
  const roundPlayers = shuffle(
    theGame.players.filter((k) => theGame.lostLives[k] < theGame.totalLives),
  );

  if (roundPlayers.length <= 1) {
    // It is game over
    const contentText = `### Game Over!\n${
      roundPlayers.length == 1
        ? `Our winner is...\n### ${await displayUser(roundPlayers[0], true)}!`
        : `No winners this time.`
    }`;
    const gameoverContainer = await gameOverContainer(interaction, contentText);

    await interaction.channel.send({
      components: [gameoverContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    theGame.winners = roundPlayers.length == 1 ? [roundPlayers[0]] : [];
    // For ELO, winner gets 1, everyone else gets 0;
    const scores = [];
    for (let p = 0; p < theGame.players.length; p++) {
      if (p == roundPlayers[0]) {
        scores.push([p, 1]);
      } else {
        scores.push([p, 0]);
      }
    }
    scores.sort(function (a, b) {
      return a[1] - b[1];
    });

    endGame(interaction);
  } else {
    // We get the attacker from all players, but defender just from the current players
    theGame.currentAttacker =
      theGame.currentAttacker + 1 >= theGame.players.length
        ? 0
        : theGame.currentAttacker + 1;
    let attacker = theGame.players[theGame.currentAttacker];
    while (!roundPlayers.includes(attacker)) {
      // If the attacker isn't in the game, we need to get a new one
      theGame.currentAttacker =
        theGame.currentAttacker + 1 >= theGame.players.length
          ? 0
          : theGame.currentAttacker + 1;
      attacker = theGame.players[theGame.currentAttacker];
    }

    let defenderNumber = Math.floor(Math.random() * roundPlayers.length);
    let defender = roundPlayers[defenderNumber];
    while (defender == attacker) {
      defenderNumber = Math.floor(Math.random() * roundPlayers.length);
      defender = roundPlayers[defenderNumber];
    }

    const dice = [
      LarryEmoji.d1,
      LarryEmoji.d2,
      LarryEmoji.d3,
      LarryEmoji.d4,
      LarryEmoji.d5,
      LarryEmoji.d6,
    ];

    // Attacker can only attack up to 3 or number of lives (the higher)
    const attackerDice = [];
    const attackerDiceDisplay = [];
    const attackerDiceCount =
      theGame.totalLives - theGame.lostLives[attacker] > 3
        ? 3
        : theGame.totalLives - theGame.lostLives[attacker];
    while (attackerDice.length < attackerDiceCount) {
      attackerDice.push(Math.floor(Math.random() * dice.length));
      attackerDiceDisplay.push(LarryEmoji.dice_roll);
    }
    attackerDice.sort((a, b) => b - a); // Sort from high to low
    // Defender can only defend up to 2 or number of lives (the higher)
    const defenderDice = [];
    const defenderDiceDisplay = [];
    const defenderDiceCount =
      theGame.totalLives - theGame.lostLives[defender] > 1 ? 2 : 1;
    while (defenderDice.length < defenderDiceCount) {
      defenderDice.push(Math.floor(Math.random() * dice.length));
      defenderDiceDisplay.push(LarryEmoji.dice_roll);
    }
    defenderDice.sort((a, b) => b - a); // Sort from high to low

    const dUser = await interaction.client.users.fetch(defender);
    const aUser = await interaction.client.users.fetch(attacker);
    const aDisplay = await displayUser(attacker, false);
    const dDisplay = await displayUser(defender, false);

    const attackerText = [
      `### Attacker:\n${aDisplay} (${
        theGame.totalLives - theGame.lostLives[attacker]
      } ${
        theGame.totalLives - theGame.lostLives[attacker] != 1 ? `lives` : `life`
      }${!theGame.bonusLives.includes(attacker) ? `` : ` inc. 1 bonus`})`,
      `> # ${attackerDiceDisplay.join(` `)}`,
    ];
    const defenderText = [
      `### Defender:\n${dDisplay} (${
        theGame.totalLives - theGame.lostLives[defender]
      } ${
        theGame.totalLives - theGame.lostLives[defender] != 1 ? `lives` : `life`
      }${!theGame.bonusLives.includes(attacker) ? `` : `inc. 1 bonus`})`,
      `> # ${defenderDiceDisplay.join(` `)}`,
    ];
    const roundContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `-# **Battle ${theGame.battleNum}** (${roundPlayers.length} player${roundPlayers.length === 1 ? `` : `s`} remain)`,
        ),
      )
      .addSeparatorComponents((separator) => separator)
      .addSectionComponents((section) =>
        section

          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(attackerText.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail
              .setDescription(
                !aUser.displayName ? aUser.username : aUser.displayName,
              )
              .setURL(aUser.displayAvatarURL()),
          ),
      )
      .addSectionComponents((section) =>
        section

          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(defenderText.join(`\n`)),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail
              .setDescription(dUser.displayName)
              .setURL(dUser.displayAvatarURL()),
          ),
      )

      .addSeparatorComponents((separator) => separator);

    // send message
    // edit each attacker dice
    // edit each defender dice
    // add result

    const resultMsg = await interaction.channel.send({
      components: [roundContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    const totalAttacks = attackerDiceDisplay.length;
    let attackNum = 0;
    const totalDefends = defenderDiceDisplay.length;
    let defendNum = 0;

    const doEditAttacker = async () => {
      attackerDiceDisplay[attackNum] = dice[attackerDice[attackNum]];
      attackerText[1] = `> # ${attackerDiceDisplay.join(` `)}`;
      roundContainer.components[2].components[0].setContent(
        attackerText.join(`\n`),
      );
      await resultMsg.edit({ components: [roundContainer] });
      if (attackNum >= totalAttacks - 1) {
        setTimeout(doEditDefender, 250);
      } else {
        attackNum++;
        setTimeout(doEditAttacker, 250);
      }
    };
    const doEditDefender = async () => {
      defenderDiceDisplay[defendNum] = dice[defenderDice[defendNum]];
      defenderText[1] = `> # ${defenderDiceDisplay.join(` `)}`;
      roundContainer.components[3].components[0].setContent(
        defenderText.join(`\n`),
      );
      await resultMsg.edit({ components: [roundContainer] });
      if (defendNum >= totalDefends - 1) {
        setTimeout(addResults, 250);
      } else {
        defendNum++;
        setTimeout(doEditDefender, 250);
      }
    };
    const addResults = async () => {
      const lines = [`-# **Results:**`];
      let lostLives = 0;
      if (defenderDice[0] < attackerDice[0]) {
        lostLives++;
        lines.push(
          `> ${LarryEmoji.swords} ${await displayUser(attacker)} (${
            dice[attackerDice[0]]
          }) **attacked** ${await displayUser(defender)} (${dice[defenderDice[0]]})`,
        );
      } else {
        lines.push(
          `> ${LarryEmoji.shield} ${await displayUser(defender)} (${
            dice[defenderDice[0]]
          }) **blocked** ${await displayUser(attacker)} (${dice[attackerDice[0]]})`,
        );
      }

      if (defenderDice.length > 1) {
        // There is a second defender dice
        if (attackerDice.length < 2) {
          // no other attacker dice. Ignore.
          lines.push(
            `> ${LarryEmoji.cross} ${await displayUser(defender)} (${dice[defenderDice[1]]}) **ignored**.`,
          );
        } else {
          if (defenderDice[1] < attackerDice[1]) {
            lostLives++;
            lines.push(
              `> ${LarryEmoji.swords} ${await displayUser(attacker)} (${
                dice[attackerDice[1]]
              }) **attacked** ${await displayUser(defender)} (${dice[defenderDice[1]]})`,
            );
          } else {
            // it is a block
            lines.push(
              `> ${LarryEmoji.shield} ${await displayUser(defender)} (${
                dice[defenderDice[1]]
              }) **blocked** ${await displayUser(attacker)} (${dice[attackerDice[1]]})`,
            );
          }
          if (attackerDice[2]) {
            lines.push(
              `> ${LarryEmoji.cross} ${await displayUser(attacker)} (${dice[attackerDice[2]]}) **ignored**.`,
            );
          }
        }
      } else {
        // ignore the rest of the attacking dice
        lines.push(
          `> ${LarryEmoji.cross} ${await displayUser(attacker)} (${dice[attackerDice[1]]}${!attackerDice[2] ? `` : `, ` + dice[attackerDice[2]]}) **ignored**.`,
        );
      }
      /*
      if (defenderDice[1] && attackerDice[1]) {
        if (defenderDice[1] < attackerDice[1]) {
          lostLives++;
          lines.push(
            `> ${LarryEmoji.swords} ${await displayUser(attacker)} (${
              dice[attackerDice[1]]
            }) **attacked** ${await displayUser(defender)} (${dice[defenderDice[1]]})`,
          );
        } else {
          lines.push(
            `> ${LarryEmoji.shield} ${await displayUser(defender)} (${
              dice[defenderDice[1]]
            }) **blocked** ${await displayUser(attacker)} (${dice[attackerDice[1]]})`,
          );
        }
      } else if (!defenderDice[1] && attackerDice[1]) {
        //No other defender dice, but there is an attacker one
        lines.push(
          `> ${LarryEmoji.cross} ${await displayUser(attacker)} (${dice[attackerDice[1]]}) **ignored**.`,
        );
      }
      if (attackerDice[2]) {
        lines.push(
          `> ${LarryEmoji.cross} ${await displayUser(attacker)} (${dice[attackerDice[2]]}) **ignored**.`,
        );
      }
*/
      lines.push(
        `> ${LarryEmoji.skull} ${await displayUser(defender)} loses **${lostLives}** ${
          lostLives != 1 ? `lives` : `life`
        }`,
      );
      // let line = 0;
      roundContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(lines[0]),
      );

      const updateResult = async () => {
        roundContainer.components[5].setContent(lines.join(`\n`));

        await resultMsg.edit({ components: [roundContainer] });
        // if (line >= lines.length) {
        theGame.lostLives[defender] = theGame.lostLives[defender] + lostLives;

        if (theGame.lostLives[defender] >= theGame.totalLives) {
          const line = `### ${LarryEmoji.coffin} ${await displayUser(defender)} WAS ELIMINATED`;
          roundContainer.addSeparatorComponents((separator) => separator);
          roundContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(line),
          );
        }

        await resultMsg.edit({ components: [roundContainer] });

        theGame.timeout = setTimeout(startRound, 1000, interaction);
      };

      updateResult();
    };

    setTimeout(doEditAttacker, 250);
  }
};

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  theGame.currentAttacker = -1; // This will increase by 1 each time or reset to 0. Start at -1 as it will be increased first round
  // Defender will be random, sucks if the same person gets picked twice
  theGame.totalLives = 3;
  theGame.bonusLives = await getPerks(
    `attack_extra_life`,
    theGame.players,
    true,
  );
  theGame.battleNum = 0;
  theGame.lostLives = {}; // The number will increase, once it == totalLives, they're out.
  for (let p = 0; p < theGame.players.length; p++) {
    theGame.lostLives[theGame.players[p]] = !theGame.bonusLives.includes(
      theGame.players[p],
    )
      ? 0
      : -1;
  }

  startRound(interaction);
};

/* Start of command */
module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`attack`)
    .setDescription(`Start a Dice Attack battle.`)
    // .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(0)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)
        .setDescription(`How many minutes until game starts`)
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
    ),

  async execute(interaction) {
    await sendHostMsg(interaction, startGame);
  },
  startGame: startGame,
};
