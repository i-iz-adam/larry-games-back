const { Sequelize, DataTypes } = require(`sequelize`);
const logger = require(`inc/logger.js`);
const { dbHost, dbPort, dbUsername, dbPassword, dbServer, testMode } = require(
  `data/config`,
);

const sequelize = !testMode
  ? new Sequelize(dbServer, dbUsername, dbPassword, {
      dialect: `mysql`,
      logging: !process.env.SHOW_DB_LOGS ? false : (m) => console.log(m),
      define: {
        charset: "utf8mb4",
        collate: "utf8mb4_unicode_ci",
      },
      host: dbHost,
      port: dbPort,
    })
  : new Sequelize({
      dialect: `sqlite`,
      storage: `database.sqlite`,
      logging: false,
    });

const afkUsers = sequelize.define(`afkUsers`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  reason: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

const HangmanThemes = sequelize.define(`HangmanThemes`, {
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  submitted_by_user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  words: {
    // list of words for hangman, list of q/as for trivia
    type: DataTypes.JSON,
    defaultValue: [],
  },
  uses: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  enabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  type: {
    type: DataTypes.STRING,
    defaultValue: `hangman`,
  },
});

const PremiumGuilds = sequelize.define(`PremiumGuilds`, {
  guild_id: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  invite_link: {
    type: DataTypes.STRING, // If null, wont give invite to guild
    allowNull: true,
  },
  event_games: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  staff_role_id: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  avatar_url: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  banner_url: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  end_datetime: {
    type: DataTypes.DATE,
    allowNull: true,
  },
});

const PlayerPerks = sequelize.define(`PlayerPerks`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  perk: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  quantity: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
});

const LastStandThemes = sequelize.define(`LastStandThemes`, {
  theme: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  created_by: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  enabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  blacklist: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  whitelist: {
    type: DataTypes.JSON,
    allowNull: true,
  },
});

const LastStandActions = sequelize.define(`LastStandActions`, {
  action: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  theme: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  num_victims: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  killed: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  resurrection: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  user_action: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  emoji: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});
const InfinityChannels = sequelize.define(`InfinityChannels`, {
  channel_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  mode: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  reminder_role_id: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  question: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  answer: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  last_reminder: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  question_time: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  last_user: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  total: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  data: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  correct_emoji: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  incorrect_emoji: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  warning_emoji: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  auto_reset: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

const InfinityPlayers = sequelize.define(`InfinityPlayers`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  correct: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  incorrect: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  streak: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  best_streak: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  fastest_time: {
    type: DataTypes.BIGINT,
    allowNull: true,
  },
  slowest_time: {
    type: DataTypes.BIGINT,
    allowNull: true,
  },
});

InfinityChannels.hasMany(InfinityPlayers);
InfinityPlayers.belongsTo(InfinityChannels);

const FriendshipDaily = sequelize.define(`FriendshipDaily`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
});

const Friendships = sequelize.define(`Friendships`, {
  primary_user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  secondary_user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  primary_last_poke: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  secondary_last_poke: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  poke_count: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  best_count: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
});

const AutoGames = sequelize.define(`AutoGames`, {
  channel_id: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false,
  },
  game: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  host_user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  join_schedule: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  join_players: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  next_start_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  next_players: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  notify_role_id: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  message_id: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

const PlayerCasino = sequelize.define(`PlayerCasino`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  last_cards: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  last_dice: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  last_slots: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  last_race: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  last_scratch: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  last_roulette: {
    type: DataTypes.DATE,
    allowNull: true,
  },
});

const PlayerEvents = sequelize.define(`PlayerEvents`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  event: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  amount: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  data: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  rewarded: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
});

const PlayerFarms = sequelize.define(`PlayerFarms`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  item: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  expiry: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  harvested: {
    type: DataTypes.DATE,
    allowNull: true,
  },
});

const FarmNotifications = sequelize.define(`FarmNotifications`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  send_dm: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  send_channel: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  poke_reminder: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  vote_reminder: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  farm_channel_id: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

const PlayerEasterEggs = sequelize.define(`PlayerEasterEggs`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  ee_name: {
    // matches key in json
    type: DataTypes.STRING,
    allowNull: false,
  },
  step_num: {
    // completed step num
    type: DataTypes.INTEGER,
    allowNull: true,
  },
});

const LarryCoin = sequelize.define(`LarryCoin`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  current_amount: {
    type: DataTypes.FLOAT,
    defaultValue: 0,
  },
});

const Specials = sequelize.define(`Specials`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
  },
  role_id: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
  },
  flair_emote: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  title: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  profile_display: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  expiry: {
    type: DataTypes.DATE,
    allowNull: true,
  },
});

const FarmingComp = sequelize.define(`FarmingComp`, {
  guild_id: {
    // server event is in
    type: DataTypes.STRING,
    allowNull: false,
  },
  start: {
    // when the event starts
    type: DataTypes.DATE,
    allowNull: false,
  },
  end: {
    // when the event ends
    type: DataTypes.DATE,
    allowNull: true,
  },
  comments: {
    // any comments about the event
    type: DataTypes.STRING,
    allowNull: true,
  },
});

const FarmingCompPlayers = sequelize.define(`FarmingCompPlayers`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  harvests: {
    type: DataTypes.JSON,
    allowNull: true,
  },
});
FarmingCompPlayers.belongsTo(FarmingComp);
FarmingComp.hasMany(FarmingCompPlayers);

const FishingComp = sequelize.define(`FishingComp`, {
  guild_id: {
    // server event is in
    type: DataTypes.STRING,
    allowNull: false,
  },
  start: {
    // when the event starts
    type: DataTypes.DATE,
    allowNull: false,
  },
  end: {
    // when the event ends
    type: DataTypes.DATE,
    allowNull: true,
  },
  comments: {
    // any comments about the event
    type: DataTypes.STRING,
    allowNull: true,
  },
});
const FishingCompPlayers = sequelize.define(`FishingCompPlayers`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  boot: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  fish: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  tyre: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  shark: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  others: {
    type: DataTypes.JSON,
    allowNull: true,
  },
});
FishingCompPlayers.belongsTo(FishingComp);
FishingComp.hasMany(FishingCompPlayers);

const PlayerFish = sequelize.define(`PlayerFish`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  week_total: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  month_total: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  year_total: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  overall_total: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  boot: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  fish: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  tyre: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  shark: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  others: {
    type: DataTypes.JSON,
    allowNull: true,
  },
});

const Unlock = sequelize.define(`Unlocks`, {
  value: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  type: {
    type: DataTypes.ENUM(
      `gg`,
      `quote`,
      `react`,
      `reacttext`,
      `display`,
      `join`,
    ),
    allowNull: false,
  },
  // if event set, then it will just be available for that event
  // marks claim will look for an event first.
  event: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

const PlayerUnlock = sequelize.define(`PlayerUnlocks`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  enabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  end_date: {
    type: DataTypes.DATE,
    allowNull: true,
  },
});

Unlock.hasMany(PlayerUnlock);
PlayerUnlock.belongsTo(Unlock);

const LarryPartner = sequelize.define(`LarryPartner`, {
  guild_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  // createdAt would be when they started to be a partner
  channel_id: {
    // If set, only post about games from this channel. If null, show all channels
    type: DataTypes.STRING,
    allowNull: true,
  },
  end_date: {
    // If end_date, then they're no longer a partner
    type: DataTypes.BIGINT,
    allowNull: true,
  },
  invite_link: {
    type: DataTypes.STRING, // If null, wont give invite to guild
    allowNull: true,
  },
  event_games: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  contacts: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  staff_role_id: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

const LarryEvent = sequelize.define(`LarryEvent`, {
  guild_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  host_user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  start_datetime: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  end_datetime: {
    type: DataTypes.BIGINT,
    allowNull: true,
  },
  data: {
    type: DataTypes.JSON,
    allowNull: true,
  },
});

const LarryPlayerStat = sequelize.define(`LarryPlayerStat`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  stat_item: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  stat_value: {
    // Store as string
    type: DataTypes.STRING,
    allowNull: false,
  },
});

const HostSchedule = sequelize.define(`HostSchedule`, {
  user_id: {
    // User_ID of the host
    type: DataTypes.STRING,
    allowNull: false,
  },
  channel_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  reminders_flag: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  start_datetime: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  end_datetime: {
    type: DataTypes.DATE,
    allowNull: false,
  },
});

/*
 * OLD TABLES
 */

const Players = sequelize.define(`Player`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  alert_expiry: {
    type: DataTypes.BIGINT,
    allowNull: true,
  },
  alert_games: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  team_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  vote_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  vote_last: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  vote_streak: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  vote_streak_high: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  emote: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  hex_colour: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  birthday: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  timezone: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

const AlertChannels = sequelize.define(`AlertChannel`, {
  guild_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  alert_role: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  alert_players: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
});

const Games = sequelize.define(`Game`, {
  channel_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  guild_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  game: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  game_host: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  game_players: {
    type: DataTypes.JSON,
  },
  game_winners: {
    type: DataTypes.JSON,
  },
  game_data: {
    type: DataTypes.JSON,
  },
});

/* LOTTO */

const LottoDraws = sequelize.define(`LottoDraws`, {
  channel_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  draw_datetime: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  takings: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  prize_pool: {
    type: DataTypes.BIGINT,
    defaultValue: 12500,
  },
  numbers: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  message_id: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  ping_role_id: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});
const LottoPlayers = sequelize.define(`LottoPlayers`, {
  user_id: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  numbers: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

LottoPlayers.belongsTo(LottoDraws);
LottoDraws.hasMany(LottoPlayers);

const ImageLibrary = sequelize.define(`ImageLibrary`, {
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  image: {
    type: DataTypes.JSON,
    allowNull: false,
  },
  enabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
});

/*
 * SYNC TABLES
 * Each database table should be added here
 */
const syncTables = async () => {
  logger.info(`** Connecting to database at ${dbHost}:${dbPort}...`);
  try {
    await sequelize.authenticate();
    logger.info(`- Database connection established`);
  } catch (e) {
    logger.error(e, `Database connection error`);
    process.exit(1);
  }
  logger.info(`** Syncing database...`);
  try {
    await sequelize.sync({
      alter: !process.env.DB_ALTER ? false : process.env.DB_ALTER,
    });

    logger.info(`- Database sync completed`);
  } catch (e) {
    logger.error(e, `DB Sync error`);
    process.exit(1);
  }
};

module.exports = {
  syncTables: syncTables,
  LarryPartner: LarryPartner,
  Players: Players,
  AlertChannels: AlertChannels,
  Games: Games,
  LarryEvent: LarryEvent,
  Unlock: Unlock,
  PlayerUnlock: PlayerUnlock,
  LarryPlayerStat: LarryPlayerStat,
  HostSchedule: HostSchedule,
  PlayerFish: PlayerFish,
  Specials: Specials,
  FishingComp: FishingComp,
  FishingCompPlayers: FishingCompPlayers,
  FarmingComp: FarmingComp,
  FarmingCompPlayers: FarmingCompPlayers,
  LarryCoin: LarryCoin,
  PlayerEasterEggs: PlayerEasterEggs,
  PlayerFarms: PlayerFarms,
  PlayerCasino: PlayerCasino,
  PlayerEvents: PlayerEvents,
  FarmNotifications: FarmNotifications,
  AutoGames: AutoGames,
  Friendships: Friendships,
  FriendshipDaily: FriendshipDaily,
  LottoPlayers: LottoPlayers,
  LottoDraws: LottoDraws,
  InfinityPlayers: InfinityPlayers,
  InfinityChannels: InfinityChannels,
  LastStandActions: LastStandActions,
  LastStandThemes: LastStandThemes,
  PlayerPerks: PlayerPerks,
  PremiumGuilds: PremiumGuilds,
  HangmanThemes: HangmanThemes,
  afkUsers: afkUsers,
  ImageLibrary: ImageLibrary,
};
