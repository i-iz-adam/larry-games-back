### Modes

`math` - (normal, roman, time) Adds 1 per correct, minus 1 per incorrect
`words` - Adds 1 per correct, minus 1 for invalid or already used within 24h
`higherlower` - 100 minus guesses points (min 1), minus 1 for too high/low

### Commands

`/infinity start <mode>`
`/infinity setup` (must be partner or Patreon)
`/infinity end`
`/infinity reset` (must be partner or Patreon)

### Tables

**infinityChannels**

- channel_id
- mode - words, math_normal, math_roman, math_time, higherlower
- current_question - previous word or current question in math. null in hl
- current_answer - number in both math & hl
- data - stores used words (word: expiry), current top/low for hl(lowest: 0, highest: 1000, guesses: 0, startTime: 0),
- last_reminder - when last reminder was sent

**infinityScores**

- user_id
- infinityChannelId
- score
- best_score
- best_time
