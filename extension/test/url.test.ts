import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blockReason, hostOf, libraryOrigin, siteOf } from '../src/lib/url.ts';

test('browser pages cannot be saved', () => {
  for (const url of ['chrome://settings', 'chrome://newtab/', 'edge://extensions', 'about:blank', 'view-source:https://a.com',
    'chrome-extension://abc/popup.html', 'devtools://devtools/x', 'data:text/html,hi', 'javascript:void 0', '', undefined, null]) {
    assert.equal(blockReason(url), 'browser', String(url));
  }
});

test('extension stores cannot be saved', () => {
  assert.equal(blockReason('https://chromewebstore.google.com/detail/x/abc'), 'store');
  assert.equal(blockReason('https://chrome.google.com/webstore/detail/abc'), 'store');
  assert.equal(blockReason('https://microsoftedge.microsoft.com/addons/detail/abc'), 'store');
  assert.equal(blockReason('https://chrome.google.com/intl/en/chrome/'), null); // not the store
});

test('local files are their own reason', () => {
  assert.equal(blockReason('file:///Users/me/a.pdf'), 'file');
});

test('ordinary pages can be saved', () => {
  assert.equal(blockReason('https://mobbin.com/screens/abc'), null);
  assert.equal(blockReason('http://localhost:3000/'), null);
});

test('never-save sites cover their subdomains, not lookalikes', () => {
  const never = ['figma.com'];
  assert.equal(blockReason('https://www.figma.com/file/x', never), 'never');
  assert.equal(blockReason('https://help.figma.com/', never), 'never');
  assert.equal(blockReason('https://notfigma.com/', never), null);
});

test('hostOf drops www and survives junk', () => {
  assert.equal(hostOf('https://www.Dribbble.com/shots/1'), 'dribbble.com');
  assert.equal(hostOf('not a url'), '');
});

test('siteOf turns what people type into a host', () => {
  assert.equal(siteOf(' https://www.Figma.com/file/abc '), 'figma.com');
  assert.equal(siteOf('mail.google.com'), 'mail.google.com');
  assert.equal(siteOf('localhost'), 'localhost');
  assert.equal(siteOf('figma'), null);
  assert.equal(siteOf(''), null);
  assert.equal(siteOf('*.figma.com'), null);
});

test('libraryOrigin accepts only http(s)', () => {
  assert.equal(libraryOrigin('http://localhost:8787/'), 'http://localhost:8787');
  assert.equal(libraryOrigin('https://stash.example.workers.dev/v1'), 'https://stash.example.workers.dev');
  assert.equal(libraryOrigin('https://stash.bernardyamoah.com/api/'), 'https://stash.bernardyamoah.com/api');
  assert.equal(libraryOrigin('https://stash.bernardyamoah.com/api/v1/?x=1'), 'https://stash.bernardyamoah.com/api');
  assert.equal(libraryOrigin('ftp://x.com'), null);
  assert.equal(libraryOrigin('localhost:8787'), null);
});
