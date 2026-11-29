// E05 options: library connection, what the toolbar click does, right-click items, the shortcut,
// and never-save sites. Every change saves as it's made; the controls show the state, so there
// is no toast here (Sileo would be the one, if a message ever needs one).
import { ArrowUpRight, X } from 'lucide';
import { h, icon, logo, send } from './lib/dom.ts';
import { pairForm } from './lib/pair.ts';
import { getDevice, getSettings, setSettings } from './lib/store.ts';
import type { MenuKind, Settings } from './lib/types.ts';
import { addressOf, libraryOrigin, siteOf } from './lib/url.ts';

const app = document.getElementById('app') as HTMLElement;

const MENU_ROWS: [MenuKind, string, string?][] = [
  ['image', 'Save image to Stash'],
  ['selection', 'Save selection to Stash', 'Saves a quote that keeps its page'],
  ['link', 'Save link to Stash'],
  ['page', 'Save page to Stash'],
];

async function render(): Promise<void> {
  const s = await getSettings();
  const active = document.activeElement?.id; // keep focus on the control that caused the redraw
  app.replaceChildren(
    h('header', { class: 'opts-head' }, logo(28), h('h1', { class: 'wordmark' }, 'Stash')),
    await library(s),
    toolbar(s),
    menus(s),
    await shortcut(),
    neverSave(s),
  );
  if (active) document.getElementById(active)?.focus();
}

const section = (title: string, ...kids: (Node | null)[]) => h('section', { class: 'opts-sec' }, h('h2', { class: 'sec-title' }, title), ...kids);

const rowText = (label: string | Node, sub?: string) =>
  h('span', { class: 'row-text' }, h('span', { class: 'row-label' }, label), sub ? h('span', { class: 'row-sub' }, sub) : null);

// ---- library connection

async function library(s: Settings): Promise<HTMLElement> {
  const d = await getDevice(s);
  const connection = d
    ? h(
        'div',
        { class: 'row' },
        rowText(h('span', { class: 'row-label' }, h('span', { class: 'dot' }), 'Connected'), `${d.name} · since ${new Date(d.since).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`),
        h('button', { type: 'button', id: 'disconnect', class: 'btn btn-quiet', onclick: async () => {
          await send({ type: 'unpair' });
        } }, 'Disconnect'),
      )
    : h(
        'div',
        { class: 'pair-block' },
        rowText('Connect to your library', 'Type the code from Settings, Devices on your phone or computer. A code lasts 10 minutes.'),
        pairForm({ large: true, baseUrl: s.baseUrl, onPaired: () => void render() }),
      );

  const input = h('input', { id: 'address', type: 'url', value: s.baseUrl, 'aria-label': 'Library address', spellcheck: 'false' });
  const error = h('p', { class: 'form-error', role: 'alert' });
  const save = h('button', { type: 'button', class: 'btn btn-quiet btn-strong', hidden: true }, 'Save');
  input.addEventListener('input', () => {
    save.hidden = input.value.trim() === s.baseUrl;
    error.textContent = '';
  });
  input.addEventListener('keydown', (e) => e.key === 'Enter' && save.click());
  save.addEventListener('click', async () => {
    const origin = libraryOrigin(input.value);
    if (!origin) {
      error.textContent = 'Use a full address, like http://localhost:8787';
      return;
    }
    // localhost is granted at install; any other library needs its own permission, asked on this click.
    const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (!local && !(await chrome.permissions.request({ origins: [`${origin}/*`] }))) {
      error.textContent = 'Stash needs permission to reach that address.';
      return;
    }
    await setSettings({ baseUrl: origin }); // a different library means pairing again
  });

  return section(
    'Library',
    connection,
    h('div', { class: 'row row-stack' }, rowText('Library address', d ? `Paired with ${addressOf(d.baseUrl)}` : undefined), h('div', { class: 'field-row' }, h('label', { class: 'field' }, input), save), error),
  );
}

// ---- toolbar click

function toolbar(s: Settings): HTMLElement {
  const choice = (value: Settings['toolbar'], label: string, sub: string) =>
    h(
      'label',
      { class: 'row row-choice' },
      rowText(label, sub),
      h('input', {
        type: 'radio',
        name: 'toolbar',
        id: `toolbar-${value}`,
        class: 'radio',
        checked: s.toolbar === value,
        onchange: () => void setSettings({ toolbar: value }),
      }),
    );
  return section(
    'Toolbar button',
    choice('popup', 'Save and open the popup', 'Pick a board or add a note straight away'),
    choice('toast', 'Save without the popup', 'A small confirmation shows on the page, with Add to board'),
  );
}

// ---- right-click items

function menus(s: Settings): HTMLElement {
  return section(
    'Right-click menu',
    ...MENU_ROWS.map(([kind, label, sub]) =>
      h(
        'label',
        { class: 'row row-choice' },
        rowText(label, sub),
        h('input', {
          type: 'checkbox',
          role: 'switch',
          id: `menu-${kind}`,
          class: 'toggle',
          checked: s.menus[kind],
          onchange: (e: Event) => void setSettings({ menus: { ...s.menus, [kind]: (e.target as HTMLInputElement).checked } }),
        }),
      ),
    ),
  );
}

// ---- shortcut

async function shortcut(): Promise<HTMLElement> {
  const cmd = (await chrome.commands.getAll()).find((c) => c.name === 'save-page');
  return section(
    'Shortcut',
    h(
      'div',
      { class: 'row' },
      rowText('Save the page', 'Always without the popup'),
      h(
        'span',
        { class: 'row-end' },
        h('span', { class: 'kbd' }, cmd?.shortcut || 'Not set'),
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }) }, 'Change', icon(ArrowUpRight, 16)),
      ),
    ),
  );
}

// ---- never-save sites

function neverSave(s: Settings): HTMLElement {
  const input = h('input', { id: 'never-add', placeholder: 'example.com', 'aria-label': 'Site to never save', spellcheck: 'false', autocapitalize: 'off' });
  const error = h('p', { class: 'form-error', role: 'alert' });
  const add = async () => {
    const site = siteOf(input.value);
    if (!site) {
      error.textContent = 'Type a site, like figma.com';
      return;
    }
    if (!s.neverSave.includes(site)) await setSettings({ neverSave: [...s.neverSave, site].sort() });
  };
  input.addEventListener('keydown', (e) => e.key === 'Enter' && void add());
  input.addEventListener('input', () => (error.textContent = ''));
  return section(
    'Never save on',
    ...s.neverSave.map((site) =>
      h(
        'div',
        { class: 'row' },
        rowText(site),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Allow ${site}`, onclick: () => void setSettings({ neverSave: s.neverSave.filter((x) => x !== site) }) }, icon(X, 18)),
      ),
    ),
    h(
      'div',
      { class: 'row row-stack' },
      h('div', { class: 'field-row' }, h('label', { class: 'field' }, input), h('button', { type: 'button', class: 'btn btn-quiet btn-strong', onclick: () => void add() }, 'Add')),
      error,
    ),
  );
}

// Redraw when anything changes, here or elsewhere (pairing from the popup, a revoked key).
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.settings || changes.device)) void render();
});

void render();
