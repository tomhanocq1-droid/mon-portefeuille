import { test } from 'node:test';
import assert from 'node:assert/strict';
import MP from '../core.js';
const trade=(x={})=>({uid:'a',type:'buy',id:'MSFT',name:'Microsoft',date:'2025-01-02',qty:10,amount:1000,fee:2,...x});
test('PRU, vente partielle, frais et dividendes nets',()=>{const r=MP.calculate([trade(),trade({uid:'b',date:'2025-02-02',type:'sell',qty:4,amount:480,fee:1}),trade({uid:'c',type:'div',qty:0,amount:20,fee:2})]);assert.equal(r.p.MSFT.q,6);assert.ok(Math.abs(r.p.MSFT.cost-601.2)<1e-10);assert.ok(Math.abs(r.real-78.2)<1e-10);assert.equal(r.div,18);assert.equal(r.fees,5)});
test('vente totale remet quantité et coût à zéro',()=>{const r=MP.calculate([trade({qty:.3}),trade({uid:'b',type:'sell',qty:.3,amount:1200})]);assert.equal(r.p.MSFT.cost,0);assert.equal(r.p.MSFT.q,0)});
for(const change of [{qty:0},{qty:-1},{amount:-10},{fee:-1},{amount:Infinity},{date:'2025-02-30'},{type:'unknown'},{id:'__proto__'}])test('rejet d’une opération invalide '+JSON.stringify(change),()=>assert.throws(()=>MP.calculate([trade(change)])));
test('vente sans achat rejetée',()=>assert.throws(()=>MP.calculate([trade({type:'sell'})])));
test('doublon identifiant rejeté',()=>assert.throws(()=>MP.calculate([trade(),trade()])));
test('les seuils sont stricts sauf les actions',()=>assert.deepEqual(MP.checks({values:[.10,.10,.15,3,0,.10]}),[false,false,false,false,true,false]));
test('absence et zéro ne sont pas confondus',()=>assert.deepEqual(MP.checks({values:[null,0,undefined,-1,0,NaN]}),[null,false,null,true,true,null]));
test('restauration valide garde les clés et valeurs intactes',()=>{const s={trades:[trade()],assets:{MSFT:{price:100}},key:'test-placeholder',fmpKey:'legacy-placeholder',fhKey:'calendar-placeholder',watch:['MSFT'],manualEvents:[]};assert.equal(MP.validateState(s),s)});
test('date bissextile et fuseau local',()=>{assert.equal(MP.validDate('2024-02-29'),true);assert.equal(MP.validDate('2025-02-29'),false);assert.equal(MP.localISO(new Date(2026,0,1,0,15)),'2026-01-01')});
test('calendrier lundi-dimanche : décembre 2026',()=>{const c=MP.monthCells(2026,11);assert.equal(c.length,42);assert.equal(c[0].date,'2026-11-30');assert.equal(c[1].date,'2026-12-01');assert.equal(c.filter(x=>x.inMonth).length,31)});
test('calendrier février bissextile',()=>assert.equal(MP.monthCells(2024,1).filter(x=>x.inMonth).length,29));
test('compte à rebours indépendant du changement d’heure',()=>assert.equal(MP.dayDistance('2026-03-30','2026-03-28'),2));
test('Finnhub : validation, dédoublonnage, statut jamais inventé',()=>{const a=MP.normalizeEvents([{symbol:'msft',date:'2026-01-20',hour:'amc',confirmed:true},{symbol:'MSFT',date:'2026-01-20',hour:'amc'},{symbol:'X',date:'2026-02-30'},{symbol:'<img>',date:'2026-01-20'}]);assert.equal(a.length,1);assert.equal(a[0].status,'unknown');assert.equal(a[0].symbol,'MSFT')});

test('frais des versements/retraits traités comme sorties',()=>{const r=MP.calculate([trade({type:'deposit',qty:0,amount:100,fee:2}),trade({uid:'b',type:'withdraw',qty:0,amount:20,fee:1})]);assert.equal(r.flows,77)});
