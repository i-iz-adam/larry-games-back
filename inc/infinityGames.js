const { ContainerBuilder, MessageFlags, roleMention } = require(`discord.js`);
const logger = require(`inc/logger`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { romanise, zeroPad, displayUser, calcTime, formatDuration } = require(
  `inc/commonFunctions`,
);
const dayjs = require(`dayjs`);
const duration = require(`dayjs/plugin/duration`);
dayjs.extend(duration);
const { giveCoin, takeCoin, getCoin } = require(`inc/larryCoin.js`);
const { Op, Sequelize } = require(`sequelize`);
const { InfinityChannels, InfinityPlayers } = require(`inc/database`);
const wordChecker = require(`inc/wordChecker`);
const { testMode } = require("data/config");

const getLetterFromNumber = (num) => {
  const ordA = `a`.charCodeAt(0);
  const ordZ = `z`.charCodeAt(0);
  const len = ordZ - ordA + 1;

  let s = ``;
  while (num >= 0) {
    s = String.fromCharCode((num % len) + ordA) + s;
    num = Math.floor(num / len) - 1;
  }
  return s;
};

const newRound = async (channel, client) => {
  const activeChannel = await InfinityChannels.findOne({
    where: { channel_id: channel.id },
  });

  if (client.activeInfinity && client.activeInfinity.has(channel.id)) {
    client.activeInfinity.delete(channel.id);
  }

  if (activeChannel.mode.includes(`math_`)) {
    const equationTypes = !activeChannel.mode.includes(`complex`)
      ? [`+`, `-`]
      : [`+`, `-`, `÷`, `x`];

    const selectedEquationType =
      equationTypes[Math.floor(Math.random() * equationTypes.length)];

    let theAnswer;
    let firstNumber = 0;
    let secondNumber = 0;
    let theQuestion;
    const bonusRound = Math.floor(Math.random() * 9);

    if (!activeChannel.mode.includes(`time`)) {
      while (
        !Number.isInteger(theAnswer) ||
        (!activeChannel.mode.includes(`decimals`) && theAnswer % 1 != 0)
      ) {
        firstNumber = Math.floor(Math.random() * 100);
        secondNumber = Math.floor(Math.random() * 100);

        if (selectedEquationType == `+`) {
          theAnswer = firstNumber + secondNumber;
        } else if (selectedEquationType == `-`) {
          theAnswer = firstNumber - secondNumber;
        } else if (selectedEquationType == `÷`) {
          if (bonusRound < 2) {
            // to stop mystery numbers
            firstNumber = firstNumber === 0 ? 1 : firstNumber;
            secondNumber = secondNumber === 0 ? 1 : secondNumber;
          }
          theAnswer = firstNumber / secondNumber;
        } else {
          if (bonusRound < 2) {
            // to stop mystery numbers
            firstNumber = firstNumber === 0 ? 1 : firstNumber;
            secondNumber = secondNumber === 0 ? 1 : secondNumber;
          }
          theAnswer = firstNumber * secondNumber;
        }
      }

      // if bonus, save theQuestion with the number changed to X and ?? changed to theAnswer, then set theAnswer to be the replaced number
      if (!activeChannel.mode.includes(`roman`)) {
        theQuestion = `${bonusRound < 2 ? `-# **BONUS ROUND**\n` : ``}# **${
          bonusRound == 0 ? `??` : firstNumber
        }** [${selectedEquationType}](<https://google.com/s=${selectedEquationType}>) **${
          bonusRound == 1 ? `??` : secondNumber
        }** [=](<https://google.com/s=equals>) **${bonusRound < 2 ? theAnswer : `??`}**`;
      } else {
        theQuestion = `${bonusRound < 2 ? `-# **BONUS ROUND**\n` : ``}# **${
          bonusRound == 0 ? `??` : firstNumber > 0 ? romanise(firstNumber) : `0`
        }** [${selectedEquationType}](<https://google.com/s=${selectedEquationType}>) **${
          bonusRound == 1
            ? `??`
            : secondNumber > 0
              ? romanise(secondNumber)
              : `0`
        }** [=](<https://google.com/s=equals>) **${bonusRound < 2 ? (theAnswer > 0 ? romanise(theAnswer) : `0`) : `??`}**`;
      }
    } else {
      const firstNumberArr = []; // hours,minutes
      const secondNumberArr = []; // hours,minutes
      firstNumberArr.push(Math.floor(Math.random() * 23)); // Add hour
      firstNumberArr.push(Math.floor(Math.random() * 59)); // add minutes
      secondNumberArr.push(Math.floor(Math.random() * 3)); // Add up to 3 hours
      secondNumberArr.push(Math.floor(Math.random() * 59)); // Add up to 59 mins
      theAnswer = calcTime(
        firstNumberArr[0],
        firstNumberArr[1],
        secondNumberArr[0],
        secondNumberArr[1],
        selectedEquationType,
      );

      firstNumber = `${zeroPad(firstNumberArr[0], 2, `0`)}:${zeroPad(
        firstNumberArr[1],
        2,
        `0`,
      )}`;
      secondNumber = `${zeroPad(secondNumberArr[0], 2, `0`)}:${zeroPad(
        secondNumberArr[1],
        2,
        `0`,
      )}`;

      theQuestion = `${bonusRound < 2 ? `-# **BONUS ROUND**\n` : ``}# **${bonusRound == 0 ? `??` : firstNumber}** [${selectedEquationType}](<https://google.com/s=${selectedEquationType}>) **${bonusRound == 1 ? `??` : secondNumber}** [=](<https://google.com/s=equals>) **${bonusRound < 2 ? theAnswer : `??`}**`;
    }

    await activeChannel.update({
      question: theQuestion,
      answer:
        bonusRound >= 2
          ? theAnswer.toString()
          : bonusRound === 1
            ? secondNumber.toString()
            : firstNumber.toString(),
      question_time: new Date(),
      data: {
        bonus: bonusRound,
      },
    });

    // send message to channel

    const messageContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `-# **Q${activeChannel.total + 1}:** \n${theQuestion}`,
        ),
      );

    await channel.send({
      components: [messageContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  } else if (activeChannel.mode === `higherlower`) {
    const newAnswer = Math.floor(Math.random() * (1000 - 1) + 1);
    await activeChannel.update({
      answer: newAnswer,
      data: {
        lowest: 0,
        highest: 0,
        attempts: 0,
      },
    });

    const messageContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`-# **Guess a number between:**\n# 1 and 1000`),
      );

    await channel.send({
      components: [messageContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  } else if (activeChannel.mode === `words`) {
    // start words

    await activeChannel.update({
      question: !activeChannel.question ? `larry` : activeChannel.question,
      data: !activeChannel.data
        ? { larry: new Date().getTime() }
        : activeChannel.data,
    });

    const messageContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `-# **Say a word that starts with the last letter of...**\n# **${activeChannel.question.toUpperCase()}**`,
        ),
      );

    await channel.send({
      components: [messageContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  } else if (activeChannel.mode.includes(`counting_`)) {
    await activeChannel.update({
      question: `0`,
      data: {
        best: 1,
      },
    });
    let firstAnswer = activeChannel.mode.includes(`numbers`) ? `1` : `A`;
    firstAnswer = !activeChannel.mode.includes(`roman`) ? firstAnswer : `I`;
    const messageContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `-# **Counting started...**\n> You must start with **${firstAnswer}**`,
        ),
      );

    await channel.send({
      components: [messageContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  }
};

const doResetGame = async (channel, deleteGame = false) => {
  try {
    const infinityChannel = await InfinityChannels.findOne({
      where: { channel_id: channel.id },
    });
    if (!infinityChannel) {
      return false;
    } else {
      await InfinityPlayers.destroy({
        where: {
          InfinityChannelId: infinityChannel.id,
        },
      });
      if (!deleteGame) {
        await infinityChannel.update({
          question: null,
          answer: null,
          last_reminder: null,
          data: null,
        });
      } else {
        await infinityChannel.destroy();
      }
      return true;
    }
  } catch (e) {
    logger.error(e, `Reset Infinity Error`);
    return false;
  }
};

module.exports = {
  createInfinityChannel: async (channelId, mode) => {
    return await InfinityChannels.create({
      channel_id: channelId,
      mode: mode,
    });
  },
  checkInfinityReset: async (client, period = `daily`) => {
    const allReset = await InfinityChannels.findAll({
      where: {
        auto_reset: period,
      },
    });

    for (const channel of allReset) {
      const theChannel = await client.channels.cache.get(channel.channel_id);
      await doResetGame(theChannel, false);
      newRound(theChannel, client);
      continue;
    }
    return;
  },
  unstickInfinity: async (interaction) => {
    if (interaction.client.activeGames.has(interaction.channel.id)) {
      interaction.client.activeGames.delete(interaction.channel.id);
    }
    if (interaction.client.activeInfinity.has(interaction.channel.id)) {
      interaction.client.activeInfinity.delete(interaction.channel.id);
    }
    interaction.client.activeGames.set(interaction.channel.id, {
      game: `infinity`,
    });
    newRound(interaction.channel, interaction.client);
  },
  newRound: newRound,
  getInfinityChannel: async (channel) => {
    return await InfinityChannels.findOne({
      where: { channel_id: channel.id },
    });
  },
  processInfinityAnswer: async (message) => {
    const activeChannel = await InfinityChannels.findOne({
      where: { channel_id: message.channel.id },
    });
    if (!activeChannel) {
      logger.info(`Clearing invalid infinity game`);
      message.client.activeGames.delete(message.channel.id);
      return;
    }
    const [infinityPlayer] = await InfinityPlayers.findOrCreate({
      where: {
        user_id: message.author.id,
        InfinityChannelId: activeChannel.id,
      },
    });
    if (activeChannel.mode.includes(`math_`) && activeChannel.answer !== null) {
      try {
        if (
          message.content.split(` `).length > 1 ||
          ((activeChannel.mode === `math_complex` ||
            activeChannel.mode === `math_basic`) &&
            isNaN(parseInt(message.content))) ||
          message.client.activeInfinity.has(message.channel.id)
        ) {
          message.react(
            !activeChannel.warning_emoji
              ? LarryEmoji.warn
              : activeChannel.warning_emoji,
          );
        } else {
          message.client.activeInfinity.set(message.channel.id, true);
          const actualAnswer = !activeChannel.mode.includes(`roman`)
            ? activeChannel.answer
            : activeChannel.answer < 0
              ? "-" + romanise(activeChannel.answer * -1)
              : romanise(activeChannel.answer);

          if (
            (activeChannel.mode.includes(`roman`) &&
              message.content.toUpperCase() !== actualAnswer) ||
            (!activeChannel.mode.includes(`roman`) &&
              parseInt(message.content) !== parseInt(actualAnswer))
          ) {
            // it's incorrect
            message.react(
              !activeChannel.incorrect_emoji
                ? LarryEmoji.cross
                : activeChannel.incorrect_emoji,
            );
            await infinityPlayer.update({
              incorrect: infinityPlayer.incorrect + 1,
              streak: 0,
            });
            message.client.activeInfinity.delete(message.channel.id);
          } else {
            // correct
            message.react(
              !activeChannel.correct_emoji
                ? LarryEmoji.check
                : activeChannel.correct_emoji,
            );
            await activeChannel.update({
              answer: null,
              total: activeChannel.total + 1,
            });

            const timeDiff =
              new Date().getTime() -
              new Date(activeChannel.question_time).getTime();

            const activeChannelFastest = await InfinityPlayers.findOne({
              where: { InfinityChannelId: activeChannel.id },
              order: [[`fastest_time`, `ASC`]],
            });
            const activeChannelSlowest = await InfinityPlayers.findOne({
              where: { InfinityChannelId: activeChannel.id },
              order: [[`slowest_time`, `DESC`]],
            });

            const channelFastest =
              !activeChannelFastest.fastest_time ||
              timeDiff < activeChannelFastest.fastest_time
                ? true
                : false;
            const channelSlowest =
              !activeChannelSlowest.slowest_time ||
              timeDiff > activeChannelSlowest.slowest_time
                ? true
                : false;
            const personalFastest =
              !infinityPlayer.fastest_time ||
              timeDiff < infinityPlayer.fastest_time
                ? true
                : false;
            const personalSlowest =
              !infinityPlayer.slowest_time ||
              timeDiff > infinityPlayer.slowest_time
                ? true
                : false;
            const bestStreak =
              infinityPlayer.streak + 1 > infinityPlayer.best_streak
                ? true
                : false;
            const wasLastPlayer =
              activeChannel.last_user !== message.author.id ? false : true;

            await infinityPlayer.update({
              streak: !wasLastPlayer ? 1 : infinityPlayer.streak + 1,
              correct: infinityPlayer.correct + 1,
              best_streak: !bestStreak
                ? infinityPlayer.best_streak
                : infinityPlayer.correct + 1,
              fastest_time: !personalFastest
                ? infinityPlayer.fastest_time
                : timeDiff,
              slowest_time: !personalSlowest
                ? infinityPlayer.slowest_time
                : timeDiff,
            });
            await infinityPlayer.reload();
            if (!wasLastPlayer) {
              await activeChannel.update({ last_user: message.author.id });
            }

            const answerContent = [
              `${await displayUser(message.author.id, true)} got the answer in **${formatDuration(dayjs.duration(timeDiff))}**.`,
              `-# ${LarryEmoji.line_down} That's **${infinityPlayer.streak}** in a row! ${bestStreak ? `NEW BEST STREAK` : `Best streak: **` + infinityPlayer.best_streak + `**`}`,
              `-# ${LarryEmoji.line_down} Accuracy: **${(infinityPlayer.correct > 0 ? (infinityPlayer.correct / (infinityPlayer.correct + infinityPlayer.incorrect)) * 100 : 0).toFixed(2)}%**`,
              `-# ${LarryEmoji.line_down} ${!personalFastest ? `🏎️ Fastest time: **${formatDuration(dayjs.duration(infinityPlayer.fastest_time))}**` : `NEW FASTEST TIME`}`,
              `-# ${LarryEmoji.line_down} ${!channelFastest ? `🏎️ Channel fastest: **${formatDuration(dayjs.duration(activeChannelFastest.fastest_time))}** (${await displayUser(activeChannelFastest.user_id, false)})` : `NEW CHANNEL FASTEST`}`,
              `-# ${LarryEmoji.line_down} ${!personalSlowest ? `🐢 Slowest time: **${formatDuration(dayjs.duration(infinityPlayer.slowest_time))}**` : `NEW SLOWEST TIME`}`,
              `-# ${LarryEmoji.line_down} ${!channelSlowest ? `🐢 Channel slowest: **${formatDuration(dayjs.duration(activeChannelSlowest.slowest_time))}** (${await displayUser(activeChannelSlowest.user_id, false)})` : `NEW CHANNEL SLOWEST`}`,
            ];
            const channelData = { ...activeChannel.data };
            if (channelData && channelData.bonus < 2) {
              answerContent.push(
                ``,
                `_For answering the bonus round, ${await displayUser(message.author.id, true)} gets an extra **10** points!_`,
              );
              await infinityPlayer.increment({ correct: 10 });
            }

            // Send a response
            const responseContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.success)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(answerContent.join(`\n`)),
              );

            await message.channel.send({
              components: [responseContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            const channelTop = await InfinityPlayers.findAll({
              where: { InfinityChannelId: activeChannel.id },
              order: [
                [`correct`, `DESC`],
                [`incorrect`, `ASC`],
                [`fastest_time`, `ASC`],
              ],
              limit: 20,
            });

            const scoreOutput = [`-# **Top 20 Scores**`];
            for (const player of channelTop) {
              scoreOutput.push(
                `\`${zeroPad(player.correct - player.incorrect, 6)}\` ${await displayUser(player.user_id, false)}`,
              );
            }

            const scoreContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.default)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(scoreOutput.join(`\n`)),
              );

            await message.channel.send({
              components: [scoreContainer],
              flags: MessageFlags.IsComponentsV2,
              allowedMentions: {},
            });

            setTimeout(newRound, 10000, message.channel, message.client);
          }
        }
      } catch (e) {
        logger.warn(e, `Unable to process infinity MATH answer`);
        message.client.activeInfinity.delete(message.channel.id);
      }
    } else if (activeChannel.mode === `words`) {
      try {
        if (
          message.content.split(` `).length > 1 ||
          message.client.activeInfinity.has(message.channel.id)
        ) {
          message.react(
            !activeChannel.warning_emoji
              ? LarryEmoji.warn
              : activeChannel.warning_emoji,
          );
          await message.reply(`No chatting.`);
        } else {
          message.client.activeInfinity.set(message.channel.id, true);
          const firstLetter = message.content.toLowerCase().charAt(0);
          const lastLetter = activeChannel.question
            .toLowerCase()
            .charAt(activeChannel.question.length - 1);
          if (firstLetter !== lastLetter) {
            message.react(
              !activeChannel.incorrect_emoji
                ? LarryEmoji.cross
                : activeChannel.incorrect_emoji,
            );
            await infinityPlayer.update({
              incorrect: infinityPlayer.incorrect + 1,
              streak: 0,
            });

            message
              .reply(`Does not start with last letter of previous word.`)
              .catch((e) => {
                logger.warn(e, `Infinity reply error`);
                if (e.message.includes(`read message history`)) {
                  message.channel.send(
                    `Please enable "Read Message History" permissions.`,
                  );
                }
              })
              .finally(() => {
                message.client.activeInfinity.delete(message.channel.id);
              });
          } else {
            const now = new Date();
            now.setDate(now.getDate() - 1);

            const usedWords = !testMode
              ? JSON.parse(activeChannel.data)
              : { ...activeChannel.data };

            if (
              usedWords[message.content.toLowerCase()] &&
              now.getTime() < parseInt(usedWords[message.content.toLowerCase()])
            ) {
              message.react(
                !activeChannel.incorrect_emoji
                  ? LarryEmoji.cross
                  : activeChannel.incorrect_emoji,
              );
              await infinityPlayer.update({
                incorrect: infinityPlayer.incorrect + 1,
                streak: 0,
              });
              await message.reply(`Re-used word.`);
              message.client.activeInfinity.delete(message.channel.id);
            } else {
              const wordIsValid = await wordChecker(
                message.content.toLowerCase(),
              );
              if (!wordIsValid) {
                message.react(
                  !activeChannel.incorrect_emoji
                    ? LarryEmoji.cross
                    : activeChannel.incorrect_emoji,
                );
                await infinityPlayer.update({
                  incorrect: infinityPlayer.incorrect + 1,
                  streak: 0,
                });
                await message.reply(`Invalid word`);
                message.client.activeInfinity.delete(message.channel.id);
              } else {
                message.react(
                  !activeChannel.correct_emoji
                    ? LarryEmoji.check
                    : activeChannel.correct_emoji,
                );
                usedWords[message.content.toLowerCase()] = new Date().getTime();
                const bestStreak =
                  infinityPlayer.streak + 1 > infinityPlayer.best_streak
                    ? true
                    : false;
                const wasLastPlayer =
                  activeChannel.last_user !== message.author.id ? false : true;
                await infinityPlayer.update({
                  streak: !wasLastPlayer ? 1 : infinityPlayer.streak + 1,
                  correct: infinityPlayer.correct + 5,
                  best_streak: !bestStreak
                    ? infinityPlayer.best_streak
                    : infinityPlayer.streak + 1,
                });

                await activeChannel.update({
                  question: message.content.toLowerCase(),
                  last_user: message.author.id,
                  total: activeChannel.total + 1,
                  data: usedWords,
                });

                const answerContent = [
                  `${await displayUser(message.author.id, true)} answered **${message.content.toUpperCase()}**, thats **${infinityPlayer.streak}** in a row!`,
                  `-# _${wordIsValid === true ? `No definition available.` : wordIsValid}_`,
                  `-# ${LarryEmoji.line_down} Accuracy: **${(infinityPlayer.correct > 0 ? (infinityPlayer.correct / (infinityPlayer.correct + infinityPlayer.incorrect)) * 100 : 0).toFixed(2)}%**`,
                  `-# ${LarryEmoji.line_down} ${bestStreak ? `NEW BEST STREAK` : `Best streak: **` + infinityPlayer.best_streak + `**`}`,
                ];

                // Send a response
                const responseContainer = new ContainerBuilder()
                  .setAccentColor(LarryColours.success)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(answerContent.join(`\n`)),
                  );

                await message.channel.send({
                  components: [responseContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                /* await message.channel.send({
                  content: `[${message.content.toUpperCase()}](https://www.dictionary.com/browse/${message.content.toLowerCase()})`,
                });
*/
                const channelTop = await InfinityPlayers.findAll({
                  where: { InfinityChannelId: activeChannel.id },
                  attributes: [
                    `user_id`,
                    [
                      Sequelize.fn(
                        "SUM",
                        Sequelize.where(
                          Sequelize.col("correct"),
                          "-",
                          Sequelize.col("incorrect"),
                        ),
                      ),
                      "total",
                    ],
                  ],
                  group: [`user_id`],
                  order: [[`total`, `DESC`]],
                  limit: 20,
                });

                const scoreOutput = [
                  `### Score Update`,
                  `-# **Top 20 Scores**`,
                ];
                for (const player of channelTop) {
                  scoreOutput.push(
                    `\`${zeroPad(parseInt(player.dataValues.total) < 1 ? 0 : player.dataValues.total, 6)}\` ${await displayUser(player.user_id, false)}`,
                  );
                }

                const scoreContainer = new ContainerBuilder()
                  .setAccentColor(LarryColours.default)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(scoreOutput.join(`\n`)),
                  );

                await message.channel.send({
                  components: [scoreContainer],
                  flags: MessageFlags.IsComponentsV2,
                  allowedMentions: {},
                });

                setTimeout(newRound, 10000, message.channel, message.client);
              }
            }
          }
        }
      } catch (e) {
        logger.warn(e, `Unable to process infinity WORD answer`);
        message.client.activeInfinity.delete(message.channel.id);
      }
    } else if (activeChannel.mode === `higherlower`) {
      try {
        if (
          message.content.split(` `).length > 1 ||
          isNaN(parseFloat(message.content)) ||
          message.client.activeInfinity.has(message.channel.id)
        ) {
          message.react(
            !activeChannel.warning_emoji
              ? LarryEmoji.warn
              : activeChannel.warning_emoji,
          );
        } else {
          message.client.activeInfinity.set(message.channel.id, true);
          const channelData = !testMode
            ? JSON.parse(activeChannel.data)
            : { ...activeChannel.data };
          channelData.attempts = !channelData.attempts
            ? 1
            : parseInt(channelData.attempts) + 1;

          if (
            channelData.highest &&
            parseInt(message.content) > parseInt(channelData.highest)
          ) {
            // higher than highest
            message.react(
              !activeChannel.incorrect_emoji
                ? LarryEmoji.cross
                : activeChannel.incorrect_emoji,
            );
            await infinityPlayer.update({
              incorrect: infinityPlayer.incorrect + 10,
              streak: 0,
            });
            await activeChannel.update({
              data: !testMode ? JSON.stringify(channelData) : channelData,
            });
            message.client.activeInfinity.delete(message.channel.id);
          } else if (
            channelData.lowest &&
            parseInt(message.content) < parseInt(channelData.lowest)
          ) {
            // lower than lowest
            message.react(
              !activeChannel.incorrect_emoji
                ? LarryEmoji.cross
                : activeChannel.incorrect_emoji,
            );
            await infinityPlayer.update({
              incorrect: infinityPlayer.incorrect + 10,
              streak: 0,
            });
            await activeChannel.update({
              data: channelData,
            });
            message.client.activeInfinity.delete(message.channel.id);
          } else if (
            parseInt(message.content) < parseInt(activeChannel.answer)
          ) {
            // higher
            message.react(LarryEmoji.up);
            await infinityPlayer.update({
              incorrect: infinityPlayer.incorrect + 1,
              streak: 0,
            });
            channelData.lowest = parseInt(message.content);
            await activeChannel.update({
              data: channelData,
            });
            message.client.activeInfinity.delete(message.channel.id);
          } else if (
            parseInt(message.content) > parseInt(activeChannel.answer)
          ) {
            channelData.highest = parseInt(message.content);
            message.react(LarryEmoji.down);
            await infinityPlayer.update({
              incorrect: infinityPlayer.incorrect + 1,
              streak: 0,
            });
            await activeChannel.update({
              data: channelData,
            });
            message.client.activeInfinity.delete(message.channel.id);
          } else {
            // correct
            message.react(
              !activeChannel.correct_emoji
                ? LarryEmoji.check
                : activeChannel.correct_emoji,
            );
            const points =
              !channelData ||
              !channelData.attempts ||
              parseInt(channelData.attempts) >= 100
                ? 1
                : 100 - parseInt(channelData.attempts);

            const answerContent = [
              `${await displayUser(message.author.id, true)} guessed **${activeChannel.answer}** correctly after **${channelData.attempts}** attempt${channelData.attempts === 1 ? `` : `s`}, earning them **${points}** point${points === 1 ? `` : `s`}!`,
            ];
            await infinityPlayer.increment({ correct: points });
            // Send a response
            const responseContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.success)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(answerContent.join(`\n`)),
              );
            const channelTop = await InfinityPlayers.findAll({
              where: { InfinityChannelId: activeChannel.id },
              order: [
                [`correct`, `DESC`],
                [`incorrect`, `ASC`],
              ],
              limit: 20,
            });

            const scoreOutput = [`-# **Top 20 Scores**`];
            for (const player of channelTop) {
              scoreOutput.push(
                `\`${zeroPad(player.correct - player.incorrect, 6)}\` ${await displayUser(player.user_id, false)}`,
              );
            }

            const scoreContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.default)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(scoreOutput.join(`\n`)),
              );

            await message.channel.send({
              components: [responseContainer, scoreContainer],
              flags: MessageFlags.IsComponentsV2,
              allowedMentions: {},
            });
            setTimeout(newRound, 10000, message.channel, message.client);
          }
        }
      } catch (e) {
        logger.warn(e, `Unable to process infinity HL answer`);
        message.client.activeInfinity.delete(message.channel.id);
      }
    } else if (activeChannel.mode.includes(`counting_`)) {
      // do they have coin?
      const previousNumber = parseInt(activeChannel.question);
      const coin = await getCoin(message.author.id);

      if (!coin[0] || coin[1] < 50) {
        message.delete();
        const response = await message.channel.send(
          `${LarryEmoji.skull} Players require at least **50**${LarryEmoji.larry_gold} to play counting.`,
        );
        setTimeout(() => {
          response.delete();
        }, 10000);
      } else if (
        activeChannel.last_user === message.author.id ||
        message.content.split(` `).length > 1 ||
        (activeChannel.mode === `counting_numbers` &&
          isNaN(parseInt(message.content)))
      ) {
        message.react(
          !activeChannel.warning_emoji
            ? LarryEmoji.warn
            : activeChannel.warning_emoji,
        );
      } else if (
        (activeChannel.mode.includes(`numbers`) &&
          parseInt(message.content) != previousNumber + 1) ||
        (activeChannel.mode.includes(`letters`) &&
          message.content.toLowerCase() !=
            getLetterFromNumber(previousNumber + 1)) ||
        (activeChannel.mode.includes(`roman`) &&
          message.content.toUpperCase() != romanise(previousNumber + 1))
      ) {
        message.react(
          !activeChannel.incorrect_emoji
            ? LarryEmoji.cross
            : activeChannel.incorrect_emoji,
        );
        message.reply(
          `${LarryEmoji.skull} You lose **50**${LarryEmoji.larry_gold} for your incorrect answer.`,
        );
        await takeCoin(message.author.id, 50);

        // remove 50 coin
      } else {
        message.react(
          !activeChannel.correct_emoji
            ? LarryEmoji.check
            : activeChannel.correct_emoji,
        );
        await activeChannel.update({
          last_user: message.author.id,
          question: previousNumber + 1,
          data: {
            best:
              previousNumber + 1 > activeChannel.data.best
                ? previousNumber + 1
                : activeChannel.data.best,
          },
        });

        if ((previousNumber + 1) % 100 === 0) {
          await giveCoin([message.author.id], 100, message.channel.guild.id);
          message.react(`💯`);
        } else if ((previousNumber + 1).toString().includes(`69`)) {
          await giveCoin([message.author.id], 69, message.channel.guild.id);
          message.react(`😏`);
        } else if ((previousNumber + 1).toString().includes(`666`)) {
          await giveCoin([message.author.id], 666, message.channel.guild.id);
          message.react(`😈`);
        }
      }
    }

    // If mode is words, it must start with the last of question, and not exist in previous words
    // If mode is H/L, check if its higher, lower or exact to answer
  },
  refreshInfinityGames: async (client) => {
    logger.info(`** Refreshing INFINITY games...`);
    const allGames = await InfinityChannels.findAll();

    for (const game of allGames) {
      const gameChannel = await client.channels.cache.get(game.channel_id);
      client.activeGames.set(game.channel_id, { game: `infinity` });
      if (game.mode.includes(`math_`) && (!game.question || !game.answer)) {
        // if math & no Q or A, start new question
        newRound(gameChannel, client);
        logger.info(`- No Q or A in ${game.channel_id}. Sending new.`);
      } else {
        const reminderContent = [];
        if (game.mode === `words`) {
          reminderContent.push(
            `-# **Say a word that starts with the last letter of...**`,
            `# ${game.question.toUpperCase()}`,
          );
        } else if (game.mode === `higherlower`) {
          reminderContent.push(
            `-# **Guess a number between:**`,
            `# 1 and 1000`,
          );
        } else if (game.mode.includes(`math_`)) {
          reminderContent.push(
            `-# **Q${game.total + 1}**`,
            `# ${game.question}`,
          );
        } else {
          reminderContent.push(
            `-# **Next answer:**`,
            `# ${
              game.mode.includes(`letters`)
                ? getLetterFromNumber(parseInt(game.question) + 1).toUpperCase()
                : parseInt(game.question) + 1
            }`,
          );
        }
        const reminderContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.default)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(reminderContent.join(`\n`)),
          );
        try {
          gameChannel.send({
            components: [reminderContainer],
            flags: MessageFlags.IsComponentsV2,
          });
          logger.info(`- Reminder sent in ${game.channel_id}`);
        } catch (e) {
          logger.error(e, `Unable to refresh infinity game.`);
        }
      }
    }

    logger.info(`** Infinity refresh complete.`);
  },
  doInfinityReminders: async (client) => {
    const lastHour = new Date();
    lastHour.setHours(lastHour.getHours() - 1);
    const allGames = await InfinityChannels.findAll({
      where: {
        reminder_role_id: {
          [Op.not]: null,
        },
        last_reminder: {
          [Op.lt]: lastHour,
        },
        UpdatedAt: {
          [Op.lt]: lastHour,
        },
      },
    });

    for (const game of allGames) {
      try {
        const channel = client.channels.cache.get(game.channel_id);
        await channel.send(
          `${roleMention(game.reminder.role.id)}, nobody has answered in while. Why not have a turn?`,
        );

        await InfinityChannels.update(
          { last_reminder: new Date() },
          { where: { id: game.id } },
        );
      } catch (e) {
        logger.error(e, `Infinity Reminder Error`);
      }
    }
  },
  resetInfinityGame: async (channel, deleteGame = false) => {
    doResetGame(channel, deleteGame);
  },
  getInfinityLeaderboardData: async (channel) => {
    const activeChannel = await InfinityChannels.findOne({
      where: { channel_id: channel.id },
    });

    return await InfinityPlayers.findAll({
      where: { InfinityChannelId: activeChannel.id },
      order: [
        [`correct`, `DESC`],
        [`fastest_time`, `ASC`],
        [`incorrect`, `DESC`],
      ],
    });
  },
};
