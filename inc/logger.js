const pino = require(`pino`);

const targets = [
  {
    target: `pino-pretty`,
    options: {
      translateTime: `SYS:yyyy-mm-dd HH:MM:ss`,
      colorize: true,
      ignore: `pid,hostname`,
    },
  },
];

const transport = pino.transport({
  targets: targets,
});

module.exports = pino(
  {
    level: [`info`],
  },
  transport,
);
