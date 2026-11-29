// Web build (the desktop app): expo-sqlite on web runs SQLite in a worker and needs
// SharedArrayBuffer, so the page must be cross-origin isolated, and Metro must bundle its wasm.
// The Tauri shell sends the same two headers (desktop/src-tauri/tauri.conf.json).
const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm');

// The dev server answers the HTML page before Metro's middleware runs, so
// server.enhanceMiddleware never sees it; every response in this process gets the headers instead.
// credentialless (not require-corp) so remote previews and favicons, which send no CORP header, still load.
const writeHead = http.ServerResponse.prototype.writeHead;
http.ServerResponse.prototype.writeHead = function (...args) {
  if (!this.headersSent) {
    this.setHeader('Cross-Origin-Embedder-Policy', process.env.STASH_COEP || 'credentialless');
    this.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  }
  return writeHead.apply(this, args);
};

// The web build loads route files only when they render. Dev otherwise imports every route up front
// to validate it, and the phone routes import db.ts and the Android share module, which can't load
// on web before the SQLite worker is up. `expo start --web` leaves this flag off its page's bundle URL.
const rewrite = config.server.rewriteRequestUrl;
config.server.rewriteRequestUrl = (url) => {
  const out = rewrite ? rewrite(url) : url;
  return /[?&]platform=web\b/.test(out) && !out.includes('transform.asyncRoutes') ? `${out}&transform.asyncRoutes=true` : out;
};

module.exports = config;
