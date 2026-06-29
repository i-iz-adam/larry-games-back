const { Op } = require(`sequelize`);
const { LottoPlayers, LottoDraws } = require(`inc/database`);
const logger = require(`inc/logger`);
const {
  ContainerBuilder,
  MessageFlags,
  ButtonBuilder,
  ButtonStyle,
  time,
  ModalBuilder,
  LabelBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  roleMention,
} = require(`discord.js`);
const { LarryColours, LarryEmoji } = require(`data/LarryImports`);
const { displayUser, zeroPad } = require(`inc/commonFunctions`);
const { giveCoin, takeCoin } = require(`inc/larryCoin`);

// total 12500
const defaultPrizes = {
  jackpot: 44,
  four: 33,
  three: 22,
  pool: 11, // Goes towards the next jackpot
};

const createLottoDraw = async (interaction, deletePrevious = true) => {
  // already assume there is not one

  const drawDatetime = new Date();
  drawDatetime.setDate(drawDatetime.getDate() + 7);

  const previousDraws = await LottoDraws.findAll({
    where: {
      channel_id: interaction.channel.id,
      numbers: {
        [Op.not]: null,
      },
    },
    order: [[`draw_datetime`, `DESC`]],
  });

  // Check winners for previous draw
  let totalPrizes = 12500;

  if (previousDraws && previousDraws.length > 1) {
    totalPrizes =
      totalPrizes + previousDraws[0].prize_pool + previousDraws[0].takings;
  }

  const selectedRole = !interaction.options
    ? false
    : interaction.options.getRole(`ping_role`);

  let role = !selectedRole ? false : selectedRole.id;

  role =
    !previousDraws || !previousDraws[0] ? role : previousDraws[0].ping_role_id;

  await LottoDraws.create({
    channel_id: interaction.channel.id,
    draw_datetime: drawDatetime,
    prize_pool: totalPrizes,
    role: !role ? null : role.id,
  });

  sendLottoMsg(interaction, deletePrevious);
};

const stopLottoDraw = async (interaction, currentDraw) => {
  if (currentDraw.message_id && currentDraw.message_id !== ``) {
    const msg = await interaction.channel.messages.fetch(
      currentDraw.message_id,
    );
    if (msg) {
      try {
        msg.delete();
      } catch (e) {
        logger.warn(e, `Could not delete lotto msg`);
      }
    }
  }
  await LottoDraws.destroy({ where: { id: currentDraw.id } });
  await interaction.reply({
    content: `${LarryEmoji.skull} Draw cancelled.`,
  });
};

const sendLottoMsg = async (interaction, deletePrevious) => {
  const currentDraw = await LottoDraws.findOne({
    where: {
      channel_id: interaction.channel.id,
      numbers: null,
    },
    order: [[`draw_datetime`, `DESC`]],
  });
  const drawPlayers = await currentDraw.getLottoPlayers();
  if (!currentDraw) {
    interaction.channel.send({
      content: `${LarryEmoji.skull} Could not find draw`,
    });
  } else {
    if (deletePrevious && currentDraw.message_id) {
      const msg = await interaction.channel.messages.fetch(
        currentDraw.message_id,
      );
      if (msg) {
        try {
          msg.delete();
        } catch (e) {
          logger.warn(e, `Could not delete lotto msg`);
        }
      }
    }
    const msgContent = [
      `# Larry Lotto`,
      `${LarryEmoji.line_down} Draw **${currentDraw.id}**, to be drawn ${time(currentDraw.draw_datetime, `R`)}`,
      `-# ${LarryEmoji.line_down} **Jackpot:  ${((currentDraw.prize_pool / 100) * defaultPrizes.jackpot).toFixed(2)} ${LarryEmoji.flashing_coin}**`,
      `-# ${LarryEmoji.line_down} Total Prize Pool: **${currentDraw.prize_pool}** ${LarryEmoji.flashing_coin}`,
      `-# ${LarryEmoji.line_down} Currently **${drawPlayers.length}** player${drawPlayers.length === 1 ? ` has` : `s have`} entered.`,
      `**Entry Fees**`,
      `-# ${LarryEmoji.line_down} \`Random numbers\` **20** ${LarryEmoji.flashing_coin}`,
      `-# ${LarryEmoji.line_down} \`Picked numbers\` **50** ${LarryEmoji.flashing_coin}`,
      `**Click a button to join. You got to be in it to win it!**`,
    ];
    if (!deletePrevious && currentDraw.ping_role_id) {
      msgContent.unshift(roleMention(currentDraw.ping_role_id));
    }
    const lottoContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(msgContent.join(`\n`)),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`lotto_random`)
            .setStyle(ButtonStyle.Primary)
            .setLabel(`Join (Random Numbers)`),
          new ButtonBuilder()
            .setCustomId(`lotto_pick`)
            .setStyle(ButtonStyle.Primary)
            .setLabel(`Join (Pick Numbers)`),
          new ButtonBuilder()
            .setCustomId(`lotto_entries`)
            .setStyle(ButtonStyle.Secondary)
            .setLabel(`Your Entries`),
          new ButtonBuilder()
            .setCustomId(`lotto_history`)
            .setStyle(ButtonStyle.Secondary)
            .setLabel(`Game History`),
        ),
      );

    const msg = await interaction.channel.send({
      components: [lottoContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    await currentDraw.update({ message_id: msg.id });
  }
};

const checkLottoDraws = async (client) => {
  const lottoDraws = await LottoDraws.findAll({
    where: {
      numbers: null,
      draw_datetime: {
        [Op.lt]: new Date(),
      },
    },
  });

  if (lottoDraws.length > 0) {
    for (const lottoDraw of lottoDraws) {
      await processLottoDraw(client, lottoDraw.id);
    }
  }
};

const processLottoDraw = async (client, drawId) => {
  const draw = await LottoDraws.findOne({ where: { id: drawId } });
  const players = await draw.getLottoPlayers(); // get players now to make it easier later.

  if (!draw) return;

  const lottoContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `${!draw.ping_role_id ? `` : roleMention(draw.ping_role_id) + `\n`}# Larry Lotto`,
      ),
    )
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(`Draw **${drawId}** is about to begin...`),
    );

  const theChannel = await client.channels.cache.get(draw.channel_id);

  try {
    if (draw.message_id) {
      const msg = await theChannel.messages.fetch(draw.message_id);

      if (msg) {
        await msg.delete();
      }
    }
  } catch {
    logger.warn(`Unable to delete old Lotto message`);
  }

  const newMsg = await theChannel.send({
    components: [lottoContainer],
    flags: MessageFlags.IsComponentsV2,
  });

  await draw.update({ message_id: newMsg.id });

  const drawnNumbers = [];
  while (drawnNumbers.length < 5) {
    const n = Math.floor(Math.random() * 44) + 1;
    if (!drawnNumbers.includes(n)) {
      drawnNumbers.push(n);
    }
  }
  await draw.update({
    numbers: JSON.stringify(drawnNumbers),
    draw_datetime: new Date(),
  });
  const msgContent = [`-# Draw **${drawId}**`];
  let d = 0;
  const updateMsg = async () => {
    if (msgContent.length < 2) {
      msgContent.push(`# `);
    }
    msgContent[1] = `${msgContent[1]}${d < 1 ? ` ` : LarryEmoji.line_down}${drawnNumbers[d]}`;
    lottoContainer.components[1].setContent(msgContent.join(`\n`));
    await newMsg.edit({ components: [lottoContainer] });
    d++;
    if (d < drawnNumbers.length) {
      setTimeout(updateMsg, 3000);
    } else {
      // end
      lottoContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`Determining winners...`),
      );
      await newMsg.edit({ components: [lottoContainer] });
      const winners = {
        jackpot: [],
        four: [],
        three: [],
      };
      for (const player of players) {
        const playerNumbers = JSON.parse(player.numbers);

        // find number of matches
        let matches = 0;
        for (const drawnNumber of drawnNumbers) {
          if (playerNumbers.includes(drawnNumber)) {
            matches++;
          }
        }
        const initialPool = draw.prize_pool;
        if (matches === 5) {
          winners.jackpot.push(await displayUser(player.user_id, true));
          await giveCoin(
            [player.user_id],
            ((draw.prize_pool / 100) * defaultPrizes.jackpot) /
              winners.jackpot.length,
            theChannel.guild.id,
          );
          await draw.increment({
            prize_pool:
              (((initialPool / 100) * defaultPrizes.jackpot) /
                winners.jackpot.length) *
              -1,
          });
        } else if (matches === 4) {
          winners.four.push(await displayUser(player.user_id, true));
          await giveCoin(
            [player.user_id],
            ((draw.prize_pool / 100) * defaultPrizes.four) /
              winners.four.length,
            theChannel.guild.id,
          );
          await draw.increment({
            prize_pool:
              (((initialPool / 100) * defaultPrizes.four) /
                winners.four.length) *
              -1,
          });
        } else if (matches === 3) {
          winners.three.push(await displayUser(player.user_id, true));
          await giveCoin(
            [player.user_id],
            ((draw.prize_pool / 100) * defaultPrizes.three) /
              winners.three.length,
            theChannel.guild.id,
          );
          await draw.increment({
            prize_pool:
              (((initialPool / 100) * defaultPrizes.three) /
                winners.three.length) *
              -1,
          });
        } else {
          // They didn't win
        }
      }
      const winnerText = [`-# **Winners:**`];
      if (winners.jackpot.length > 0) {
        winnerText.push(
          `${LarryEmoji.line_down} **WON THE JACKPOT OF ${((draw.prize_pool / 100) * defaultPrizes.jackpot) / winners.jackpot.length}${winners.jackpot.length === 1 ? `` : ` EACH`}!**:\n> ${winners.jackpot.join(` `)}`,
        );
      } else {
        winnerText.push(
          `${LarryEmoji.line_down} NOBODY won the jackpot this time.`,
        );
      }
      if (winners.four.length > 0) {
        winnerText.push(
          `${LarryEmoji.line_down} Matched **4** numbers and win **${((draw.prize_pool / 100) * defaultPrizes.four) / winners.four.length}**${winners.four.length === 1 ? `` : ` each`}:\n> -# ${winners.four.join(` `)} `,
        );
      }
      if (winners.three.length > 0) {
        winnerText.push(
          `${LarryEmoji.line_down} Matched **3** numbers and win **${((draw.prize_pool / 100) * defaultPrizes.three) / winners.three.length}**${winners.three.length === 1 ? `` : ` each`}:\n> -# ${winners.three.join(` `)}`,
        );
      }
      winnerText.push(
        ``,
        `-# _Funds not won will go towards next week's draw._`,
      );
      lottoContainer.components[2].setContent(winnerText.join(`\n`));
      await newMsg.edit({ components: [lottoContainer] });
      createLottoDraw(newMsg, false);
    }
  };
  setTimeout(updateMsg, 3000);
  // Start rolling
  // Return result 1 at a time
  // Send result
  // Determine winners
  // Announce winners
  // Give prizes
  // Setup new draw
  // Save message
};

const lottoPickNumbers = async (user_id, drawNumber, pickedNumbers = []) => {
  const lottoDraw = await LottoDraws.findOne({
    where: { id: drawNumber },
  });

  if (!lottoDraw) {
    logger.warn(drawNumber, `Could not find Lotto draw.`);
    return [false, `Could not find Lotto draw.`];
  } else {
    const numbersToUse = pickedNumbers;

    while (numbersToUse.length < 5) {
      const n = Math.floor(Math.random() * 44) + 1;
      if (!numbersToUse.includes(n)) {
        numbersToUse.push(n);
      }
    }
    numbersToUse.sort((a, b) => a - b);
    // Allow multiple entries?
    const lottoPlayer = await LottoPlayers.create({
      user_id: user_id,
      numbers: JSON.stringify(numbersToUse),
    });
    await lottoDraw.addLottoPlayer(lottoPlayer);
    return [true, numbersToUse];
  }
};

const processLottoActions = async (interaction) => {
  if (interaction.customId === `lotto_entries`) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    getLottoEntries(interaction);
  } else if (interaction.customId === `lotto_history`) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    getLottoHistory(interaction);
  } else {
    const currentDraw = await LottoDraws.findOne({
      where: {
        channel_id: interaction.channel.id,
        draw_datetime: {
          [Op.gt]: new Date(),
        },
      },
    });
    if (!currentDraw) {
      interaction.reply({
        content: `${LarryEmoji.skull} Could not locate draw.`,
        flags: MessageFlags.Ephemeral,
      });
    } else {
      const entries = await LottoPlayers.findAll({
        where: {
          user_id: interaction.user.id,
          LottoDrawId: currentDraw.id,
        },
      });
      if (entries && entries.length > 9) {
        interaction.reply({
          content: `${LarryEmoji.skull} You've entered too many times (max 10).`,
          flags: MessageFlags.Ephemeral,
        });
      } else {
        const result = await takeCoin(
          interaction.user.id,
          interaction.customId === `lotto_random` ? 20 : 50,
        );

        if (!result || !result[1]) {
          interaction.reply({
            content: `${LarryEmoji.skull} You do not have enough ${LarryEmoji.larry_gold}.`,
            flags: MessageFlags.Ephemeral,
          });
        } else if (interaction.customId === `lotto_random`) {
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          const lottoResult = await lottoPickNumbers(
            interaction.user.id,
            currentDraw.id,
          );

          if (!lottoResult || lottoResult[0] !== true) {
            await interaction.followUp(result[1]);
          } else {
            await interaction.followUp(
              `-# **Your numbers for draw ${currentDraw.id}:**\n> # ${lottoResult[1].join(LarryEmoji.line_down)}`,
            );
            sendLottoMsg(interaction, true);
          }
        } else if (interaction.customId === `lotto_pick`) {
          // modal to pick
          const modal = new ModalBuilder()
            .setCustomId(`lotto_modal`)
            .setTitle(`Larry Lotto`)
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `Pick up to **5** numbers over the **3** menus.\n-# _Note: If you pick too many, only the lowst 5 will be selected_`,
              ),
            );
          const lottoMenus = {
            "1-15": new StringSelectMenuBuilder()
              .setCustomId(`1-15`)
              .setMinValues(0)
              .setMaxValues(5)
              .setRequired(false),
            "16-30": new StringSelectMenuBuilder()
              .setCustomId(`16-30`)
              .setMinValues(0)
              .setMaxValues(5)
              .setRequired(false),
            "31-45": new StringSelectMenuBuilder()
              .setCustomId(`31-45`)
              .setMinValues(0)
              .setMaxValues(5)
              .setRequired(false),
          };

          for (let n = 1; n <= 45; n++) {
            const menuItem = new StringSelectMenuOptionBuilder()
              .setValue(`${n}`)

              .setLabel(`${n}`);
            if (n <= 15) {
              lottoMenus[`1-15`].addOptions(menuItem);
            } else if (n > 15 && n <= 30) {
              lottoMenus[`16-30`].addOptions(menuItem);
            } else {
              lottoMenus[`31-45`].addOptions(menuItem);
            }
          }

          for (const menuItem of Object.keys(lottoMenus)) {
            const lottoLabel = new LabelBuilder()
              .setLabel(menuItem)
              .setStringSelectMenuComponent(lottoMenus[menuItem]);
            modal.addLabelComponents(lottoLabel);
          }

          await interaction.showModal(modal);

          interaction.awaitModalSubmit({ time: 120_000 }).then(async (i) => {
            const fieldOne = i.fields.getStringSelectValues(`1-15`);
            const fieldTwo = i.fields.getStringSelectValues(`16-30`);
            const fieldThree = i.fields.getStringSelectValues(`31-45`);
            const selectedNumbers = fieldOne.concat(fieldTwo, fieldThree);

            const lottoResult = await lottoPickNumbers(
              i.user.id,
              currentDraw.id,
              selectedNumbers,
            );
            if (!lottoResult || lottoResult[0] !== true) {
              await i.reply({
                content: lottoResult[1],
                flags: MessageFlags.Ephemeral,
              });
            } else {
              await i.reply({
                content: `-# **Your numbers for draw ${currentDraw.id}:**\n> # ${lottoResult[1].join(LarryEmoji.line_down)}`,
                flags: MessageFlags.Ephemeral,
              });
              sendLottoMsg(interaction, true);
            }
          });
        }
      }
    }
  }
};

const getLottoHistory = async (interaction) => {
  const allDraws = await LottoDraws.findAll({
    where: { channel_id: interaction.channel.id },
    order: [[`draw_datetime`, `DESC`]],
  });
  const allPlayers = await LottoPlayers.findAll();

  const content = [`### Last 20 Draws`];

  for (const draw of allDraws.slice(0, 20)) {
    const numbers = !draw.numbers ? null : JSON.parse(draw.numbers);
    if (numbers) numbers.sort((a, b) => a - b);
    const players = allPlayers.filter((p) => p.LottoDrawId === draw.id);
    // TODO - determine how many winners...
    content.push(
      `-# **Draw ${draw.id}**, drawn ${time(draw.draw_datetime, `R`)}`,
      `> -# ${!numbers ? `Not drawn` : numbers.join(LarryEmoji.line_down)}`,
      `> -# ${!players ? `0` : players.length} players`,
    );
  }
  const historyContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(content.join(`\n`)),
    );
  interaction.followUp({
    components: [historyContainer],
    flags: MessageFlags.IsComponentsV2,
  });
};

const getLottoEntries = async (interaction) => {
  const currentDraw = await LottoDraws.findOne({
    where: {
      numbers: null,
      channel_id: interaction.channel.id,
    },
  });

  if (!currentDraw) {
    await interaction.followUp(`No draw found.`);
  } else {
    const drawEnties = await LottoPlayers.findAll({
      where: {
        user_id: interaction.user.id,
        LottoDrawId: currentDraw.id,
      },
    });
    if (!drawEnties || drawEnties.length < 1) {
      await interaction.followUp(`No entries found.`);
    } else {
      const content = [`### Lotto Entries`, `-# Draw **${currentDraw.id}**`];

      for (const entry of drawEnties) {
        const numbers = JSON.parse(entry.numbers);
        content.push(
          ``,
          `> ${numbers.map((n) => `\`` + zeroPad(n, 2) + `\``).join(LarryEmoji.line_down)}`,
        );
      }

      const entriesContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.default)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(content.join(`\n`)),
        );
      await interaction.followUp({
        components: [entriesContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    }
  }
};

module.exports = {
  lottoPickNumbers: lottoPickNumbers,
  createLottoDraw: createLottoDraw,
  processLottoDraw: processLottoDraw,
  processLottoActions: processLottoActions,
  sendLottoMsg: sendLottoMsg,
  stopLottoDraw: stopLottoDraw,
  getLottoHistory: getLottoHistory,
  checkLottoDraws: checkLottoDraws,
  getLottoEntries: getLottoEntries,
};
