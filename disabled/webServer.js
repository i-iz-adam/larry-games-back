const { topggWebhook, webPort, testMode } = require(`data/config`);
const { saveVote } = require(`inc/voteManager`);
const Topgg = require(`@top-gg/sdk`);
const express = require(`express`);
const app = express();
const webhook = new Topgg.Webhook(topggWebhook);
const logger = require(`inc/logger.js`);

module.exports = (client) => {
  if (!testMode) {
    app.post(
      `/vote`,
      webhook.listener((vote) => {
        saveVote(vote, client);
        return;
      }),
    );
  }
  app.get(`/`, (req, res) => {
    return res.send(`Hello`);
  });
  app.listen(webPort, () => {
    logger.info(`** Listening on port ${webPort}`);
  });
};
