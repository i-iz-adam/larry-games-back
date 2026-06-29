# Larry Games

## Configuration

Requires `.\config.json`. Must include:

```json
{
  "TOKEN": "",
  "TOKEN_TEST": "",
  "CLIENTID": "",
  "CLIENTID_TEST": "",
  "TOPGG_TOKEN": "",
  "TOPGG_AUTH": "",
  "DBL_TOKEN": "",
  "TMDB_TOKEN": "",
  "DB_HOST": "",
  "DB_SERVER": "",
  "DB_USER": "",
  "DB_PASS": "",
  "DB_PORT": 0
}
```

## Installation

- `npm install  `
- `npm run dev  ` - For dev, used SQLite
- `npm run test ` - For GitHub actions
- `npm run start` - For production

## Games

- the interaction to call `sendHostMsg(interaction,options)`
- At the end, send the scoreboard before sending game over
- At the end use `gameOverContainer(interaction, content = [])` to display the game over message
- Finally, use `endGame(interaction)` to close off the game and send GG messages

## Emotes

- Should be stored in `icon.js`
- Try to refer to these at all times, even default emotes.

## Help

- `data/help` should be updated as needed.

## Commands

- `admin` - only usable in the support server
- `games` - fonly games
- `general` - extra commands
- `single` - Special servers

## Styles

### Colours

- Good is LarryColours.DarkGreen
- Bad is LarryColours.DarkRed
- Scores are LarryColours.DarkGold
- default is LarryColours.DarkNavy

### Containers

- Sub-titles as `-# **Title**`
- Add Separator
- Main titles as `### `
- Content as `> `
