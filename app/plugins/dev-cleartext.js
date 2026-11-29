// DEV ONLY. Remove this plugin (and its line in app.json) before a real deploy.
// Lets release builds reach the local sync Worker over plain HTTP on the LAN
// (http://192.168.x.x:8787, `wrangler dev --ip 0.0.0.0`). The deployed Worker is HTTPS,
// and nothing else in Stash needs cleartext. Debug builds already allow it via
// android/app/src/debug/AndroidManifest.xml; this adds it to the main manifest on prebuild.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withDevCleartext(config) {
  return withAndroidManifest(config, (c) => {
    c.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'true';
    return c;
  });
};
