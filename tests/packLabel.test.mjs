import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { packLabel } from '../src/utils/packLabel.mjs';
const rows = JSON.parse(readFileSync(new URL('../src/admin/pages/marketPacks.json',import.meta.url)));
test('Sabzi pack net weight and ingredient totals',()=>{
 const {unit,price,originalPrice}=rows.find(r=>r.name==='Sabzi combo');
 assert.equal(originalPrice-price,16);
 assert.ok(packLabel(unit).startsWith('1.65 kg'));
 assert.deepEqual(packLabel(unit,2).split(' · '),['3.3 kg','Potato 1 kg','Onion 1 kg','Tomato 1 kg','Green chilli 200 g','Garlic 100 g']);
 assert.equal(packLabel('1 dozen (12 pcs)'), '1 dozen (12 pcs)');
});
