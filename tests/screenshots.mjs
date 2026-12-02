import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {serve} from '../scripts/serve.mjs';
const root=resolve(import.meta.dirname,'..');
const server=await serve(root,0);const browser=await chromium.launch();await mkdir('test-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'fr-FR',timezoneId:'Europe/Paris'});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.screenshot({path:'test-results/accueil-iphone.png'});
 await page.locator('[data-tab="screener"]').click();await page.locator('.stock-card').first().waitFor();await page.screenshot({path:'test-results/screener-iphone.png',fullPage:false});
 await page.locator('#research-query').fill('MSFT');await page.locator('[data-company="MSFT"]').click();await page.locator('#annual-detail table').waitFor();await page.screenshot({path:'test-results/ratios-iphone.png'});await page.locator('#close-company').click();
 await page.locator('[data-tab="calendar"]').click();await page.screenshot({path:'test-results/calendrier-iphone.png'});
 await page.setViewportSize({width:1024,height:900});await page.locator('[data-tab="screener"]').click();await page.locator('#research-query').fill('');await page.screenshot({path:'test-results/screener-desktop.png'});
}finally{await browser.close();await new Promise(r=>server.close(r))}
