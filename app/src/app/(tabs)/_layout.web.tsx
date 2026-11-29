// Web has its own desktop layout (_layout.web.tsx at the root) and never shows the phone tabs.
// Expo Router still loads this group's layout at startup, and the phone one opens the library
// before the web SQLite worker is ready, so web gets this empty stand-in.
export { Slot as default } from 'expo-router';
