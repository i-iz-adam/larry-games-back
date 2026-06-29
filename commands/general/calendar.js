const {
  SlashCommandBuilder,
  MessageFlags,
  time,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  ComponentType,
} = require(`discord.js`);
const { displayUser } = require(`inc/commonFunctions`);
const { Players } = require(`inc/database`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { Op } = require(`sequelize`);
const dayjs = require(`dayjs`);
const weekOfYear = require(`dayjs/plugin/weekOfYear`);
const { getEventList } = require("inc/eventManager");
dayjs.extend(weekOfYear);

const dayList = [
  `Sunday`,
  `Monday`,
  `Tuesday`,
  `Wednesday`,
  `Thursday`,
  `Friday`,
  `Saturday`,
];
const monthList = [
  `January`,
  `February`,
  `March`,
  `April`,
  `May`,
  `June`,
  `July`,
  `August`,
  `September`,
  `October`,
  `November`,
  `December`,
];

const handleBirthday = async (interaction) => {
  // We don't check year, so we need to just double check the month has that date
  // Just assume Feb 29 will work.
  await interaction.deferReply();
  const now = new Date();
  const birthdayCountdown = new Date();

  const allBirthdays = await Players.findAll({
    where: {
      birthday: {
        [Op.not]: null,
      },
    },
  });
  const currentBirthday = allBirthdays.find(
    (b) => b.user_id === interaction.user.id,
  );
  const alter = {
    day: 0,
    month: 0,
  };

  if (currentBirthday) {
    birthdayCountdown.setMonth(
      parseInt(currentBirthday.birthday.split(`-`)[1]) - 1,
    );
    birthdayCountdown.setDate(currentBirthday.birthday.split(`-`)[0]);
    if (
      birthdayCountdown.getMonth() < now.getMonth() ||
      (birthdayCountdown.getMonth() == now.getMonth() &&
        birthdayCountdown.getDate() < now.getDate())
    ) {
      birthdayCountdown.setFullYear(birthdayCountdown.getFullYear() + 1);
    }
  }

  const getBirthdayContainer = async () => {
    const calendarContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.default)
      // Top Row
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `### Larry Calendar\n> -# **🎂 Birthdays**\n> -# Players who's birthday is today get a **5%** increase in ${LarryEmoji.larry_gold} gains!\n> -# **Your birthday:** ${
            !currentBirthday
              ? `set in **/profile**.`
              : `is ${time(birthdayCountdown, `R`)}`
          }`,
        ),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`previous`)
            .setEmoji(`🔼`)
            .setLabel(`Day`)
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`previous_week`)
            .setEmoji(`🔼`)
            .setLabel(`Week`)
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`previous_month`)
            .setEmoji(`🔼`)
            .setLabel(`Month`)
            .setStyle(ButtonStyle.Primary),
        ),
      );
    const allEvents = await getEventList();

    for (let c = alter.day; c < alter.day + 7; c++) {
      const adjustDate = new Date();
      adjustDate.setDate(now.getDate() + c);
      if (alter.month && alter.month > 0) {
        adjustDate.setMonth(adjustDate.getMonth() + alter.month);
      }
      const birthdayUsers = allBirthdays.filter(
        (b) =>
          b.birthday.split(`-`)[0] == adjustDate.getDate() &&
          parseInt(b.birthday.split(`-`)[1]) - 1 == adjustDate.getMonth(),
      );
      const birthdayRows = [];

      for (const event of allEvents.filter(
        (e) => e[1] == adjustDate.getDate() && e[2] == adjustDate.getMonth(),
      )) {
        birthdayRows.push(event[0]);
      }

      for (const b of Object.keys(birthdayUsers)) {
        birthdayRows.push(`🎂` + (await displayUser(birthdayUsers[b].user_id)));
      }

      calendarContainer
        .addSeparatorComponents((separator) => separator)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `**${dayList[adjustDate.getDay()]}, ${adjustDate.getDate()} ${
              monthList[adjustDate.getMonth()]
            } ${adjustDate.getFullYear()}**\n${birthdayRows.join(`\n`)}`,
          ),
        );
    }
    calendarContainer
      .addSeparatorComponents((separator) => separator)
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(
          new ButtonBuilder()
            .setCustomId(`next`)
            .setEmoji(`🔽`)
            .setLabel(`Day`)
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`next_week`)
            .setEmoji(`🔽`)
            .setLabel(`Week`)
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`next_month`)
            .setEmoji(`🔽`)
            .setLabel(`Month`)
            .setStyle(ButtonStyle.Primary),
        ),
      );
    return calendarContainer;
  };

  // send message
  // start collector

  let birthdayContainer = await getBirthdayContainer();
  const response = await interaction.followUp({
    flags: MessageFlags.IsComponentsV2,
    components: [birthdayContainer],
    withResponse: true,
  });

  const collector = response.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: 120000,
  });

  collector.on(`collect`, async (i) => {
    if (i.user.id !== interaction.user.id) {
      await i.reply({
        content: `You cannot use this.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    } else {
      await i.deferUpdate();

      if (i.customId == `next`) {
        alter.day = alter.day + 1;
      } else if (i.customId == `previous`) {
        alter.day = alter.day - 1;
      } else if (i.customId == `previous_week`) {
        alter.day = alter.day - 7;
      } else if (i.customId == `next_week`) {
        alter.day = alter.day + 7;
      } else if (i.customId == `previous_month`) {
        alter.month = alter.month - 1;
      } else if (i.customId == `next_month`) {
        alter.month = alter.month + 1;
      }
      birthdayContainer = await getBirthdayContainer();
      await interaction.editReply({
        components: [birthdayContainer],
      });
    }
  });

  collector.on(`end`, async () => {
    birthdayContainer.components.splice(1, 1); // remove top actions
    birthdayContainer.components.pop(); // remove bottom actions
    await interaction.editReply({
      components: [birthdayContainer],
    });
  });
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`calendar`)
    .setDescription(`View Larry's calendar`)
    .setContexts(0),

  async execute(interaction) {
    handleBirthday(interaction);
  },
};
