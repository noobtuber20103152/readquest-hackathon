const { existsSync } = require("node:fs");

/** Everything else is in app.json. Push notifications on Android need Firebase's file, and the app still builds without it. */
module.exports = ({ config }) => ({
  ...config,
  // Set by scripts/web.mjs, because the website serves the app under /app.
  ...(process.env.WEB_BASE_URL ? { experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE_URL } } : {}),
  android: { ...config.android, ...(existsSync("./google-services.json") ? { googleServicesFile: "./google-services.json" } : {}) },
});
