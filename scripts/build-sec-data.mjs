import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import {interim} from './interim.mjs';
import strategies from '../strategies.js';
import { normalizeCompany, parseNasdaq, VERSION } from './sec-fundamentals.mjs';
const output = resolve(process.env.SEC_OUTPUT || 'data/sec');
const limit = Math.max(1, Math.min(500, Number(process.env.SEC_BATCH_SIZE) || 250));
// SEC asks for a real contact. Reuse an existing repository author privately, never write it to data files.
let userAgent = process.env.SEC_USER_AGENT;
if (!userAgent) {
  const contact = execFileSync('git', ['log', '-50', '--format=%ae'], { encoding: 'utf8' }).split('\n').find(email => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && !/noreply|github-actions|bot@/i.test(email));
  if (!contact) throw Error('Définir le secret SEC_USER_AGENT avec un contact valide pour la SEC.');
  userAgent = 'MonPortefeuille/1.0 ' + contact;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function request(url, json = true) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await sleep(600); // <2 requests/s, well below SEC's aggregate maximum of 10/s.
    const r = await fetch(url, { headers: { 'User-Agent': userAgent, Accept: json ? 'application/json' : 'text/plain' }, signal: AbortSignal.timeout(45000) });
    if (r.ok) return json ? r.json() : r.text();
    if (r.status === 403 || r.status === 429) throw Error(`Source inaccessible (HTTP ${r.status}). Vérifier SEC_USER_AGENT / accès SEC ; aucune donnée remplacée.`);
    if (r.status === 404) return null;
    if (r.status < 500 || attempt === 2) throw Error(`Source indisponible (HTTP ${r.status}).`);
    await sleep(2000 * (attempt + 1));
  }
}
await mkdir(output, { recursive: true });
let previous = { companies: [] };
try { previous = JSON.parse(await readFile(resolve(output, 'index.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const old = new Map(previous.companies.map(r => [r.symbol, r]));
// A source failure aborts before any public output changes. No partial catalog replaces good data.
const listing = await request('https://www.nasdaqtrader.com/dynamic/symdir/nasdaqlisted.txt', false);
const mapping = await request('https://www.sec.gov/files/company_tickers_exchange.json');
if (!mapping?.fields || !mapping?.data) throw Error('Correspondance SEC indisponible.');
const universe = parseNasdaq(listing, mapping);
if (universe.length < 1000) throw Error('Répertoire incomplet : publication annulée.');
const now = new Date().toISOString();
const rows = universe.map(security => ({ ...(old.get(security.symbol)?.cik === security.cik ? old.get(security.symbol) : {}), ...security }));
const priority = new Set(['MSFT', 'AAPL', 'ADBE', 'NVDA', 'GOOGL', 'AMZN', 'META', 'COST', 'AVGO']);
// Give up to 30 followed issuers an early slot in the same fixed daily budget.
const tracked=new Set();
try{
  const ledger=JSON.parse(await readFile(resolve(output,'../discovery/index.json'),'utf8'));
  for(const item of ledger.watch)tracked.add(item.symbol+':'+item.cik);
}catch(error){if(error.code!=='ENOENT')throw error;}
const watched=r=>tracked.has(r.symbol+':'+r.cik);
const due=rows.filter(r=>r.cik&&watched(r)&&(!r.attemptedAt||Date.now()-Date.parse(r.attemptedAt)>20*3600000))
  .sort((a,b)=>(a.attemptedAt||'').localeCompare(b.attemptedAt||'')).slice(0,Math.min(30,Math.floor(limit/2)));
const regular = rows.filter(r => r.cik && (r.version !== VERSION || !r.strategyFacts || !r.attemptedAt || Date.now() - Date.parse(r.attemptedAt) > 7 * 86400000)).sort((a, b) => Number(priority.has(b.symbol)) - Number(priority.has(a.symbol)) || (a.attemptedAt || '').localeCompare(b.attemptedAt || '')).slice(0, limit);
const todo=[...new Set([...due,...regular])].slice(0,limit);
const staged = [];
for (const row of todo) {
  const data = await request(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(row.cik).padStart(10, '0')}.json`);
  const result = data ? normalizeCompany(data, { symbol: row.symbol, name: row.name, cik: row.cik, exchange: 'Nasdaq' }) : { ...row, version: VERSION, values: Array(6).fill(null), reasons: Array(6).fill('Aucun état financier SEC disponible.'), status: 'unavailable', source: 'SEC EDGAR', updatedAt: now, annual: [] };
  if (data) {
    result.interim=interim(data);
    result.issuerName=typeof data.entityName==='string'?data.entityName.slice(0,120):null;
    const profile = await request(`https://data.sec.gov/submissions/CIK${String(row.cik).padStart(10, '0')}.json`);
    const region = profile?.addresses?.business?.stateOrCountry;
    const states = new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));
    result.profile = { industry: profile?.sicDescription || null, sector: null, country: states.has(region) ? 'États-Unis' : profile?.addresses?.business?.stateOrCountryDescription || null, description: profile?.description || null, source: 'SEC submissions', asOf: now };
    if ((profile?.tickers || []).length > 1) result.shareBasisRisk = true;
  }
  staged.push([`${row.symbol}.json`, result]);
  const { annual, interim:intermediate, ...summary } = result;
  Object.assign(row, summary, { attemptedAt: now, strategyFacts:strategies.annualIndicators(annual,result) });
  console.log(`${row.symbol}: ${row.status}, ${row.values.filter(v => v !== null).length}/6 évaluables`);
}
for (const row of rows) if (!row.cik) Object.assign(row, { status: 'unavailable', values: Array(6).fill(null), reasons: Array(6).fill('Correspondance CIK SEC indisponible.'), attemptedAt: now });
const index = { version: 2, normalizationVersion: VERSION, generatedAt: now, universeSource: 'Nasdaq Trader nasdaqlisted.txt + SEC company_tickers_exchange.json', sourceDate: listing.match(/File Creation Time: ([^|\r\n]+)/)?.[1] || null, total: rows.length, processed: rows.filter(r => r.cik && r.attemptedAt).length, pending: rows.filter(r=>r.cik&&!r.attemptedAt).length, unmapped:rows.filter(r=>!r.cik).length, ready: rows.filter(r => r.status === 'ready').length, companies: rows };
for (const [name, data] of [...staged, ['index.json', index]]) {
  const path = resolve(output, name); await writeFile(path + '.tmp', JSON.stringify(data) + '\n'); await rename(path + '.tmp', path);
}
console.log(`SEC : ${todo.length} mises à jour ; ${index.processed}/${index.total} titres examinés.`);
