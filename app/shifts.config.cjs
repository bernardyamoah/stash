// Layout-shift run for the Stash web app (the Mac and Windows apps are this build). Serve the export with the
// isolation headers first (it needs SharedArrayBuffer), then: node shifts.cjs run shifts.config.cjs before
const path = require('path');
const fx = (n) => path.join(__dirname, '.shifts', `${n}.png`);

// A fresh browser has no library: block the real Worker so "No, start fresh" starts a local one, never a real library.
async function startLocal(page) {
  await page.route(/stash\.bernardyamoah\.com/, (r) => r.abort());
  await page.getByRole('button', { name: 'No, start fresh' }).click();
  await page.waitForTimeout(1500);
}
async function addNote(page, text) {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder('Paste a link or write a note').fill(text);
  await page.getByRole('button', { name: 'Save note' }).click();
  await page.waitForTimeout(600);
}
async function addImages(page, names) {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('input[type=file]').setInputFiles(names.map(fx));
  await page.waitForTimeout(1500);
}
async function seed(page) {
  await startLocal(page);
  await addNote(page, 'Spacing rules I keep coming back to');
  await addImages(page, ['portrait', 'landscape', 'square']);
  await addNote(page, 'Grid systems are the quiet backbone of good editorial layout, and the reason a page feels calm.');
}

module.exports = {
  baseURL: 'http://localhost:4174',
  routes: ['/'], // first run: an empty library and the welcome dialog
  network: 'slow4g',
  settle: 3000,
  flows: {
    'fill-library': { route: '/', steps: seed },
    'browse': {
      route: '/',
      steps: async (page) => {
        await seed(page);
        const card = page.locator('[data-card]').first();
        await card.click(); await page.waitForTimeout(1200);                      // open the detail panel
        await page.keyboard.press('ArrowDown'); await page.waitForTimeout(600);   // step through saves
        await page.keyboard.press('Escape'); await page.waitForTimeout(800);
        // The sidebar's buttons are folded away at phone width; try them, and move on when they are not there.
        for (const name of ['Settings', 'All items', 'Trash']) {
          await page.getByRole('button', { name, exact: true }).click({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(1000);
        }
      },
    },
  },
};
