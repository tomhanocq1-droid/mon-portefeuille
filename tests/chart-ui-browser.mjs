import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium, webkit} from 'playwright';
import {serve} from '../scripts/serve.mjs';

const engine = process.env.BROWSER_ENGINE || 'chromium';
const browser = await (engine === 'webkit' ? webkit : chromium).launch();
const server = await serve(resolve(import.meta.dirname, '..'), 0);
const url = 'http://127.0.0.1:' + server.address().port;
const now = Date.parse('2026-12-08T12:00:00Z');
const day = 86400000, minute = 60000;

async function chartPage(snapshots) {
  const page = await browser.newPage({
    viewport:{width:402,height:874}, isMobile:true, hasTouch:true,
    locale:'fr-FR', timezoneId:'Europe/Paris'
  });
  await page.clock.install({time:new Date(now)});
  await page.addInitScript(rows => {
    localStorage.setItem('mp-v1', JSON.stringify({trades:[],assets:{},key:'',snapshots:rows}));
  }, snapshots);
  await page.goto(url+'#portefeuille');
  return page;
}

try {
  const snapshots = [
    {t:now-2*day,value:500,gain:0},
    {t:now-60*minute,value:600,gain:100},
    {t:now-30*minute,value:700,gain:200},
    {t:now-30*minute,value:750,gain:250},
    {t:now-5*minute,value:725,gain:225}
  ];
  const page = await chartPage(snapshots);
  const recent = page.getByRole('button',{name:'1J',exact:true});
  await recent.click();
  const chart = page.locator('#chart-plot svg');
  const readout = page.locator('#chart-readout');
  assert.equal(await recent.getAttribute('aria-pressed'),'true');
  assert.deepEqual((await chart.locator('text[text-anchor]').allTextContents()).map(s=>s.trim()),['12:00','12:55']);
  assert.equal(await chart.locator('polyline').getAttribute('points').then(p=>p.split(' ').length),3);
  assert.match(await readout.innerText(),/725,00/);

  await chart.scrollIntoViewIfNeeded();
  const box = await chart.boundingBox();
  const x = fraction => box.x + box.width * fraction, y = box.y + box.height * .45;
  await page.touchscreen.tap(x(.03),y);
  assert.match(await readout.innerText(),/600,00/);

  // Simule les déplacements avec buttons=0 envoyés par certains systèmes tactiles.
  const touch = {pointerType:'touch',pointerId:8,isPrimary:true,clientY:y};
  await chart.dispatchEvent('pointerdown',{...touch,buttons:1,clientX:x(.02)});
  await chart.dispatchEvent('pointermove',{...touch,buttons:0,clientX:x(.55)});
  assert.match(await readout.innerText(),/750,00/);
  await chart.dispatchEvent('pointercancel',{...touch,buttons:0});
  await chart.dispatchEvent('pointermove',{...touch,buttons:0,clientX:x(.98)});
  assert.match(await readout.innerText(),/750,00/);

  await page.getByRole('button',{name:'Gains / pertes'}).click();
  await chart.focus();
  await page.keyboard.press('ArrowLeft');
  assert.match(await readout.innerText(),/250,00/);
  await page.keyboard.press('Home');
  assert.match(await readout.innerText(),/100,00/);
  assert.match(await chart.getAttribute('aria-valuetext'),/100,00/);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('mp-v1')).snapshots), snapshots);

  const old = [{t:now-3*day, value:300, gain:20}];
  const single = await chartPage(old);
  await single.getByRole('button',{name:'1J',exact:true}).click();
  assert.equal(await single.locator('#chart-plot svg').count(),0);
  assert.match(await single.locator('#chart-plot').innerText(),/Tout/);
  await single.getByRole('button',{name:'1S',exact:true}).click();
  assert.equal(await single.locator('#chart-plot circle').count(),1);
  assert.equal(await single.locator('#chart-plot polyline').count(),0);
  assert.match(await single.locator('#chart-point').innerText(),/Une seule mesure/);
  assert.match(await single.locator('#chart-readout').innerText(),/300,00/);
  console.log('Courbe du portefeuille (' + engine + ') : axes, doublons, période vide, point unique, toucher, annulation et clavier vérifiés.');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
