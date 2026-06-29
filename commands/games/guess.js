const {
  SlashCommandBuilder,
  time,
  ContainerBuilder,
  MessageFlags,
  MediaGalleryBuilder,
} = require(`discord.js`);

const {
  shuffle,
  zeroPad,
  sendHostMsg,
  endGame,
  displayUser,
  gameOverContainer,
} = require(`inc/commonFunctions.js`);
const { tmdbToken, bannedWords } = require(`data/config`);
const logger = require(`inc/logger`);
const { LarryEmoji, LarryColours } = require(`data/LarryImports`);
const { PremiumGuilds } = require(`inc/database`);
const startGame = async (interaction) => {
  const theGame = interaction.client.activeGames.get(interaction.channel.id);

  const partner = await PremiumGuilds.findOne({
    where: { guild_id: interaction.guild.id, end_datetime: null },
  });
  theGame.allowEvent = !partner || partner.event_games === true ? true : false;
  theGame.mode =
    interaction.options && interaction.options.getString(`mode`)
      ? interaction.options.getString(`mode`)
      : `movie`;
  theGame.totalRounds =
    interaction.options && interaction.options.getInteger(`rounds`)
      ? interaction.options.getInteger(`rounds`)
      : 10;
  theGame.playerScores = {};
  // We don't have players joining, they just add as they get right
  theGame.currentRound = 0;

  const startRound = async () => {
    if (!theGame || !interaction.client.activeGames.has(interaction.channel.id))
      return;
    theGame.currentRound = theGame.currentRound + 1;
    if (theGame.currentRound <= theGame.totalRounds) {
      theGame.timeout = setTimeout(
        async () => {
          const pageNum = Math.ceil(Math.random() * 50);
          const url =
            theGame.allowEvent &&
            interaction.client.activeEvents.has(`christmas`)
              ? `https://api.imdbapi.dev/titles?types=MOVIE&interestIds=in0000192`
              : `https://api.themoviedb.org/3/discover/${
                  theGame.mode
                }?include_adult=false&include_video=false&language=en-US&page=${pageNum}&region=US&watch_region=US&sort_by=popularity.desc&with_original_language=en&with_release_type=${
                  theGame.mode == `tv` ? `6` : `1|2|3`
                }`;

          try {
            const res = await fetch(url, {
              method: `GET`,
              headers: {
                accept: `application/json`,
                Authorization: `Bearer ${tmdbToken}`,
              },
            });
            const json = await res.json();

            let resultNum =
              !theGame.allowEvent ||
              !interaction.client.activeEvents.has(`christmas`)
                ? Math.floor(Math.random() * json.results.length)
                : Math.floor(Math.random() * json.titles.length);
            let movieApproved = false;

            if (
              !theGame.allowEvent ||
              !interaction.client.activeEvents.has(`christmas`)
            ) {
              while (!movieApproved) {
                if (
                  bannedWords.some((b) => {
                    (json.results[resultNum].name &&
                      json.results[resultNum].name.toLowerCase().includes(b)) ||
                      (json.results[resultNum].title &&
                        json.results[resultNum].title
                          .toLowerCase()
                          .includes(b)) ||
                      (json.results[resultNum].overview &&
                        json.results[resultNum].overview
                          .toLowerCase()
                          .includes(b));
                  })
                ) {
                  resultNum = Math.floor(Math.random() * json.results.length);
                } else {
                  movieApproved = true;
                }
              }
            } else {
              while (!movieApproved) {
                if (
                  json.titles[resultNum].plot &&
                  !json.titles[resultNum].plot
                    .toLowerCase()
                    .includes(`christmas`) &&
                  !json.titles[resultNum].plot.toLowerCase().includes(`xmas`) &&
                  !json.titles[resultNum].plot
                    .toLowerCase()
                    .includes(`x-mas`) &&
                  !json.titles[resultNum].plot.toLowerCase().includes(`santa`)
                ) {
                  resultNum = Math.floor(Math.random() * json.titles.length);
                } else {
                  movieApproved = true;
                }
              }
            }

            if (
              !theGame.allowEvent ||
              !interaction.client.activeEvents.has(`christmas`)
            ) {
              theGame.title = !json.results[resultNum].title
                ? json.results[resultNum].name
                : json.results[resultNum].title;

              theGame.img = `https://image.tmdb.org/t/p/original/${json.results[resultNum].poster_path}`;

              theGame.overview = `[${
                json.results[resultNum].release_date
                  ? json.results[resultNum].release_date.split(`-`)[0]
                  : json.results[resultNum].first_air_date.split(`-`)[0]
              }] ${json.results[resultNum].overview}`;
            } else {
              theGame.title = json.titles[resultNum].primaryTitle;
              theGame.img = json.titles[resultNum].primaryImage.url;
              theGame.overview = json.titles[resultNum].plot;
            }
            theGame.hintString = [];
            theGame.letters = [];
            theGame.showLetters = [];
            theGame.currentLetter = 0;

            theGame.title.split(``).map((letter) => {
              theGame.hintString.push(letter.replace(/[a-zA-Z0-9]+/g, `_`));
              if (!theGame.letters.includes(letter)) {
                theGame.letters.push(letter);
              }
            });
            theGame.letters = shuffle(theGame.letters);
            theGame.points =
              theGame.hintString.reduce((a, v) => (v === `_` ? a + 1 : a), 0) >
              1
                ? theGame.hintString.reduce(
                    (a, v) => (v === `_` ? a + 1 : a),
                    0,
                  )
                : 1;

            let guessContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.game)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `>>> _${theGame.overview.replace(
                    theGame.title,
                    theGame.hintString.join(``).replace(`_`, `*`),
                  )}_`,
                ),
              )
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(
                  `# \`${theGame.hintString.join(``)}\`\n-# **${
                    theGame.points
                  }** point${theGame.points == 1 ? `` : `s`}`,
                ),
              );

            const msg = await interaction.channel.send({
              components: [guessContainer],
              flags: MessageFlags.IsComponentsV2,
            });

            theGame.timer = setInterval(async () => {
              theGame.hintString = [];
              theGame.showLetters.push(theGame.letters[theGame.currentLetter]);
              theGame.currentLetter++;
              theGame.title.split(``).map((letter) => {
                if (!theGame.showLetters.includes(letter)) {
                  theGame.hintString.push(letter.replace(/[a-zA-Z0-9]+/g, `_`));
                } else {
                  theGame.hintString.push(letter);
                }
              });
              theGame.points =
                theGame.hintString.reduce(
                  (a, v) => (v === `_` ? a + 1 : a),
                  0,
                ) > 1
                  ? theGame.hintString.reduce(
                      (a, v) => (v === `_` ? a + 1 : a),
                      0,
                    )
                  : 1;

              guessContainer = new ContainerBuilder()
                .setAccentColor(LarryColours.game)
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `>>> _${theGame.overview.replace(
                      theGame.title,
                      theGame.hintString.join(``),
                    )}_`,
                  ),
                )
                .addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(
                    `# \`${theGame.hintString.join(``)}\`\n-# **${
                      theGame.points
                    }** point${theGame.points == 1 ? `` : `s`}`,
                  ),
                );

              await msg.edit({
                components: [guessContainer],
                flags: MessageFlags.IsComponentsV2,
              });
            }, 3000);

            const answerContainer = new ContainerBuilder()
              .setAccentColor(LarryColours.game)
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(`-# **Round ${theGame.currentRound}**`),
              )
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(`# ${theGame.title}`),
              )
              .addMediaGalleryComponents(
                new MediaGalleryBuilder().addItems((mediaGalleryItem) =>
                  mediaGalleryItem
                    .setURL(theGame.img)
                    .setDescription(theGame.title),
                ),
              );
            theGame.collector =
              await interaction.channel.createMessageCollector({
                // collectorFilter,
                time:
                  (theGame.letters.length > 15 ? theGame.letters.length : 15) *
                  3000,
              });

            let answered = ``;
            theGame.collector.on(`collect`, async (m) => {
              if (!theGame.players.includes(m.author.id)) {
                theGame.players.push(m.author.id);
              }
              if (
                m.content.toLowerCase().replace(/\W+/g, ``) ==
                theGame.title.toLowerCase().replace(/\W+/g, ``)
              ) {
                m.react(LarryEmoji.check);
                answered = m.author.id;
                theGame.collector.stop();
              }
            });

            theGame.collector.on(`end`, async (collected) => {
              clearInterval(theGame.timer);
              if (
                !answered ||
                answered == `` ||
                !collected ||
                collected.size < 1
              ) {
                const cdTime = new Date();
                cdTime.setSeconds(cdTime.getSeconds() + 10);
                answerContainer
                  .addSeparatorComponents((separator) => separator)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `Looks like nobody got the answer this time.\n\n_Next round ${time(
                        cdTime,
                        `R`,
                      )}_`,
                    ),
                  );

                interaction.followUp({
                  components: [answerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                const sortableScores = [];
                for (
                  let p = 0;
                  p < Object.keys(theGame.playerScores).length;
                  p++
                ) {
                  const player = Object.keys(theGame.playerScores)[p];
                  sortableScores.push([player, theGame.playerScores[player]]);
                }
                sortableScores.sort((a, b) => {
                  return b[1] - a[1];
                });
                const desc = [];
                for (let p = 0; p < sortableScores.length; p++) {
                  desc.push(
                    `\`${zeroPad(
                      sortableScores[p][1],
                      4,
                    )}\`${LarryEmoji.line_down}${await displayUser(sortableScores[p][0])}`,
                  );
                }
                const scoreContainer = new ContainerBuilder()
                  .setAccentColor(LarryColours.game)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(`### Scores`),
                  )
                  .addSeparatorComponents((separator) => separator)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      desc.length > 0 ? desc.join(`\n`) : `No scores.`,
                    ),
                  );

                await interaction.channel.send({
                  components: [scoreContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                startRound(interaction);
              } else {
                const cdTime = new Date();
                cdTime.setSeconds(cdTime.getSeconds() + 10);
                const answeredBy = await displayUser(answered, true);
                answerContainer
                  .addSeparatorComponents((separator) => separator)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      `${answeredBy} got the correct answer and earns **${
                        theGame.points
                      } point${
                        theGame.points == 1 ? `` : `s`
                      }**!\n\n_Next round ${time(cdTime, `R`)}_`,
                    ),
                  );

                if (!Object.keys(theGame.playerScores).includes(answered)) {
                  theGame.playerScores[answered] = theGame.points;
                } else {
                  theGame.playerScores[answered] =
                    theGame.playerScores[answered] + theGame.points;
                }
                interaction.channel.send({
                  // embeds: [aEmbed]
                  components: [answerContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
                const sortableScores = [];
                for (
                  let p = 0;
                  p < Object.keys(theGame.playerScores).length;
                  p++
                ) {
                  const player = Object.keys(theGame.playerScores)[p];
                  sortableScores.push([player, theGame.playerScores[player]]);
                }
                sortableScores.sort((a, b) => {
                  return b[1] - a[1];
                });
                const desc = [];
                for (let p = 0; p < sortableScores.length; p++) {
                  desc.push(
                    `\`${zeroPad(
                      sortableScores[p][1],
                      4,
                    )}\`${LarryEmoji.line_down}${await displayUser(sortableScores[p][0])}`,
                  );
                }

                const scoreContainer = new ContainerBuilder()
                  .setAccentColor(LarryColours.game)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(`### Scores`),
                  )
                  .addSeparatorComponents((separator) => separator)
                  .addTextDisplayComponents((textDisplay) =>
                    textDisplay.setContent(
                      desc.length > 0 ? desc.join(`\n`) : `No scores.`,
                    ),
                  );

                await interaction.channel.send({
                  components: [scoreContainer],
                  flags: MessageFlags.IsComponentsV2,
                });

                startRound(interaction);
              }
            });
          } catch (err) {
            logger.error(err, `Guess unkown error`);
            clearInterval(theGame.timer);
          }
        },
        theGame.currentRound <= 1 ? 1 : 10000,
      );
    } else {
      const sortableScores = [];
      for (let p = 0; p < Object.keys(theGame.playerScores).length; p++) {
        const player = Object.keys(theGame.playerScores)[p];
        sortableScores.push([player, theGame.playerScores[player]]);
      }
      sortableScores.sort((a, b) => {
        return b[1] - a[1];
      });
      const desc = [`### Game Over`];
      for (let p = 0; p < sortableScores.length; p++) {
        desc.push(
          `\`${zeroPad(sortableScores[p][1], 3)}\` ${await displayUser(
            sortableScores[p][0],
          )}`,
        );
      }
      const gameoverEmbed = await gameOverContainer(
        interaction,
        desc.length < 1 ? `No result` : desc.join(`\n`),
      );

      await interaction.channel.send({
        components: [gameoverEmbed],
        flags: MessageFlags.IsComponentsV2,
      });

      theGame.winners = [sortableScores[0][0]];
      endGame(interaction);
    }
  };

  startRound();
};

module.exports = {
  isGame: true,
  data: new SlashCommandBuilder()
    .setName(`guess`)
    .setDescription(`Start a game of guess`)
    .setContexts(0)
    .addStringOption((option) =>
      option
        .setName(`mode`)
        .setDescription(`Which mode (default Movies)`)
        .addChoices(
          { name: `Movies`, value: `movie` },
          { name: `TV Shows`, value: `tv` },
        ),
    )
    .addIntegerOption((option) =>
      option
        .setName(`rounds`)
        .setDescription(`Number of rounds (default 10)`)
        .setMinValue(5)
        .setMaxValue(100),
    )
    .addIntegerOption((option) =>
      option
        .setName(`start_in`)
        .setDescription(`How long until game starts`)
        .setMinValue(1)
        .setMaxValue(60),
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
    const partner = await PremiumGuilds.findOne({
      where: { guild_id: interaction.guild.id, end_datetime: null },
    });
    sendHostMsg(
      interaction,
      startGame,
      {
        mode:
          interaction.options && interaction.options.getString(`mode`)
            ? interaction.options.getString(`mode`)
            : `movie`,
        rounds:
          interaction.options &&
          interaction.options.getInteger(`rounds`) &&
          interaction.options.getInteger(`rounds`) >= 5
            ? interaction.options.getInteger(`rounds`)
            : 10,
      },
      false,
      !partner || partner.event_games ? true : false,
    );
  },
};
