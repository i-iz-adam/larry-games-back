const { testMode } = require("data/config");
const { LarryEvent } = require(`inc/database`);
const logger = require(`inc/logger`);

const processCounts = async (interaction, players = [], winners = []) => {
  const currentCounts = await LarryEvent.findAll({
    where: { guild_id: interaction.guild.id, end_datetime: null },
  });
  if (!currentCounts) {
    return;
  }

  let cNum = 0;
  let channelData;
  while (cNum < currentCounts.length) {
    const currentChannel = currentCounts[cNum];

    channelData = !testMode
      ? JSON.parse(currentChannel.data)
      : [...currentChannel.data];

    if (
      (channelData.channel_id &&
        channelData.channel_id === interaction.channel.id) ||
      !channelData.channel_id ||
      channelData.channel_id !== interaction.channel.id
    ) {
      // add to counts
      for (const p of players) {
        if (!channelData.scores[p]) {
          channelData.scores[p] = [p, 1];
        } else {
          channelData.scores[p][1] = channelData.scores[p][1] + 1;
        }
        if (winners.includes(p)) {
          channelData.scores[p][1] =
            winners.length > 1
              ? channelData.scores[p][1] + 2
              : channelData.scores[p][1] + 3;
        }
      }
    }

    await LarryEvent.update(
      { data: channelData },
      {
        where: {
          id: currentChannel.id,
        },
      },
    );

    cNum++;
  }

  // check for counter in guild
  // check for counter in channel (or null)
  // if any is empty, don't add points
  return;
};

const startCounter = async (interaction) => {
  const countChannel = !interaction.options.getChannel(`channel`)
    ? null
    : interaction.options.getChannel(`channel`);

  const currentCounts = await LarryEvent.findAll({
    where: { guild_id: interaction.guild.id, end_datetime: null },
  });
  let activeCounter = false;
  if (currentCounts && currentCounts.length > 0) {
    // check if there is already active counter
    for (const currentChannel of currentCounts) {
      const channelData = !testMode
        ? JSON.parse(currentChannel.data)
        : [...currentChannel.data];

      if (
        countChannel &&
        channelData.channel_id &&
        channelData.channel_id === interaction.channel.id
      ) {
        logger.warn(channelData, `Already active counter in channel.`);
        activeCounter = true;
      } else if (
        !countChannel &&
        (!channelData.channel_id || channelData.channel_id === ``)
      ) {
        logger.warn(channelData, `Already active counter in server.`);
        activeCounter = true;
      }

      // If there is one in the guild, it doesn't matter
      // There could be multiple
    }
    if (activeCounter) {
      return false;
    }
  }

  // It's ok to create a counter
  const counterData = {
    scores: {}, // each player will be stored as {user_id: [user_id,points]}
    channel_id: !countChannel ? `` : countChannel.id,
  };
  const newEvent = await LarryEvent.create({
    guild_id: interaction.guild.id,
    data: counterData,
    start_datetime: new Date().getTime(),
    host_user_id: interaction.user.id,
  });

  return newEvent;
};

const stopCounter = async (interaction) => {
  const currentCounts = await LarryEvent.findAll({
    where: { guild_id: interaction.guild.id, end_datetime: null },
  });
  if (!currentCounts) {
    logger.warn(`Cannot stop counter when counter does not exist.`);
    return [];
  }

  // There are multiple. check for one in this channel first
  let cNum = 0;
  let counterFound = false;
  let channelData;
  while (!counterFound && cNum < currentCounts.length) {
    const currentChannel = currentCounts[cNum];

    channelData = !testMode
      ? JSON.parse(currentChannel.data)
      : [...currentChannel.data];

    if (
      channelData.channel_id &&
      channelData.channel_id === interaction.channel.id
    ) {
      await LarryEvent.update(
        {
          end_datetime: new Date().getTime(),
        },
        {
          where: {
            id: currentChannel.id,
          },
        },
      );
      counterFound = true;
    }

    cNum++;
  }

  if (!counterFound) {
    cNum = 0;
    while (!counterFound && cNum < currentCounts.length) {
      const currentChannel = currentCounts[cNum];

      channelData = !testMode
        ? JSON.parse(currentChannel.data)
        : [...currentChannel.data];

      if (
        !channelData.channel_id ||
        channelData.channel_id !== interaction.channel.id
      ) {
        await LarryEvent.update(
          {
            end_datetime: new Date().getTime(),
          },
          {
            where: {
              id: currentChannel.id,
            },
          },
        );
        counterFound = true;
      }

      cNum++;
    }
  }

  return !counterFound ? [] : Object.values(channelData.scores);
};

const getCounts = async (interaction) => {
  const currentCounts = await LarryEvent.findAll({
    where: { guild_id: interaction.guild.id, end_datetime: null },
  });
  if (!currentCounts) {
    logger.warn(`Cannot get data when counter does not exist.`);
    return [];
  }

  // There are multiple. check for one in this channel first
  let cNum = 0;
  let counterFound = false;
  let channelData;
  while (!counterFound && cNum < currentCounts.length) {
    const currentChannel = currentCounts[cNum];

    channelData = !testMode
      ? JSON.parse(currentChannel.data)
      : [...currentChannel.data];

    if (
      channelData.channel_id &&
      channelData.channel_id === interaction.channel.id
    ) {
      counterFound = true;
    }

    cNum++;
  }

  if (!counterFound) {
    cNum = 0;
    while (!counterFound && cNum < currentCounts.length) {
      const currentChannel = currentCounts[cNum];

      channelData = !testMode
        ? JSON.parse(currentChannel.data)
        : [...currentChannel.data];

      if (
        !channelData.channel_id ||
        channelData.channel_id !== interaction.channel.id
      ) {
        counterFound = true;
      }

      cNum++;
    }
  }

  return !counterFound ? [] : Object.values(channelData.scores);
};

module.exports = {
  processCounts: processCounts,
  startCounter: startCounter,
  stopCounter: stopCounter,
  getCounts: getCounts,
};
