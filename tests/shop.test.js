// Checks of the shopping list in backend/Code.gs: stores, products, each week's list by store. Run: node tests/shop.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
const TUE = '2026-12-22T16:00:00Z';   // Tuesday in New York; the week runs Sunday Dec 20 to Shabbos Dec 26
const THIS = '2026-12-20', NEXT = '2026-12-27';

function house() {
  const app = load({ props: { PASSPHRASE: 'open sesame' } });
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

test('only admins reach the shopping list', () => {
  const { app, helper } = house();
  ['shop', 'shopAdd', 'shopRow', 'saveItem', 'saveStore'].forEach((action) => {
    assert.strictEqual(app.post({ action, session: helper.session, name: 'x' }).error, 'forbidden', action);
  });
});

test('stores keep their order and group; a name is used once and is never a formula', () => {
  const { call, ok } = house();
  const v = ok('shop', {});
  assert.deepStrictEqual(v.stores.map((s) => s.name + ':' + s.group), ['Bingo:main', 'Amazon:main', "Trader Joe's:main", 'Costco:secondary', 'KolSave:secondary']);
  assert.strictEqual(call('saveStore', { name: 'bingo' }).error, 'store_exists');
  assert.strictEqual(call('saveStore', { name: '=HYPERLINK("x")' }).error, 'bad_name');
  assert.strictEqual(call('saveStore', { name: 'A | B' }).error, 'bad_name');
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

test('the week\'s list is split by store; bought, not found, another store, another week', () => {
  const { app, call, ok, item } = house();
  const jam = item('Apricot preserves', 'Amazon', 'KolSave');
  const pb = item('Peanut butter', 'Costco', '');
  let v = ok('shopAdd', { item: jam, quantity: '1/2' });
  v = ok('shopAdd', { item: pb });
  assert.deepStrictEqual(v.list.map((x) => x.store).sort(), ['Amazon', 'Costco']);
  assert.strictEqual(row(v, jam).quantity, '1/2', 'kept as typed, not turned into a date');
  const sheetQty = app.sheets.Shopping.rows.find((r) => r[1] === jam)[2];
  assert.strictEqual(sheetQty, "'1/2");
  const id = row(v, jam).id;

  v = ok('shopRow', { id, op: 'bought' });
  assert.strictEqual(row(v, jam).bought, true);
  v = ok('shopRow', { id, op: 'unbought' });
  assert.strictEqual(row(v, jam).bought, false);

  v = ok('shopRow', { id, op: 'notfound' });
  assert.strictEqual(v.movedTo, 'KolSave', 'not found at the main store: the backup store is next');
  assert.deepStrictEqual([row(v, jam).store, row(v, jam).notFoundAt], ['KolSave', ['Amazon']]);
  v = ok('shopRow', { id, op: 'notfound' });
  assert.strictEqual(v.movedTo, '', 'tried everywhere: it needs a store');
  assert.deepStrictEqual(row(v, jam).notFoundAt, ['Amazon', 'KolSave']);

  assert.strictEqual(call('shopRow', { id, op: 'store', store: 'Nowhere' }).error, 'no_such_store');
  v = ok('shopRow', { id, op: 'store', store: "Trader Joe's" });
  assert.strictEqual(row(v, jam).store, "Trader Joe's");
  v = ok('shopRow', { id, op: 'quantity', quantity: '3 jars' });
  assert.strictEqual(row(v, jam).quantity, '3 jars');

  assert.strictEqual(call('shopRow', { id, op: 'week', week: '2026-12-13' }).error, 'bad_week', 'never back to a week that is over');
  v = ok('shopRow', { id, op: 'week', week: NEXT, view: THIS });
  assert.ok(!row(v, jam), 'gone from this week');
  assert.strictEqual(v.nextCount, 1);
  v = ok('shop', { week: NEXT });
  assert.strictEqual(v.week, NEXT);
  assert.strictEqual(row(v, jam).store, "Trader Joe's");

  v = ok('shopRow', { id: row(ok('shop', {}), pb).id, op: 'remove' });
  assert.strictEqual(v.list.length, 0);
  assert.strictEqual(call('shopRow', { id: 'B1', op: 'bought' }).error, 'no_such_row');
  assert.strictEqual(call('shopRow', { id, op: 'explode' }).error, 'bad_op');
});

test('pushing to a week that already has the item keeps one', () => {
  const { ok, item } = house();
  const x = item('Eggs', 'Bingo', '');
  ok('shopAdd', { item: x, week: NEXT });
  const id = row(ok('shopAdd', { item: x }), x).id;
  ok('shopRow', { id, op: 'week', week: NEXT });
  assert.strictEqual(ok('shop', { week: NEXT }).list.length, 1);
  assert.strictEqual(ok('shop', {}).list.length, 0);
});

test('adding again what was bought makes it to buy again; a week that is over takes nothing', () => {
  const { call, ok, item } = house();
  const x = item('Milk', 'Bingo', '');
  const id = row(ok('shopAdd', { item: x }), x).id;
  ok('shopRow', { id, op: 'bought' });
  const v = ok('shopAdd', { item: x });
  assert.strictEqual(v.list.length, 1);
  assert.strictEqual(row(v, x).bought, false);
  assert.strictEqual(call('shopAdd', { item: x, week: '2026-12-13' }).error, 'bad_week');
  assert.strictEqual(call('shopAdd', { item: 'I1' }).error, 'no_such_item');
});

test('a product can go on this week\'s list at another store, just for this week', () => {
  const { call, ok, item } = house();
  const x = item('Bread flour', 'Costco', 'Bingo');
  assert.strictEqual(call('shopAdd', { item: x, store: 'Nowhere' }).error, 'no_such_store');
  let v = ok('shopAdd', { item: x, store: 'Bingo' });
  assert.strictEqual(row(v, x).store, 'Bingo', 'on the list at the store chosen for this week');
  assert.strictEqual(v.items.find((i) => i.id === x).store, 'Costco', 'its main store does not change');
  v = ok('shopAdd', { item: x, store: 'Amazon' });
  assert.strictEqual(v.list.length, 1);
  assert.strictEqual(row(v, x).store, 'Amazon', 'already on the list: it moves');
  v = ok('shopAdd', { item: x });
  assert.strictEqual(row(v, x).store, 'Amazon', 'added again with no store: it stays where it was put');
});

test('"every week" products go on each week\'s list once', () => {
  const { ok, item } = house();
  const x = item('Seltzer', 'Costco', '', { everyWeek: true });
  assert.ok(row(ok('shop', {}), x), 'on this week\'s list as soon as it is marked');
  let v = ok('shop', { week: NEXT });
  const r = row(v, x);
  assert.ok(r, 'on next week\'s list when it is opened');
  ok('shopRow', { id: r.id, op: 'remove' });
  assert.ok(!row(ok('shop', { week: NEXT }), x), 'taken off for that week, it stays off');
  assert.strictEqual(ok('shop', {}).list.length, 1, 'no second copy this week');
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

test('renaming a store carries the name to products and to what is still to buy', () => {
  const { ok, item } = house();
  const x = item('Tuna', 'KolSave', 'Bingo');
  const y = item('Beans', 'Bingo', 'KolSave');
  ok('shopAdd', { item: x });
  const v = ok('saveStore', { oldName: 'KolSave', name: 'Kol Save', group: 'secondary' });
  assert.ok(v.stores.some((s) => s.name === 'Kol Save') && !v.stores.some((s) => s.name === 'KolSave'));
  assert.strictEqual(v.items.find((i) => i.id === x).store, 'Kol Save');
  assert.strictEqual(v.items.find((i) => i.id === y).backup, 'Kol Save');
  assert.strictEqual(row(v, x).store, 'Kol Save');
  const off = ok('saveStore', { oldName: 'Kol Save', name: 'Kol Save', group: 'secondary', active: false });
  assert.strictEqual(off.stores.find((s) => s.name === 'Kol Save').active, false);
});

test('a new product can go straight onto a week\'s list', () => {
  const { ok } = house();
  const v = ok('saveItem', { name: 'Challah', store: 'Bingo', category: 'Bread and wraps', addTo: THIS, quantity: '2' });
  assert.strictEqual(row(v, v.saved).quantity, '2');
  assert.strictEqual(row(v, v.saved).store, 'Bingo');
});

console.log('\n' + passed + ' checks passed');
