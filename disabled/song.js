const { SlashCommandBuilder, PermissionFlagsBits } = require(`discord.js`);

const getLyrics = async (artist, title) => {
  try {
    const lRes = await fetch(
      `https://api.lyrics.ovh/v1/${artist.replace(/[^a-zA-Z ]/g, "")}/${title.replace(/[^a-zA-Z ]/g, "")}`,
    );
    if (lRes) {
      const lJson = await lRes.json();
      if (!lJson.error) {
        console.log(`lyrics`, lJson);
        return lJson.lyrics;
      } else {
        console.error(lJson.error);
        return null;
      }
    }
  } catch (err) {
    console.log(err);
    return null;
  }
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`song`)
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(0)
    .setDescription(`Song Test`),

  async execute(interaction) {
    await interaction.deferReply();

    let artist = null;
    let title = null;
    let lyrics = null;
    while (!artist || !title || !lyrics) {
      try {
        const num = Math.floor(Math.random() * 1000000);
        console.log(`num`, num);
        const res = await fetch(`https://api.deezer.com/track/${num}`, {
          method: `GET`,
        });

        const expiry = new Date();
        expiry.setFullYear(expiry.getFullYear() - 50);

        if (res) {
          const results = await res.json();
          // console.log(`json`, results);
          if (
            results.available_countries &&
            !results.available_countries.includes(`US`)
          ) {
            console.log(results.available_countries, `Unavailable in US`);
            continue;
          } else if (results.explicit_lyrics != false) {
            console.log(`Explicit`);
            continue;
          } else if (
            new Date(
              results.release_date.split(`-`)[0],
              parseInt(results.release_date.split(`-`)[1] - 1),
              results.release_date.split(`-`)[2],
            ).getTime() < expiry.getTime()
          ) {
            console.log(`released ${results.release_date}`);
            continue;
          } else if (!results.artist || !results.title) {
            continue;
          } else {
            artist = results.artist.name;
            title = results.title_short;
            console.log(`artist`, artist);
            console.log(`title`, title);
            console.log(`date`, results.release_date);
            lyrics = await getLyrics(artist, title);
          }
        }
      } catch (err) {
        console.log(err);
      }
    }

    const output = [`**${title}**`, `-# ${artist}`, `>>> ${lyrics}`];

    interaction.followUp(output.join(`\n`));
  },
};
