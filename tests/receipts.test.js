// Checks of receipts in backend/Code.gs: a picture read into lines, kept after a look, and the prices it gives the list. Run: node tests/receipts.test.js
const assert = require('assert');
const { load } = require('./mock-google');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';

function house(options = {}) {
  const app = load(Object.assign(options, { props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'test', UPLOADS_FOLDER_ID: 'f' } }));
  app.at('2026-12-14T15:00:00Z');
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Maria', role: 'member', language: 'es' });
  const maria = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const as = (who) => (action, data) => app.post(Object.assign({ action, session: who.session }, data));
  const A = as(admin), M = as(maria);
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  ok(A('saveStore', { name: 'Corner Market', group: 'main' }));
  const carrots = ok(A('saveItem', { name: 'Carrots', store: 'Corner Market', category: 'Produce', quantity: '1 bag' })).saved;
  const fish = ok(A('saveItem', { name: 'Fish', store: '', category: 'Meat and fish' })).saved;
  options.seen = JSON.stringify({ store: 'corner market', total: 31.5, tax: 0.5, lines: [
    { text: '2 CARROTS BAG @ 1/$2.50', quantity: 2, amount: 5, id: carrots, name: '' },
    { text: 'FISH FILLET', quantity: 1, amount: 12, id: fish, name: '' }, { text: 'FISH FILLET', quantity: 1, amount: 13, id: fish, name: '' },
    { text: 'CHOC CUPS', quantity: 1, amount: 1, id: '', name: 'Chocolate cups' }, { text: 'NO PRICE', quantity: 1, amount: 'x', id: '', name: 'Nothing' }] });
  return { app, A, M, ok, carrots, fish, options };
}

test('a picture of a receipt is read into its lines, and reading it keeps nothing', () => {
  const { A, ok, carrots, fish } = house();
  ok(A('shopAdd', { item: carrots }));
  const r = ok(A('readReceipt', { image: JPEG }));
  assert.deepStrictEqual([r.store, r.total, r.tax, r.today, r.lines.length], ['Corner Market', 31.5, 0.5, '2026-12-14', 4]);
  assert.deepStrictEqual(r.lines.map((l) => [l.item === carrots, l.item === fish, l.name, l.quantity, l.amount, l.onList]),
    [[true, false, 'Carrots', 2, 5, true], [false, true, 'Fish', 1, 12, false], [false, true, 'Fish', 1, 13, false], [false, false, 'Chocolate cups', 1, 1, false]]);
  assert.deepStrictEqual(ok(A('receipts', {})).list, []); assert.deepStrictEqual(ok(A('shop', {})).prices, {});
  assert.strictEqual(A('readReceipt', { image: 'https://example.com/x.jpg' }).error, 'bad_photo');
});

test('saved, it ticks the list, makes the new product, and gives each product its price', () => {
  const { A, ok, carrots, fish } = house();
  ok(A('shopAdd', { item: carrots }));
  const r = ok(A('readReceipt', { image: JPEG }));
  r.lines[3].product = true;
  const v = ok(A('saveReceipt', { file: r.file, store: r.store, date: r.today, total: r.total, tax: r.tax, lines: r.lines }));
  assert.strictEqual(v.bought, 1); assert.strictEqual(v.list.find((x) => x.item === carrots).bought, true);
  const cups = v.items.find((x) => x.name === 'Chocolate cups'); assert.ok(cups); assert.strictEqual(cups.store, 'Corner Market');
  assert.strictEqual(v.items.find((x) => x.id === fish).store, 'Corner Market', 'a product with no store takes the receipt\'s');
  assert.deepStrictEqual(v.prices[carrots], { each: 2.5, date: '2026-12-14', store: 'Corner Market' });
  assert.deepStrictEqual(v.prices[fish].each, 12.5, 'two lines of one product: the average'); assert.strictEqual(v.prices[cups.id].each, 1);
  const all = ok(A('receipts', {})); assert.deepStrictEqual([all.list.length, all.spent, all.list[0].store, all.list[0].total, all.list[0].items, all.list[0].by], [1, 31.5, 'Corner Market', 31.5, 5, 'Admin One']);
  const one = ok(A('receipt', { id: v.saved })); assert.deepStrictEqual(one.lines.map((l) => [l.name, l.quantity, l.amount]), [['Carrots', 2, 5], ['Fish', 1, 12], ['Fish', 1, 13], ['Chocolate cups', 1, 1]]);
  assert.strictEqual(one.lines[0].text, '2 CARROTS BAG @ 1/$2.50'); assert.ok(one.photo);
});

test('a line can be kept without becoming a product; the date can be an earlier day; the newest receipt sets the price', () => {
  const { app, A, ok, carrots } = house();
  const r = ok(A('readReceipt', { image: JPEG })); r.lines[3].product = false;
  const v = ok(A('saveReceipt', { store: 'A shop not listed', date: '2026-12-10', total: '31.50', lines: r.lines }));
  assert.ok(!v.items.some((x) => x.name === 'Chocolate cups')); assert.strictEqual(ok(A('receipt', { id: v.saved })).lines[3].name, 'CHOC CUPS');
  app.at('2026-12-16T15:00:00Z');
  const w = ok(A('saveReceipt', { store: 'Corner Market', date: '2026-12-16', total: 6, lines: [{ text: 'CARROTS', item: carrots, quantity: 2, amount: 6 }] }));
  assert.deepStrictEqual(w.prices[carrots], { each: 3, date: '2026-12-16', store: 'Corner Market' });
  assert.deepStrictEqual(ok(A('receipts', {})).list.map((x) => x.date), ['2026-12-16', '2026-12-10']);
  assert.deepStrictEqual(ok(A('removeReceipt', { id: w.saved })).list.map((x) => x.date), ['2026-12-10']);
  assert.strictEqual(ok(A('shop', {})).prices[carrots].each, 2.5, 'taken out, the price goes back'); assert.strictEqual(A('receipt', { id: w.saved }).error, 'no_such_row');
});

test('what cannot be right is refused, and a formula in a name is kept as plain words', () => {
  const { A, ok, carrots } = house();
  const good = { store: 'Corner Market', date: '2026-12-14', total: 5, lines: [{ text: '=1+1', item: carrots, quantity: 1, amount: 5 }] };
  const bad = (change, error) => assert.strictEqual(A('saveReceipt', Object.assign({}, good, change)).error, error, JSON.stringify(change));
  bad({ lines: [] }, 'empty_list'); bad({ store: ' ' }, 'bad_store'); bad({ date: '2026-12-15' }, 'bad_date'); bad({ date: 'today' }, 'bad_date'); bad({ total: 'a lot' }, 'bad_amount');
  bad({ lines: [{ item: carrots, quantity: 0, amount: 5 }] }, 'bad_amount'); bad({ lines: [{ item: carrots, quantity: 1, amount: -5 }] }, 'bad_amount');
  const v = ok(A('saveReceipt', good)); assert.strictEqual(ok(A('receipt', { id: v.saved })).lines[0].text, '=1+1');   // plain_ keeps it as text in the Sheet
});

test('only admins reach receipts and prices', () => {
  const { M } = house();
  ['readReceipt', 'saveReceipt', 'receipts', 'receipt', 'removeReceipt', 'shop'].forEach((action) => assert.strictEqual(M(action, { id: 'x', image: JPEG }).error, 'forbidden', action));
});

console.log(passed + ' checks passed');
