const { Client, Options, GatewayIntentBits, Partials, Collection } = require(
  `discord.js`,
);

const path = require(`node:path`);
const fs = require(`node:fs`);
const logger = require(`inc/logger.js`);

/* Create Client */
const client = new Client({
  intents: [
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.Reaction,
    Partials.GuildMember,
    Partials.User,
  ],
  sweepers: {
    ...Options.DefaultSweeperSettings,
    messages: {
      interval: 3_600, // Every hour.
      lifetime: 1_800, // Remove messages older than 30 minutes.
    },
    users: {
      interval: 3_600, // Every hour.
      filter: () => (user) => user.bot && user.id !== user.client.user.id, // Remove all bots.
    },
  },
  rest: {
    makeRequest: (url, init) => fetch(url, init),
  },
});

client.activeGames = new Collection(); // channel_id: game_data
client.commands = new Collection();
client.activeCasino = new Collection(); // Stores when people are using the casino
client.activeInfinity = new Collection(); // Stores when someone has made an infinity guess
client.activeEvents = new Collection(); // event_id: event data
client.commandCooldowns = new Collection(); // stores cooldowns for commands

module.exports = {
  client: client, // Export needed for wwRoles, displayUser & giveCoin
};

if (process.env.DEVTEST) {
  // Client started, that should be enough
  process.exit();
}

// Require now as config.json doesn't exist in DEVTEST
const { token, testMode } = require(`data/config`);

if (testMode) {
  logger.info(`***** LARRY TEST *****`);
} else {
  logger.info(`***** HI, I'M LARRY *****`);
  /* Handle Errors */
  // We ignore this in test so the bot will crash
  process.on(`uncaughtException`, (err) => {
    logger.error(err, `Uncaught Exception`);
  });
}
client.maintenance = true;
logger.info(
  `** Maintenance mode set to ${client.maintenance.toString().toUpperCase()}`,
);

const eventsPath = path.join(__dirname, `events`);
const eventFiles = fs
  .readdirSync(eventsPath)
  .filter((file) => file.endsWith(`.js`));

for (const file of eventFiles) {
  const filePath = path.join(eventsPath, file);
  const event = require(filePath);
  if (event.once) {
    client.once(event.name, (...args) => event.execute(...args));
  } else {
    client.on(event.name, (...args) => event.execute(...args));
  }
}

client.login(token);
require(`inc/deployCommands.js`)(client, false, false);
// require(`inc/webServer`)(client);
