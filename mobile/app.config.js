const { existsSync } = require("node:fs");

/** Everything else is in app.json. Push notifications on Android need Firebase's file, and the app still builds without it. */
module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, ...(existsSync("./google-services.json") ? { googleServicesFile: "./google-services.json" } : {}) },
});
