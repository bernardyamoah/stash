import 'expo-router/entry';
import { AppRegistry } from 'react-native';

import { sharing } from './src/capture/clipboard';
import { ShareRoot } from './src/ShareSheet';

// The quick-save sheet runs in its own see-through activity (modules/stash-share).
// The flag goes on here, as the activity starts, before its AppState change reaches Home; ShareRoot clears it.
AppRegistry.registerComponent('share', () => { sharing.on = true; return ShareRoot; });
