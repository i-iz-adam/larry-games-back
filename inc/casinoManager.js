const {
  ContainerBuilder,
  MessageFlags,
  time,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ComponentType,
  AttachmentBuilder,
} = require(`discord.js`);
const { roles, botAdmins, urls, testMode } = require(`data/config`);
const logger = require(`inc/logger.js`);
const { emojiImg, shuffle, zeroPad, displayUser } = require(
  `inc/commonFunctions`,
);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);

const { PlayerCasino, LarryCoin } = require(`inc/database`);

const { giveCoin } = require(`inc/larryCoin`);
// Once per day? or 12h?
const Canvas = require(`@napi-rs/canvas`);
const casinoBid = 10;

const roulette = async (interaction) => {
  // In number ranges from 1 to 10 and 19 to 28, odd numbers are red and even are black.
  // In ranges from 11 to 18 and 29 to 36, odd numbers are black and even are red.
  const rouletteWheel = [
    0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, 0, 27,
    10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2,
  ];

  const getNumberColour = (num) => {
    if (num == 0) {
      return ButtonStyle.Success;
    } else if ((num > 0 && num < 11) || (num > 18 && num < 29)) {
      return num % 2 === 0 ? ButtonStyle.Secondary : ButtonStyle.Danger;
    } else if ((num > 10 && num < 19) || (num > 28 && num < 37)) {
      return num % 2 === 0 ? ButtonStyle.Danger : ButtonStyle.Secondary;
    } else {
      return ButtonStyle.Success;
    }
  };
  const pickedKey = Math.floor(Math.random() * rouletteWheel.length);

  const showKeys = [
    pickedKey - 2,
    pickedKey - 1,
    pickedKey,
    pickedKey + 1,
    pickedKey + 2,
  ];

  // Ensure the key exists
  if (showKeys[0] < 0 || showKeys[1] < 0) {
    showKeys[0] =
      showKeys[1] < 0 ? rouletteWheel.length - 2 : rouletteWheel.length - 1;
    showKeys[1] = showKeys[1] < 0 ? rouletteWheel.length - 1 : showKeys[1];
  }

  if (
    showKeys[3] >= rouletteWheel.length ||
    showKeys[4] >= rouletteWheel.length
  ) {
    showKeys[3] = showKeys[3] >= rouletteWheel.length ? 0 : showKeys[3];
    showKeys[4] = showKeys[3] >= rouletteWheel.length ? 1 : 0;
  }

  const buttonRows = [
    new ButtonBuilder()
      .setStyle(getNumberColour(rouletteWheel[showKeys[0]]))
      .setDisabled(true)
      .setCustomId("one")
      .setLabel(`${rouletteWheel[showKeys[0]]}`),
    new ButtonBuilder()
      .setStyle(getNumberColour(rouletteWheel[showKeys[1]]))
      .setDisabled(true)
      .setCustomId("two")
      .setLabel(`${rouletteWheel[showKeys[1]]}`),
    new ButtonBuilder()
      .setStyle(getNumberColour(rouletteWheel[showKeys[2]]))
      .setDisabled(false)
      .setCustomId("three")
      .setLabel(`( ${rouletteWheel[showKeys[2]]} )`),
    new ButtonBuilder()
      .setStyle(getNumberColour(rouletteWheel[showKeys[3]]))
      .setDisabled(true)
      .setCustomId("four")
      .setLabel(`${rouletteWheel[showKeys[3]]}`),
    new ButtonBuilder()
      .setStyle(getNumberColour(rouletteWheel[showKeys[4]]))
      .setDisabled(true)
      .setCustomId("five")
      .setLabel(`${rouletteWheel[showKeys[4]]}`),
  ];

  const rouletteContent = [
    `**${await displayUser(interaction.user.id, true)}'s Roulette**`,
    `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
    `Which colour to bet on?`,
    `Betting the correct colour will win you double your bet.`,
    `If the wheel returns anything else, you will lose.`,
    `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
  ];
  const rouletteContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(rouletteContent.join(`\n`)),
    )
    .addActionRowComponents((actionRow) =>
      actionRow.setComponents(
        new ButtonBuilder()
          .setCustomId(`red`)
          .setStyle(ButtonStyle.Danger)
          .setLabel(`Red`),
        new ButtonBuilder()
          .setCustomId(`black`)
          .setStyle(ButtonStyle.Secondary)
          .setLabel(`Black`),
      ),
    );

  const response = await interaction.followUp({
    components: [rouletteContainer],
    flags: MessageFlags.IsComponentsV2,
    withResponse: true,
  });

  const cFilter = (i) => {
    i.deferUpdate();
    return i.user.id === interaction.user.id;
  };
  try {
    const i = await response.awaitMessageComponent({
      filter: cFilter,
      componentType: ComponentType.Button,
      time: 30_000,
    });

    rouletteContainer.components.pop();
    rouletteContent[2] = `You selected **${i.customId.toUpperCase()}**`;
    rouletteContainer.components[0].setContent(rouletteContent.join(`\n`));
    rouletteContainer.addMediaGalleryComponents((mediaGallery) =>
      mediaGallery.addItems((mediaGalleryItem) =>
        mediaGalleryItem.setURL(`${urls.web}/img/games/roulette-wheel.gif`),
      ),
    );
    await interaction.editReply({
      components: [rouletteContainer],
    });
    setTimeout(async () => {
      // do stuff
      rouletteContainer.components.pop(); // Remove the gif
      rouletteContainer.addActionRowComponents((actionRow) =>
        actionRow.setComponents(buttonRows),
      );
      let selectedColour =
        getNumberColour(rouletteWheel[pickedKey]) === ButtonStyle.Secondary
          ? `black`
          : `red`;
      selectedColour =
        getNumberColour(rouletteWheel[pickedKey]) === ButtonStyle.Success
          ? `green`
          : selectedColour;
      const resultText = [
        `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,

        `The colour was **${selectedColour.toUpperCase()}**`,
      ];
      if (selectedColour === i.customId) {
        const coinResult = await giveCoin(
          [interaction.user.id],
          100,
          interaction.guild.id,
        );
        if (coinResult && coinResult[1]) {
          resultText.push(`You win ${coinResult[1]} ${LarryEmoji.larry_gold}`);
        }
      } else {
        resultText.push(`You lose.`);
      }

      rouletteContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(resultText.join(`\n`)),
      );
      await interaction.editReply({
        components: [rouletteContainer],
      });
    }, 3000);
  } catch {
    response.delete();
  }
};

const slots = async (interaction) => {
  const emotes = [
    LarryEmoji.slots_1,
    LarryEmoji.slots_2,
    LarryEmoji.slots_3,
    LarryEmoji.slots_4,
    LarryEmoji.slots_5,
    LarryEmoji.slots_6,
    LarryEmoji.slots_7,
  ];

  const emoteEnds = [
    LarryEmoji.game_adventurers,
    LarryEmoji.game_20q,
    LarryEmoji.game_shootout,
    LarryEmoji.game_memory,
    LarryEmoji.game_laststand,
    LarryEmoji.game_rlgl,
    LarryEmoji.game_higherlower,
  ];

  const selections = [
    [
      Math.floor(Math.random() * emotes.length),
      Math.floor(Math.random() * emotes.length),
      Math.floor(Math.random() * emotes.length),
    ],
    [
      Math.floor(Math.random() * emotes.length),
      Math.floor(Math.random() * emotes.length),
      Math.floor(Math.random() * emotes.length),
    ],
    [
      Math.floor(Math.random() * emotes.length),
      Math.floor(Math.random() * emotes.length),
      Math.floor(Math.random() * emotes.length),
    ],
  ];

  const theReply = [
    `**${await displayUser(interaction.user.id, true)}'s Slots**`,
    `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
    `> # ${emotes[selections[0][0]]} ${emotes[selections[0][1]]} ${emotes[selections[0][2]]}`,
    `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
  ];

  const replyContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(theReply.join(`\n`)),
    );
  const response = await interaction.followUp({
    components: [replyContainer],
    flags: MessageFlags.IsComponentsV2,
    withResponse: true,
  });

  setTimeout(async () => {
    const winner = selections[0].every((s) => s === selections[0][0]);

    if (winner) {
      const result = await giveCoin(
        [interaction.user.id],
        250,
        interaction.guild.id,
      );
      if (result[0] === true) {
        theReply.push(`You win **${result[1]}** ${LarryEmoji.larry_gold}`);
      } else {
        theReply.push(`I could not add your ${LarryEmoji.larry_gold}.`);
      }
    } else {
      theReply.push(`Not a winner this time`);
    }

    theReply[2] = `> # ${emoteEnds[selections[0][0]]} ${emoteEnds[selections[0][1]]} ${emoteEnds[selections[0][2]]}`;
    // theReply[3] = `> # ${emoteEnds[selections[1][0]]} ${emoteEnds[selections[1][1]]} ${emoteEnds[selections[1][2]]}`;
    // theReply[4] = `> # ${emoteEnds[selections[2][0]]} ${emoteEnds[selections[2][1]]} ${emoteEnds[selections[2][2]]}`;
    replyContainer.components[0].setContent(theReply.join(`\n`));
    await response.edit({ components: [replyContainer] });
  }, 1000);
};

const cards = async (interaction) => {
  const allAppEmojis = await interaction.client.application.emojis.fetch();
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
    const result = await giveCoin(
      [interaction.user.id],
      100,
      interaction.guild.id,
    );
    resultMsg = !result[0]
      ? `Unable to add coin at this stage`
      : `You win **${result[1]}** ${LarryEmoji.larry_gold}`;
  } else {
    resultMsg = `You lose`;
  }

  const getReply = async (row = 0, larry = false) => {
    const theReply = [
      `**${await displayUser(interaction.user.id, true)}'s Cards**`,
      `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
      `-# **Your hand:**`,
      await getPlayerHand(!larry ? row : 4),
    ];

    if (larry === true) {
      theReply.push(
        `-# **(` + playerResult.descr + `)**`,
        `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
        `-# **Larry's hand:**`,
        await getLarryHand(row),
      );
      if (row >= 4) {
        theReply.push(
          `-# **(` + larryResult.descr + `)**`,
          `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
          resultMsg,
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

  await interaction.followUp({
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
};

const dice = async (interaction) => {
  const emojis = [
    LarryEmoji.skull,
    LarryEmoji.d1,
    LarryEmoji.d2,
    LarryEmoji.d3,
    LarryEmoji.d4,
    LarryEmoji.d5,
    LarryEmoji.d6,
  ];

  const rolledDice = [
    Math.floor(Math.random() * emojis.length),
    Math.floor(Math.random() * emojis.length),
    Math.floor(Math.random() * emojis.length),
  ];
  let winAmount = 0;
  if (rolledDice.some((d) => d === 0)) {
    // they lost
  } else {
    // they win
    winAmount = rolledDice.reduce((a, c) => a + c, 0);
  }

  winAmount = winAmount * 10;

  let resultMsg = `You lose!`;

  if (winAmount > 0) {
    const result = await giveCoin(
      [interaction.user.id],
      winAmount,
      interaction.guild.id,
    );
    resultMsg =
      result[0] !== true
        ? `Unable to give coin.`
        : `You won **${result[1]}** ${LarryEmoji.larry_gold}`;
  }

  const resultLines = [
    `# ${LarryEmoji.dice_roll} ${LarryEmoji.dice_roll} ${LarryEmoji.dice_roll}`,
    `# ${emojis[rolledDice[0]]} ${LarryEmoji.dice_roll} ${LarryEmoji.dice_roll}`,
    `# ${emojis[rolledDice[0]]} ${emojis[rolledDice[1]]} ${LarryEmoji.dice_roll}`,
    `# ${rolledDice.map((d) => emojis[d]).join(` `)}`,
  ];

  const theReply = [
    `**${await displayUser(interaction.user.id, true)}'s Dice Roll**`,
    `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
    `# ${LarryEmoji.dice_roll} ${LarryEmoji.dice_roll} ${LarryEmoji.dice_roll}`,
    `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
  ];

  const replyContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(theReply.join(`\n`)),
    );
  await interaction.followUp({
    components: [replyContainer],
    flags: MessageFlags.IsComponentsV2,
  });
  let l = 0;
  const doUpdate = async () => {
    theReply[2] = resultLines[l];

    if (l >= resultLines.length - 1) {
      theReply.push(resultMsg);
    }
    replyContainer.components[0].setContent(theReply.join(`\n`));
    await interaction.editReply({
      components: [replyContainer],
    });
    l++;
    if (l < resultLines.length) {
      setTimeout(doUpdate, 500);
    }
  };

  setTimeout(doUpdate, 500);
};

const scratcher = async (interaction) => {
  const symbols = [
    LarryEmoji.skull, // nothing
    LarryEmoji.larry_gold, // 10
    LarryEmoji.coins, // 50
    LarryEmoji.gold, // 100
    LarryEmoji.gem, // 500
  ];

  const randOne = Math.floor(Math.random() * (symbols.length - 1)) + 1;
  const randTwo = Math.floor(Math.random() * (symbols.length - 1)) + 1;

  const odds = [
    [3, 15, [symbols[0], symbols[randOne], symbols[randTwo]]],
    [3, 25, [symbols[0], symbols[0], symbols[randOne]]],
    [5, 40, [symbols[1], symbols[1], symbols[1]]],
    [10, 75, [symbols[2], symbols[2], symbols[2]]],
    [25, 120, [symbols[3], symbols[3], symbols[3]]],
    [100, 500, [symbols[4], symbols[4], symbols[4]]],
  ];

  const getScratcher = () => {
    const bets = odds.map((o) => Math.ceil((1 / parseFloat(o[0])) * 100));
    bets.forEach((e, j) => (bets[j] = j == 0 ? e : e + bets[j - 1]));

    const maxDraw = bets[bets.length - 1];

    const drawnNumber = Math.floor(Math.random() * maxDraw);
    let winner = -1;

    bets.forEach((e, j) => {
      if (winner < 0 && drawnNumber <= bets[j]) winner = j;
    });

    return odds[winner];
  };

  const getScratchImg = async (scratchR) => {
    const scratchRImages = [];
    // return a scratchR image with potential icons
    for (let scratchNum = 0; scratchNum < 4; scratchNum++) {
      if (scratchNum == 0) {
        // Step 1 doesnt have additional images
        const canvas = Canvas.createCanvas(417, 217);
        const context = canvas.getContext(`2d`);
        const background = await Canvas.loadImage(
          `${urls.web}/img/scratcher/scratcher${scratchNum}.png`,
        );
        context.drawImage(background, 0, -100, 417, 417);
        scratchRImages.push(
          new AttachmentBuilder(await canvas.encode(`png`), {
            name: `scratchr.png`,
          }),
        );
      } else {
        // Need to add images in to it
        const canvas = Canvas.createCanvas(417, 217);
        const context = canvas.getContext(`2d`);
        const background = await Canvas.loadImage(
          `${urls.web}/img/scratcher/scratcher${scratchNum}.png`,
        );
        context.drawImage(background, 0, -100, 417, 417);

        if (scratchNum > 0) {
          const iconOne = await Canvas.loadImage(emojiImg(scratchR[2][0]));
          context.drawImage(iconOne, 76, 78, 75, 75);
        }
        if (scratchNum > 1) {
          const iconTwo = await Canvas.loadImage(emojiImg(scratchR[2][1]));
          context.drawImage(iconTwo, 172, 67, 75, 75);
        }
        if (scratchNum > 2) {
          const iconThree = await Canvas.loadImage(emojiImg(scratchR[2][2]));
          context.drawImage(iconThree, 270, 62, 75, 75);
        }
        // We need the background to cover
        // add whichever icon is required

        scratchRImages.push(
          new AttachmentBuilder(await canvas.encode(`png`), {
            name: `scratchr.png`,
          }),
        );
      }
    }
    return scratchRImages;
  };

  let activeScratch = 0;
  const scratchR = await getScratcher();

  const scratchRImages = await getScratchImg(scratchR);

  const lines = [
    `**${await displayUser(interaction.user.id, true)}'s Scratcher**`,
    `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
    `-# **Prizes:**`,
    `> ${symbols[4]}**x3** \`${zeroPad(odds[5][1], 3)}\` ${LarryEmoji.larry_gold}`,
    `> ${symbols[3]}**x3** \`${zeroPad(odds[4][1], 3)}\` ${LarryEmoji.larry_gold}`,
    `> ${symbols[2]}**x3** \`${zeroPad(odds[3][1], 3)}\` ${LarryEmoji.larry_gold}`,
    `> ${symbols[1]}**x3** \`${zeroPad(odds[2][1], 3)}\` ${LarryEmoji.larry_gold}`,
    `> ${symbols[0]}**x2** \`${zeroPad(odds[1][1], 3)}\` ${LarryEmoji.larry_gold}`,
    `> ${symbols[0]}**x1** \`${zeroPad(odds[0][1], 3)}\` ${LarryEmoji.larry_gold}`,
    `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
  ];
  const scratchrContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(lines.join(`\n`)),
    )
    .addMediaGalleryComponents((mediaGallery) =>
      mediaGallery.addItems((mediaGalleryItem) =>
        mediaGalleryItem.setURL(`attachment://scratchr.png`),
      ),
    )
    .addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(`Click to scratch`),
        )
        .setButtonAccessory((button) =>
          button
            .setLabel(`Scratch`)
            .setCustomId(`scratch`)
            .setStyle(ButtonStyle.Primary),
        ),
    );
  const scratchResponse = await interaction.followUp({
    files: [scratchRImages[activeScratch]],
    components: [scratchrContainer],
    flags: MessageFlags.IsComponentsV2,
    withResponse: true,
  });

  const scratchFilter = (i) => i.user.id === interaction.user.id;
  const scratchCollector =
    await scratchResponse.createMessageComponentCollector({
      scratchFilter,
      componentType: ComponentType.Button,
      time: 60000,
      // max: 3,
    });
  let scratchRCompleted = false;
  scratchCollector.on(`collect`, async (i) => {
    // stuff

    await i.deferUpdate(); // stop interaction failed
    activeScratch++;
    if (scratchRImages[activeScratch]) {
      await scratchResponse.edit({
        files: [scratchRImages[activeScratch]],
      });

      if (activeScratch === 3) {
        const result = await giveCoin(
          [interaction.user.id],
          scratchR[1],
          interaction.guild.id,
        );
        const desc = [`### **Well hotdog, we have a weiner!**`];
        if (result[0] !== true) {
          desc.push(`There was an error giving you ${LarryEmoji.larry_gold}`);
        } else {
          desc.push(`You win **${result[1]}** ${LarryEmoji.larry_gold}`);
        }

        scratchrContainer.components.pop();

        scratchrContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(desc.join(`\n`)),
        );
        scratchRCompleted = true;
        await interaction.editReply({ components: [scratchrContainer] });
        scratchCollector.stop();
      }
    }
  });

  scratchCollector.on(`end`, async () => {
    // payout
    if (!scratchRCompleted) {
      scratchrContainer.components.pop();
    }
    await interaction.editReply({ components: [scratchrContainer] });
  });
};

const race = async (interaction) => {
  const betData = {
    runners: [
      [`Blue`, LarryEmoji.blue_team],
      [`Red`, LarryEmoji.red_team],
      [`Lime`, LarryEmoji.green_team],
      [`Gold`, LarryEmoji.yellow_team],
      [`Plum`, LarryEmoji.purple_team],
    ],
    odds: [
      [2, `\`${zeroPad(2 * casinoBid, 3)}\` ${LarryEmoji.larry_gold}`], // 1/2
      [5, `\`${zeroPad(5 * casinoBid, 3)}\` ${LarryEmoji.larry_gold}`], // 1/5
      [9, `\`${zeroPad(9 * casinoBid, 3)}\` ${LarryEmoji.larry_gold}`], // 1/9
      [19, `\`${zeroPad(19 * casinoBid, 3)}\` ${LarryEmoji.larry_gold}`], // 1/19
      [99, `\`${zeroPad(99 * casinoBid, 3)}\` ${LarryEmoji.larry_gold}`], // 1/99
    ],
    dialogs: [
      [
        `{LE} **{L}** is out like a shot! Now he turns, and explains to the others that the rabbit they're chasing is not. In fact, real.`,
        `The dogs are humiliated... They're looking for someone to blame... I believe they've chosen me!`,
        `{WE} 'Yes, Here they come! in my final moments, I'd like to award the race to **{W}**.`,
      ],
      [
        `{LE} **{L}** opens up a commanding lead. he heads into the third turn, and... WHAT'S THIS?`,
        `{LE} It appears a little girl has fallen in love with him. Her father is filling out adoption papers, And... **{L}** HAS A HOME!!!`,
        `{WE} Oh, and **{W}** wins the race.`,
      ],
      [
        `In protest of dog racing's declining popularity, the racers solemnly link forelegs and cross the finish line as one.`,
        `{WE} Still, Somebody has to win, so let's say... **{W}**.`,
      ],
      [
        `{LE} **{L}** Leads into the first bend.`,
        `{SE} But **{S}** is gaining fast.`,
        `{WE} And now Mark informs me that **{W}** who is currently napping on the backstretch, is your winner!`,
      ],
      [
        `{WE} **{W}** is out of the gate and wins the inaugural Larry Racing 1-meter sprint!`,
      ],
      [
        `A stray laser light beam has wandered onto the track.`,
        `{WE} Hours later, **{W}** is the first to realize the futility of chasing the beam, and gets the victory!`,
      ],
      [
        `{LE} **{L}** is first out of the gates.`,
        `{WE} Then, on the basis of a random number generated by this app. the "race" is awarded to **{W}**.`,
      ],
      [
        `{LE} **{L}** blazes into the lead, but appears to have thrown his cat jockey.`,
        `In fact, NONE of the dogs has a cat jockey on its back.`,
        `{WE} There ARE cat jockeys in this sport, Right? Anyway **{W}** wins.`,
      ],
      [
        `{LE} **{L}** raises ten dollars.`,
        `{WE} **{W}** Calls their bluff, turns over three sixes, and wins the hand!`,
        `These dogs can really play poker!`,
      ],
      [
        `{LE} As they enter the backstretch, it's **{L}**'s race to lose.`,
        `{WE} And he does. **{W}** is the winner!`,
      ],
    ],
  };

  betData.runners = shuffle(betData.runners);

  const getRaceWinners = async () => {
    const bets = betData.odds.map((o) =>
      Math.ceil((1 / parseFloat(o[0])) * 100),
    );
    bets.forEach((e, j) => (bets[j] = j == 0 ? e : e + bets[j - 1]));

    const maxDraw = bets[bets.length - 1];

    // Draw
    const drawnNumber = Math.floor(Math.random() * maxDraw);
    let winner = -1;
    let loser = -1;
    let second = -1;
    bets.forEach((e, j) => {
      if (winner < 0 && drawnNumber <= bets[j]) winner = j;
      else if (loser < 0) loser = j;
      else if (second < 0) second = j;
    });

    return [
      betData.runners[winner],
      betData.runners[second],
      betData.runners[loser],
    ];
  };

  // Check if they have done it in past 24h
  // 12h for booster
  // 6h for patreon
  // if yes, return error
  // else continue

  const raceOdds = [
    `${betData.runners[0][1]} \`${zeroPad(betData.runners[0][0], 4, ` `, true)}\`${LarryEmoji.line_down}\`${zeroPad(`1/` + betData.odds[0][0], 4, ` `, true)}\`${LarryEmoji.line_down}${betData.odds[0][1]}`,
    `${betData.runners[1][1]} \`${zeroPad(betData.runners[1][0], 4, ` `, true)}\`${LarryEmoji.line_down}\`${zeroPad(`1/` + betData.odds[1][0], 4, ` `, true)}\`${LarryEmoji.line_down}${betData.odds[1][1]}`,
    `${betData.runners[2][1]} \`${zeroPad(betData.runners[2][0], 4, ` `, true)}\`${LarryEmoji.line_down}\`${zeroPad(`1/` + betData.odds[2][0], 4, ` `, true)}\`${LarryEmoji.line_down}${betData.odds[2][1]}`,
    `${betData.runners[3][1]} \`${zeroPad(betData.runners[3][0], 4, ` `, true)}\`${LarryEmoji.line_down}\`${zeroPad(`1/` + betData.odds[3][0], 4, ` `, true)}\`${LarryEmoji.line_down}${betData.odds[3][1]}`,
    `${betData.runners[4][1]} \`${zeroPad(betData.runners[4][0], 4, ` `, true)}\`${LarryEmoji.line_down}\`${zeroPad(`1/` + betData.odds[4][0], 4, ` `, true)}\`${LarryEmoji.line_down}${betData.odds[4][1]}`,
  ];

  const raceMenu = new StringSelectMenuBuilder()
    .setCustomId(`larry_race`)
    .setPlaceholder(`Select a runner`);
  for (let r = 0; r < betData.runners.length; r++) {
    raceMenu.addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel(betData.runners[r][0])
        .setValue(r.toString())
        .setEmoji(betData.runners[r][1])
        .setDescription(
          `${betData.odds[r][1].replace(`\``, ``).replace(`\``, ``).replace(LarryEmoji.larry_gold, `🪙`)} (1 in ${betData.odds[r][0]})`,
        ),
    );
  }
  const displayPlayer = await displayUser(interaction.user.id, true);
  const raceContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `### Larry Racing\n${displayPlayer}, it's race time!\n-# **The odds:**\n${LarryEmoji.line_down} ${raceOdds.join(`\n${LarryEmoji.line_down} `)}`,
          ),
        )
        .setThumbnailAccessory((thumbnail) =>
          thumbnail.setURL(emojiImg(`<:larry_black:1470933341543862303>`)),
        ),
    )
    .addSeparatorComponents((separator) => separator)
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(`Who do you think will win?`),
    )
    .addActionRowComponents((actionRow) => actionRow.setComponents(raceMenu));

  const raceFilter = (i) => {
    i.deferUpdate();
    return i.user.id === interaction.user.id;
  };

  const message = await interaction.followUp({
    components: [raceContainer],
    flags: MessageFlags.IsComponentsV2,
    withResponse: true,
  });

  try {
    const i = await message.awaitMessageComponent({
      filter: raceFilter,
      componentType: ComponentType.StringSelect,
      time: 60_000,
    });

    const raceContent = [`Race starting...`];
    raceContainer.components.pop();
    raceContainer.components[2].setContent(raceContent.join(`\n`));
    await message.edit({ components: [raceContainer] });
    const dNum = Math.floor(Math.random() * betData.dialogs.length);
    const winners = await getRaceWinners();
    const selectedNum = parseInt(i.values[0]);
    raceContent.push(
      `-# You selected ${betData.runners[selectedNum][1]} ${betData.runners[selectedNum][0]}`,
    );
    raceContainer.components[2].setContent(raceContent.join(`\n`));
    await message.edit({ components: [raceContainer] });
    for (let j = 0; j < betData.dialogs[dNum].length; j++) {
      setTimeout(async () => {
        raceContent.push(
          `> ` +
            betData.dialogs[dNum][j]
              .replaceAll(`{L}`, winners[1][0])
              .replaceAll(`{LE}`, winners[1][1])
              .replaceAll(`{S}`, winners[2][0])
              .replaceAll(`{SE}`, winners[2][1])
              .replaceAll(`{W}`, winners[0][0])
              .replaceAll(`{WE}`, winners[0][1]),
        );

        raceContainer.components[2].setContent(raceContent.join(`\n`));
        await message.edit({ components: [raceContainer] });
      }, 2000 * j);
    }
    let raceWon = false;
    setTimeout(async () => {
      raceWon = betData.runners[selectedNum][0] != winners[0][0] ? false : true;
      const winAmount = !raceWon
        ? 0
        : await giveCoin(
            [interaction.user.id],
            casinoBid * betData.odds[selectedNum][0],
            interaction.guild.id,
          );
      raceContent.push(
        `> ${winners[0][1]} The race ended and **${winners[0][0]}** was the winner.`,
        ``,
        betData.runners[selectedNum][0] != winners[0][0]
          ? `**You lost!**`
          : `**You win!**\r\nYour prize: **${winAmount[1]}** ${LarryEmoji.larry_gold}`,
      );
      raceContainer.components[2].setContent(raceContent.join(`\n`));
      await message.edit({ components: [raceContainer] });
    }, 2000 * betData.dialogs[dNum].length);
  } catch {
    // nothing collected

    raceContainer.components.pop();
    await message.edit({ components: [raceContainer] });
  }
};

const sendCasinoMessage = (channel) => {
  // send a message in the channel for players to click

  const casinoContent = [
    `### Larry's Casino`,
    `-# ${LarryEmoji.line_down} Choose your action below.`,
    `-# ${LarryEmoji.line_down} You can do each once every **9 hours**.`,
    `-# ${LarryEmoji.line_down} Boost or subscribe to Patreon for reduced cooldowns.`,
  ];
  const casinoContainer = new ContainerBuilder()
    .setAccentColor(LarryColours.default)
    .addSectionComponents((section) =>
      section
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(casinoContent.join(`\n`)),
        )
        .setThumbnailAccessory((thumbnail) =>
          thumbnail.setURL(`${urls.web}/img/1771669154004_1.png`),
        ),
    )
    .addActionRowComponents((actionRow) =>
      actionRow.setComponents(
        new ButtonBuilder()
          .setCustomId(`casino_cards`)
          .setLabel(`Cards`)
          .setEmoji(LarryEmoji.card_fan)
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`casino_dice`)
          .setLabel(`Dice`)
          .setEmoji(LarryEmoji.dice_roll)
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`casino_race`)
          .setEmoji(LarryEmoji.runner)
          .setLabel(`Race`)
          .setStyle(ButtonStyle.Secondary),
      ),
    )
    .addActionRowComponents((actionRow) =>
      actionRow.setComponents(
        new ButtonBuilder()
          .setCustomId(`casino_roulette`)
          .setEmoji(LarryEmoji.roulette)
          .setLabel(`Roulette`)
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`casino_scratch`)
          .setEmoji(LarryEmoji.flashing_coin)
          .setLabel(`Scratch`)
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`casino_slots`)
          .setEmoji(LarryEmoji.slots)
          .setLabel(`Slots`)
          .setStyle(ButtonStyle.Secondary),
      ),
    );

  channel.send({
    components: [casinoContainer],
    flags: MessageFlags.IsComponentsV2,
  });
};

const processCasinoAction = async (interaction) => {
  if (interaction.client.activeCasino.has(interaction.user.id)) {
    const errorContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.error)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `Wait for the current casino game to finish before trying another.`,
        ),
      );
    await interaction.reply({
      components: [errorContainer],
      flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral],
    });
  } else {
    interaction.client.activeCasino.set(interaction.user.id, true);
    await interaction.deferReply();

    const [playerCoin] = await LarryCoin.findOrCreate({
      where: { user_id: interaction.user.id },
    });

    if (
      playerCoin.current_amount < casinoBid ||
      (interaction.customId.includes(`roulette`) &&
        playerCoin.current_amount < 50)
    ) {
      const display = await displayUser(interaction.user.id, true);
      const errorContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.error)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `${display}, you need at least **${!interaction.customId.includes(`roulette`) ? casinoBid : 50}** ${LarryEmoji.larry_gold} to play ${interaction.customId.replace(`casino_`, ``).toUpperCase()}. You have **${playerCoin.current_amount.toFixed(2)}** ${LarryEmoji.larry_gold}. Earn ${LarryEmoji.larry_gold} by playing games and voting.`,
          ),
        );
      await interaction.followUp({
        components: [errorContainer],
        flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral],
      });
    } else {
      const [casinoPlayer] = await PlayerCasino.findOrCreate({
        where: { user_id: interaction.user.id },
      });

      const nextPlay = !casinoPlayer[
        `last_${interaction.customId.replace(`casino_`, ``)}`
      ]
        ? false
        : new Date(
            casinoPlayer[`last_${interaction.customId.replace(`casino_`, ``)}`],
          );
      if (nextPlay) {
        nextPlay.setHours(nextPlay.getHours() + 9);
        if (interaction.member.roles.cache.has(roles.booster)) {
          nextPlay.setHours(nextPlay.getHours() - 3);
        }
        if (interaction.member.roles.cache.has(roles.sponsor)) {
          nextPlay.setHours(nextPlay.getHours() - 3);
        }
      }
      const cd = new Date();

      let gameOnCd = false;

      if (interaction.customId.replace(`casino_`, ``) === `slots`) {
        if (
          !testMode &&
          casinoPlayer.last_slots &&
          nextPlay &&
          cd.getTime() < nextPlay.getTime()
        ) {
          // on cooldown
          gameOnCd = true;
        } else {
          // start

          slots(interaction);
        }
      } else if (interaction.customId.replace(`casino_`, ``) === `cards`) {
        if (
          !testMode &&
          casinoPlayer.last_cards &&
          nextPlay &&
          cd.getTime() < nextPlay.getTime()
        ) {
          // on cooldown
          gameOnCd = true;
        } else {
          // start

          cards(interaction);
        }
      } else if (interaction.customId.replace(`casino_`, ``) === `dice`) {
        if (
          !testMode &&
          casinoPlayer.last_dice &&
          nextPlay &&
          cd.getTime() < nextPlay.getTime()
        ) {
          // on cooldown
          gameOnCd = true;
        } else {
          // start

          dice(interaction);
        }
      } else if (interaction.customId.replace(`casino_`, ``) === `race`) {
        if (
          !testMode &&
          casinoPlayer.last_race &&
          nextPlay &&
          cd.getTime() < nextPlay.getTime()
        ) {
          // on cooldown
          gameOnCd = true;
        } else {
          // start

          race(interaction);
        }
      } else if (interaction.customId.replace(`casino_`, ``) === `scratch`) {
        if (
          !testMode &&
          casinoPlayer.last_scratch &&
          nextPlay &&
          cd.getTime() < nextPlay.getTime()
        ) {
          // on cooldown
          gameOnCd = true;
        } else {
          // start
          scratcher(interaction);
        }
      } else if (interaction.customId.replace(`casino_`, ``) === `roulette`) {
        if (
          !testMode &&
          casinoPlayer.last_roulette &&
          nextPlay &&
          cd.getTime() < nextPlay.getTime()
        ) {
          // on cooldown
          gameOnCd = true;
        } else {
          // start
          roulette(interaction);
        }
      } else {
        // no game
        logger.error(
          `Unable to find casino game ${interaction.customId.replace(`casino_`, ``)}`,
        );
      }

      if (gameOnCd) {
        let cdDiff = 12;

        if (interaction.member.roles.cache.has(roles.booster)) {
          cdDiff = cdDiff - 3;
        }
        if (interaction.member.roles.cache.has(roles.sponsor)) {
          cdDiff = cdDiff - 3;
        }
        const cds = {
          dice: new Date(casinoPlayer.last_dice),
          cards: new Date(casinoPlayer.last_cards),
          slots: new Date(casinoPlayer.last_slots),
          race: new Date(casinoPlayer.last_race),
          scratch: new Date(casinoPlayer.last_scratch),
          roulette: new Date(casinoPlayer.last_roulette),
        };
        for (const game of Object.keys(cds)) {
          cds[game].setHours(cds[game].getHours() + cdDiff);
        }

        const casinoCooldowns = [
          `### ${await displayUser(interaction.user.id, true)} Casino Cooldowns`,
          `${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}${LarryEmoji.line}`,
          `> -# ${LarryEmoji.card_fan} \`Cards:   \` ${!casinoPlayer.last_cards ? `Never` : time(cds.cards, `R`)}`,
          `> -# ${LarryEmoji.dice_roll} \`Dice:    \` ${!casinoPlayer.last_dice ? `Never` : time(cds.dice, `R`)}`,
          `> -# ${LarryEmoji.runner} \`Racing:  \` ${!casinoPlayer.last_race ? `Never` : time(cds.race, `R`)}`,
          `> -# ${LarryEmoji.roulette} \`Roulette:\` ${!casinoPlayer.last_roulette ? `Never` : time(cds.roulette, `R`)}`,
          `> -# ${LarryEmoji.larry_gold} \`Scratch: \` ${!casinoPlayer.last_scratch ? `Never` : time(cds.scratch, `R`)}`,
          `> -# ${LarryEmoji.slots} \`Slots:   \` ${!casinoPlayer.last_slots ? `Never` : time(cds.slots, `R`)}`,
        ];
        const errorContainer = new ContainerBuilder()
          .setAccentColor(LarryColours.error)
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(casinoCooldowns.join(`\n`)),
          );
        await interaction.followUp({
          components: [errorContainer],
          flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral],
        });
      } else {
        // update cooldown
        if (
          testMode ||
          (!interaction.member.roles.cache.has(roles.staff) &&
            !botAdmins.includes(interaction.user.id))
        ) {
          const theUpdate = {};
          theUpdate[`last_${interaction.customId.replace(`casino_`, ``)}`] =
            new Date();
          await casinoPlayer.update(theUpdate);
        }
        await interaction.message.delete();
        sendCasinoMessage(interaction.channel);
      }
    }
    interaction.client.activeCasino.delete(interaction.user.id);
  }
};

module.exports = {
  processCasinoAction: processCasinoAction,
  sendCasinoMessage: sendCasinoMessage,
};
