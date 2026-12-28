// Checks of dishes, the menu feeding the shopping list, menu templates and staples in backend/Code.gs. Run: node tests/kitchen.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
const MON = '2026-12-14T15:00:00Z';   // Monday in New York; the week runs Sunday Dec 13 to Shabbos Dec 19

function house() {
  const app = load({ props: { PASSPHRASE: 'open sesame' } });
  app.at(MON);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Maria', role: 'member', language: 'es' });
  const maria = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const as = (who) => (action, data) => app.post(Object.assign({ action, session: who.session }, data));
  const A = as(admin), M = as(maria);
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  ok(A('saveStore', { name: 'Bingo', group: 'main' }));
  ok(A('saveStore', { name: 'Empire Kosher', group: 'meat' }));
  const carrots = ok(A('saveItem', { name: 'Carrots', store: 'Bingo', category: 'Produce', quantity: '1 bag' })).saved;
  const chicken = ok(A('saveItem', { name: 'Chicken', store: 'Empire Kosher', category: 'Meat and fish' })).saved;
  return { app, A, M, ok, carrots, chicken };
}
const line = (shop, item) => shop.list.find((r) => r.item === item);

test('only admins reach the kitchen', () => {
  const { M } = house();
  ['kitchen', 'saveDish', 'addToMenu', 'removeFromMenu', 'saveTemplate', 'useTemplate', 'removeTemplate', 'setStaple'].forEach((action) => {
    assert.strictEqual(M(action, { name: 'x', id: 'x' }).error, 'forbidden', action);
  });
});

test('a dish keeps its ingredients; a new ingredient becomes a product with no store', () => {
  const { A, ok, carrots, chicken } = house();
  const k = ok(A('saveDish', { name: 'Chicken soup', nameEs: 'Sopa de pollo', course: 'soup', meals: ['friday night', 'supper'],
    ingredients: [{ item: carrots, quantity: '3' }, { item: chicken, quantity: '2 lb' }, { name: 'Dill', quantity: '1 bunch' }, { item: carrots }] }));
  const soup = k.dishes.find((d) => d.id === k.saved);
  assert.deepStrictEqual(soup.meals, ['friday night', 'supper']);
  assert.strictEqual(soup.ingredients.length, 3, 'the same product once');
  const dill = k.items.find((x) => x.name === 'Dill');
  assert.ok(dill && !dill.store, 'Dill is a new product with no store');
  assert.strictEqual(A('saveDish', { name: 'chicken soup' }).error, 'dish_exists');
  assert.strictEqual(A('saveDish', { name: 'X', course: 'drinks' }).error, 'bad_course');
  assert.strictEqual(A('saveDish', { name: 'X', meals: ['brunch'] }).error, 'bad_meal');
  const again = ok(A('saveDish', { id: soup.id, name: 'Chicken soup', notes: 'Lots of dill' })).dishes.find((d) => d.id === soup.id);
  assert.strictEqual(again.ingredients.length, 3, 'ingredients stay when not sent');
  assert.strictEqual(again.course, 'soup');
});

test('a dish on the menu puts its ingredients on the list at their main store; the menu shows what it added', () => {
  const { A, ok, carrots, chicken } = house();
  const soup = ok(A('saveDish', { name: 'Chicken soup', course: 'soup', ingredients: [{ item: carrots, quantity: '3' }, { item: chicken, quantity: '2 lb' }] })).saved;
  ok(A('shopAdd', { item: carrots }));                                            // carrots are on the list already
  const k = ok(A('addToMenu', { date: '2026-12-18', meal: 'friday night', dish: soup }));
  assert.deepStrictEqual(k.added, [chicken], 'only what was not on the list is added');
  assert.strictEqual(k.week, '2026-12-13');
  const m = k.menu.find((x) => x.dish === soup);
  assert.deepStrictEqual(m.added.sort(), [carrots, chicken].sort(), 'both are on the list for it');
  assert.strictEqual(ok(A('addToMenu', { date: '2026-12-18', meal: 'friday night', dish: soup })).already, true);
  const shop = ok(A('shop', {}));
  assert.strictEqual(shop.list.filter((r) => r.item === carrots).length, 1, 'carrots once');
  assert.strictEqual(line(shop, chicken).store, 'Empire Kosher');
  assert.strictEqual(line(shop, chicken).quantity, '2 lb');
  assert.deepStrictEqual(line(shop, chicken).dishes.map((d) => d.name), ['Chicken soup'], 'each line shows the dish it is for');
  assert.strictEqual(A('addToMenu', { date: '2026-12-18', meal: 'brunch', dish: soup }).error, 'bad_meal');
  assert.strictEqual(A('addToMenu', { date: 'soon', meal: 'supper', dish: soup }).error, 'bad_date');
});

test('taking a dish off takes off only what was there for it alone and is not bought', () => {
  const { A, ok, carrots, chicken } = house();
  const soup = ok(A('saveDish', { name: 'Chicken soup', ingredients: [{ item: carrots }, { item: chicken }] })).saved;
  const roast = ok(A('saveDish', { name: 'Roast chicken', ingredients: [{ item: chicken }] })).saved;
  ok(A('addToMenu', { date: '2026-12-18', meal: 'friday night', dish: soup }));
  const k = ok(A('addToMenu', { date: '2026-12-19', meal: 'shabbos lunch', dish: roast }));
  assert.deepStrictEqual(k.added, [], 'chicken is on the list already, for the soup');
  const soupLine = k.menu.find((x) => x.dish === soup).id;
  const after = ok(A('removeFromMenu', { id: soupLine }));
  assert.strictEqual(after.menu.length, 1);
  const shop = ok(A('shop', {}));
  assert.ok(!line(shop, carrots), 'carrots were only for the soup');
  assert.deepStrictEqual(line(shop, chicken).dishes.map((d) => d.name), ['Roast chicken'], 'chicken stays for the roast');
  ok(A('removeFromMenu', { id: after.menu[0].id }));
  assert.ok(!line(ok(A('shop', {})), chicken));
  ok(A('shopAdd', { item: carrots }));
  const salad = ok(A('saveDish', { name: 'Salad', ingredients: [{ item: carrots }] })).saved;
  const s = ok(A('addToMenu', { date: '2026-12-16', meal: 'supper', dish: salad }));
  ok(A('removeFromMenu', { id: s.menu.find((x) => x.dish === salad).id }));
  assert.ok(line(ok(A('shop', {})), carrots), 'what was put on the list by hand stays');
});

test('a week saved as a template is laid on another week, each dish on its day and meal', () => {
  const { A, ok, carrots, chicken } = house();
  const soup = ok(A('saveDish', { name: 'Chicken soup', ingredients: [{ item: carrots }, { item: chicken }] })).saved;
  const kugel = ok(A('saveDish', { name: 'Kugel', ingredients: [] })).saved;
  ok(A('addToMenu', { date: '2026-12-18', meal: 'friday night', dish: soup }));
  ok(A('addToMenu', { date: '2026-12-19', meal: 'shabbos lunch', dish: kugel }));
  assert.strictEqual(A('saveTemplate', { week: '2026-12-13' }).error, 'bad_name');
  assert.strictEqual(A('saveTemplate', { week: '2026-12-27', name: 'Empty' }).error, 'empty_menu');
  const t = ok(A('saveTemplate', { week: '2026-12-14', name: 'Shabbos' }));
  assert.strictEqual(t.templates.length, 1);
  assert.strictEqual(t.templates[0].lines, 2);
  ok(A('shopRow', { id: ok(A('shop', {})).list.find((r) => r.item === chicken).id, op: 'bought' }));
  const next = ok(A('useTemplate', { id: t.savedTemplate, week: '2026-12-20' }));
  assert.deepStrictEqual(next.menu.map((m) => m.date + ' ' + m.meal).sort(), ['2026-12-25 friday night', '2026-12-26 shabbos lunch']);
  assert.deepStrictEqual(next.added, [chicken], 'chicken was bought, so it goes on the list again; carrots are on it');
  assert.strictEqual(ok(A('useTemplate', { id: t.savedTemplate, week: '2026-12-20' })).menu.length, 2, 'used twice, nothing doubles');
  ok(A('saveTemplate', { id: t.savedTemplate, week: '2026-12-20' }));
  assert.strictEqual(ok(A('kitchen', {})).templates[0].lines, 2, 'saved again in place');
  assert.strictEqual(ok(A('removeTemplate', { id: t.savedTemplate })).templates.length, 0);
});

test('staples: marked with how many to keep and where; her report on a staple is a low report', () => {
  const { app, A, M, ok, carrots } = house();
  const k = ok(A('setStaple', { item: carrots, minimum: '2 bags', where: 'Fridge' }));
  const x = k.items.find((i) => i.id === carrots);
  assert.deepStrictEqual([x.staple, x.minimum, x.where], [true, '2 bags', 'Fridge']);
  assert.ok(ok(M('outOfItems', {})).items.find((i) => i.id === carrots).staple);
  ok(M('outOf', { item: carrots }));
  const rows = app.sheets.Shopping.rows, head = rows[0];
  assert.strictEqual(rows[rows.length - 1][head.indexOf('source')], 'low report');
  assert.ok(ok(A('kitchen', {})).onList.indexOf(carrots) > -1, 'asked for counts as on the list');
  assert.strictEqual(ok(A('setStaple', { item: carrots, staple: false })).items.find((i) => i.id === carrots).staple, false);
});

console.log(passed + ' checks passed');
