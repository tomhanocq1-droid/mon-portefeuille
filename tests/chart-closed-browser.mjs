import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { serve } from '../scripts/serve.mjs';

const engine = process.env.BROWSER_ENGINE || 'chromium';
const browser = await (engine === 'webkit' ? webkit : chromium).launch();
const server = await serve(resolve(import.meta.dirname, '..'), 0);
const origin = 'http://127.0.0.1:' + server.address().port;
const now = Date.parse('2026-03-10T12:00:00Z');
const previous = { t: now - 86400000, value: 94, gain: -4 };
const buy = { uid: 'buy', type: 'buy', id: 'TEST', date: '2026-01-02', qty: 2, amount: 100, fee: 3 };
const dividend = { uid: 'div', type: 'div', id: 'TEST', date: '2026-02-02', qty: 0, amount: 6, fee: 1 };
const sell = { uid: 'sell', type: 'sell', id: 'TEST', date: '2026-03-10', qty: 2, amount: 130, fee: 2 };
const newPortfolio = { trades: [], assets: {}, key: '', snapshots: [] };
const openPortfolio = {
  ...newPortfolio,
  trades: [buy, dividend],
  assets: { TEST: { symbol: 'TEST', currency: 'EUR', price: 47 } },
  snapshots: [previous],
};
const closedPortfolio = { ...openPortfolio, trades: [buy, dividend, sell] };
const errors = [];
let quoteCalls = 0;

async function open(state, { fullStorage = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.clock.install({ time: new Date(now) });
  await context.route(/^https:\/\//, route => {
    if (new URL(route.request().url()).hostname === 'api.twelvedata.com') quoteCalls++;
    return route.abort();
  });
  await page.addInitScript(({ state, fullStorage }) => {
    if (!localStorage.getItem('mp-v1')) localStorage.setItem('mp-v1', JSON.stringify(state));
    if (fullStorage) {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'mp-v1') throw new DOMException('Test de stockage plein', 'QuotaExceededError');
        return setItem.call(this, key, value);
      };
    }
  }, { state, fullStorage });
  await page.goto(origin+'#portefeuille');
  return { page, context };
}
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('mp-v1')));
async function assertClosed(page) {
  const data = await stored(page);
  assert.equal(data.snapshots.length, 2);
  assert.deepEqual(data.snapshots[0], previous);
  const last = data.snapshots[1];
  assert.equal(last.value, 0);
  assert.equal(last.gain, 30); // Sale 130 − 2 fees − 103 cost + 5 net dividend.
  assert.ok(last.t >= now && last.t <= await page.evaluate(() => Date.now()));
  assert.match(await page.locator('#chart-readout').innerText(), /^0,00\s*€/);
  await page.locator('#chart-mode [data-mode="gain"]').click();
  assert.match(await page.locator('#chart-readout').innerText(), /^30,00\s*€/);
}

try {
  const first = await open(newPortfolio);
  await first.page.locator('#refresh').click();
  assert.deepEqual((await stored(first.page)).snapshots, []);
  await first.context.close();

  const active = await open(openPortfolio);
  await active.page.locator('[data-tab="transactions"]').click();
  const form = active.page.locator('#trade');
  await form.locator('[name="type"]').selectOption('sell');
  await form.locator('[name="date"]').fill(sell.date);
  await form.locator('[name="id"]').fill(sell.id);
  await form.locator('[name="qty"]').fill(String(sell.qty));
  await form.locator('[name="amount"]').fill(String(sell.amount));
  await form.locator('[name="fee"]').fill(String(sell.fee));
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await active.page.locator('[data-tab="home"]').click();
  await assertClosed(active.page);
  await active.context.close();

  const legacy = await open(closedPortfolio);
  await legacy.page.locator('#refresh').click();
  await assertClosed(legacy.page);
  await legacy.page.reload();
  assert.equal((await stored(legacy.page)).snapshots.length, 2);
  assert.deepEqual((await stored(legacy.page)).trades, closedPortfolio.trades);
  await legacy.context.close();

  const full = await open(closedPortfolio, { fullStorage: true });
  await full.page.locator('#refresh').click();
  assert.deepEqual((await stored(full.page)).snapshots, [previous]);
  // Rendering again must not expose a point which failed to persist.
  await full.page.locator('#chart-mode [data-mode="gain"]').click();
  assert.match(await full.page.locator('#chart-readout').innerText(), /^-4,00\s*€/);
  await full.context.close();

  assert.equal(quoteCalls, 0);
  assert.deepEqual(errors, []);
  console.log('Courbe après liquidation vérifiée (' + engine + ') : saisie normale, reprise, portefeuille neuf et stockage plein.');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
