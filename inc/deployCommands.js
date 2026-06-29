const { REST, Routes } = require(`discord.js`);
const { supportGuildId, specialServers } = require(`data/config`);
const { token, clientId } = require(`data/config`);
const fs = require(`node:fs`);
const path = require(`node:path`);
const logger = require(`inc/logger.js`);
// Grab all the command folders from the commands directory you created earlier

module.exports = (client, reloadFiles = false, deletePrevious = false) => {
  logger.info(`Reloading commands...`);
  const commands = [];
  const commandsA = []; // Had to keep admin commands for bot admins in LL
  const commandsS = []; // Special guilds get farming and casino
  // Construct and prepare an instance of the REST module

  const foldersPath = path.join(__dirname, `../commands`);
  const commandFolders = fs.readdirSync(foldersPath);

  for (const folder of commandFolders) {
    // Grab all the command files from the commands directory you created earlier
    const commandsPath = path.join(foldersPath, folder);
    if (fs.lstatSync(commandsPath).isDirectory()) {
      const commandFiles = fs
        .readdirSync(commandsPath)
        .filter((file) => file.endsWith(`.js`));
      // Grab the SlashCommandBuilder#toJSON() output of each command's data for deployment
      for (const file of commandFiles) {
        const filePath = path.join(commandsPath, file);
        const command = require(filePath);

        if (reloadFiles) {
          delete require.cache[require.resolve(filePath)];

          try {
            client.commands.delete(command.data.name);
            const newFilePath = path.join(commandsPath, file);
            const newCommand = require(newFilePath);
            client.commands.set(newCommand.data.name, newCommand);
            if (`data` in newCommand && `execute` in newCommand) {
              if (folder === `admin`) {
                commandsA.push(newCommand.data.toJSON());
              } else if (folder === `single`) {
                commandsS.push(newCommand.data.toJSON());
              } else {
                commands.push(newCommand.data.toJSON());
              }
            } else {
              logger.info(
                `The command at ${filePath} is missing a required "data" or "execute" property.`,
              );
            }
          } catch (error) {
            logger.error(error, `Command deply error`);
          }
        } else {
          client.commands.set(command.data.name, command);
          if (`data` in command && `execute` in command) {
            if (folder === `admin`) {
              commandsA.push(command.data.toJSON());
            } else if (folder === `single`) {
              commandsS.push(command.data.toJSON());
            } else {
              commands.push(command.data.toJSON());
            }
          } else {
            logger.info(
              `The command at ${filePath} is missing a required "data" or "execute" property.`,
            );
          }
        }
      }
    }
  }

  const rest = new REST().setToken(token);

  const redeployCommands = async () => {
    (async () => {
      try {
        logger.info(`- Started refreshing (/) commands.`);

        // All commands are deployed globally
        const data = await rest.put(Routes.applicationCommands(clientId), {
          body: commands,
        });

        const dataS = [];
        for (const specialGuild of specialServers) {
          try {
            dataS.push(
              await rest.put(
                Routes.applicationGuildCommands(clientId, specialGuild),
                {
                  body:
                    specialGuild !== supportGuildId
                      ? commandsS
                      : commandsA.concat(commandsS),
                },
              ),
            );
          } catch (e) {
            logger.warn(e, `Cannot deploy command to ${specialGuild}`);
          }
        }

        // The put method is used to fully refresh all commands in the guild with the current set

        logger.info(
          `- Successfully reloaded ${data.length} GLOBAL (/) commands, ${commandsA.length} ADMIN (/) commands and ${commandsS.length} GUILD (/) commands in ${dataS.length} special servers.`,
        );
      } catch (error) {
        // And of course, make sure you catch and log any errors!
        logger.error(error, `Command reload error`);
      }
    })();
  };

  // DELETE OLD COMMANDS
  if (deletePrevious) {
    rest
      .put(Routes.applicationGuildCommands(clientId, supportGuildId), {
        body: [],
      })
      .then(() => {
        logger.info(`Successfully deleted all guild commands.`);

        // for global commands
        rest
          .put(Routes.applicationCommands(clientId), { body: [] })
          .then(() => {
            logger.info(`Successfully deleted all application commands.`);
            redeployCommands();
          })
          .catch((err) => logger.error(err));
      })
      .catch((err) => logger.error(err));
  } else {
    redeployCommands();
  }
  // and deploy your commands!
  return true;
};
