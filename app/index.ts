import 'expo-router/entry';
import { AppRegistry } from 'react-native';

import { ShareRoot } from './src/ShareSheet';

// The quick-save sheet runs in its own see-through activity (modules/stash-share).
AppRegistry.registerComponent('share', () => ShareRoot);
