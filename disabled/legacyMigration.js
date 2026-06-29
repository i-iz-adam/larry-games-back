const { supportGuildId } = require("data/config");
const { Legacy, Games } = require(`inc/database`);

module.exports = async () => {
  const legacyGames = await Legacy.findAll();
  const gamesToCreate = [];
  for (const mainItem of legacyGames) {
    const item = mainItem.user_data;

    const gameData =
      typeof item.game_data === "string"
        ? JSON.parse(item.game_data)
        : item.game_data;

    const userId = mainItem.user_id;

    if (gameData) {
      for (const row of gameData) {
        if (row.game !== "legacy" && row.game !== `weekly`) {
          const hostCount = parseInt(row.hosts);
          let hostUpdated = 0;
          const playCount = parseInt(row.plays);
          let playUpdated = 0;
          const winCount = parseInt(row.wins);
          let winUpdated = 0;
          let gameName = row.game;
          gameName =
            gameName === "rockpaperscissorslizardspock" ? "rpsls" : gameName;
          gameName = gameName === "redlightgreenlight" ? "rlgl" : gameName;
          gameName = gameName === "battleboats" ? "boats" : gameName;
          gameName = gameName === "werewolf" ? "ww" : gameName;
          if (hostCount < 1 && winCount < 1 && playCount < 1) {
            continue;
          }
          let rowNum = 0;
          // Host first, it will create a bunch of games
          while (hostUpdated < hostCount) {
            const userIsWinner = winCount > winUpdated ? true : false;
            // created
            gamesToCreate.push({
              channel_id: "legacy",
              guild_id: supportGuildId,
              game: gameName,
              game_host: userId,
              game_players: [userId],
              game_winners: !userIsWinner ? [] : [userId],
              game_data: null,
              createdAt: mainItem.createdAt,
              updatedAt: mainItem.updatedAt,
            });
            if (userIsWinner) {
              winUpdated++;
            }
            hostUpdated++;
            playUpdated++;
          }
          // plays second
          while (playUpdated < playCount) {
            if (
              gamesToCreate.filter((g) => g.game === gameName).length <= rowNum
            ) {
              const userIsHost = hostCount > hostUpdated ? true : false;
              const userIsWinner = winCount > winUpdated ? true : false;
              // created
              gamesToCreate.push({
                channel_id: "legacy",
                guild_id: supportGuildId,
                game: gameName,
                game_host: !userIsHost ? "" : userId,
                game_players: [userId],
                game_winners: !userIsWinner ? [] : [userId],
                game_data: null,
                createdAt: mainItem.createdAt,
                updatedAt: mainItem.updatedAt,
              });
              if (userIsHost) {
                hostUpdated++;
              }
              if (userIsWinner) {
                winUpdated++;
              }
              playUpdated++;
            } else {
              // add a play to that row
              if (!gamesToCreate[rowNum].game_players.includes(userId)) {
                gamesToCreate[rowNum].game_players.push(userId);
                playUpdated++;
              }
              rowNum++;
            }
          }
          // wins should not be needed as it would be covered in plays
        }
      }
    }
  }

  console.log(
    `** ${legacyGames.length} legacy game records found. ${gamesToCreate.length} games to create.`,
    gamesToCreate,
  );
  // Now we save the gamesToCreate
  await Games.bulkCreate(gamesToCreate);
};
