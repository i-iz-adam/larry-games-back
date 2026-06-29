const {
  SlashCommandBuilder,
  ContainerBuilder,
  MessageFlags,
  PermissionFlagsBits,
  ButtonBuilder,
  ButtonStyle,
} = require(`discord.js`);
const { displayUser } = require(`inc/commonFunctions`);
const { Unlock, PlayerUnlock, Specials } = require(`inc/database`);
const logger = require(`inc/logger`);
const { toggleUnlock, giveUnlock, removeUnlock, createUnlock } = require(
  `inc/unlockManager`,
);
const { LarryColours } = require("data/LarryImports");

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`unlocks`)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setContexts(0)
    .setDescription(`Unlock Management`)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`give_specific`)
        .setDescription(`Give a SPECIFIC unlock to someone`)
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setDescription(`User to give to.`)
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName(`unlock`)
            .setDescription(`The unlock`)
            .setRequired(true)
            .setAutocomplete(true),
        )
        .addIntegerOption((option) =>
          option
            .setName(`expiry`)
            .setDescription(`How many days should it last (0 for permanent)`)
            .setMinValue(0)
            .setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`give_random`)
        .setDescription(`Give a RANDOM unlock to someone`)
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setDescription(`User to give to.`)
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName(`type`)
            .setDescription(`Type of unlock`)
            .addChoices(
              { value: `quote`, name: `Quote` },
              { value: `gg`, name: `GG` },
              { value: `join`, name: `Join Message` },
              { value: `display`, name: `Flair` },
            )
            .setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`toggle`)
        .setDescription(`Toggle an unlock for someone (enable/disable)`)
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setDescription(`User to toggle.`)
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName(`user_unlock`)
            .setDescription(`The unlock to toggle`)
            .setRequired(true)
            .setAutocomplete(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`title`)
        .setDescription(`Set a title for someone`)
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setDescription(`User to give title to.`)
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName(`title`)
            .setDescription(`The title to set`)
            .setRequired(true),
        )
        .addIntegerOption((option) =>
          option
            .setName(`expiry`)
            .setDescription(`How many days should it last (0 for permanent)`)
            .setMinValue(0)
            .setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`create`)
        .setDescription(`Create an unlock`)
        .addStringOption((option) =>
          option
            .setName(`type`)
            .setDescription(`Type of unlock`)
            .addChoices(
              { value: `quote`, name: `Quote` },
              { value: `gg`, name: `GG` },
              { value: `join`, name: `Join Message` },
              { value: `display`, name: `Flair` },
            )
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName(`value`)
            .setDescription(
              `Quote/Join message, existing emote for GG/Flair or name for new emote.`,
            )
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName(`event`)
            .setDescription(`Name of holiday event`)
            .setRequired(false),
        )
        .addAttachmentOption((option) =>
          option
            .setName(`image`)
            .setDescription(
              `NEW Image for GG/Flair. This will create the emote within Larry.`,
            )
            .setRequired(false),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(`remove`)
        .setDescription(`Remove an unlock`)
        .addStringOption((option) =>
          option
            .setName(`unlock`)
            .setDescription(`The unlock`)
            .setRequired(true)
            .setAutocomplete(true),
        )
        .addUserOption((option) =>
          option
            .setName(`user`)
            .setRequired(false)
            .setDescription(
              `User to remove from. If not selected will remove from ALL`,
            ),
        )
        .addBooleanOption((option) =>
          option
            .setName(`delete`)
            .setDescription(`Delete the unlock after?`)
            .setRequired(false),
        ),
    ),
  async autocomplete(interaction) {
    const focusedOption = interaction.options.getFocused(true);
    const focusedValue = interaction.options.getFocused();
    const allUnlocks = await Unlock.findAll();
    let filtered = [];
    if (focusedOption.name == `unlock`) {
      // get all unlocks and filter
      filtered = allUnlocks.filter(
        (c) =>
          c.value.toLowerCase().includes(focusedValue.toLowerCase()) ||
          c.type.toLowerCase().includes(focusedValue.toLowerCase()),
      );
    } else if (focusedOption.name == `user_unlock`) {
      // get user's unlocks and filter
      const playerUnlocks = await PlayerUnlock.findAll({
        where: { user_id: interaction.user.id },
      });
      filtered = allUnlocks.filter(
        (c) =>
          playerUnlocks.find((u) => u.UnlockId === c.id) &&
          (c.value.toLowerCase().includes(focusedValue.toLowerCase()) ||
            c.type.toLowerCase().includes(focusedValue.toLowerCase())),
      );
    }
    const options = filtered.length > 20 ? filtered.slice(0, 20) : filtered;
    await interaction.respond(
      options.map((choice) => ({
        name: `[${choice.type}] ${choice.value}`.substring(0, 20), // Only return first 20 characters
        value: choice.id.toString(), // Value will always be a number so should be small enough
      })),
    );
  },
  async execute(interaction) {
    await interaction.deferReply();

    const resultText = [];
    const resultContainer = new ContainerBuilder().setAccentColor(
      LarryColours.admin,
    );
    const confirmationContainer = new ContainerBuilder().setAccentColor(
      LarryColours.admin,
    );

    if (interaction.options.getSubcommand() === `title`) {
      const theUser = interaction.options.getUser(`user`);
      const expiryDays = interaction.options.getInteger(`expiry`);
      const [currentSpecial] = await Specials.findOrCreate({
        where: { user_id: theUser.id },
      });

      const confirmContent = [
        `Are you sure you want to set the title for ${await displayUser(theUser.id, true)} to be:`,
        `> ${interaction.options.getString(`title`)}`,
        `?`,
      ];
      if (currentSpecial || !currentSpecial.title) {
        confirmContent.push(
          `-# Their current title, **${currentSpecial.title}**, will be replaced.`,
        );
      }
      confirmationContainer
        .addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(confirmContent.join(`\n`)),
        )
        .addActionRowComponents((actionRow) =>
          actionRow.setComponents(
            new ButtonBuilder()
              .setCustomId(`confirm`)
              .setLabel(`Confirm`)
              .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
              .setCustomId(`cancel`)
              .setLabel(`Cancel`)
              .setStyle(ButtonStyle.Danger),
          ),
        );
      await interaction.followUp({
        components: [confirmationContainer],
        flags: MessageFlags.IsComponentsV2,
      });
      const iResponse = await interaction.fetchReply();

      const collectorFilter = (i) => i.user.id === interaction.user.id;

      try {
        const confirmation = await iResponse.awaitMessageComponent({
          filter: collectorFilter,
          time: 60_000,
        });
        if (confirmation.customId === `confirm`) {
          const expDate = new Date();
          expDate.setDate(
            !expiryDays ? expDate.getDate() : expDate.getDate() + expiryDays,
          );
          await currentSpecial.update({
            title: interaction.options.getString(`title`),
            expiry: !expiryDays ? null : expDate,
          });

          await currentSpecial.reload();
          resultText.push(
            `The title for ${await displayUser(theUser.id, true)} has been updated.`,
          );

          resultContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(resultText.join(`\n`)),
          );
          await iResponse.edit({
            components: [resultContainer],
            flags: MessageFlags.IsComponentsV2,
          });
        } else if (confirmation.customId === `cancel`) {
          iResponse.delete();
        }
      } catch {
        iResponse.delete();
      }
    } else if (interaction.options.getSubcommand() === `create`) {
      const theImage = interaction.options.getAttachment(`image`)
        ? interaction.options.getAttachment(`image`)
        : false;
      const theValue = !interaction.options.getString(`value`)
        ? null
        : interaction.options.getString(`value`);
      if (
        !theValue &&
        (!theImage || theImage.contentType !== `image/gif`) &&
        interaction.options.getString(`type`) === `gg`
      ) {
        resultContainer.setAccentColor(LarryColours.error);
        resultText.push(`You must provide a GIF for GGs.`);
        resultContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(resultText.join(`\n`)),
        );
        await interaction.followUp({
          components: [resultContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else if (
        !theValue ||
        ((!theImage ||
          theImage.contentType !== `image/gif` ||
          theImage.contentType !== `image/png`) &&
          interaction.options.getString(`type`) === `flair`)
      ) {
        resultContainer.setAccentColor(LarryColours.error);
        resultText.push(`You must provide a PNG or GIF image for flair.`);
        resultContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(resultText.join(`\n`)),
        );
        await interaction.followUp({
          components: [resultContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else {
        const confirmContent = [
          `Are you sure you create this **${interaction.options.getString(`type`) === `display` ? `FLAIR` : interaction.options.getString(`type`).toUpperCase()}**?`,
        ];
        if (!theImage) {
          confirmContent.push(`> ${theValue}`);
          confirmationContainer.addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(confirmContent.join(`\n`)),
          );
        } else {
          confirmationContainer.addSectionComponents((section) =>
            section
              .addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(confirmContent.join(`\n`)),
              )
              .setThumbnailAccessory((thumbnail) =>
                thumbnail.setURL(theImage.url),
              ),
          );
        }

        confirmationContainer.addActionRowComponents((actionRow) =>
          actionRow.setComponents(
            new ButtonBuilder()
              .setCustomId(`confirm`)
              .setLabel(`Confirm`)
              .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
              .setCustomId(`cancel`)
              .setLabel(`Cancel`)
              .setStyle(ButtonStyle.Danger),
          ),
        );
        await interaction.followUp({
          components: [confirmationContainer],
          flags: MessageFlags.IsComponentsV2,
        });

        const iResponse = await interaction.fetchReply();

        const collectorFilter = (i) => i.user.id === interaction.user.id;

        try {
          const confirmation = await iResponse.awaitMessageComponent({
            filter: collectorFilter,
            time: 60_000,
          });
          if (confirmation.customId === `confirm`) {
            if (theImage) {
              try {
                const emoji =
                  await interaction.client.application.emojis.create({
                    attachment: theImage.url,
                    name: theValue,
                  });

                logger.info(`Created new emoji with name ${emoji.name}.`);
                const response = await createUnlock(
                  `<${emoji.animated ? `a` : ``}:${emoji.name}:${emoji.id}>`,
                  interaction.options.getString(`type`),
                  !interaction.options.getString(`event`)
                    ? null
                    : interaction.options.getString(`event`),
                );
                if (!response || !response[1]) {
                  resultContainer.setAccentColor(LarryColours.error);
                  resultText.push(`There was an error creating the unlock.`);
                } else {
                  resultText.push(
                    `The following **${interaction.options.getString(`type`) === `display` ? `FLAIR` : interaction.options.getString(`type`).toUpperCase()}** has been created:`,
                    `> ${response[0].value}`,
                  );
                }

                resultContainer.addTextDisplayComponents((textDisplay) =>
                  textDisplay.setContent(resultText.join(`\n`)),
                );
                await iResponse.edit({
                  components: [resultContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
              } catch (err) {
                logger.error(err, `Unlock create error`);

                resultContainer.setAccentColor(LarryColours.error);
                resultText.push(`There was an error creating the unlock.`);
                await iResponse.edit({
                  components: [resultContainer],
                  flags: MessageFlags.IsComponentsV2,
                });
              }
            } else {
              const response = await createUnlock(
                interaction.options.getString(`value`),
                interaction.options.getString(`type`),
                !interaction.options.getString(`event`)
                  ? null
                  : interaction.options.getString(`event`),
              );
              if (!response || !response[1]) {
                resultContainer.setAccentColor(LarryColours.error);
                resultText.push(`There was an error creating the unlock.`);
              } else {
                resultText.push(
                  `The following **${interaction.options.getString(`type`) === `display` ? `FLAIR` : interaction.options.getString(`type`).toUpperCase()}** has been created:`,
                  `> ${response[0].value}`,
                );
              }

              resultContainer.addTextDisplayComponents((textDisplay) =>
                textDisplay.setContent(resultText.join(`\n`)),
              );
              await iResponse.edit({
                components: [resultContainer],
                flags: MessageFlags.IsComponentsV2,
              });
            }
          } else if (confirmation.customId === `cancel`) {
            iResponse.delete();
          }
        } catch {
          iResponse.delete();
        }
      }

      // If flair or GG, upload emote
      // Create in DB
      // in response, show image
    } else if (interaction.options.getSubcommand() === `give_specific`) {
      const theUser = interaction.options.getUser(`user`);
      const expiryDays = interaction.options.getInteger(`expiry`);
      const theUnlock = await Unlock.findOne({
        where: { id: parseInt(interaction.options.getString(`unlock`)) },
      });
      if (!theUnlock) {
        resultContainer.setAccentColor(LarryColours.error);
        resultText.push(`Unable to find that unlock.`);
        resultContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(resultText.join(`\n`)),
        );
        await interaction.followUp({
          components: [resultContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else {
        const confirmContent = [
          `Are you sure you want to give:`,
          `> ${theUnlock.value}`,
          `to ${await displayUser(theUser.id, true)}?`,
        ];
        confirmationContainer
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(confirmContent.join(`\n`)),
          )
          .addActionRowComponents((actionRow) =>
            actionRow.setComponents(
              new ButtonBuilder()
                .setCustomId(`confirm`)
                .setLabel(`Confirm`)
                .setStyle(ButtonStyle.Success),
              new ButtonBuilder()
                .setCustomId(`cancel`)
                .setLabel(`Cancel`)
                .setStyle(ButtonStyle.Danger),
            ),
          );
        await interaction.followUp({
          components: [confirmationContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        const iResponse = await interaction.fetchReply();

        const collectorFilter = (i) => i.user.id === interaction.user.id;

        try {
          const confirmation = await iResponse.awaitMessageComponent({
            filter: collectorFilter,
            time: 60_000,
          });
          if (confirmation.customId === `confirm`) {
            const response = await giveUnlock(
              parseInt(interaction.options.getString(`unlock`)),
              theUser.id,
              expiryDays,
            );
            if (!response) {
              resultContainer.setAccentColor(LarryColours.error);
              resultText.push(`There was an error giving the unlock.`);
            } else {
              resultText.push(
                `The following **${response[1].type === `display` ? `FLAIR` : response[1].type.toUpperCase()}** has been given to ${await displayUser(theUser.id, true)}:`,
                `> ${response[1].value}`,
              );
            }

            resultContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(resultText.join(`\n`)),
            );
            await iResponse.edit({
              components: [resultContainer],
              flags: MessageFlags.IsComponentsV2,
            });
          } else if (confirmation.customId === `cancel`) {
            iResponse.delete();
          }
        } catch (e) {
          logger.error(e, `Give Unlock Error`);
          iResponse.delete();
        }
      }
    } else if (interaction.options.getSubcommand() === `give_random`) {
      const theUser = interaction.options.getUser(`user`);
      const playerUnlocks = await PlayerUnlock.findAll({
        where: {
          user_id: theUser.id,
        },
      });
      const allUnlocks = await Unlock.findAll({
        where: {
          type: interaction.options.getString(`type`),
        },
      });
      const availableUnlocks = allUnlocks.filter(
        (u) => !playerUnlocks.find((pu) => pu.UnlockId === u.id),
      );

      if (!availableUnlocks || availableUnlocks.length < 1) {
        resultContainer.setAccentColor(LarryColours.error);
        resultText.push(
          `Unable give unlock to that player (they have them all).`,
        );
        resultContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(resultText.join(`\n`)),
        );
        await interaction.followUp({
          components: [resultContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else {
        const confirmContent = [
          `Are you sure you want to give a random **${interaction.options.getString(`type`) === `display` ? `FLAIR` : interaction.options.getString(`type`).toUpperCase()}** to ${await displayUser(theUser.id, true)}?`,
        ];
        confirmationContainer
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(confirmContent.join(`\n`)),
          )
          .addActionRowComponents((actionRow) =>
            actionRow.setComponents(
              new ButtonBuilder()
                .setCustomId(`confirm`)
                .setLabel(`Confirm`)
                .setStyle(ButtonStyle.Success),
              new ButtonBuilder()
                .setCustomId(`cancel`)
                .setLabel(`Cancel`)
                .setStyle(ButtonStyle.Danger),
            ),
          );
        await interaction.followUp({
          components: [confirmationContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        const iResponse = await interaction.fetchReply();

        const collectorFilter = (i) => i.user.id === interaction.user.id;

        try {
          const confirmation = await iResponse.awaitMessageComponent({
            filter: collectorFilter,
            time: 60_000,
          });
          if (confirmation.customId === `confirm`) {
            const randomUnlockNum = Math.floor(
              Math.random() * availableUnlocks.length,
            );
            const unlockToGive = availableUnlocks[randomUnlockNum];

            const response = await giveUnlock(unlockToGive.id, theUser.id);
            if (!response) {
              resultContainer.setAccentColor(LarryColours.error);
              resultText.push(`There was an error giving the unlock.`);
            } else {
              resultText.push(
                `The following **${response[1].type.toUpperCase()}** has been given to ${await displayUser(theUser.id, true)}:`,
                `> ${response[1].value}`,
              );
            }

            resultContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(resultText.join(`\n`)),
            );
            await iResponse.edit({
              components: [resultContainer],
              flags: MessageFlags.IsComponentsV2,
            });
          } else if (confirmation.customId === `cancel`) {
            iResponse.delete();
          }
        } catch {
          iResponse.delete();
        }
      }
    } else if (interaction.options.getSubcommand() === `remove`) {
      const theUser = !interaction.options.getUser(`user`)
        ? false
        : interaction.options.getUser(`user`);
      const theUnlock = await Unlock.findOne({
        where: { id: parseInt(interaction.options.getString(`unlock`)) },
      });
      if (!theUnlock) {
        resultContainer.setAccentColor(LarryColours.error);
        resultText.push(`Unable to find that unlock.`);
        resultContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(resultText.join(`\n`)),
        );
        await interaction.followUp({
          components: [resultContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else {
        const confirmContent = [
          `Are you sure you want to remove${interaction.options.getBoolean(`delete`) && interaction.options.getBoolean(`delete`) === true ? `(and delete)` : ``}:`,
          `> ${theUnlock.value}`,
          `${!theUser ? `` : `from ` + (await displayUser(theUser.id, true))}?`,
          `-# _Deleting will remove from all players._`,
        ];
        confirmationContainer
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(confirmContent.join(`\n`)),
          )
          .addActionRowComponents((actionRow) =>
            actionRow.setComponents(
              new ButtonBuilder()
                .setCustomId(`confirm`)
                .setLabel(`Confirm`)
                .setStyle(ButtonStyle.Success),
              new ButtonBuilder()
                .setCustomId(`cancel`)
                .setLabel(`Cancel`)
                .setStyle(ButtonStyle.Danger),
            ),
          );
        await interaction.followUp({
          components: [confirmationContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        const iResponse = await interaction.fetchReply();

        const collectorFilter = (i) => i.user.id === interaction.user.id;

        try {
          const confirmation = await iResponse.awaitMessageComponent({
            filter: collectorFilter,
            time: 60_000,
          });
          if (confirmation.customId === `confirm`) {
            const response = await removeUnlock(
              parseInt(interaction.options.getString(`unlock`)),
              !interaction.options.getBoolean(`delete`) ||
                interaction.options.getBoolean(`delete`) !== true
                ? false
                : true,
              !interaction.options.getUser(`user`)
                ? null
                : interaction.options.getUser(`user`),
            );
            if (!response) {
              resultContainer.setAccentColor(LarryColours.error);
              resultText.push(`There was an error removing unlock.`);
            } else {
              resultText.push(
                `> ${theUnlock.value}`,
                `Has been removed${interaction.options.getBoolean(`delete`) && interaction.options.getBoolean(`delete`) === true ? `(and deleted)` : ``}:`,
              );
            }

            resultContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(resultText.join(`\n`)),
            );
            await iResponse.edit({
              components: [resultContainer],
              flags: MessageFlags.IsComponentsV2,
            });
          } else if (confirmation.customId === `cancel`) {
            iResponse.delete();
          }
        } catch {
          iResponse.delete();
        }
      }
    } else if (interaction.options.getSubcommand() === `toggle`) {
      const theUser = interaction.options.getUser(`user`);
      const theUnlock = await Unlock.findOne({
        where: { id: parseInt(interaction.options.getString(`user_unlock`)) },
      });
      if (!theUnlock) {
        resultContainer.setAccentColor(LarryColours.error);
        resultText.push(`Unable to find that unlock.`);
        resultContainer.addTextDisplayComponents((textDisplay) =>
          textDisplay.setContent(resultText.join(`\n`)),
        );
        await interaction.followUp({
          components: [resultContainer],
          flags: MessageFlags.IsComponentsV2,
        });
      } else {
        const confirmContent = [
          `Are you sure you want to toggle:`,
          `> ${theUnlock.value}`,
          `for ${await displayUser(theUser.id, true)}?`,
        ];
        confirmationContainer
          .addTextDisplayComponents((textDisplay) =>
            textDisplay.setContent(confirmContent.join(`\n`)),
          )
          .addActionRowComponents((actionRow) =>
            actionRow.setComponents(
              new ButtonBuilder()
                .setCustomId(`confirm`)
                .setLabel(`Confirm`)
                .setStyle(ButtonStyle.Success),
              new ButtonBuilder()
                .setCustomId(`cancel`)
                .setLabel(`Cancel`)
                .setStyle(ButtonStyle.Danger),
            ),
          );
        await interaction.followUp({
          components: [confirmationContainer],
          flags: MessageFlags.IsComponentsV2,
        });
        const iResponse = await interaction.fetchReply();

        const collectorFilter = (i) => i.user.id === interaction.user.id;

        try {
          const confirmation = await iResponse.awaitMessageComponent({
            filter: collectorFilter,
            time: 60_000,
          });
          if (confirmation.customId === `confirm`) {
            const response = await toggleUnlock(
              parseInt(interaction.options.getString(`user_unlock`)),
              theUser.id,
            );
            if (!response) {
              resultContainer.setAccentColor(LarryColours.error);
              resultText.push(`There was an error toggling the unlock.`);
            } else {
              resultText.push(
                `The following **${response[1].type.toUpperCase()}** has been toggled for ${await displayUser(theUser.id, true)}:`,
                `> ${response[1].value}`,
                `-# _If they had any other ${response[0].type.toUpperCase()} enabled, they have been disabled.`,
              );
            }

            resultContainer.addTextDisplayComponents((textDisplay) =>
              textDisplay.setContent(resultText.join(`\n`)),
            );
            await iResponse.edit({
              components: [resultContainer],
              flags: MessageFlags.IsComponentsV2,
            });
          } else if (confirmation.customId === `cancel`) {
            iResponse.delete();
          }
        } catch {
          iResponse.delete();
        }
      }
    } else {
      resultText.push(`Unknown command.`);
      resultContainer.addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(resultText.join(`\n`)),
      );
      await interaction.followUp({
        components: [resultContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    }
  },
};
