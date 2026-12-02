// app.json is the config. The website build (site/scripts/build-app.mjs) serves the web app under
// stash.bernardyamoah.com/app, so it sets STASH_WEB_BASE=/app; Tauri and `expo start` keep the root.
module.exports = ({ config }) => ({
  ...config,
  ...(process.env.STASH_WEB_BASE
    ? { experiments: { ...config.experiments, baseUrl: process.env.STASH_WEB_BASE } }
    : {}),
  extra: {
    ...config.extra,
    posthogProjectToken: process.env.POSTHOG_PROJECT_TOKEN,
    posthogHost: process.env.POSTHOG_HOST,
  },
});
