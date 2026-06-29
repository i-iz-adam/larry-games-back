/*
 * A list of people (6) - players, if not enough, fill with admin members or members with manage_messages?
 * A list of channels (9) - channels that are viewable by everyone
 * A list of weapons (6): Knife, Gun, Rope, Poison, Axe, Grenade
 * Someone killed Larry. Who did it?
 *
 * All at once
 * Choose person/room/weapon
 * Cannot pick same room twice in a row
 * On start, get a random clue of each
 * Advise PUBLICALLY if at least 1 is correct or none are correct.
 * Advise PRIVATELY one that is correct (picked at random of the correct values)
 * First to pick all 3 right, wins
 */
const {
  SlashCommandBuilder,
  ButtonBuilder,
  MessageFlags,
  PermissionsBitField,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonStyle,
  time,
  ModalBuilder,
  TextInputStyle,
  ContainerBuilder,
} = require(`discord.js`);

const {
  sendHostMsg,
  endGame,
  displayUser,
  gameOverEmbed,
  gameOverContainer,
  shuffle,
} = require(`inc/commonFunctions.js`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const logger = require(`inc/logger`);

const theWeapons = {
  knife: `🔪`,
  gun: `🔫`,
  rope: `🎗`,
  poison: `💀`,
  axe: `🪓`,
  grenade: `💣`,
};

const processNotesModal = async (i) => {
  const theGame = i.client.activeGames.get(i.channel.id);
  try {
    theGame.playerNotes[i.user.id] = i.fields.getTextInputValue(`notesInput`);
    i.reply({
      content: `Your notes are saved.`,
      flags: MessageFlags.Ephemeral,
    });
  } catch (e) {
    logger.warn(e, `WHODUNNIT MODAL ERROR`);
    i.reply({
      content: `There was an error saving your notes.`,
      flags: MessageFlags.Ephemeral,
    });
  }
};

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  // Shuffle the players so it's not always the same people
  theGame.players = shuffle(theGame.players);
  theGame.round = 0;
  theGame.playerNotes = {}; // Will store their notepads
  theGame.options = {
    suspects: [],
    channels: [],
    weapons: Object.keys(theWeapons), // Weapons are set
  };

  // Setup the suspects
  for (let i = 0; i < theGame.players.length && i < 6; i++) {
    theGame.options.suspects.push(
      await displayUser(theGame.players[i], false, false),
    );
  }

  while (theGame.options.suspects.length < 6) {
    // Not enough suspects, lets add some random names
    const extras = [
      `Mrs. White`,
      `Miss. Scarlett`,
      `Mrs. Peacock`,
      `Reverend Green`,
      `Professor Plum`,
      `Colonel Mustard`,
    ];
    const e = Math.floor(Math.random() * extras.length);
    if (!theGame.options.suspects.includes(extras[e])) {
      theGame.options.suspects.push(extras[e]);
    }
  }

  // Setup the channels. Get a list of all channels and make sure they're viewable by everyone. If not enough, use extras
  const permittedChannels = {};

  const allChannels = await interaction.channel.guild.channels.fetch();

  for (const channelId of Object.keys(allChannels)) {
    const c = interaction.client.channels.cache.get(channelId);
    if (
      c
        .permissionsFor(
          interaction.options && interaction.options.getRole(`viewable_role`)
            ? interaction.options.getRole(`viewable_role`)
            : interaction.guild.id,
        )
        .has(PermissionsBitField.Flags.ViewChannel) &&
      interaction.guild.members.me
        .permissionsIn(c)
        .has(PermissionsBitField.Flags.ViewChannel) &&
      c.type == 0
    ) {
      permittedChannels[c.id] = c.name;
    }
  }

  for (let c = 0; c < Object.keys(permittedChannels).length && c < 9; c++) {
    const cId = Object.keys(permittedChannels)[c];
    theGame.options.channels.push(`${permittedChannels[cId]}`);
  }

  while (theGame.options.channels.length < 9) {
    const extras = [
      `the Kitchen`,
      `the Library`,
      `the Ballroom`,
      `the Dining Room`,
      `the Lounge Room`,
      `the Study`,
      `the Conservatory`,
      `the Billiard Room`,
      `the Bathroom`,
    ];
    const e = Math.floor(Math.random() * extras.length);
    if (!theGame.options.channels.includes(extras[e])) {
      theGame.options.channels.push(extras[e]);
    }
  }

  // Shuffle the options just cause
  theGame.options.weapons = shuffle(theGame.options.weapons);
  theGame.options.channels = shuffle(theGame.options.channels);
  theGame.options.suspects = shuffle(theGame.options.suspects);

  // We should have options set, now to choose the actual ones

  theGame.answers = {
    suspect:
      theGame.options.suspects[
        Math.floor(Math.random() * theGame.options.suspects.length)
      ],
    weapon:
      theGame.options.weapons[
        Math.floor(Math.random() * theGame.options.weapons.length)
      ],
    channel:
      theGame.options.channels[
        Math.floor(Math.random() * theGame.options.channels.length)
      ],
  };

  theGame.playerOptions = {};

  const startRound = async () => {
    if (!theGame) return;
    theGame.round = theGame.round + 1;

    const countdown = new Date();
    countdown.setSeconds(countdown.getSeconds() + 40);
    const guessText = [
      `### It is time to make your guess.`,
      `> ${LarryEmoji.larry_arrow} You must select a **Suspect**, a **Weapon** and a **Channel**`,
      `> ${LarryEmoji.larry_arrow} Once the time is up, I will let you know how everyone went.`,
      `> ${LarryEmoji.larry_arrow} I will state whether each player has __at least__ one right, or __all__ right.`,
      `> ${LarryEmoji.larry_arrow} If someone guesses everything correctly, they win.`,
      `-# Time ends ${time(countdown, `R`)}`,
    ];

    const weaponMenu = new StringSelectMenuBuilder()
      .setCustomId(`weapon`)
      .setPlaceholder(`The Weapon`);

    for (const w of theGame.options.weapons) {
      weaponMenu.addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel(w.charAt(0).toUpperCase() + w.slice(1))
          .setEmoji(theWeapons[w])
          .setValue(w),
      );
    }

    const channelMenu = new StringSelectMenuBuilder()
      .setCustomId(`channel`)
      .setPlaceholder(`The Channel`);
    for (const w of theGame.options.channels) {
      channelMenu.addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel(w)
          .setEmoji(`#️⃣`)
          .setValue(w),
      );
    }

    const suspectMenu = new StringSelectMenuBuilder()
      .setCustomId(`suspect`)
      .setPlaceholder(`The Suspect`);

    for (const w of theGame.options.suspects) {
      const option = new StringSelectMenuOptionBuilder()
        .setLabel(
          w.includes(`<`)
            ? w.split(`>`)[1].replaceAll(`\``, ``)
            : w.replaceAll(`\``, ``),
        )
        .setValue(w);
      // let icon = w.includes(">") ? `${w.split(">")[0]}>` : false;
      // if (icon) option.setEmoji(icon);
      suspectMenu.addOptions(option);
    }

    const guessContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(guessText.join(`\n`)),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`hint`)
            .setStyle(ButtonStyle.Primary)
            .setEmoji(`👀`)
            .setLabel(`Private clues`),
          new ButtonBuilder()
            .setCustomId(`notes`)
            .setStyle(ButtonStyle.Secondary)
            .setEmoji(`📓`)
            .setLabel(`Notebook`),
        ),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(suspectMenu),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(weaponMenu),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(channelMenu),
      );

    theGame.collector =
      await interaction.channel.createMessageComponentCollector({
        time: 42 * 1000,
      });
    const theMsg = await interaction.channel.send({
      components: [guessContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    const userSelections = {};
    const userReplies = {};

    theGame.collector.on(`collect`, async (i) => {
      if (!theGame.players.includes(i.user.id)) {
        // If they're in the game, add some hints first

        await i.reply({
          content: `${LarryEmoji.cross} You are not in the game!`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      } else {
        if (!theGame.playerOptions[i.user.id]) {
          theGame.playerOptions[i.user.id] = {};
        }

        if (i.customId === `notesModal`) {
          processNotesModal(i);
        } else if (i.customId == `notes`) {
          const noteModal = new ModalBuilder()
            .setCustomId(`notesModal`)
            .setTitle(`Notes`)
            .addLabelComponents((label) =>
              label
                .setLabel(`Your notes:`)
                .setDescription(`Can be anything you like to remember.`)
                .setTextInputComponent((textInput) =>
                  textInput
                    .setCustomId(`notesInput`)
                    .setStyle(TextInputStyle.Paragraph)
                    .setRequired(true),
                ),
            );
          noteModal.components[0].data.component.setValue(`test`);
          if (theGame.playerNotes && theGame.playerNotes[i.user.id]) {
            noteModal.components[0].data.component.setValue(
              theGame.playerNotes[i.user.id],
            );
          }

          await i.showModal(noteModal);
        } else if (i.customId === `hint`) {
          const reply = await i.deferReply({ flags: MessageFlags.Ephemeral });
          const hintText = [`### Your clues:`];

          if (
            !theGame.playerOptions[i.user.id].hint ||
            theGame.playerOptions[i.user.id].hint == false
          ) {
            // Add some hints
            let suspect = Math.floor(
              Math.random() * theGame.options.suspects.length,
            );
            while (
              theGame.options.suspects[suspect] == theGame.answers.suspect
            ) {
              suspect = Math.floor(
                Math.random() * theGame.options.suspects.length,
              );
            }
            theGame.playerOptions[i.user.id][
              theGame.options.suspects[suspect]
            ] = LarryEmoji.cross;

            let weapon = Math.floor(
              Math.random() * theGame.options.weapons.length,
            );
            while (theGame.options.weapons[weapon] == theGame.answers.weapon) {
              weapon = Math.floor(
                Math.random() * theGame.options.weapons.length,
              );
            }
            theGame.playerOptions[i.user.id][theGame.options.weapons[weapon]] =
              LarryEmoji.cross;

            let channel = Math.floor(
              Math.random() * theGame.options.channels.length,
            );
            while (
              theGame.options.channels[channel] == theGame.answers.channel
            ) {
              channel = Math.floor(
                Math.random() * theGame.options.channels.length,
              );
            }
            theGame.playerOptions[i.user.id][
              theGame.options.channels[channel]
            ] = LarryEmoji.cross;
            theGame.playerOptions[i.user.id].hint = true;
          }
          const sorted = {
            suspects: [],
            weapons: [],
            channels: [],
          };

          for (const item of Object.keys(theGame.playerOptions[i.user.id])) {
            if (theGame.options.weapons.includes(item)) {
              // It is a weapon
              sorted.weapons.push(
                `${theGame.playerOptions[i.user.id][item]} ${item}`,
              );
            } else if (theGame.options.suspects.includes(item)) {
              // It is a suspect
              sorted.suspects.push(
                `${theGame.playerOptions[i.user.id][item]} ${item}`,
              );
            } else if (theGame.options.channels.includes(item)) {
              // It is a channel
              sorted.channels.push(
                `${theGame.playerOptions[i.user.id][item]} ${item}`,
              );
            }
          }

          hintText.push(`**Suspects**\n${sorted.suspects.join(`\n`)}`);
          hintText.push(`**Weapons**\n${sorted.weapons.join(`\n`)}`);
          hintText.push(`**Channels**\n${sorted.channels.join(`\n`)}`);
          const hintContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(hintText.join(`\n`)),
            );

          reply.edit({
            components: [hintContainer],
            flags: MessageFlags.IsComponentsV2,
          });
        } else {
          if (!userSelections[i.user.id]) {
            userSelections[i.user.id] = {
              weapon: ``,
              suspect: ``,
              channel: ``,
            };
          }

          userSelections[i.user.id][i.customId] = i.values[0];
          let userDescription = `### Your guess:\n> `;
          if (userSelections[i.user.id].suspect) {
            userDescription += `**${userSelections[i.user.id].suspect}** `;
          }
          if (userSelections[i.user.id].weapon) {
            userDescription += `with **the ${
              userSelections[i.user.id].weapon.charAt(0).toUpperCase() +
              userSelections[i.user.id].weapon.slice(1)
            }** `;
          }
          if (userSelections[i.user.id].channel) {
            userDescription += `in **${userSelections[i.user.id].channel}**`;
          }
          const responseContainer = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(userDescription),
            );

          if (responseContainer.components.length > 0) {
            if (!userReplies[i.user.id]) {
              userReplies[i.user.id] = await i.reply({
                // embeds: [responseEmbed],
                components: [responseContainer],
                flags: [MessageFlags.Ephemeral, MessageFlags.IsComponentsV2],
              });
            } else {
              i.deferUpdate();
              await userReplies[i.user.id].edit({
                // embeds: [responseEmbed]
                components: [responseContainer],
              });
            }
          }
        }
      }
    });

    theGame.collector.on(`end`, async () => {
      // theMsg.edit({ components: [] }); //Remove the menus
      await theMsg.delete();
      const resultText = [];
      const wrongText = [`**None right:**`]; // store the wrong result lines
      const resultsAll = []; // The winner(s)
      const resultsOne = []; // At least one correct
      const resultsNone = []; // None correct
      // let gameOver = false;
      // let actionRows = [];

      for (const p of Object.keys(userSelections)) {
        if (
          userSelections[p].suspect == theGame.answers.suspect &&
          userSelections[p].weapon == theGame.answers.weapon &&
          userSelections[p].channel == theGame.answers.channel
        ) {
          // Don't need to update the player's result table as it's all correct.
          resultsAll.push(p);
        } else if (
          userSelections[p].suspect == theGame.answers.suspect ||
          userSelections[p].weapon == theGame.answers.weapon ||
          userSelections[p].channel == theGame.answers.channel
        ) {
          // Update the players result table to show icon on those which are either not listed or not ticks or crosses
          theGame.playerOptions[p][userSelections[p].suspect] =
            theGame.playerOptions[p][userSelections[p].suspect] &&
            theGame.playerOptions[p][userSelections[p].suspect] ==
              LarryEmoji.cross
              ? LarryEmoji.cross
              : LarryEmoji.warn;

          theGame.playerOptions[p][userSelections[p].channel] =
            theGame.playerOptions[p][userSelections[p].channel] &&
            theGame.playerOptions[p][userSelections[p].channel] ==
              LarryEmoji.cross
              ? LarryEmoji.cross
              : LarryEmoji.warn;

          theGame.playerOptions[p][userSelections[p].weapon] =
            theGame.playerOptions[p][userSelections[p].weapon] &&
            theGame.playerOptions[p][userSelections[p].weapon] ==
              LarryEmoji.cross
              ? LarryEmoji.cross
              : LarryEmoji.warn;

          resultsOne.push(p);
        } else {
          // update the players result table to show crosses
          theGame.playerOptions[p][userSelections[p].suspect] =
            LarryEmoji.cross;
          theGame.playerOptions[p][userSelections[p].weapon] = LarryEmoji.cross;
          theGame.playerOptions[p][userSelections[p].channel] =
            LarryEmoji.cross;
          resultsNone.push(p);
        }
      }
      const resultContainer = new ContainerBuilder().setAccentColor(
        LarryColours.DarkGreen,
      );

      const wrongContainer = new ContainerBuilder().setAccentColor(
        LarryColours.DarkRed,
      );

      if (Object.keys(userSelections).length > 0) {
        // Confirm some notes exist first to avoid errors
        if (resultsAll.length > 0) {
          resultText.push(
            `The winner${resultsAll.length > 1 ? `s are` : ` is`}:`,
            `<@${resultsAll.join(`> <@`)}>`,
            `They selected **${theGame.answers.suspect}** with the **${theGame.answers.weapon}** in **${theGame.answers.channel}**`,
          );

          const goEmbed = await gameOverEmbed(interaction);
          goEmbed.setDescription(resultText.join(`\n`));
          await interaction.channel.send({
            embeds: [goEmbed],
          });

          endGame(interaction);
        } else {
          // Continue to next round
          // Show 2 embeds, one for one right (resultsOne), one for none right (resultsNone)

          if (resultsOne.length > 0) {
            for (let i = 0; i < resultsOne.length; i++) {
              const thisPlayer = resultsOne[i];
              if (
                userSelections[thisPlayer].suspect &&
                userSelections[thisPlayer].weapon &&
                userSelections[thisPlayer].channel
              ) {
                resultText.push(
                  `> - **${
                    userSelections[thisPlayer].suspect
                      ? userSelections[thisPlayer].suspect
                      : ``
                  }** with **the ${
                    userSelections[thisPlayer].weapon
                      ? userSelections[thisPlayer].weapon
                      : ``
                  }** in **${
                    userSelections[thisPlayer].channel
                      ? userSelections[thisPlayer].channel
                      : ``
                  }**`,
                );
              }
            }
          } else {
            resultText.push(`> None`);
          }
          if (resultsNone.length > 0) {
            for (let i = 0; i < resultsNone.length; i++) {
              const thisPlayer = resultsNone[i];
              if (
                !userSelections[thisPlayer] ||
                !userSelections[thisPlayer].suspect ||
                !userSelections[thisPlayer].weapon ||
                !userSelections[thisPlayer].channel
              ) {
                // Ignore it
              } else {
                wrongText.push(
                  `> - **${
                    userSelections[thisPlayer].suspect
                      ? userSelections[thisPlayer].suspect
                      : ``
                  }** with **the ${
                    userSelections[thisPlayer].weapon
                      ? userSelections[thisPlayer].weapon
                      : ``
                  }** in **${
                    userSelections[thisPlayer].channel
                      ? userSelections[thisPlayer].channel
                      : ``
                  }**`,
                );
              }
            }
          }

          const cd = new Date();
          cd.setSeconds(cd.getSeconds() + 10);

          // List everyone's guesses
          // Check solutions if anyone wins
          // List winner and/or if someone has one right or not
          const sendContainers = [];
          if (resultText.length > 0) {
            resultText.unshift(`**At least one right:**`);

            resultContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(resultText.join(`\n`)),
            );
            sendContainers.push(resultContainer);
          }
          if (wrongText.length > 0) {
            wrongContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(wrongText.join(`\n`)),
            );
            sendContainers.push(wrongContainer);
          }
          const nextSection = new ContainerBuilder()
            .setAccentColor(LarryColours.game)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `**New round starts:**\n> ${time(cd, `R`)}`,
              ),
            );
          sendContainers.push(nextSection);
          await interaction.channel.send({
            components: sendContainers,
            flags: MessageFlags.IsComponentsV2,
          });

          if (theGame) {
            theGame.timeout = setTimeout(startRound, 10000); // Start in 10 seconds
          }
        }
      } else {
        resultText.push(`Nobody made any guesses. Ending game.`);
        const goEmbed = gameOverContainer(interaction, resultText.join(`\n`));

        await interaction.channel.send({
          flags: MessageFlags.IsComponentsV2,
          components: [goEmbed],
        });

        endGame(interaction);
      }
    });
  };

  startRound();
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`whodunnit`)
    .setDescription(`Start a game of Whodunnit`)
    .setContexts(0)
    .addRoleOption((option) =>
      option
        .setName(`viewable_role`)
        .setDescription(
          `Use channels which this role can view, else will just use @everyone`,
        )
        .setRequired(false),
    )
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
    sendHostMsg(interaction, startGame);
  },
  processNotesModal: processNotesModal,
};
