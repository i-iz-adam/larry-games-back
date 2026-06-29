### Currently stored as

```json
{
  "user_id": "",
  "game_data": [{ "game": "", "wins": "", "plays": "", "hosts": "" }]
}
```

```js
const gamesToCreate = [];
const gameData = JSON.parse(row.user_data);
for (const item of gameData.game_data) {
  // ensure there are "plays" games of "game" in the gamesToCreate. Add more if needed
  // while playCount < "plays", add "user_id" to players
  // while winCount < "wins", add "user_id" to winner in each row
  // while hostCount < "hosts", add "user_id" as host if there isn't one already. Create more if needed
}
```
