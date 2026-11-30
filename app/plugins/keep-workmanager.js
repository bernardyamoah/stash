// Keeps WorkManager's Room database through R8. expo-background-task runs on WorkManager, which builds
// WorkDatabase_Impl by reflection; minified release builds stripped its constructor and crashed at launch
// (NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init> []).
const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const RULES = `
# WorkManager (plugins/keep-workmanager.js): Room's generated databases are made by reflection.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
`;

module.exports = (config) =>
  withDangerousMod(config, ['android', (cfg) => {
    const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (!now.includes('keep-workmanager')) fs.writeFileSync(file, now + RULES);
    return cfg;
  }]);
