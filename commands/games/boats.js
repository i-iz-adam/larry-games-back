const {
  SlashCommandBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  MessageFlags,
  ButtonStyle,
  StringSelectMenuBuilder,
  time,
  StringSelectMenuOptionBuilder,
  channelMention,
  ContainerBuilder,
  ComponentType,
  MediaGalleryBuilder,
} = require(`discord.js`);

const Canvas = require(`@napi-rs/canvas`);
const { request } = require(`undici`);
const { testMode } = require(`data/config`);
const {
  shuffle,
  displayUser,
  sendHostMsg,
  endGame,
  emojiImg,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);

const logger = require(`inc/logger.js`);
const { LarryMessages, LarryEmoji, LarryColours } = require(
  `data/LarryImports`,
);

const settings = {
  timeToPlaceBoats: !testMode ? 45 : 20,
  timeToPlanAttacks: !testMode ? 25 : 10,
};

const teamNames = [
  { colour: `Blue`, icon: LarryEmoji.blue_team, name: `Blue` }, // "colour" value must be a discord embed colour!
  { colour: `Red`, icon: LarryEmoji.red_team, name: `Red` },
  { colour: `Green`, icon: LarryEmoji.green_team, name: `Green` },
];

const xValues = [`a`, `b`, `c`, `d`, `e`, `f`, `g`, `h`, `i`, `j`];
const yValues = [`1`, `2`, `3`, `4`, `5`, `6`, `7`, `8`, `9`, `10`];

const emotes = {
  a: LarryEmoji.a,
  b: LarryEmoji.b,
  c: LarryEmoji.c,
  d: LarryEmoji.d,
  e: LarryEmoji.e,
  f: LarryEmoji.f,
  g: LarryEmoji.g,
  h: LarryEmoji.h,
  i: LarryEmoji.i,
  j: LarryEmoji.j,
  1: LarryEmoji.num1,
  2: LarryEmoji.num2,
  3: LarryEmoji.num3,
  4: LarryEmoji.num4,
  5: LarryEmoji.num5,
  6: LarryEmoji.num6,
  7: LarryEmoji.num7,
  8: LarryEmoji.num8,
  9: LarryEmoji.num9,
  10: LarryEmoji.num10,
};
const boardHeaders = {
  rows: [
    LarryEmoji.a,
    LarryEmoji.b,
    LarryEmoji.c,
    LarryEmoji.d,
    LarryEmoji.e,
    LarryEmoji.f,
    LarryEmoji.g,
    LarryEmoji.h,
    LarryEmoji.i,
    LarryEmoji.j,
  ],
  cols: [
    LarryEmoji.num0,
    LarryEmoji.num1,
    LarryEmoji.num2,
    LarryEmoji.num3,
    LarryEmoji.num4,
    LarryEmoji.num5,
    LarryEmoji.num6,
    LarryEmoji.num7,
    LarryEmoji.num8,
    LarryEmoji.num9,
    LarryEmoji.num10,
  ],
};

const displayMap = async (
  interaction,
  team,
  opponent = false,
  highlights = [],
) => {
  if (!interaction.client.activeGames.has(interaction.channel.id)) return;
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  try {
    let placements =
      !opponent || opponent === false
        ? theGame.boards[team]
        : theGame.opponentBoards[team];
    placements = highlights.length > 0 ? [] : placements;

    const boardRows = theGame.size.rows;
    const boardCols = theGame.size.cols;
    const bw = (1 + boardCols) * 40; // add 1 for header
    const bh = (1 + boardRows) * 40; // add 1 for header
    const p = 10;
    const canvas = Canvas.createCanvas(bh + 20, bw + 20); // add 20 for padding
    const context = canvas.getContext(`2d`);

    context.fillStyle = `rgba(0, 0, 0, 0.5)`;
    context.fillRect(0, 0, canvas.width, canvas.height);

    for (let x = 40; x <= bw; x += 40) {
      // start at 40 to skip header
      context.moveTo(0.5 + x + p, p);
      context.lineTo(0.5 + x + p, bh + p);
    }

    for (let x = 40; x <= bh; x += 40) {
      // start at 40 to skip header
      context.moveTo(p, 0.5 + x + p);
      context.lineTo(bw + p, 0.5 + x + p);
    }
    context.strokeStyle = teamNames[team].colour;
    context.stroke();

    for (let r = 0; r < boardRows; r++) {
      // Add each row header (letters)
      if (boardHeaders.rows[r]) {
        const rowVal = 50 + 40 * r; // extra 10 due to padding
        const colVal = 0;
        const img = await request(emojiImg(boardHeaders.rows[r]));
        const avatar = await Canvas.loadImage(await img.body.arrayBuffer());
        context.drawImage(avatar, rowVal, colVal, 40, 40);
      }
    }

    for (let r = 1; r <= boardCols; r++) {
      // Add each row header (letters)

      if (boardHeaders.cols[r]) {
        const rowVal = 0; // extra 10 due to padding
        const colVal = 10 + 40 * r;
        const img = await request(emojiImg(boardHeaders.cols[r]));
        const avatar = await Canvas.loadImage(await img.body.arrayBuffer());
        context.drawImage(avatar, rowVal, colVal, 40, 40);
      }
    }

    for (const highlight of highlights) {
      if (highlight.length == 1) {
        placements[highlight[0]] = [``];
        for (let h = 0; h < theGame.size.cols; h++) {
          placements[highlight[0]].push(LarryEmoji.boat);
        }

        // We wont have any more highlights
      } else {
        // The length is at least 2, so we put boats in each

        if (!placements[highlight[0]]) placements[highlight[0]] = [];
        placements[highlight[0]][highlight[1]] = LarryEmoji.boat;
      }
    }

    // now add the icons for placements
    for (const k in placements) {
      const r = placements[k];
      if (k >= 0) {
        const rowVal = 50 + k * 40;
        for (const j in r) {
          const c = r[j];
          if (j >= 0 && c !== ``) {
            const celVal = 50 + j * 40;
            const img = await request(emojiImg(c));
            const avatar = await Canvas.loadImage(await img.body.arrayBuffer());
            context.drawImage(avatar, rowVal, celVal, 40, 40);
          }
        }
      }
    }

    return new AttachmentBuilder(canvas.toBuffer(`image/png`), {
      name: `battleboats${team}.png`,
    });
  } catch (e) {
    logger.error(e, `Boats Unknown error`);
    endGame(interaction);
    return null;
  }
};

const xaxisDropdown = (corners = true, cols = 8) => {
  const dropdown = new StringSelectMenuBuilder()
    .setCustomId(`boats_x`)
    .setPlaceholder(`↕ Column`);

  xValues.forEach((value, key) => {
    if (
      value == `` ||
      (!corners && value == `a`) ||
      (!corners && value == `j`) ||
      key >= cols
    ) {
      // Do nothing
    } else {
      dropdown.addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel(value.toUpperCase())
          // .setDescription(value.toUpperCase())
          .setValue(key.toString())
          .setEmoji(emotes[value]),
      );
    }
  });
  return dropdown;
};

const yaxisDropdown = (corners = true, rows = 8) => {
  const dropdown = new StringSelectMenuBuilder()
    .setCustomId(`boats_y`)
    .setPlaceholder(`↔ Row`);

  yValues.forEach((value, key) => {
    if (
      value == `` ||
      (!corners && value == `1`) ||
      (!corners && value == `10`) ||
      key >= rows
    ) {
      // do nothing
    } else {
      dropdown.addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel(value.toUpperCase())
          // .setDescription(value.toUpperCase())
          .setValue(key.toString())
          .setEmoji(emotes[value]),
      );
    }
  });
  return dropdown;
};

const directionDropdown = () => {
  return new StringSelectMenuBuilder()
    .setCustomId(`boats_direction`)
    .setPlaceholder(`🔄 Orientation`)
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel(`Vertically`)
        .setDescription(`From top to bottom`)
        .setValue(`vertical`)
        .setEmoji(LarryEmoji.vertical),
      new StringSelectMenuOptionBuilder()
        .setLabel(`Horizontally`)
        .setDescription(`From left to right`)
        .setValue(`horizontal`)
        .setEmoji(LarryEmoji.horizontal),
    );
};

const teamMsg = async (message, content, theGame) => {
  if (theGame) {
    let theTeam = theGame.teams[1].includes(message.author.id) ? 1 : 0;
    theTeam = theGame.teams[2].includes(message.author.id) ? 2 : theTeam;

    for (let w = 0; w < theGame.teams[theTeam].length; w++) {
      try {
        await message.client.users.send(theGame.teams[theTeam][w], content);
      } catch (e) {
        logger.warn(e);

        message.channel.send(
          `**Unable to send message to ${await displayUser(
            theGame.teams[theTeam][w],
            true,
          )}!**`,
        );
      }
    }
  } else {
    logger.warn(`Unable to locate boats game for ${message.author.id}`);
  }
};

const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);
  try {
    theGame.teams = [[], [], []]; // 3 teams
    theGame.activePlayers = [-1, -1, -1]; // start -1 as they add at the start of round.
    theGame.currentRound = 0;
    theGame.size = {
      cols: 8,
      rows: 8,
    };
    theGame.placements = [[], [], []]; // will store all boat locations to reveal one
    theGame.satellites = [[], [], []];
    theGame.teamStatus = [true, true, true]; // all teams are alive
    theGame.strikeAxis = `y`;
    theGame.disabledDM = [];
    theGame.tempPlacements = {};
    theGame.enablePlacements = false; // Will be enabled to allow placement buttons
    theGame.selections = [
      { x: ``, y: `` },
      { x: ``, y: `` },
      { x: ``, y: `` },
    ];
    theGame.boards = [[], [], []];
    theGame.opponentBoards = [[], [], []];
    for (let i = 0; i < 3; i++) {
      // Fill the boards
      for (let r = 0; r < theGame.size.rows; r++) {
        theGame.boards[i].push([]); // add a new row
        theGame.opponentBoards[i].push([]); // add a new row
        for (let c = 0; c < theGame.size.cols; c++) {
          theGame.boards[i][r].push(``);
          theGame.opponentBoards[i][r].push(``);
        }
      }
    }

    // create the teams
    let activeTeam = 0;
    theGame.players = shuffle(theGame.players); // Shuffle the players
    for (let i = 0; i < theGame.players.length; i++) {
      const player = theGame.players[i];
      theGame.teams[activeTeam].push(player);
      activeTeam = activeTeam == 2 ? 0 : activeTeam + 1;
    }

    const theTeams = [[], [], []]; // This stores each player mention where as theGame.teams stores the playerIDs
    for (const [teamKey, members] of Object.entries(theGame.teams)) {
      for (const player of members) {
        theTeams[teamKey].push(await displayUser(player, true));
      }
    }

    const teamContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `### The teams...\n[You can communicate with and view your team boards at any time in your Direct Messages (DMs)](https://discordapp.com/channels/@me/)`,
            ),
          )
          .setButtonAccessory((button) =>
            button
              .setLabel(`View DMs`)
              .setStyle(ButtonStyle.Link)
              .setURL(`https://discordapp.com/channels/@me/`),
          ),
      )
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `-# **${teamNames[0].colour} Team**\n>>> ${theTeams[0].join(`\n`)}`,
            ),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(emojiImg(teamNames[0].icon)),
          ),
      )
      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `-# **${teamNames[1].colour} Team**\n>>> ${theTeams[1].join(`\n`)}`,
            ),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(emojiImg(teamNames[1].icon)),
          ),
      )

      .addSectionComponents((section) =>
        section
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(
              `-# **${teamNames[2].colour} Team**\n>>> ${theTeams[2].join(`\n`)}`,
            ),
          )
          .setThumbnailAccessory((thumbnail) =>
            thumbnail.setURL(emojiImg(teamNames[2].icon)),
          ),
      );

    await interaction.channel.send({
      components: [teamContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    for (const [key, team] of Object.entries(theGame.teams)) {
      if (team.length > 1) {
        const teamMembers = [];
        for (const player of team) {
          teamMembers.push(await displayUser(player), true);
        }

        const welcomeText = [
          `Hi ${teamMembers.join(`, `)}!`,
          ``,
          `You must work together to win.`,
          `You can use this chat to talk to eachother.`,
          `-# Return to ${channelMention(interaction.channel.id)}`,
        ];
        const teamContainer = new ContainerBuilder()
          .setAccentColor(LarryColours[teamNames[key].colour])
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(welcomeText.join(`\n`)),
          );

        for (const playerId of team) {
          try {
            await interaction.client.users.send(playerId, {
              components: [teamContainer],
              flags: MessageFlags.IsComponentsV2,
            });
          } catch {
            interaction.channel.send(
              `${LarryEmoji.skull} ${await displayUser(
                playerId,
                true,
              )}, I cannot send you DMs from your team.`,
            );
          }
        }
      }
    }
  } catch (e) {
    logger.error(e, `Start game error.`);
    await interaction.channel.send(LarryMessages.gameCrash);
    endGame(interaction);
    return;
  }

  try {
    const cdTimer = new Date();
    cdTimer.setSeconds(cdTimer.getSeconds() + settings.timeToPlaceBoats);

    const firstDescription = [
      `-# **${LarryEmoji.loading} Time to place your fleets...**`,
      `> Time ends ${time(cdTimer, `R`)}`,
      ``,
      `-# **How to place fleets**`,
      `> - Each fleet has **3 boats** and accomodates that many squares on your board.`,
      `> - You will select a position for your **MIDDLE** boat, the other 2 will be placed around it.`,
      `> - Your fleet location **cannot overlap** with someone else on on your team`,
      `> - You cannot direct your fleet **off the edge of the board**, so you cannot select corners.`,
      `> - Use the first dropdown to select a column to place your **MIDDLE** boat`,
      `> - Use the second droptown to select a row to place your **MIDDLE** boat`,
      `> - Finally, choose to place your fleet either **HORIZONTALLY** or **VERTICALLY**. _Note: If you are on the edge and select the wrong rotation, it will be changed automatically._`,
    ];
    const placeContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(firstDescription.join(`\n`)),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(xaxisDropdown(true, 8)),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(yaxisDropdown(true, 8)),
      )
      .addActionRowComponents((actionRow) =>
        actionRow.setComponents(directionDropdown()),
      );

    theGame.playerBoatSelections = {};
    const placeMsg = await interaction.channel.send({
      components: [placeContainer], // Only show rowX at this point
      flags: MessageFlags.IsComponentsV2,
    });

    const collectionFilter = (i) => theGame.players.includes(i.user.id);

    theGame.collector = await placeMsg.createMessageComponentCollector({
      collectionFilter,
      componentType: ComponentType.StringSelect,
      time: settings.timeToPlaceBoats * 1000,
    });

    theGame.collector.on(`collect`, async (i) => {
      await i.deferUpdate(); // Defer just in case
      try {
        if (!theGame.playerBoatSelections[i.user.id]) {
          theGame.playerBoatSelections[i.user.id] = [-1, -1, ``];
        }

        let theirTeam = theGame.teams[0].includes(i.user.id) ? 0 : 1;
        theirTeam = theGame.teams[2].includes(i.user.id) ? 2 : theirTeam;

        if (i.customId == `boats_x`) {
          theGame.playerBoatSelections[i.user.id][0] = parseInt(i.values[0]);
        } else if (i.customId == `boats_y`) {
          theGame.playerBoatSelections[i.user.id][1] = parseInt(i.values[0]);
        } else if (i.customId == `boats_direction`) {
          let rotation =
            theGame.playerBoatSelections[i.user.id][0] === 0
              ? `vertical`
              : i.values[0];
          rotation =
            theGame.playerBoatSelections[i.user.id][1] === 0
              ? `horizontal`
              : rotation;

          theGame.playerBoatSelections[i.user.id][2] = rotation;
        }

        if (
          (theGame.playerBoatSelections[i.user.id][0] === 0 &&
            theGame.playerBoatSelections[i.user.id][1] === 0) ||
          (theGame.playerBoatSelections[i.user.id][0] ===
            theGame.size.cols - 1 &&
            theGame.playerBoatSelections[i.user.id][1] ===
              theGame.size.rows - 1) ||
          (theGame.playerBoatSelections[i.user.id][0] === 0 &&
            theGame.playerBoatSelections[i.user.id][1] ===
              theGame.size.rows - 1) ||
          (theGame.playerBoatSelections[i.user.id][0] ===
            theGame.size.cols - 1 &&
            theGame.playerBoatSelections[i.user.id][1] === 0)
        ) {
          // invalid selection (corner)
          await i.followUp({
            content: `You can't place your middle boat in a corner. Try again.`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        if (
          theGame.playerBoatSelections[i.user.id][0] >= 0 &&
          theGame.playerBoatSelections[i.user.id][1] >= 0 &&
          theGame.playerBoatSelections[i.user.id][2]
        ) {
          const tempPlacements = [
            [
              theGame.playerBoatSelections[i.user.id][0],
              theGame.playerBoatSelections[i.user.id][1],
            ],
            [
              theGame.playerBoatSelections[i.user.id][2] === `vertical`
                ? theGame.playerBoatSelections[i.user.id][0]
                : theGame.playerBoatSelections[i.user.id][0] + 1,
              theGame.playerBoatSelections[i.user.id][2] === `horizontal`
                ? theGame.playerBoatSelections[i.user.id][1]
                : theGame.playerBoatSelections[i.user.id][1] + 1,
            ],
            [
              theGame.playerBoatSelections[i.user.id][2] === `vertical`
                ? theGame.playerBoatSelections[i.user.id][0]
                : theGame.playerBoatSelections[i.user.id][0] - 1,
              theGame.playerBoatSelections[i.user.id][2] === `horizontal`
                ? theGame.playerBoatSelections[i.user.id][1]
                : theGame.playerBoatSelections[i.user.id][1] - 1,
            ],
          ];
          const map = await displayMap(
            interaction,
            theirTeam,
            false,
            tempPlacements,
          );
          await i.followUp({
            flags: MessageFlags.Ephemeral,
            files: [map],
          });
        }
      } catch (e) {
        logger.error(e, `Boat placement error`);
        await interaction.channel.send(LarryMessages.gameCrash);
        endGame(interaction);
        return;
      }
    });

    theGame.collector.on(`end`, async () => {
      // do more stuff
      placeContainer.components[1].components[0].setDisabled(true);
      placeContainer.components[2].components[0].setDisabled(true);
      placeContainer.components[3].components[0].setDisabled(true);
      await placeMsg.edit({ components: [placeContainer] });
      updateBoards();
    });
  } catch (e) {
    logger.error(e, `Boat placements error.`);
    await interaction.channel.send(LarryMessages.gameCrash);

    endGame(interaction);
    return;
  }

  const updateBoards = async () => {
    const updateDescription = [
      `### ${LarryEmoji.loading} Updating boards...`,
      `${LarryEmoji.boat} Checking boat locations (overlapping will be removed)...`,
    ];
    const battleshipEmbed = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(updateDescription.join(`\n`)),
      );
    const updatingMsg = await interaction.channel.send({
      components: [battleshipEmbed],
      flags: MessageFlags.IsComponentsV2,
    });
    try {
      // Do all teams have correct number of placements?
      // Check if they all have same number of placements based off team[0] players.
      for (const player of Object.keys(theGame.playerBoatSelections)) {
        let theirTeam = theGame.teams[0].includes(player) ? 0 : 1;
        theirTeam = theGame.teams[2].includes(player) ? 2 : theirTeam;

        const theRow = theGame.playerBoatSelections[player][0];
        const theCol = theGame.playerBoatSelections[player][1];
        // first boat

        if (theGame.playerBoatSelections[player][2] == `horizontal`) {
          if (
            !theGame.placements[theirTeam].find(
              (p) =>
                (p[0] == theCol && p[1] == theRow) ||
                (p[0] == theCol - 1 && p[1] == theRow) ||
                (p[0] == theCol + 1 && p[1] == theRow),
            )
          ) {
            theGame.placements[theirTeam].push(
              [theCol, theRow],
              [theCol, theRow - 1],
              [theCol, theRow + 1],
            );
          }
        } else if (theGame.playerBoatSelections[player][2] == `vertical`) {
          if (
            !theGame.placements[theirTeam].find(
              (p) =>
                (p[0] == theCol && p[1] == theRow) ||
                (p[0] == theCol && p[1] == theRow - 1) ||
                (p[0] == theCol && p[1] == theRow + 1),
            )
          ) {
            theGame.placements[theirTeam].push(
              [theCol, theRow],
              [theCol - 1, theRow],
              [theCol + 1, theRow],
            );
          }
        }
      }

      updateDescription.push(
        `${LarryEmoji.boat} Making fleets even between teams...`,
      );
      battleshipEmbed.components[0].setContent(updateDescription.join(`\n`));
      await updatingMsg.edit({ components: [battleshipEmbed] });
      const addBlue =
        theGame.teams[0].length > Math.ceil(theGame.placements[0].length / 3)
          ? true
          : false;

      const addGreen =
        theGame.teams[0].length > Math.ceil(theGame.placements[2].length / 3)
          ? true
          : false;
      const addRed =
        theGame.teams[0].length > Math.ceil(theGame.placements[1].length / 3)
          ? true
          : false;

      // Make sure blue has enough placements
      if (addBlue) {
        while (theGame.teams[0].length * 3 > theGame.placements[0].length) {
          const pX = Math.floor(Math.random() * (theGame.size.cols - 2) + 1);
          const pY = Math.floor(Math.random() * (theGame.size.cols - 2) + 1);
          const pO = Math.round(Math.random());

          const randomPlacements = [
            [pX, pY],
            [pO === 0 ? pX : pX + 1, pO === 1 ? pY : pY + 1],
            [pO === 0 ? pX : pX - 1, pO === 1 ? pY : pY - 1],
          ];

          if (theGame.placements[0].length > 0) {
            if (
              !theGame.placements.find(
                (p) =>
                  p[0] === randomPlacements[0][0] &&
                  p[1] === randomPlacements[0][1],
              ) &&
              !theGame.placements.find(
                (p) =>
                  p[0] === randomPlacements[1][0] &&
                  p[1] === randomPlacements[1][1],
              ) &&
              !theGame.placements.find(
                (p) =>
                  p[0] === randomPlacements[2][0] &&
                  p[1] === randomPlacements[2][1],
              )
            ) {
              // it's ok
              theGame.placements[0].push(
                randomPlacements[0],
                randomPlacements[1],
                randomPlacements[2],
              );
            }
          } else {
            theGame.placements[0] = randomPlacements;
          }
        }
      }
      if (addRed) {
        while (theGame.teams[0].length * 3 > theGame.placements[1].length) {
          const pX = Math.floor(Math.random() * (theGame.size.cols - 2) + 1);
          const pY = Math.floor(Math.random() * (theGame.size.cols - 2) + 1);
          const pO = Math.round(Math.random());

          const randomPlacements = [
            [pX, pY],
            [pO === 0 ? pX : pX + 1, pO === 1 ? pY : pY + 1],
            [pO === 0 ? pX : pX - 1, pO === 1 ? pY : pY - 1],
          ];

          if (theGame.placements[1].length > 0) {
            if (
              !theGame.placements.find(
                (p) =>
                  p[0] === randomPlacements[0][0] &&
                  p[1] === randomPlacements[0][1],
              ) &&
              !theGame.placements.find(
                (p) =>
                  p[0] === randomPlacements[1][0] &&
                  p[1] === randomPlacements[1][1],
              ) &&
              !theGame.placements.find(
                (p) =>
                  p[0] === randomPlacements[2][0] &&
                  p[1] === randomPlacements[2][1],
              )
            ) {
              // it's ok
              theGame.placements[1].push(
                randomPlacements[0],
                randomPlacements[1],
                randomPlacements[2],
              );
            }
          } else {
            theGame.placements[1] = randomPlacements;
          }
        }
      }
      if (addGreen) {
        while (theGame.teams[0].length * 3 > theGame.placements[2].length) {
          const pX = Math.floor(Math.random() * (theGame.size.cols - 2) + 1);
          const pY = Math.floor(Math.random() * (theGame.size.cols - 2) + 1);
          const pO = Math.round(Math.random());

          const randomPlacements = [
            [pX, pY],
            [pO === 0 ? pX : pX + 1, pO === 1 ? pY : pY + 1],
            [pO === 0 ? pX : pX - 1, pO === 1 ? pY : pY - 1],
          ];

          if (theGame.placements[2].length > 0) {
            if (
              !theGame.placements.find(
                (p) =>
                  p[0] === randomPlacements[0][0] &&
                  p[1] === randomPlacements[0][1],
              ) &&
              !theGame.placements.find(
                (p) =>
                  p[0] === randomPlacements[1][0] &&
                  p[1] === randomPlacements[1][1],
              ) &&
              !theGame.placements.find(
                (p) =>
                  p[0] === randomPlacements[2][0] &&
                  p[1] === randomPlacements[2][1],
              )
            ) {
              // it's ok
              theGame.placements[2].push(
                randomPlacements[0],
                randomPlacements[1],
                randomPlacements[2],
              );
            }
          } else {
            theGame.placements[2] = randomPlacements;
          }
        }
      }

      updateDescription.push(`${LarryEmoji.boat} Placing boats...`);
      battleshipEmbed.components[0].setContent(updateDescription.join(`\n`));
      await updatingMsg.edit({ components: [battleshipEmbed] });

      // Place boats

      for (const [team, teamPlacements] of Object.entries(theGame.placements)) {
        for (const placement of teamPlacements) {
          theGame.boards[team][placement[1]][placement[0]] = LarryEmoji.boat;
        }
      }

      updateDescription.push(`${LarryEmoji.satellite} Placing satellites...`);
      battleshipEmbed.components[0].setContent(updateDescription.join(`\n`));
      await updatingMsg.edit({ components: [battleshipEmbed] });

      const satellitesPlaced = [false, false, false];
      while (satellitesPlaced[0] == false) {
        const sX = Math.floor(Math.random() * theGame.size.cols);
        const sY = Math.floor(Math.random() * theGame.size.cols);

        if (
          theGame.placements[0] &&
          !theGame.placements[0].find((p) => p[0] == sX && p[1] == sY)
        ) {
          theGame.satellites[0] = [sX, sY];
          theGame.boards[0][sX][sY] = LarryEmoji.satellite;
          satellitesPlaced[0] = true;
        }
      }

      while (satellitesPlaced[1] == false) {
        const sX = Math.floor(Math.random() * theGame.size.cols);
        const sY = Math.floor(Math.random() * theGame.size.cols);
        if (
          theGame.placements[1] &&
          !theGame.placements[1].find((p) => p[0] == sX && p[1] == sY)
        ) {
          theGame.satellites[1] = [sX, sY];
          theGame.boards[1][sX][sY] = LarryEmoji.satellite;
          satellitesPlaced[1] = true;
        }
      }

      while (satellitesPlaced[2] == false) {
        const sX = Math.floor(Math.random() * theGame.size.cols);
        const sY = Math.floor(Math.random() * theGame.size.rows);
        if (
          theGame.placements[2] &&
          !theGame.placements[2].find((p) => p[0] == sX && p[1] == sY)
        ) {
          theGame.satellites[2] = [sX, sY];
          theGame.boards[2][sX][sY] = LarryEmoji.satellite;
          satellitesPlaced[2] = true;
        }
      }

      updateDescription.push(`💧 Checking water levels...`);
      battleshipEmbed.components[0].setContent(updateDescription.join(`\n`));
      await updatingMsg.edit({ components: [battleshipEmbed] });

      for (const [tkey, teamBoard] of Object.entries(theGame.boards)) {
        teamBoard.map((row, rkey) => {
          row.forEach((col, ckey) => {
            if (col === ``) theGame.boards[tkey][rkey][ckey] = LarryEmoji.wave;
          });
        });
      }

      updateDescription.push(`${LarryEmoji.larry_arrow} Starting game...`);
      battleshipEmbed.components[0].setContent(updateDescription.join(`\n`));
      await updatingMsg.edit({ components: [battleshipEmbed] });
      startRound();
    } catch (e) {
      logger.error(e, `Satellite placement error`);
      await interaction.channel.send(LarryMessages.gameCrash);

      endGame(interaction);
      return;
    }
  };
  const checkWinner = async () => {
    const theWinner = [false, false, false]; // They all start out of the game

    for (const tkey in theGame.boards) {
      const board = theGame.boards[tkey];
      for (const rKey in board) {
        const row = board[rKey];
        if (row.includes(LarryEmoji.boat)) {
          theWinner[tkey] = true; // If there is a boat in the row, they're still in.
        }
      }
    }

    // we also have theGame.teamStatus [true,true,true]
    // return winner; //Return true for those still in.
    if (!theGame.scores) {
      theGame.scores = [];
      // we will add each player as they're eliminated
      theGame.current_score = 0; // First eliminated will get 0
    }
    // check for any eliminations
    if (theWinner[0] !== theGame.teamStatus[0]) {
      // 0 is eliminated
      theGame.resultMsgContent.push(
        `~~${teamNames[0].icon} Blue Team has been eliminated ${LarryEmoji.skull}~~`,
      );
      theGame.teamStatus[0] = false;
      // Add each player scores
      // If another team is already eliminated they get 1, else they get 0.
      const s =
        theGame.teamStatus[1] == false || theGame.teamStatus[2] == false
          ? 1
          : 0;
      for (let p = 0; p < theGame.teams[0].length; p++) {
        theGame.scores.push([p, s]);
      }
    }
    if (theWinner[1] !== theGame.teamStatus[1]) {
      // 1 is eliminated
      theGame.resultMsgContent.push(
        `~~${teamNames[1].icon} Red Team has been eliminated ${LarryEmoji.skull}~~`,
      );
      theGame.teamStatus[1] = false;
      // Add each player scores
      // If another team is already eliminated they get 1, else they get 0.
      const s =
        theGame.teamStatus[0] == false || theGame.teamStatus[2] == false
          ? 1
          : 0;
      for (let p = 0; p < theGame.teams[1].length; p++) {
        theGame.scores.push([p, s]);
      }
    }
    if (theWinner[2] !== theGame.teamStatus[2]) {
      // 2 is eliminated
      theGame.resultMsgContent.push(
        `~~${teamNames[2].icon} Green Team has been eliminated ${LarryEmoji.skull}~~`,
      );
      theGame.teamStatus[2] = false;
      // Add each player scores
      // If another team is already eliminated they get 1, else they get 0.
      const s =
        theGame.teamStatus[1] == false || theGame.teamStatus[0] == false
          ? 1
          : 0;
      for (let p = 0; p < theGame.teams[2].length; p++) {
        theGame.scores.push([p, s]);
      }
    }

    // If only one is true, that team wins
    // if all are true, continue game
    // if one is now false but activeGame shows true, they're out.

    const resultContainer = new ContainerBuilder()
      .setAccentColor(LarryColours.game)
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`-# **Round ${theGame.currentRound} Results**`),
      );

    if (theGame.currentRound % 15 !== 0) {
      // no player results when airstrike
      if (
        theGame.resultMsgFields[0] &&
        theGame.resultMsgFields[0].value.length > 0
      ) {
        resultContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `-# **${theGame.resultMsgFields[0].title}**\n> ${theGame.resultMsgFields[0].value.join(`\n> - `)}`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(emojiImg(teamNames[0].icon)),
            ),
        );
      }
      if (
        theGame.resultMsgFields[1] &&
        theGame.resultMsgFields[1].value.length > 0
      ) {
        resultContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `-# **${theGame.resultMsgFields[1].title}**\n> ${theGame.resultMsgFields[1].value.join(`\n> - `)}`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(emojiImg(teamNames[1].icon)),
            ),
        );
      }
      if (
        theGame.resultMsgFields[2] &&
        theGame.resultMsgFields[2].value.length > 0
      ) {
        resultContainer.addSectionComponents((section) =>
          section
            .addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(
                `-# **${theGame.resultMsgFields[2].title}**\n> ${theGame.resultMsgFields[2].value.join(`\n> - `)}`,
              ),
            )
            .setThumbnailAccessory((thumbnail) =>
              thumbnail.setURL(emojiImg(teamNames[2].icon)),
            ),
        );
      }
    }
    if (theGame.resultMsgContent && theGame.resultMsgContent.length > 0) {
      resultContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `>>> ### ` + theGame.resultMsgContent.join(`\n### `),
        ),
      );
    } else if (theGame.currentRound % 15 === 0) {
      resultContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(`No news is good news.. right?`),
      );
    }
    await interaction.channel.send({
      components: [resultContainer],
      flags: MessageFlags.IsComponentsV2,
    });

    let gameOver = false;
    let winningTeam = -1;
    const winnerMsgContent = [];

    if (theWinner.every((e) => e !== true)) {
      // Game over, but everyone lost

      gameOver = true;
    } else if (
      theWinner[0] == true &&
      theWinner[1] !== true &&
      theWinner[2] !== true
    ) {
      // 0 wins
      winnerMsgContent.push(
        `### ${teamNames[0].icon} BLUE TEAM WON ${teamNames[0].icon}`,
      );
      winningTeam = 0;
      gameOver = true;
    } else if (
      theWinner[0] !== true &&
      theWinner[1] == true &&
      theWinner[2] !== true
    ) {
      // 1 wins
      winnerMsgContent.push(
        `### ${teamNames[1].icon} RED TEAM WON ${teamNames[1].icon}`,
      );
      gameOver = true;
      winningTeam = 1;
    } else if (
      theWinner[0] !== true &&
      theWinner[1] !== true &&
      theWinner[2] == true
    ) {
      // 2 wins
      winnerMsgContent.push(
        `### ${teamNames[2].icon} GREEN TEAM WON ${teamNames[2].icon}`,
      );
      gameOver = true;
      winningTeam = 2;
    }

    if (gameOver) {
      if (winningTeam >= 0) {
        for (const player of theGame.teams[winningTeam]) {
          winnerMsgContent.push(`> - ${await displayUser(player, true)}`);
          theGame.scores.push([player, 2]); // 2 points for the win
        }
      } else {
        winnerMsgContent.push(`### EVERYONE LOST`);
      }

      const endContainer = await gameOverContainer(winnerMsgContent.join(`\n`));

      const map1 = await displayMap(interaction, 0, true);
      const map2 = await displayMap(interaction, 1, true);
      const map3 = await displayMap(interaction, 2, true);

      const allMaps = [];
      if (map1) {
        allMaps.push(map1);
      }
      if (map2) {
        allMaps.push(map2);
      }
      if (map3) {
        allMaps.push(map3);
      }

      await interaction.channel.send({
        components: [endContainer],
        flags: MessageFlags.IsComponentsV2,
        files: allMaps,
      });

      theGame.scores.sort((a, b) => {
        return a[1] - b[1];
      });
      endGame(interaction);
      return;
    } else {
      startRound(interaction);
    }
  };

  const startRound = async () => {
    if (
      !theGame ||
      !interaction.client.activeGames.has(interaction.channel.id)
    ) {
      endGame(interaction);
      return;
    }
    theGame.currentRound = theGame.currentRound + 1; // increase round

    if (theGame.currentRound % 15 === 0) {
      try {
        // Every 15 rounds is an air strike
        // No change to players, just attack a whole row/column
        const num = Math.floor(Math.random() * theGame.size.cols);
        const direction = Math.round(Math.random());

        const airStrikeEmbed = new ContainerBuilder()
          .setAccentColor(LarryColours.game)
          .addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `### ${LarryEmoji.airstrike} AIR STRIKE ${LarryEmoji.airstrike}\n> On **${direction == 0 ? `Column` : `Row`} ${
                    direction == 0 ? xValues[num].toUpperCase() : num
                  }**.`,
                ),
              )
              .setThumbnailAccessory((thumbnail) =>
                thumbnail.setURL(
                  `https://media1.tenor.com/m/cnqWVIFIQLoAAAAd/flares1.gif`,
                ),
              ),
          );

        await interaction.channel.send({
          components: [airStrikeEmbed],
          flags: MessageFlags.IsComponentsV2,
        });

        for (const team in theGame.boards) {
          if (direction == 0) {
            // It's a row
            for (const cNum in theGame.boards[team][num]) {
              if (theGame.boards[team][num][cNum] == LarryEmoji.boat) {
                theGame.opponentBoards[team][num][cNum] = LarryEmoji.bomb;
                theGame.boards[team][num][cNum] = LarryEmoji.bomb;
                const index = theGame.placements[team].indexOf([num, cNum]);
                theGame.placements[team].splice(index, 1);
              } else {
                theGame.opponentBoards[team][num][cNum] =
                  theGame.boards[team][num][cNum];
              }
            }
          } else {
            for (const rNum in theGame.boards[team]) {
              if (theGame.boards[team][rNum][num] === LarryEmoji.boat) {
                theGame.opponentBoards[team][rNum][num] = LarryEmoji.bomb;
                theGame.boards[team][rNum][num] = LarryEmoji.bomb;
                const index = theGame.placements[team].indexOf([rNum, num]);
                theGame.placements[team].splice(index, 1);
              } else {
                theGame.opponentBoards[team][rNum][num] =
                  theGame.boards[team][rNum][num];
              }
            }
          }
        }

        theGame.strikeAxis = theGame.strikeAxis == `x` ? `y` : `x`;
        checkWinner(interaction);
      } catch (e) {
        logger.error(e, `Boats AIRSTRIKE error`);
        await interaction.channel.send(LarryMessages.gameCrash);
        endGame(interaction);
        return;
      }
    } else {
      theGame.activePlayers[0] =
        theGame.activePlayers[0] >= theGame.teams[0].length - 1
          ? 0
          : theGame.activePlayers[0] + 1;

      theGame.activePlayers[1] =
        theGame.activePlayers[1] >= theGame.teams[1].length - 1
          ? 0
          : theGame.activePlayers[1] + 1;

      theGame.activePlayers[2] =
        theGame.activePlayers[2] >= theGame.teams[2].length - 1
          ? 0
          : theGame.activePlayers[2] + 1;

      const activePlayers = [];
      if (theGame.teamStatus[0] == true) {
        activePlayers.push(theGame.teams[0][theGame.activePlayers[0]]);
      } else {
        activePlayers.push(false);
      }
      if (theGame.teamStatus[1] == true) {
        activePlayers.push(theGame.teams[1][theGame.activePlayers[1]]);
      } else {
        activePlayers.push(false);
      }
      if (theGame.teamStatus[2] == true) {
        activePlayers.push(theGame.teams[2][theGame.activePlayers[2]]);
      } else {
        activePlayers.push(false);
      }

      const apLine = [];
      for (const teamNum in activePlayers) {
        if (activePlayers[teamNum]) {
          apLine.push(
            `${teamNames[teamNum].icon} ${await displayUser(activePlayers[teamNum], true)}`,
          );
        }
      }

      const acd = new Date();
      acd.setSeconds(acd.getSeconds() + settings.timeToPlanAttacks);

      const roundContainer = new ContainerBuilder()
        .setAccentColor(LarryColours.game)
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(
            `-# **Round ${theGame.currentRound}**\n-# Time ends ${time(acd, `R`)}\n### Active players:\n> ${apLine.join(`\n> `)}`,
          ),
        );
      const map1 = await displayMap(interaction, 0, true);
      const map2 = await displayMap(interaction, 1, true);
      const map3 = await displayMap(interaction, 2, true);

      const allMaps = [];
      const allItems = [];
      if (map1) {
        allMaps.push(map1);
        allItems.push({
          media: { url: `attachment://battleboats0.png` },
        });
      }
      if (map2) {
        allMaps.push(map2);
        allItems.push({
          media: { url: `attachment://battleboats1.png` },
        });
      }
      if (map3) {
        allMaps.push(map3);
        allItems.push({
          media: { url: `attachment://battleboats2.png` },
        });
      }

      if (allItems.length > 0) {
        roundContainer.addMediaGalleryComponents(
          new MediaGalleryBuilder({
            items: allItems,
          }),
        );
      }
      roundContainer
        .addActionRowComponents((actionRow) =>
          actionRow.addComponents(
            new ButtonBuilder()
              .setStyle(ButtonStyle.Secondary)
              .setCustomId(`private_board`)
              .setLabel(`View Private Board`),
          ),
        )
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(xaxisDropdown(true, 8)),
        )
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(yaxisDropdown(true, 8)),
        );

      const theMsg = await interaction.channel.send({
        files: allMaps,
        components: [roundContainer],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.selections = [
        { x: ``, y: `` },
        { x: ``, y: `` },
        { x: ``, y: `` },
      ];

      // COLLECTOR

      theGame.collector = await theMsg.createMessageComponentCollector({
        // componentType: ComponentType.StringSelect,
        time: settings.timeToPlanAttacks * 1000,
      });

      theGame.collector.on(`collect`, async (i) => {
        try {
          if (i.customId === `private_board`) {
            // stuff
            // await i.deferUpdate({ flags: MessageFlags.Ephemeral });
            let theirTeam = theGame.teams[0].includes(i.user.id) ? 0 : 1;
            theirTeam = theGame.teams[2].includes(i.user.id) ? 2 : theirTeam;
            const map = await displayMap(interaction, theirTeam);

            await i.reply({
              flags: MessageFlags.Ephemeral,
              files: map ? [map] : [],
            });
          } else if (!activePlayers.includes(i.user.id)) {
            i.reply({
              content: `${LarryEmoji.skull} It is not your turn`,
              flags: MessageFlags.Ephemeral,
            });
          } else {
            // They're an active player
            let sT = theGame.teams[0].includes(i.user.id) ? 0 : 1;
            sT = theGame.teams[2].includes(i.user.id) ? 2 : sT;
            theGame.selections[sT][i.customId.replace(`boats_`, ``)] =
              i.values[0];
            i.reply({
              content: `Selected **${
                xValues[theGame.selections[sT].x]
                  ? emotes[xValues[theGame.selections[sT].x]]
                  : `_`
              }${
                yValues[theGame.selections[sT].y]
                  ? emotes[yValues[theGame.selections[sT].y]]
                  : `_`
              }**`,
              flags: MessageFlags.Ephemeral,
            });
          }
        } catch (e) {
          logger.error(e, `Boats USER ACTION error`);
          await interaction.channel.send(LarryMessages.gameCrash);
          endGame(interaction);
          return;
        }
      });

      theGame.collector.on(`end`, async () => {
        roundContainer.components.pop();
        roundContainer.components.pop();
        roundContainer.components.pop();

        theMsg.edit({ components: [roundContainer] });

        // Each team will have a result for their opponents
        const teamResults = [
          [false, false, false],
          [false, false, false],
          [false, false, false],
        ];
        theGame.resultMsgFields = [
          { title: ``, value: [] },
          { title: ``, value: [] },
          { title: ``, value: [] },
        ];
        theGame.resultMsgContent = [];
        const random = [false, false, false];

        // Loop through the teams...

        for (let sT = 0; sT < 3; sT++) {
          // theGame.teams.forEach((team, sT) => {
          if (theGame.teamStatus[sT] == true) {
            // Ensure team is still alive
            try {
              let sX =
                theGame.selections[sT].x !== `` ? theGame.selections[sT].x : ``;
              let sY =
                theGame.selections[sT].y !== `` ? theGame.selections[sT].y : ``;

              if (sX == `` || sY == ``) {
                sX = Math.floor(Math.random() * theGame.size.cols);
                sY = Math.floor(Math.random() * theGame.size.rows);
                random[sT] = true;
                theGame.selections[sT].x = sX;
                theGame.selections[sT].y = sY;
              }

              /* BLUE BOARD */
              if (sT !== 0) {
                if (theGame.boards[0][sX][sY] == LarryEmoji.bomb) {
                  teamResults[sT][0] = `miss`;
                } else if (theGame.boards[0][sX][sY] == LarryEmoji.boat) {
                  theGame.opponentBoards[0][sX][sY] = LarryEmoji.bomb;
                  theGame.boards[0][sX][sY] = LarryEmoji.bomb;
                  teamResults[sT][0] = `hit`;
                } else if (theGame.boards[0][sX][sY] == LarryEmoji.satellite) {
                  const theSatelliteNo = Math.floor(
                    Math.random() * theGame.placements[0].length,
                  );
                  const theSatellite = theGame.placements[0][theSatelliteNo];
                  theGame.opponentBoards[0][theSatellite[0]][theSatellite[1]] =
                    theGame.opponentBoards[0][theSatellite[0]][
                      theSatellite[1]
                    ] !== LarryEmoji.bomb
                      ? LarryEmoji.boat
                      : LarryEmoji.bomb;
                  theGame.opponentBoards[0][sX][sY] = LarryEmoji.satellite;
                  teamResults[sT][0] = `satellite`;
                } else {
                  // It was a miss
                  theGame.opponentBoards[0][sX][sY] = LarryEmoji.wave;
                  theGame.boards[0][sX][sY] = LarryEmoji.wave;
                  teamResults[sT][0] = `miss`;
                }
                // Remove the placement from Team 0.
                const index = theGame.placements[0].indexOf([sX, sY]);
                if (index >= 0) theGame.placements[0].splice(index, 1);
              }

              /* Hit RED */
              if (sT !== 1) {
                if (theGame.boards[1][sX][sY] == LarryEmoji.bomb) {
                  teamResults[sT][1] = `miss`;
                } else if (theGame.boards[1][sX][sY] == LarryEmoji.boat) {
                  theGame.opponentBoards[1][sX][sY] = LarryEmoji.bomb;
                  theGame.boards[1][sX][sY] = LarryEmoji.bomb;
                  teamResults[sT][1] = `hit`;
                } else if (theGame.boards[1][sX][sY] == LarryEmoji.satellite) {
                  teamResults[sT][1] = `satellite`;

                  const theSatelliteNo = Math.floor(
                    Math.random() * theGame.placements[1].length,
                  );
                  const theSatellite = theGame.placements[1][theSatelliteNo];
                  theGame.opponentBoards[1][theSatellite[0]][theSatellite[1]] =
                    theGame.opponentBoards[1][theSatellite[0]][
                      theSatellite[1]
                    ] !== LarryEmoji.bomb
                      ? LarryEmoji.boat
                      : LarryEmoji.bomb;
                  theGame.opponentBoards[1][sX][sY] = LarryEmoji.satellite;
                } else {
                  // It was a miss
                  theGame.opponentBoards[1][sX][sY] = LarryEmoji.wave;
                  theGame.boards[1][sX][sY] = LarryEmoji.wave;
                  teamResults[sT][1] = `miss`;
                }
                // Remove the placement
                const index = theGame.placements[1].indexOf([sX, sY]);
                if (index >= 0) theGame.placements[1].splice(index, 1);
              }

              /* Hit GREEN */
              if (sT !== 2) {
                if (theGame.boards[2][sX][sY] == LarryEmoji.bomb) {
                  teamResults[sT][2] = `miss`;
                } else if (theGame.boards[2][sX][sY] == LarryEmoji.boat) {
                  theGame.opponentBoards[2][sX][sY] = LarryEmoji.bomb;
                  theGame.boards[2][sX][sY] = LarryEmoji.bomb;
                  teamResults[sT][2] = `hit`;
                } else if (theGame.boards[2][sX][sY] == LarryEmoji.satellite) {
                  teamResults[sT][1] = `satellite`;

                  const theSatelliteNo = Math.floor(
                    Math.random() * theGame.placements[2].length,
                  );
                  const theSatellite = theGame.placements[2][theSatelliteNo];
                  theGame.opponentBoards[2][theSatellite[0]][theSatellite[1]] =
                    theGame.opponentBoards[2][theSatellite[0]][
                      theSatellite[1]
                    ] != LarryEmoji.bomb
                      ? LarryEmoji.boat
                      : LarryEmoji.bomb;
                  theGame.opponentBoards[2][sX][sY] = LarryEmoji.satellite;
                } else {
                  teamResults[sT][2] = `miss`;
                  theGame.opponentBoards[2][sX][sY] = LarryEmoji.wave;
                  theGame.boards[2][sX][sY] = LarryEmoji.wave;
                }
                // Remove the placement
                const index = theGame.placements[2].indexOf([sX, sY]);
                if (index >= 0) theGame.placements[2].splice(index, 1);
              }

              // Go through the results for output
              // Who are their opponents?
              let sO = sT == 0 ? [1, 2] : [0, 2];
              sO = sT == 2 ? [0, 1] : sO;
              theGame.resultMsgFields[sT].title =
                `${teamNames[sT].icon} ${await displayUser(activePlayers[sT])}${
                  random[sT] ? LarryEmoji.warn : ``
                }`;
              theGame.resultMsgFields[sT].value.push(
                `Selected **${emotes[xValues[theGame.selections[sT].x]]}${
                  emotes[yValues[theGame.selections[sT].y]]
                }**`,
              );
              if (
                teamResults[sT][sO[0]] == `hit` &&
                teamResults[sT][sO[1]] == `hit`
              ) {
                /* Hit BOTH */
                theGame.resultMsgFields[sT].value.push(
                  `Hit boats on BOTH teams ${LarryEmoji.bomb}`,
                );
              } else if (
                teamResults[sT][sO[0]] == `miss` &&
                teamResults[sT][sO[1]] == `miss`
              ) {
                /* Missed BOTH */
                theGame.resultMsgFields[sT].value.push(
                  `Did not hit any boats ${LarryEmoji.wave}`,
                );
              } else if (
                teamResults[sT][sO[0]] == `satellite` &&
                teamResults[sT][sO[1]] == `satellite`
              ) {
                /* BOTH satellites */
                theGame.resultMsgFields[sT].value.push(
                  `Revealed BOTH satellites and revealed boat locations! ${LarryEmoji.satellite}`,
                );
              } else {
                // Did different actions
                for (const key in teamResults[sT]) {
                  if (key !== sT) {
                    // If it's the key, we ignore (it's their team)
                    if (teamResults[sT][key] == `satellite`) {
                      theGame.resultMsgFields[sT].value.push(
                        `Found a ${teamNames[key].icon} satellite and revealed a boat location`,
                      );
                    } else if (teamResults[sT][key] == `hit`) {
                      theGame.resultMsgFields[sT].value.push(
                        `Hit a ${teamNames[key].icon} boat`,
                      );
                    } else if (teamResults[sT][key] == `miss`) {
                      theGame.resultMsgFields[sT].value.push(
                        `Missed all ${teamNames[key].icon} boats`,
                      );
                    }
                    // hit BUT missed
                    // hit AND found satellite
                    // found satellite AND hit
                    // found satellite BUT missed
                    // missed BUT hit
                    // missed BUT found satellite
                  }
                }
              }
            } catch {
              theGame.resultMsgFields[sT].value.push(
                `Did not select correctly 😟`,
              );
            }
          }
        }

        checkWinner(interaction); // Will return array of boolean. True = still in, false = out.
      });
    }
  };
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`boats`)
    .setContexts(0)
    .setDescription(`Start a game of Battle Boats`)
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setMinValue(1)
        .setMaxValue(60)

        .setDescription(`Seconds to start`)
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
  teamMsg: teamMsg,
};
