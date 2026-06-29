const {
  SlashCommandBuilder,
  AttachmentBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require(`discord.js`);
const { LarryEmoji } = require("data/LarryImports");
const { pixabayKey } = require(`data/config`);
const logger = require(`inc/logger`);
const fs = require(`node:fs`);
const path = require(`node:path`);
const Canvas = require(`@napi-rs/canvas`);
const { ImageLibrary } = require(`inc/database`);
const { request } = require(`undici`);
const potrace = require("potrace");
const { parseSVG, makeAbsolute } = require("svg-path-parser");

const importImages = async () => {
  logger.info(`** Importing images **`);
  const imgFolderPath = path.join(__dirname, `../../temp`);
  const imgFiles = fs
    .readdirSync(imgFolderPath)
    .filter((file) => file.endsWith(`.ndjson`));

  for (const file of imgFiles) {
    const filePath = path.join(imgFolderPath, file);

    if (fs.statSync(filePath).isDirectory()) {
      logger.warn(`${filePath} is a folder. Ignored.`);
    } else {
      // insert
      logger.info(`Inserting ${filePath}`);
      const fileStream = fs.readFileSync(filePath, `utf8`);
      const lines = fileStream.split(`\n`);
      for (let l = 0; l < lines.length && l < 20; l++) {
        const line = lines[l];
        const data = JSON.parse(line);
        await ImageLibrary.create({ name: data.word, image: data.drawing });
      }
    }
  }
};

const createImg = async (src, interaction) => {
  const trace = new potrace.Potrace();

  trace.loadImage(src, async (err) => {
    if (err) throw err;
    // console.log(trace);
    // trace.getSVG(); // returns SVG document contents
    // trace.getPathTag(); // will return just <path> tag
    // trace.getSymbol("traced-image"); // will return <symbol> tag with given ID
    const d = await trace.getPathTag();

    const segments = parseSVG(d.split(`"`)[1]);
    makeAbsolute(segments); // Note: mutates the commands in place!
    console.log(`commands`, segments);
    const scaleFactor = 1;
    const strokes = [];
    let currentStroke = [];

    segments.forEach((segment) => {
      switch (segment.code) {
        case "M": // Move to (start a new stroke)
          if (currentStroke.length > 0) {
            strokes.push(currentStroke);
            currentStroke = [];
          }
          currentStroke.push([
            segment.x * scaleFactor,
            segment.y * scaleFactor,
          ]);
          break;
        case "L": // Line to
          currentStroke.push([
            segment.x * scaleFactor,
            segment.y * scaleFactor,
          ]);
          break;
        case "Z": // Close path
          if (currentStroke.length > 0) {
            // QuickDraw usually needs the stroke to loop back to the start
            currentStroke.push(currentStroke[0]);
            strokes.push(currentStroke);
            currentStroke = [];
          }
          break;
      }
    });

    if (currentStroke.length > 0) {
      strokes.push(currentStroke);
    }
    console.log(`strokes`, strokes);

    const data = {
      name: `created`,
      image: strokes,
    };
    const canvas = Canvas.createCanvas(276, 276);
    const ctx = canvas.getContext(`2d`);

    ctx.fillStyle = `white`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = `black`;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    data.image.forEach((stroke) => {
      const xCoords = stroke[0];
      const yCoords = stroke[1];

      if (xCoords && yCoords) {
        ctx.beginPath();
        ctx.moveTo(xCoords[0], yCoords[0]);

        for (let i = 1; i < xCoords.length; i++) {
          ctx.lineTo(xCoords[i], yCoords[i]);
        }

        ctx.stroke();
      }
    });

    await interaction.channel.send({
      content: data.name,
      files: [
        new AttachmentBuilder(canvas.toBuffer(`image/png`), {
          name: `guess.png`,
        }),
      ],
    });

    return;
  });
};

const displayImage = async (imgColour = `black`) => {
  const allImages = await ImageLibrary.findAll({
    where: { enabled: true },
  });

  const imgNum = Math.floor(Math.random() * allImages.length);
  const data = allImages[imgNum];
  const canvas = Canvas.createCanvas(276, 276);
  const ctx = canvas.getContext(`2d`);

  ctx.fillStyle = `white`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = imgColour;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  data.image.forEach((stroke) => {
    const xCoords = stroke[0];
    const yCoords = stroke[1];

    ctx.beginPath();
    ctx.moveTo(xCoords[0], yCoords[0]);

    for (let i = 1; i < xCoords.length; i++) {
      ctx.lineTo(xCoords[i], yCoords[i]);
    }

    ctx.stroke();
  });

  return [
    data.name,
    new AttachmentBuilder(canvas.toBuffer(`image/png`), {
      name: `guess.png`,
    }),
  ];
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName(`image`)
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(0)
    .setDescription(`Image Test`)
    .addAttachmentOption((option) =>
      option.setName(`img`).setRequired(true).setDescription(`Image`),
    ),
  async execute(interaction) {
    await interaction.reply(`processing...`);

    const attachment = interaction.options.getAttachment(`img`);

    createImg(attachment.url, interaction);

    /*
    const imgCount = await ImageLibrary.count();
    if (imgCount < 1) {
      await interaction.followUp(`importing images`);
      await importImages();
    } else {
      const img = await displayImage();

      await interaction.followUp({ content: img[0], files: [img[1]] });
    }
    /*
    const vowels = [`a`, `e`, `i`, `o`, `u`];
    const badTags = [`generated`, `at`];
    let pickedImg = null;
    while (!pickedImg) {
      const pickVowel = Math.floor(Math.random() * vowels.length);
      const pageNum = Math.floor(Math.random() * 2) + 1;
      const apiURL = `https://pixabay.com/api/?key=${pixabayKey}&safesearch=true&image_type=illustration&page=${pageNum}&per_page=200&q=${pickVowel}`;
      console.log(`apiURL`, apiURL);
      const results = await fetch(apiURL);
      if (results) {
        try {
          const jsonResult = await results.json();
          if (!jsonResult.error) {
            const imgNum = Math.floor(Math.random() * jsonResult.hits.length);
            const selectedImg = jsonResult.hits[imgNum];
            const tags = selectedImg.tags.split(`,`);
            if (!badTags.includes(tags[0])) {
              pickedImg = selectedImg;
            }
          } else {
            console.error(jsonResult.error);
          }
        } catch (e) {
          console.error(results);
        }
      }
    }

    if (!pickedImg) {
      await interaction.followUp(`No result`);
    } else {
      const tags = pickedImg.tags.split(`,`);

      const file = new AttachmentBuilder(pickedImg.previewURL).setName(
        `guess.png`,
      );
      await interaction.followUp({ files: [file] });

      await interaction.channel.send(
        tags[0].includes(` `) ? tags[0].split(` `)[1] : tags[0],
      );
    }
      */
  },
};
