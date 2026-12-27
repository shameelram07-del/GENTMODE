import test from 'node:test';
import assert from 'node:assert/strict';
import { closet, clean, cleanCloset, colourName, KINDS } from '../js/closet.js';
import { WARDROBE } from '../js/wardrobe.js';
const mine = (o) => clean({ id: 'own-1', type: 'trainers', color: '#cc2222', modes: ['gym'], ...o });
const ids = (own, gone = []) => closet(WARDROBE, { own, gone }).map((i) => i.id);

test('nothing changed gives the whole catalogue', () => assert.equal(ids([]).length, WARDROBE.length));
test('own trainers replace the stand-in trainers and nothing else', () => {
  const all = ids([mine()]);
  assert.ok(all.includes('own-1') && !all.includes('standin-2'));
  assert.equal(all.length, WARDROBE.length);
});
test('a stand-in keeps the occasions nothing of yours covers', () => {
  const s = closet(WARDROBE, { own: [mine({ type: 'sneakers', modes: ['casual'] })], gone: [] }).find((i) => i.id === 'standin-1');
  assert.deepEqual(s.modes, ['office']);
});
test('corrected and removed pieces', () => {
  const list = closet(WARDROBE, { own: [mine({ id: 'my-05', type: 'tee', name: 'Real tee', modes: ['casual'] })], gone: ['my-06'] });
  assert.equal(list.find((i) => i.id === 'my-05').name, 'Real tee');
  assert.ok(!list.some((i) => i.id === 'my-06'));
});
test('bad saved data is dropped or repaired', () => {
  assert.deepEqual(cleanCloset(null), { own: [], gone: [] });
  assert.equal(clean({ id: 'a', type: 'spaceship', color: '#000000' }), null);
  assert.equal(clean({ id: 'a', type: 'tee', color: 'red' }), null);
  const p = mine({ photo: 'https://example.com/x.jpg', pattern: 'zigzag', modes: [], name: '' });
  assert.deepEqual([p.photo, p.pattern, p.modes, p.name], [null, 'plain', ['gym'], 'Red trainers']);
});
test('colours are named sensibly', () => {
  for (const [hex, name] of [['#111111', 'Black'], ['#f5f5f5', 'White'], ['#1c2233', 'Navy'], ['#808080', 'Grey'], ['#544a30', 'Olive'], ['#a9bfe6', 'Light blue'], ['#6b4a2f', 'Brown'], ['#5e1c28', 'Burgundy']]) assert.equal(colourName(hex), name, hex);
});
test('no accessories are offered', () => assert.ok(!KINDS.includes('watch')));
