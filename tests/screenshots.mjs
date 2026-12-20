import {chromium,webkit} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {serve} from '../scripts/serve.mjs';
const engine=process.env.BROWSER_ENGINE||'chromium';
const root=resolve(import.meta.dirname,'..');
const server=await serve(root,0);const browser=await(engine==='webkit'?webkit:chromium).launch();await mkdir('test-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:402,height:874},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'fr-FR',timezoneId:'Europe/Paris'});
 const screenshot=page.screenshot.bind(page);page.screenshot=options=>screenshot({...options,path:options.path.replace('.png','-'+engine+'.png')});
 await page.goto('http://127.0.0.1:'+server.address().port+'#portefeuille');
 await page.screenshot({path:'test-results/accueil-iphone.png'});
 await page.locator('[data-tab="screener"]').click();await page.locator('.stock-card').first().waitFor();await page.screenshot({path:'test-results/screener-iphone.png',fullPage:false});
 await page.locator('#research-query').fill('MSFT');await page.locator('[data-company="MSFT"]').click();await page.waitForFunction(()=>document.getElementById('company-load-state').textContent.includes('Comptes annuels'));await page.screenshot({path:'test-results/fiche-apercu-iphone.png'});await page.locator('[data-company-tab="financials"]').click();await page.locator('#annual-fold > summary').click();await page.locator('#annual-detail table').waitFor();await page.screenshot({path:'test-results/etats-financiers-iphone.png'});await page.locator('[data-company-tab="criteria"]').click();await page.screenshot({path:'test-results/ratios-iphone.png'});await page.locator('[data-company-tab="valuation"]').click();await page.screenshot({path:'test-results/valorisation-iphone.png'});await page.locator('#dcf-form').scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/dcf-iphone.png'});await page.locator('#sensitivity-fold > summary').click();await page.locator('#dcf-sensitivity').scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/sensibilite-iphone.png'});await page.locator('#close-company').click();
 await page.locator('#research-query').fill('NVDA');await page.locator('[data-company="NVDA"]').click();await page.waitForFunction(()=>document.getElementById('company-load-state').textContent.includes('Comptes annuels'));await page.locator('[data-company-tab="financials"]').click();await page.locator('#financial-metric').selectOption('fcfExpanded');await page.screenshot({path:'test-results/nvidia-fcf-iphone.png'});await page.locator('#close-company').click();
 await page.locator('[data-tab="calendar"]').click();await page.screenshot({path:'test-results/calendrier-iphone.png'});
 await page.setViewportSize({width:1024,height:900});await page.locator('[data-tab="screener"]').click();await page.locator('#research-query').fill('');await page.screenshot({path:'test-results/screener-desktop.png'});
}finally{await browser.close();await new Promise(r=>server.close(r))}
