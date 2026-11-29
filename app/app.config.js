// app.json is the config. The website build (site/scripts/build-app.mjs) serves the web app under
// stash.bernardyamoah.com/app, so it sets STASH_WEB_BASE=/app; Tauri and `expo start` keep the root.
module.exports = ({ config }) =>
  process.env.STASH_WEB_BASE ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.STASH_WEB_BASE } } : config;
