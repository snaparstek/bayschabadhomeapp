// Checks of the shopping list in backend/Code.gs: stores, products, aisles and the one running list. Run: node tests/shop.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
const TUE = '2026-12-22T16:00:00Z';   // Tuesday in New York; the week runs Sunday Dec 20 to Shabbos Dec 26
const WED = '2026-12-23T16:00:00Z';
const NEXT_SUN = '2026-12-27T16:00:00Z';

function house(options) {
  const app = load(Object.assign({ props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'test' } }, options));
  app.at(TUE);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Helper', role: 'member', language: 'es' });
  const helper = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const call = (action, data) => app.post(Object.assign({ action, session: admin.session }, data));
  const ok = (action, data) => { const r = call(action, data); assert.strictEqual(r.ok, true, action + ' ' + JSON.stringify(r)); return r; };
  ['Bingo', 'Amazon', "Trader Joe's"].forEach((name) => ok('saveStore', { name, group: 'main' }));
  ['Costco', 'KolSave'].forEach((name) => ok('saveStore', { name, group: 'secondary' }));
  const item = (name, store, backup, over) => {
    const r = ok('saveItem', Object.assign({ name, store, backup, category: 'Pantry' }, over));
    return r.saved;
  };
  return { app, admin, helper, call, ok, item };
}
const row = (view, item) => view.list.find((x) => x.item === item);
const audio = Buffer.from('fake audio').toString('base64');

test('only admins reach the shopping list', () => {
  const { app, helper } = house();
  ['shop', 'shopAdd', 'shopRow', 'shopOff', 'saveItem', 'saveStore', 'setAisle', 'sayAisles'].forEach((action) => {
    assert.strictEqual(app.post({ action, session: helper.session, name: 'x', audio }).error, 'forbidden', action);
  });
});

test('stores keep their order and group; a name is used once and is never a formula', () => {
  const { call, ok } = house();
  const v = ok('shop', {});
  assert.deepStrictEqual(v.stores.map((s) => s.name + ':' + s.group), ['Bingo:main', 'Amazon:main', "Trader Joe's:main", 'Costco:secondary', 'KolSave:secondary']);
  assert.strictEqual(call('saveStore', { name: 'bingo' }).error, 'store_exists');
  assert.strictEqual(call('saveStore', { name: '=HYPERLINK("x")' }).error, 'bad_name');
  assert.strictEqual(call('saveStore', { name: 'A | B' }).error, 'bad_name');
  assert.strictEqual(call('saveStore', { name: 'A: B' }).error, 'bad_name');
  assert.strictEqual(ok('saveStore', { name: 'Klein\'s', group: 'meat' }).stores.pop().group, 'meat');
  assert.strictEqual(ok('saveStore', { name: 'Odd', group: 'nonsense' }).stores.pop().group, 'main');
});

test('a product has a main store and a backup store from the list', () => {
  const { app, call, ok, item } = house();
  assert.strictEqual(call('saveItem', { name: 'Wraps', store: 'Nowhere' }).error, 'no_such_store');
  assert.strictEqual(call('saveItem', { name: 'Wraps', store: 'Bingo', backup: 'Nowhere' }).error, 'no_such_store');
  assert.strictEqual(call('saveItem', { name: '  ' }).error, 'bad_name');
  const id = item('Wraps', 'Bingo', 'Bingo', { quantity: '2' });
  const v = ok('shop', {});
  const w = v.items.find((x) => x.id === id);
  assert.deepStrictEqual([w.store, w.backup, w.quantity, w.everyWeek, w.active], ['Bingo', '', '2', false, true], 'a backup that is the main store is dropped');
  assert.strictEqual(call('saveItem', { name: 'wraps', store: 'Bingo' }).error, 'item_exists');
  const f = item('=SUM(A1)', 'Bingo', '');
  assert.strictEqual(app.sheets.Items.rows.find((r) => r[0] === f)[1], "'=SUM(A1)", 'kept as text, never run as a formula');
});

test('one list split by store: bought, not there, next time, back, another store, taken off', () => {
  const { app, call, ok, item } = house();
  const jam = item('Apricot preserves', 'Amazon', 'KolSave');
  const pb = item('Peanut butter', 'Costco', '');
  let v = ok('shopAdd', { item: jam, quantity: '1/2' });
  v = ok('shopAdd', { item: pb });
  assert.ok(!('week' in v) && !('nextCount' in v), 'no weeks on the screen');
  assert.deepStrictEqual(v.list.map((x) => x.store).sort(), ['Amazon', 'Costco']);
  assert.strictEqual(row(v, jam).quantity, '1/2', 'kept as typed, not turned into a date');
  assert.strictEqual(app.sheets.Shopping.rows.find((r) => r[1] === jam)[2], "'1/2");
  const id = row(v, jam).id;

  v = ok('shopRow', { id, op: 'bought' });
  assert.strictEqual(row(v, jam).bought, true, 'bought today: still shown, ticked');
  v = ok('shopRow', { id, op: 'unbought' });
  assert.strictEqual(row(v, jam).bought, false);

  v = ok('shopRow', { id, op: 'notfound' });
  assert.strictEqual(v.movedTo, 'KolSave', 'not there at the main store: the backup store is next');
  assert.deepStrictEqual([row(v, jam).store, row(v, jam).notFoundAt, row(v, jam).next], ['KolSave', ['Amazon'], true], 'and it is in Next time');
  v = ok('shopRow', { id, op: 'notfound' });
  assert.strictEqual(v.movedTo, '', 'tried everywhere: it needs a store');
  assert.deepStrictEqual(row(v, jam).notFoundAt, ['Amazon', 'KolSave']);

  v = ok('shopRow', { id, op: 'back' });
  assert.strictEqual(row(v, jam).next, false, 'back on the list');
  v = ok('shopRow', { id, op: 'next' });
  assert.strictEqual(row(v, jam).next, true, 'pushed to next time');
  v = ok('shopRow', { id, op: 'bought' });
  assert.deepStrictEqual([row(v, jam).bought, row(v, jam).next], [true, false], 'found after all');
  ok('shopRow', { id, op: 'unbought' });

  assert.strictEqual(call('shopRow', { id, op: 'store', store: 'Nowhere' }).error, 'no_such_store');
  v = ok('shopRow', { id, op: 'store', store: "Trader Joe's" });
  assert.strictEqual(row(v, jam).store, "Trader Joe's");
  v = ok('shopRow', { id, op: 'quantity', quantity: '3 jars' });
  assert.strictEqual(row(v, jam).quantity, '3 jars');
  assert.strictEqual(call('shopRow', { id, op: 'week', week: '2026-12-27' }).error, 'bad_op', 'no weeks any more');

  v = ok('shopRow', { id: row(ok('shop', {}), pb).id, op: 'remove' });
  assert.strictEqual(v.list.length, 1);
  assert.strictEqual(call('shopRow', { id: 'B1', op: 'bought' }).error, 'no_such_row');
  assert.strictEqual(call('shopRow', { id, op: 'explode' }).error, 'bad_op');
});

test('next time lasts the day of the shop; the next day it is back on the list; bought items drop off', () => {
  const { app, ok, item } = house();
  const a = item('Sumac', 'Bingo', '');
  const b = item('Rice', 'Bingo', '');
  ok('shopAdd', { item: a });
  ok('shopAdd', { item: b });
  let v = ok('shopRow', { id: row(ok('shop', {}), a).id, op: 'next' });
  ok('shopRow', { id: row(v, b).id, op: 'bought' });
  assert.strictEqual(row(ok('shop', {}), a).next, true);
  app.at(WED);
  v = ok('shop', {});
  assert.strictEqual(row(v, a).next, false, 'on the list again for the next shop');
  assert.ok(!row(v, b), 'bought yesterday: off the list');
  v = ok('shopAdd', { item: b });
  assert.strictEqual(row(v, b).bought, false, 'added again: a new line to buy');
});

test('adding again: bought today is to buy again; on the list at another store just this once', () => {
  const { call, ok, item } = house();
  const x = item('Milk', 'Bingo', '');
  const id = row(ok('shopAdd', { item: x }), x).id;
  ok('shopRow', { id, op: 'bought' });
  let v = ok('shopAdd', { item: x });
  assert.strictEqual(v.list.length, 1);
  assert.strictEqual(row(v, x).bought, false);
  assert.strictEqual(call('shopAdd', { item: 'I1' }).error, 'no_such_item');

  const y = item('Bread flour', 'Costco', 'Bingo');
  assert.strictEqual(call('shopAdd', { item: y, store: 'Nowhere' }).error, 'no_such_store');
  v = ok('shopAdd', { item: y, store: 'Bingo' });
  assert.strictEqual(row(v, y).store, 'Bingo', 'on the list at the store chosen this once');
  assert.strictEqual(v.items.find((i) => i.id === y).store, 'Costco', 'its main store does not change');
  v = ok('shopAdd', { item: y, store: 'Amazon' });
  assert.strictEqual(row(v, y).store, 'Amazon', 'already on the list: it moves');
  v = ok('shopAdd', { item: y });
  assert.strictEqual(row(v, y).store, 'Amazon', 'added again with no store: it stays where it was put');
  v = ok('shopRow', { id: row(v, y).id, op: 'next' });
  v = ok('shopAdd', { item: y });
  assert.strictEqual(row(v, y).next, false, 'added again from Next time: back on the list');
});

test('swiping right again takes a product off the list', () => {
  const { ok, item } = house();
  const x = item('Butter', 'Bingo', '');
  assert.ok(row(ok('shopAdd', { item: x }), x));
  const v = ok('shopOff', { item: x });
  assert.ok(!row(v, x));
  assert.ok(!row(ok('shopOff', { item: x }), x), 'already off: nothing happens');
});

test('"every week" products go on the list once a week', () => {
  const { app, ok, item } = house();
  const x = item('Seltzer', 'Costco', '', { everyWeek: true });
  let v = ok('shop', {});
  assert.ok(row(v, x), 'on the list as soon as it is marked');
  ok('shopRow', { id: row(v, x).id, op: 'remove' });
  app.at(WED);
  assert.ok(!row(ok('shop', {}), x), 'taken off this week, it stays off');
  app.at(NEXT_SUN);
  v = ok('shop', {});
  assert.ok(row(v, x), 'back on the list the next week');
  assert.strictEqual(v.list.filter((r) => r.item === x).length, 1);
});

test('two lines for one product from the weekly lists of before become one', () => {
  const { app, ok, item } = house();
  const x = item('Eggs', 'Bingo', '');
  ok('shopAdd', { item: x });
  const first = app.sheets.Shopping.rows.find((r) => r[1] === x);
  app.sheets.Shopping.rows.push(['B9', x, '', 'Bingo', 'manual', '', '', '', '', '', 'to buy', '', '', '', '2026-12-27', '', '']);
  const v = ok('shop', {});
  assert.strictEqual(v.list.filter((r) => r.item === x).length, 1);
  assert.strictEqual(row(v, x).id, first[0], 'the first line is kept');
  assert.strictEqual(app.sheets.Shopping.rows.find((r) => r[0] === 'B9')[10], 'removed');
});

test('a new main store moves what is still to buy there; switching a product off takes it off the list', () => {
  const { ok, item } = house();
  const a = item('Sugar', 'Bingo', 'Costco');
  const b = item('Flour', 'Bingo', 'Costco');
  ok('shopAdd', { item: a });
  const fid = row(ok('shopAdd', { item: b }), b).id;
  ok('shopRow', { id: fid, op: 'notfound' });
  ok('saveItem', { id: a, name: 'Sugar', store: 'Amazon', backup: 'Costco', category: 'Baking' });
  ok('saveItem', { id: b, name: 'Flour', store: 'Amazon', backup: 'Costco', category: 'Baking' });
  let v = ok('shop', {});
  assert.strictEqual(row(v, a).store, 'Amazon');
  assert.strictEqual(row(v, b).store, 'Costco', 'moved after not being found: stays where it was sent');
  v = ok('saveItem', { id: a, name: 'Sugar', store: 'Amazon', category: 'Baking', active: false });
  assert.ok(!row(v, a));
  assert.strictEqual(v.items.find((x) => x.id === a).active, false);
});

test('renaming a store carries the name to products, their aisles and what is still to buy', () => {
  const { ok, item } = house();
  const x = item('Tuna', 'KolSave', 'Bingo');
  const y = item('Beans', 'Bingo', 'KolSave');
  ok('shopAdd', { item: x });
  ok('setAisle', { item: x, store: 'KolSave', aisle: 'Aisle 4' });
  const v = ok('saveStore', { oldName: 'KolSave', name: 'Kol Save', group: 'secondary' });
  assert.ok(v.stores.some((s) => s.name === 'Kol Save') && !v.stores.some((s) => s.name === 'KolSave'));
  assert.strictEqual(v.items.find((i) => i.id === x).store, 'Kol Save');
  assert.strictEqual(v.items.find((i) => i.id === y).backup, 'Kol Save');
  assert.deepStrictEqual(v.items.find((i) => i.id === x).aisles, { 'Kol Save': 'Aisle 4' });
  assert.strictEqual(row(v, x).store, 'Kol Save');
  const off = ok('saveStore', { oldName: 'Kol Save', name: 'Kol Save', group: 'secondary', active: false });
  assert.strictEqual(off.stores.find((s) => s.name === 'Kol Save').active, false);
});

test('a new product can go straight onto the list', () => {
  const { ok } = house();
  const v = ok('saveItem', { name: 'Challah', store: 'Bingo', category: 'Bread and wraps', addTo: true, quantity: '2' });
  assert.strictEqual(row(v, v.saved).quantity, '2');
  assert.strictEqual(row(v, v.saved).store, 'Bingo');
});

test('aisles: a product has an aisle at a store, chosen or typed while shopping', () => {
  const { app, call, ok, item } = house();
  const x = item('Cheerios', 'Bingo', 'Costco');
  const y = item('Corn flakes', 'Bingo', '');
  assert.strictEqual(call('setAisle', { item: x, store: 'Nowhere', aisle: '3' }).error, 'no_such_store');
  assert.strictEqual(call('setAisle', { item: 'I1', store: 'Bingo', aisle: '3' }).error, 'no_such_item');
  let v = ok('setAisle', { item: x, store: 'Bingo', aisle: 'Aisle 3 - Cereal' });
  ok('setAisle', { item: x, store: 'Costco', aisle: 'Aisle 12' });
  v = ok('setAisle', { item: y, store: 'Bingo', aisle: 'Aisle 3 - Cereal' });
  assert.deepStrictEqual(v.stores.find((s) => s.name === 'Bingo').aisles, ['Aisle 3 - Cereal'], 'an aisle is listed once');
  assert.deepStrictEqual(v.items.find((i) => i.id === x).aisles, { Bingo: 'Aisle 3 - Cereal', Costco: 'Aisle 12' });
  v = ok('setAisle', { item: x, store: 'Bingo', aisle: 'Aisle 1 | front: left' });
  assert.strictEqual(v.items.find((i) => i.id === x).aisles.Bingo, 'Aisle 1 - front- left', 'never holds the marks that split the cell');
  assert.deepStrictEqual(v.stores.find((s) => s.name === 'Bingo').aisles, ['Aisle 3 - Cereal', 'Aisle 1 - front- left']);
  v = ok('setAisle', { item: x, store: 'Bingo', aisle: '' });
  assert.deepStrictEqual(v.items.find((i) => i.id === x).aisles, { Costco: 'Aisle 12' }, 'taken out of its aisle there');
  v = ok('saveItem', { id: y, name: 'Corn flakes', store: 'Bingo', category: 'Pantry', aisle: '=Aisle 9' });
  assert.strictEqual(v.items.find((i) => i.id === y).aisles.Bingo, '=Aisle 9');
  assert.ok(String(app.sheets.Items.rows.find((r) => r[0] === y)[9]).indexOf('Bingo: =Aisle 9') === 0, 'store first in the cell, so it is never a formula');
  v = ok('setAisle', { item: y, store: 'Bingo', aisle: '=1+1' });
  assert.strictEqual(app.sheets.Stores.rows.find((r) => r[0] === 'Bingo')[9].charAt(0), 'A', 'the aisles cell starts with a name, never a formula');
});

test('aisles said out loud in a store put each product in its aisle', () => {
  const { app, call, ok, item } = house();
  const a = item('Apples', 'Bingo', '');
  const b = item('Bananas', 'Bingo', '');
  const c = item('Milk', 'Bingo', '');
  assert.strictEqual(call('sayAisles', { store: 'Nowhere', audio }).error, 'no_such_store');
  assert.strictEqual(call('sayAisles', { store: 'Bingo' }).error, 'no_audio');
  let v = ok('sayAisles', { store: 'Bingo', audio, mime: 'audio/mp4' });
  assert.deepStrictEqual(v.stores.find((s) => s.name === 'Bingo').aisles, ['Aisle 1 - Produce', 'Aisle 2 - Dairy'], 'in the order said');
  assert.strictEqual(v.placed, 2);
  assert.strictEqual(v.aislesHeard, 2);
  assert.strictEqual(v.items.find((i) => i.id === a).aisles.Bingo, 'Aisle 1 - Produce');
  assert.strictEqual(v.items.find((i) => i.id === b).aisles.Bingo, 'Aisle 1 - Produce');
  assert.ok(!v.items.find((i) => i.id === c).aisles.Bingo);
  const note = app.sheets['Voice notes'].rows.find((r) => r[2] === 'aisles');
  assert.ok(note && note[4] === 'test words' && note[6] === 'yes', 'the words are kept in Voice notes');

  const odd = house({ aisles: [{ name: 'Aisle 5 | Snacks', items: ['I0', 'nonsense'] }, { name: '', items: [] }, 'x'] });
  const s = odd.item('Pretzels', 'Bingo', '');
  v = odd.ok('sayAisles', { store: 'Bingo', audio });
  assert.deepStrictEqual(v.stores.find((x) => x.name === 'Bingo').aisles, ['Aisle 5 - Snacks'], 'only real aisles, made safe');
  assert.strictEqual(v.placed, 0, 'only products from the list are placed');
  assert.ok(!v.items.find((x) => x.id === s).aisles.Bingo);

  const deaf = house({ heard: '' });
  assert.strictEqual(deaf.call('sayAisles', { store: 'Bingo', audio }).error, 'not_heard');
});

console.log('\n' + passed + ' checks passed');
