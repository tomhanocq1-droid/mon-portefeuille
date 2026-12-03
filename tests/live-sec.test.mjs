import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCompany} from '../scripts/sec-fundamentals.mjs';

test('contrôle sur le dépôt SEC réel Microsoft 2025',async()=>{const {readFile}=await import('node:fs/promises');const fixture=JSON.parse(await readFile(new URL('./fixtures/msft-2025-sec.json',import.meta.url)));const r=normalizeCompany(fixture,{symbol:'MSFT'},new Date('2026-01-01'));assert.equal(r.annual[0].revenue,281724000000);assert.equal(r.annual[0].ebit,128528000000);assert.equal(r.annual[0].fcf,71611000000)});

test('Microsoft 2025 : BPA, résultat net et actions de clôture distinctes',async()=>{const {readFile}=await import('node:fs/promises');const fixture=JSON.parse(await readFile(new URL('./fixtures/msft-2025-sec.json',import.meta.url)));const a=normalizeCompany(fixture,{symbol:'MSFT'},new Date('2026-01-01')).annual[0];assert.equal(a.netIncome,101832000000);assert.equal(a.eps,13.64);assert.equal(a.outstanding,7434000000);assert.equal(a.equity,343479000000);assert.equal(a.ebitda,null);assert.equal(a.inputs.eps.unit,'USD/shares');assert.equal(a.inputs.outstanding.start,null)});
