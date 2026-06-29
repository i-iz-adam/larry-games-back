const {
  SlashCommandBuilder,
  ContainerBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  time,
  MessageFlags,
  ActionRowBuilder,
} = require(`discord.js`);

const { displayUser, shuffle } = require(`inc/commonFunctions`);
const { LarryColours, LarryEmoji } = require("data/LarryImports");
const { urls, testMode } = require(`data/config`);
const gameChoices = [
  { name: `Dice Attack`, value: `attack` },
  { name: `Rock Paper Scissors Lizard Spock`, value: `rps` },
  { name: `Red Light Green Light`, value: `rlgl` },
  { name: `Coin Flip`, value: `coin` },
  { name: `Poker Hand`, value: `poker` },
  { name: `Tic Tac Toe`, value: `tictactoe` },
  { name: `Larry picks`, value: `random` },
];

module.exports = {
  premiumCommand: true,
  data: new SlashCommandBuilder()
    .setName(`tiebreaker`)
    .setContexts(0)
    .setDescription(`Have a tie? Use this to find a winner.`)
    .addUserOption((option) =>
      option
        .setName(`player_1`)
        .setDescription(`First player`)
        .setRequired(true),
    )
    .addUserOption((option) =>
      option
        .setName(`player_2`)
        .setDescription(`Second player`)
        .setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName(`mode`)
        .setRequired(false)
        .setDescription(
          `The tiebreaker mode (if none selected, picks a random)`,
        )
        .addChoices(gameChoices),
    ),

  async execute(interaction) {
    const players = shuffle([
      interaction.options.getUser(`player_1`),
      interaction.options.getUser(`player_2`),
    ]);

    if (players[0].id === players[1].id) {
      interaction.reply({
        content: `${LarryEmoji.skull} You must select **2** _different_ players!`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    } else if (!testMode && (players[0].bot || players[1].bot)) {
      interaction.reply({
        content: `${LarryEmoji.skull} Bots cannot play.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    } else {
      await interaction.deferReply();
      const pickRandom = !interaction.options.getString(`mode`) ? true : false;

      let thinkingText = [
        `${await displayUser(players[0].id, true)} ${await displayUser(players[1].id, true)}`,
        `-# **Let's fix this tie with a game of...**`,
      ];
      const thinkingContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.default)
        .addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(thinkingText.join(`\n`)),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(`${urls.web}/img/games/new/tiebreaker.png`),
            ),
        );

      await interaction.followUp({
        components: [thinkingContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      const selectedGame = !pickRandom
        ? gameChoices.find(
            (g) => g.value === interaction.options.getString(`mode`),
          )
        : gameChoices[Math.floor(Math.random() * gameChoices.length)];

      thinkingText.push(``, `# ${selectedGame.name}!`);
      thinkingContainer.components[0].components[0].setContent(
        thinkingText.join(`\n`),
      );
      setTimeout(async () => {
        await interaction.editReply({
          components: [thinkingContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        setTimeout(startPlaying, 2000);
      }, 2000);

      const startPlaying = async () => {
        if (selectedGame.value === `tictactoe`) {
          const possibleOutcomes = [
            [0, 1, 2],
            [3, 4, 5],
            [6, 7, 8],
            [0, 3, 6],
            [1, 4, 7],
            [2, 5, 8],
            [0, 4, 8],
            [2, 4, 6],
          ];
          const playerActions = [[], []];
          let theWinner = -1;
          let gameTied = false;
          let activePlayer = 0;
          const getBoardRows = async () => {
            const boardText = [
              `${await displayUser(players[0].id, true)} it is your turn. You are ❌`,
              `${await displayUser(players[1].id, true)} it is your turn. You are ⭕`,
            ];
            const cd = new Date();
            cd.setSeconds(cd.getSeconds() + 10);

            const board = [new ActionRowBuilder()];
            let currentRow = 0;
            for (let b = 0; b < 9; b++) {
              if (b > 0 && b % 3 === 0) {
                board.push(new ActionRowBuilder());
                currentRow++;
              }
              let btnLabel = !playerActions[0].includes(b) ? `⬜` : `❌`;
              btnLabel = !playerActions[1].includes(b) ? btnLabel : `⭕`;

              board[currentRow].addComponents(
                new ButtonBuilder()
                  .setCustomId(`${b}`)
                  .setStyle(ButtonStyle.Secondary)
                  .setLabel(btnLabel)
                  .setDisabled(
                    playerActions[0].includes(b) ||
                      playerActions[1].includes(b) ||
                      theWinner >= 0
                      ? true
                      : false,
                  ),
              );
            }

            const resultText = [
              theWinner < 0 && !gameTied
                ? `${boardText[activePlayer]}\n-# Your turn ends ${time(cd, "R")}`
                : `Game Over! ${!gameTied ? `${await displayUser(players[theWinner], true)} is the winner!` : `It was a tie!`}`,
            ];
            const tictactoeContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.default)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(resultText.join(`\n`)),
              )
              .addActionRowComponents(board[0])
              .addActionRowComponents(board[1])
              .addActionRowComponents(board[2]);

            return tictactoeContainer;
          };

          // first message
          const response = await interaction.channel.send({
            components: [await getBoardRows()],
            flags: MessageFlags.IsComponentsV2,
          });

          const checkWinner = async (response) => {
            if (
              possibleOutcomes.find((outcome) =>
                outcome.every((o) => playerActions[activePlayer].includes(o)),
              )
            ) {
              theWinner = activePlayer;
              await response.edit({
                components: [await getBoardRows()],
              });
            } else {
              const played = playerActions[0].concat(playerActions[1]);
              if (played.length >= 9) {
                gameTied = true;
                await response.edit({
                  components: [await getBoardRows()],
                });
                theWinner = Math.round(Math.random());
                const desc = [
                  `-# **Fine! I'll just pick. Let's say the winner is...**`,
                  `# ${await displayUser(players[theWinner].id, true)}!`,
                ];
                const resultContainer = new ContainerBuilder()
                  .setAccentColor(LarryColours.default)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(desc.join("\n")),
                  );
                await interaction.channel.send({
                  components: [resultContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
              } else {
                activePlayer = activePlayer === 0 ? 1 : 0;
                await response.edit({
                  components: [await getBoardRows()],
                });
                startCollecting();
              }
            }
          };
          const startCollecting = async () => {
            const collectorFilter = (i) => {
              i.deferUpdate();
              return i.user.id === players[activePlayer].id;
            };

            try {
              const i = await response.awaitMessageComponent({
                filter: collectorFilter,
                componentType: ComponentType.Button,
                time: 10_000,
                max: 1,
              });

              playerActions[activePlayer].push(parseInt(i.customId));
              checkWinner(response);
            } catch {
              if (!testMode) {
                theWinner = activePlayer === 0 ? 1 : 0;
                await response.edit({
                  components: [await getBoardRows()],
                });
              } else {
                // pick a random
                let random = Math.floor(Math.random() * 9);
                while (
                  playerActions[0].includes(random) ||
                  playerActions[1].includes(random)
                ) {
                  random = Math.floor(Math.random() * 9);
                }
                playerActions[activePlayer].push(random);
                checkWinner(response);
              }
            }
          };
          startCollecting();
        } else if (selectedGame.value === `poker`) {
          const allAppEmojis =
            await interaction.client.application.emojis.fetch();

          const cardEmojis = allAppEmojis.filter((e) =>
            e.name.toLowerCase().includes(`card_`),
          );

          let cardDeck = [];
          const cardSuits = [`sD`, `sS`, `sH`, `sC`];
          const cardNumbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]; // do 1, 11, 12, 13 to help sort

          for (const cardSuit of cardSuits) {
            for (const cardNumber of cardNumbers) {
              cardDeck.push([
                cardSuit === `sD` || cardSuit === `sH`
                  ? `r` + cardNumber
                  : `b` + cardNumber,
                cardSuit,
              ]);
            }
          }

          cardDeck = shuffle(cardDeck);

          const playerHand = cardDeck.splice(0, 5);
          const larryHand = cardDeck.splice(0, 5);
          const playerSolvableHand = [];
          for (const card of playerHand) {
            let cardVal = card[0].replace(`b`, ``).replace(`r`, ``); // remove the b/r
            cardVal = cardVal === `1` ? `A` : cardVal;
            cardVal = cardVal === `10` ? `T` : cardVal;
            cardVal = cardVal === `11` ? `J` : cardVal;
            cardVal = cardVal === `12` ? `Q` : cardVal;
            cardVal = cardVal === `13` ? `K` : cardVal;

            let cardSuit = card[1] === `sS` ? `s` : `c`;
            cardSuit = card[1] === `sD` ? `d` : cardSuit;
            cardSuit = card[1] === `sH` ? `h` : cardSuit;

            playerSolvableHand.push(`${cardVal}${cardSuit}`);
          }
          const larrySolvableHand = [];
          for (const card of larryHand) {
            let cardVal = card[0].replace(`b`, ``).replace(`r`, ``); // remove the b/r
            cardVal = cardVal === `1` ? `A` : cardVal;
            cardVal = cardVal === `10` ? `T` : cardVal;
            cardVal = cardVal === `11` ? `J` : cardVal;
            cardVal = cardVal === `12` ? `Q` : cardVal;
            cardVal = cardVal === `13` ? `K` : cardVal;

            let cardSuit = card[1] === `sS` ? `s` : `c`;
            cardSuit = card[1] === `sD` ? `d` : cardSuit;
            cardSuit = card[1] === `sH` ? `h` : cardSuit;

            larrySolvableHand.push(`${cardVal}${cardSuit}`);
          }
          const Hand = require(`pokersolver`).Hand;
          const playerResult = Hand.solve(playerSolvableHand);
          const larryResult = Hand.solve(larrySolvableHand);
          const winner = Hand.winners([playerResult, larryResult]);

          const playerIsWinner =
            winner[0].cardPool === playerResult.cardPool ? true : false;

          const getPlayerHand = (row = 0) => {
            const playerHands = playerHand
              .slice(0, row + 1)
              .map((h) => cardEmojis.find((e) => e.name === `card_` + h[0]))
              .join(``);
            const playerCards = playerHand
              .slice(0, row + 1)
              .map((h) => cardEmojis.find((e) => e.name === `card_` + h[1]))
              .join(``);

            return `${playerHands}\n${playerCards}`;
          };

          const getLarryHand = (row = 0) => {
            const playerHands = larryHand
              .slice(0, row + 1)
              .map((h) => cardEmojis.find((e) => e.name === `card_` + h[0]))
              .join(``);

            const larryCards = larryHand
              .slice(0, row + 1)
              .map((h) => cardEmojis.find((e) => e.name === `card_` + h[1]))
              .join(``);

            return `${playerHands}\n${larryCards}`;
          };

          let resultMsg;
          if (playerIsWinner) {
            resultMsg = `-# **The winner is...**\n# ${await displayUser(players[0].id, true)}`;
          } else {
            resultMsg = `-# **The winner is...**\n# ${await displayUser(players[1].id, true)}`;
          }

          const getReply = async (row = 0, larry = false) => {
            const theReply = [
              `**${await displayUser(players[0].id, true)}'s Cards**`,
              await getPlayerHand(!larry ? row : 4),
            ];

            if (larry === true) {
              theReply.push(
                `> -# **(` + playerResult.descr + `)**`,
                `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
                `**${await displayUser(players[1].id, true)}'s Cards**`,
                await getLarryHand(row),
              );
              if (row >= 4) {
                theReply.push(
                  `> -# **(` + larryResult.descr + `)**`,
                  `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
                  `> ` + resultMsg,
                );
              }
            }

            return theReply;
          };

          let stepReply = await getReply(0);
          const replyContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.default)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(stepReply.join(`\n`)),
            );

          await interaction.editReply({
            components: [replyContainer],
            flags: MessageFlags.IsComponentsV2,
          });
          let count = 0;
          let larry = false;
          const doUpdate = async () => {
            count = count > 4 ? 0 : count + 1;

            replyContainer.components[0].setContent(stepReply.join(`\n`));
            await interaction.editReply({
              components: [replyContainer],
            });
            if (!larry && count === 5) {
              larry = true;
              count = 0;
            }
            if (count <= 4) {
              stepReply = await getReply(count, larry);
              setTimeout(doUpdate, 500);
            }
          };

          setTimeout(doUpdate, 500);
        } else if (selectedGame.value === `coin`) {
          const result = Math.round(Math.random());
          thinkingText = [
            `${LarryEmoji.heads} ${await displayUser(players[0], true)} is **heads**`,
            `${LarryEmoji.tails} ${await displayUser(players[1], true)} is **tails**`,
          ];
          thinkingContainer.components[0].components[0].setContent(
            thinkingText.join(`\n`),
          );
          setTimeout(async () => {
            const response = await interaction.channel.send({
              components: [thinkingContainer],
              flags: MessageFlags.IsComponentsV2,
            });
            thinkingText.push(
              ``,
              `-# **The coin is flipped and out comes...**`,
              `# ${result === 0 ? LarryEmoji.heads : LarryEmoji.tails} ${result === 0 ? `HEADS` : `TAILS`}!`,
              ``,
              `${await displayUser(players[result], true)} is the winner.`,
            );
            thinkingContainer.components[0].components[0].setContent(
              thinkingText.join(`\n`),
            );
            setTimeout(() => {
              response.edit({ components: [thinkingContainer] });
            }, 2000);
          }, 2000);
        } else if (selectedGame.value === `rlgl`) {
          const pickableColours = shuffle([`Red`, `Green`, `Blue`]);
          const buttons = shuffle([
            new ButtonBuilder()
              .setCustomId("red")
              .setLabel("Red Light")
              .setEmoji(LarryEmoji.red)
              .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
              .setCustomId("green")
              .setLabel("Green Light")
              .setEmoji(LarryEmoji.green)
              .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
              .setCustomId("blue")
              .setLabel("Blue Light")
              .setEmoji(LarryEmoji.blue)
              .setStyle(ButtonStyle.Primary),
          ]);

          const pickedColour =
            pickableColours[Math.floor(Math.random() * pickableColours.length)];
          const gameText = [
            `${await displayUser(players[0].id, true)} ${await displayUser(players[1].id, true)}`,
            `### ${pickedColour} Light!`,
          ];
          const gameContainer = new ContainerBuilder()
            .setAccentColor(LarryColours[pickedColour])
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(gameText.join(`\n`)),
            )
            .addActionRowComponents((actionRow) =>
              actionRow.setComponents(buttons),
            );

          const response = await interaction.channel.send({
            components: [gameContainer],
            flags: MessageFlags.IsComponentsV2,
          });

          const filter = (i) =>
            players.map((p) => p.id).includes(i.user.id) &&
            i.customId === pickedColour.toLowerCase();
          try {
            const collector = await response.awaitMessageComponent({
              filter,
              time: 10000,
              max: 1,
            });

            if (collector.customId !== pickedColour.toLowerCase()) {
              return;
            } else {
              gameContainer.components.pop();
              const winnerText = [
                `-# **The winner is...**`,
                `# ${await displayUser(collector.user.id, true)}!`,
              ];
              gameContainer.components[0].setContent(winnerText.join(`\n`));
              await response.edit({
                components: [gameContainer],
              });
            }
          } catch {
            gameContainer.components.pop();
            gameContainer.components[0].setContent(
              `Nobody clicked? I guess you're both losers.`,
            );
            await response.edit({
              components: [gameContainer],
            });
          }
        } else if (selectedGame.value === `attack`) {
          const dice = [
            LarryEmoji.d1,
            LarryEmoji.d2,
            LarryEmoji.d3,
            LarryEmoji.d4,
            LarryEmoji.d5,
            LarryEmoji.d6,
          ];
          const playerLives = [3, 3];
          let attacker = 0;
          let defender = 1;

          const doAttack = async () => {
            attacker = attacker === 1 ? 0 : 1;
            defender = defender === 1 ? 0 : 1;
            const selectedDice = [[], []];
            while (selectedDice[attacker].length < playerLives[attacker]) {
              selectedDice[attacker].push(
                Math.floor(Math.random() * dice.length),
              );
            }
            selectedDice[attacker].sort((a, b) => b - a);
            while (
              selectedDice[defender].length < playerLives[defender] &&
              selectedDice[defender].length < 2
            ) {
              selectedDice[defender].push(
                Math.floor(Math.random() * dice.length),
              );
            }
            selectedDice[defender].sort((a, b) => b - a);

            const attackerText = [
              `### Attacker:\n${await displayUser(players[attacker].id, true)} (${
                playerLives[attacker]
              } ${playerLives[attacker] != 1 ? `lives` : `life`})`,
              `> # ${selectedDice[attacker].map(() => LarryEmoji.dice_roll).join(` `)}`,
            ];
            const defenderText = [
              `### Defender:\n${await displayUser(players[defender].id, true)} (${
                playerLives[defender]
              } ${playerLives[defender] != 1 ? `lives` : `life`})`,
              `> # ${selectedDice[defender].map(() => LarryEmoji.dice_roll).join(` `)}`,
            ];

            const roundContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.default)
              .addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(attackerText.join(`\n`)),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(players[attacker].displayAvatarURL()),
                  ),
              )
              .addSectionComponents((section) =>
                section
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(defenderText.join(`\n`)),
                  )
                  .setThumbnailAccessory((thumbnail) =>
                    thumbnail.setURL(players[defender].displayAvatarURL()),
                  ),
              )
              .addSeparatorComponents((separator) => separator);
            const resultMsg = await interaction.channel.send({
              components: [roundContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            const totalAttacks = selectedDice[attacker].length;
            let attackNum = 0;
            const totalDefends = selectedDice[defender].length;
            let defendNum = 0;

            const doEditAttacker = async () => {
              attackerText[1] = `> # ${selectedDice[attacker].map((d, k) => (k > attackNum ? LarryEmoji.dice_roll : dice[d])).join(` `)}`;
              roundContainer.components[0].components[0].setContent(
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
              defenderText[1] = `> # ${selectedDice[defender].map((d, k) => (k > defendNum ? LarryEmoji.dice_roll : dice[d])).join(` `)}`;
              roundContainer.components[1].components[0].setContent(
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
              if (selectedDice[defender][0] < selectedDice[attacker][0]) {
                lostLives++;
                lines.push(
                  `> ${LarryEmoji.swords} ${await displayUser(players[attacker].id)} (${
                    dice[selectedDice[attacker][0]]
                  }) **attacked** ${await displayUser(players[defender].id)} (${dice[selectedDice[defender][0]]})`,
                );
              } else {
                lines.push(
                  `> ${LarryEmoji.shield} ${await displayUser(players[defender].id)} (${
                    dice[selectedDice[defender][0]]
                  }) **blocked** ${await displayUser(players[attacker].id)} (${dice[selectedDice[attacker][0]]})`,
                );
              }

              if (selectedDice[defender].length > 1) {
                // There is a second defender dice
                if (selectedDice[attacker].length < 2) {
                  // no other attacker dice. Ignore.
                  lines.push(
                    `> ${LarryEmoji.cross} ${await displayUser(players[defender].id)} (${dice[selectedDice[defender][1]]}) **ignored**.`,
                  );
                } else {
                  if (selectedDice[defender][1] < selectedDice[attacker][1]) {
                    lostLives++;
                    lines.push(
                      `> ${LarryEmoji.swords} ${await displayUser(players[attacker].id)} (${
                        dice[selectedDice[attacker][1]]
                      }) **attacked** ${await displayUser(players[defender].id)} (${dice[selectedDice[defender][1]]})`,
                    );
                  } else {
                    // it is a block
                    lines.push(
                      `> ${LarryEmoji.shield} ${await displayUser(players[defender].id)} (${
                        dice[selectedDice[defender][1]]
                      }) **blocked** ${await displayUser(players[attacker].id)} (${dice[selectedDice[attacker][1]]})`,
                    );
                  }
                  if (selectedDice[attacker][2]) {
                    lines.push(
                      `> ${LarryEmoji.cross} ${await displayUser(players[attacker].id)} (${dice[selectedDice[attacker][2]]}) **ignored**.`,
                    );
                  }
                }
              } else {
                lines.push(
                  `> ${LarryEmoji.cross} ${await displayUser(players[attacker].id)} (${dice[selectedDice[attacker][1]]}${!selectedDice[attacker][2] ? `` : `, ` + dice[selectedDice[attacker][2]]}) **ignored**.`,
                );
              }

              lines.push(
                `> ${LarryEmoji.skull} ${await displayUser(players[defender].id)} loses **${lostLives}** ${
                  lostLives != 1 ? `lives` : `life`
                }`,
              );

              roundContainer.addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(lines[0]),
              );

              const updateResult = async () => {
                roundContainer.components[3].setContent(lines.join(`\n`));

                await resultMsg.edit({ components: [roundContainer] });

                playerLives[defender] = playerLives[defender] - lostLives;

                if (playerLives[defender] <= 0) {
                  const line = `### ${LarryEmoji.coffin} ${await displayUser(players[defender].id, true)} WAS ELIMINATED`;
                  roundContainer.addSeparatorComponents(
                    (separator) => separator,
                  );
                  roundContainer.addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(line),
                  );
                }

                await resultMsg.edit({ components: [roundContainer] });
                if (playerLives[defender] <= 0) {
                  const winnerText = [
                    `-# **The winner is...**`,
                    `# ${await displayUser(players[attacker].id, true)}!`,
                  ];
                  roundContainer.addSeparatorComponents(
                    (separator) => separator,
                  );
                  roundContainer.addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(winnerText.join(`\n`)),
                  );
                  await resultMsg.edit({ components: [roundContainer] });
                  return;
                } else {
                  setTimeout(doAttack, 250);
                }
              };

              updateResult();
            };

            setTimeout(doEditAttacker, 250);
          };

          doAttack();
        } else if (selectedGame.value === `rps`) {
          const iconMap = {
            rock: LarryEmoji.rock,
            paper: LarryEmoji.paper,
            scissors: LarryEmoji.scissors,
            lizard: LarryEmoji.lizard,
            spock: LarryEmoji.spock,
          };
          const buttons = [];
          for (const [label, emote] of Object.entries(iconMap)) {
            buttons.push(
              new ButtonBuilder()
                .setCustomId(label)
                .setEmoji(emote)
                .setStyle(ButtonStyle.Secondary),
            );
          }

          const gameText = [
            `${await displayUser(players[0].id, true)} ${await displayUser(players[1].id, true)}`,
            `What do you pick?`,
          ];
          const gameContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.default)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(gameText.join(`\n`)),
            )
            .addActionRowComponents((actionRow) =>
              actionRow.setComponents(buttons),
            );

          const response = await interaction.channel.send({
            components: [gameContainer],
            flags: MessageFlags.IsComponentsV2,
          });

          const filter = (i) => players.map((p) => p.id).includes(i.user.id);

          const collector = response.createMessageComponentCollector({
            filter: filter,
            time: 10000,
            componentType: ComponentType.Button,
          });

          const selected = {};

          collector.on(`collect`, async (i) => {
            await i.deferUpdate();
            selected[i.user.id] = i.customId;
          });

          collector.on(`end`, async () => {
            const desc = [
              !selected[players[0].id]
                ? `${await displayUser(players[0].id)} chickened out ${LarryEmoji.chicken}`
                : `${await displayUser(players[0].id)} selected ${iconMap[selected[players[0].id]]}`,
              !selected[players[1].id]
                ? `${await displayUser(players[1].id)} chickened out ${LarryEmoji.chicken}`
                : `${await displayUser(players[1].id)} selected ${iconMap[selected[players[1].id]]}`,
              ``,
            ];
            let theWinner = -1;
            if (Object.keys(selected).length < 1) {
              desc.push(`Neither player clicked. I guess they're both losers.`);
            } else if (!selected[players[0].id] || !selected[players[1].id]) {
              theWinner = !selected[players[0].id] ? 1 : 0;
              desc.push(`One player chickened out. The other wins!`);
            } else if (selected[players[0].id] === selected[players[1].id]) {
              desc.push(`Clicked the same? Damn. They're both losers.`);
            } else if (
              Object.values(selected).includes(`rock`) &&
              (Object.values(selected).includes(`lizard`) ||
                Object.values(selected).includes(`scissors`))
            ) {
              desc.push(
                `# ${LarryEmoji.rock} crushes ${
                  Object.values(selected).includes(`scissors`)
                    ? LarryEmoji.scissors
                    : LarryEmoji.lizard
                }`,
              );
              theWinner = selected[players[0].id] == `rock` ? 0 : 1;
            } else if (
              Object.values(selected).includes(`paper`) &&
              (Object.values(selected).includes(`rock`) ||
                Object.values(selected).includes(`spock`))
            ) {
              desc.push(
                `# ${LarryEmoji.paper} ${
                  Object.values(selected).includes(`spock`)
                    ? `disproves`
                    : `covers`
                } ${Object.values(selected).includes(`spock`) ? LarryEmoji.spock : LarryEmoji.rock}`,
              );
              theWinner = selected[players[0].id] == `paper` ? 0 : 1;
            } else if (
              Object.values(selected).includes(`scissors`) &&
              (Object.values(selected).includes(`paper`) ||
                Object.values(selected).includes(`lizard`))
            ) {
              desc.push(
                `# ${LarryEmoji.scissors} ${
                  Object.values(selected).includes(`lizard`)
                    ? `decapitates`
                    : `cuts`
                } ${Object.values(selected).includes(`lizard`) ? LarryEmoji.lizard : LarryEmoji.paper}`,
              );
              theWinner = selected[players[0].id] == `scissors` ? 0 : 1;
            } else if (
              Object.values(selected).includes(`lizard`) &&
              (Object.values(selected).includes(`spock`) ||
                Object.values(selected).includes(`paper`))
            ) {
              desc.push(
                `# ${LarryEmoji.lizard} ${
                  Object.values(selected).includes(`paper`) ? `eats` : `poisons`
                } ${Object.values(selected).includes(`paper`) ? LarryEmoji.paper : LarryEmoji.spock}`,
              );
              theWinner = selected[players[0].id] == `lizard` ? 0 : 1;
            } else if (
              Object.values(selected).includes(`spock`) &&
              (Object.values(selected).includes(`scissors`) ||
                Object.values(selected).includes(`rock`))
            ) {
              desc.push(
                `# ${LarryEmoji.spock} ${
                  Object.values(selected).includes(`rock`)
                    ? `vaporises`
                    : `smashes`
                } ${Object.values(selected).includes(`rock`) ? LarryEmoji.rock : LarryEmoji.scissors}`,
              );
              theWinner = selected[players[0].id] == `spock` ? 0 : 1;
            }

            if (!theWinner || theWinner < 0) {
              theWinner = Math.round(Math.random());
              desc.push(
                `-# **Fine! I'll just pick. Let's say the winner is...**`,
                `# ${await displayUser(players[theWinner].id, true)}!`,
              );
            } else {
              desc.push(
                `-# **The winner is...**`,
                `# ${await displayUser(players[theWinner].id, true)}!`,
              );
            }

            gameContainer.components.pop();
            gameContainer.components[0].setContent(desc.join(`\n`));
            response.edit({ components: [gameContainer] });
          });
        } else {
          const winner = Math.round(Math.random());
          thinkingText = [
            `-# **Okay, okay, I'll just pick. Let's say the winner is...**`,
          ];
          thinkingContainer.components[0].components[0].setContent(
            thinkingText.join(`\n`),
          );
          setTimeout(async () => {
            const response = await interaction.channel.send({
              components: [thinkingContainer],
              flags: MessageFlags.IsComponentsV2,
            });
            thinkingText.push(
              `### ${await displayUser(players[winner].id, true)}!`,
            );
            thinkingContainer.components[0].components[0].setContent(
              thinkingText.join(`\n`),
            );
            setTimeout(() => {
              response.edit({ components: [thinkingContainer] });
            }, 2000);
          }, 2000);
        }
      };
    }
  },
};
