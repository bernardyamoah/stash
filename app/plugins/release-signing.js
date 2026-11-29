// Signs release builds with the Stash upload key when its Gradle properties or env vars
// are set (STASH_UPLOAD_STORE_FILE, STASH_UPLOAD_STORE_PASSWORD, STASH_UPLOAD_KEY_ALIAS,
// STASH_UPLOAD_KEY_PASSWORD), from ~/.gradle/gradle.properties locally or CI secrets.
// Without them release builds keep the debug key. Nothing secret lives in the repo.
const { withAppBuildGradle } = require('expo/config-plugins');

const HELPER = `// Release signing (plugins/release-signing.js): Gradle property, else env var.
def stashSigning = { String k -> findProperty(k) ?: System.getenv(k) }
`;

const CONFIG = `signingConfigs {
        if (stashSigning('STASH_UPLOAD_STORE_FILE')) {
            release {
                storeFile file(stashSigning('STASH_UPLOAD_STORE_FILE'))
                storePassword stashSigning('STASH_UPLOAD_STORE_PASSWORD')
                keyAlias stashSigning('STASH_UPLOAD_KEY_ALIAS')
                keyPassword stashSigning('STASH_UPLOAD_KEY_PASSWORD')
            }
        }`;

function sign(gradle) {
  if (gradle.includes('STASH_UPLOAD_STORE_FILE')) return gradle;
  const out = gradle
    .replace(/^android \{/m, `${HELPER}\nandroid {`)
    .replace(/signingConfigs \{/, CONFIG)
    .replace(/(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
      "$1signingConfig signingConfigs.findByName('release') ?: signingConfigs.debug");
  // Fail the prebuild rather than ship a debug-signed release if the template changed.
  if ((out.match(/stashSigning|findByName\('release'\)/g) ?? []).length < 7) {
    throw new Error('release-signing: app/build.gradle no longer matches; update plugins/release-signing.js');
  }
  return out;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    c.modResults.contents = sign(c.modResults.contents);
    return c;
  });
};
module.exports.sign = sign;
