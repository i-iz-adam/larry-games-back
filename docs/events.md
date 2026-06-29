# Larry Events

### Events

- If goal > 0, it will track and offer unlock reward.
- goal === 0, it won't track nor offer rewards
- If they reach goal, reply to the interaction similar to secret unlocked
- Counts are not reset, if they don't reach goal, they can complete next time
- Leaderboard? Manual prize for top?

### Startup

- get date on sunday midnight
- get weeknum
- for 10 weeks (inclusive):
  - find events for that week number
  - if event found but no server event with start date & label, create
  - add 7 days
  - next

### Tracking

- If fishing, count how many fish are caught (fish and bonus fish only)
- If farming, count how many plants are harvested
- If game, count how many games (players >= 5) played
- Display on own profile page, list each event type / collected of goal collected

### TO-DO

- On catch fish, if 'fishing' === event, updatePlayerEvents
- On harvest, if crop === event, updatePlayerEvents
- On endGame, if players > 5, updatePlayerEvents
- On startup, refreshEvents
- WeeklyTasks, refreshEvents
- Remove old events
