// Checks of dishes, the menu feeding the shopping list, menu templates and staples in backend/Code.gs. Run: node tests/kitchen.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
const MON = '2026-12-14T15:00:00Z';   // Monday in New York; the week runs Sunday Dec 13 to Shabbos Dec 19

function house(options = {}) {
  const app = load(Object.assign(options, { props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'test', UPLOADS_FOLDER_ID: 'f' } }));
  app.at(MON);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Maria', role: 'member', language: 'es' });
  const maria = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const as = (who) => (action, data) => app.post(Object.assign({ action, session: who.session }, data));
  const q = app.post({ action: 'addPerson', session: admin.session, name: 'Admin Two', role: 'admin', language: 'en' });
  const two = app.post({ action: 'setpin', key: q.key, pin: '6180' });
  const A = as(admin), M = as(maria), B = as(two), ids = { admin: admin.me.id, maria: maria.me.id, two: two.me.id };
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  ok(A('saveStore', { name: 'Bingo', group: 'main' }));
  ok(A('saveStore', { name: 'Empire Kosher', group: 'meat' }));
  const carrots = ok(A('saveItem', { name: 'Carrots', store: 'Bingo', category: 'Produce', quantity: '1 bag' })).saved;
  const chicken = ok(A('saveItem', { name: 'Chicken', store: 'Empire Kosher', category: 'Meat and fish' })).saved;
  return { app, A, B, M, ids, ok, carrots, chicken };
}
const line = (shop, item) => shop.list.find((r) => r.item === item);

test('only admins reach the kitchen', () => {
  const { M } = house();
  ['kitchen', 'editTemplate', 'dayToTemplate', 'doTomorrow', 'setTurn', 'confirmMenu', 'saveDish', 'addToMenu', 'removeFromMenu', 'saveTemplate', 'useTemplate', 'removeTemplate', 'setStaple'].forEach((action) => {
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

// ---- the menu that comes round, preparation, pictures and groceries (build 29)
const JPEG = 'data:image/jpeg;base64,' + Buffer.from('a picture').toString('base64');
function rotation(options) {
  const h = house(options), { A, ok, chicken } = h, ids = h.ids;
  const dish = (name, course, meals, extra) => ok(A('saveDish', Object.assign({ name, course, meals }, extra))).saved;
  h.burgers = dish('Hamburgers', 'main', ['supper'], { ingredients: [{ name: 'Ground beef', quantity: '2 lb' }], preps: [{ titleEn: 'Shape the burgers', titleEs: 'Formar las hamburguesas', days: 3, owners: [ids.maria] }] });
  h.schnitzel = dish('Schnitzel', 'main', ['supper'], { ingredients: [{ item: chicken }], preps: [{ titleEn: 'Take the chicken out to defrost', days: 1, owners: [ids.admin, ids.two] }, { titleEn: 'Clean and cut the chicken', titleEs: 'Limpiar y cortar el pollo', days: 0, owners: [ids.maria] }] });
  h.salmon = dish('Salmon', 'main', ['supper'], { ingredients: [{ name: 'Salmon' }] });
  h.rice = dish('Rice', 'side', ['supper'], { ingredients: [{ name: 'Rice' }] });
  h.potatoes = dish('Sweet potatoes', 'side', ['supper'], { ingredients: [{ name: 'Sweet potatoes' }], preps: [{ titleEn: 'Cut the sweet potatoes into squares', titleEs: 'Cortar las batatas en cuadritos', days: 0, owners: [ids.maria] }] });
  // two week templates: A has burgers on Sunday and schnitzel with rice on Tuesday; B has salmon on Tuesday
  const week = (name, lines) => {
    lines.forEach(([d, m, x]) => ok(A('addToMenu', { date: d, meal: m, dish: x })));
    const id = ok(A('saveTemplate', { week: '2026-12-13', name })).savedTemplate;
    ok(A('kitchen', { week: '2026-12-13' })).menu.forEach((m) => ok(A('removeFromMenu', { id: m.id })));
    return id;
  };
  h.weekA = week('Week 1', [['2026-12-13', 'supper', h.burgers], ['2026-12-15', 'supper', h.schnitzel], ['2026-12-15', 'supper', h.rice]]);
  h.weekB = week('Week 2', [['2026-12-15', 'supper', h.salmon]]);
  ok(A('setTurn', { id: h.weekA, on: true })); ok(A('setTurn', { id: h.weekB, on: true }));
  return h;
}
const names = (view) => { const by = {}; view.dishes.forEach((d) => { by[d.id] = d.name; }); return view.menu.map((m) => m.date.slice(5) + ' ' + by[m.dish] + (m.proposed ? '?' : '')).sort(); };

test('two week templates come round every two weeks, laid out by themselves and waiting for a yes', () => {
  const { app, A, ok } = rotation();
  assert.deepStrictEqual(names(ok(A('kitchen', { week: '2026-12-13' }))), [], 'the rotation starts next week');
  assert.deepStrictEqual(names(ok(A('kitchen', { week: '2026-12-20' }))), ['12-20 Hamburgers?', '12-22 Rice?', '12-22 Schnitzel?']);
  assert.strictEqual(ok(A('shop', {})).list.length, 0, 'nothing is on the list before the yes');
  app.at('2026-12-21T15:00:00Z'); assert.deepStrictEqual(names(ok(A('kitchen', { week: '2026-12-27' }))), ['12-29 Salmon?']);
  app.at('2026-12-28T15:00:00Z'); assert.deepStrictEqual(names(ok(A('kitchen', { week: '2027-01-03' }))), ['01-03 Hamburgers?', '01-05 Rice?', '01-05 Schnitzel?']);
  assert.strictEqual(names(ok(A('kitchen', { week: '2027-01-03' }))).length, 3, 'once only');
});

test('the yes puts what the dishes need on the list; a swap changes the list with it', () => {
  const { A, ok, chicken, salmon, schnitzel } = rotation();
  const k = ok(A('kitchen', { week: '2026-12-20' })), name = (id) => k.items.find((x) => x.id === id).name;
  const added = ok(A('confirmMenu', { week: '2026-12-20' })).added.map(name).sort();
  assert.deepStrictEqual(added, ['Chicken', 'Ground beef', 'Rice']);
  assert.strictEqual(A('confirmMenu', { week: '2026-12-20' }).error, 'empty_menu');
  const row = ok(A('kitchen', { week: '2026-12-20' })).menu.find((m) => m.dish === schnitzel);
  const after = ok(A('swapMenu', { id: row.id, dish: salmon }));
  assert.deepStrictEqual(names(after), ['12-20 Hamburgers', '12-22 Rice', '12-22 Salmon']);
  const list = ok(A('shop', {})).list.map((r) => name(r.item)).sort();
  assert.deepStrictEqual(list, ['Ground beef', 'Rice', 'Salmon'], 'the chicken left with the schnitzel');
  assert.ok(!list.includes(name(chicken)));
});

test('a swap or an added side before the yes changes the menu only', () => {
  const { A, ok, salmon, schnitzel, potatoes } = rotation();
  const row = ok(A('kitchen', { week: '2026-12-20' })).menu.find((m) => m.dish === schnitzel);
  ok(A('swapMenu', { id: row.id, dish: salmon }));
  assert.deepStrictEqual(names(ok(A('addToMenu', { date: '2026-12-22', meal: 'supper', dish: potatoes, week: '2026-12-20' }))), ['12-20 Hamburgers?', '12-22 Rice?', '12-22 Salmon?', '12-22 Sweet potatoes?']);
  assert.strictEqual(ok(A('shop', {})).list.length, 0);
});

test('another week template takes the place of a week that still waits', () => {
  const { A, ok, weekB } = rotation();
  assert.deepStrictEqual(names(ok(A('useTemplate', { id: weekB, week: '2026-12-20' }))), ['12-22 Salmon?']);
});

test('preparation comes up by itself: Sunday\'s before the yes, the rest after it, each on its person\'s day', () => {
  const { app, A, B, M, ok } = rotation();
  app.at('2026-12-17T15:00:00Z');                                              // Thursday; Sunday's burgers are shaped today
  ok(A('day', {}));
  const maria = () => ok(M('day', {})).tasks.map((x) => x.date.slice(5) + ' ' + x.title);
  assert.deepStrictEqual(maria(), ['12-17 Formar las hamburguesas']);
  assert.deepStrictEqual(ok(M('day', {})).tasks[0].dish, { name: 'Hamburgers', date: '2026-12-20', meal: 'supper' });
  ok(A('confirmMenu', { week: '2026-12-20' }));
  app.at('2026-12-20T15:00:00Z');
  assert.deepStrictEqual(maria(), ['12-22 Limpiar y cortar el pollo']);
  const mine = (who) => ok(who('day', {})).tasks.map((x) => x.date.slice(5) + ' ' + x.title);
  assert.deepStrictEqual(mine(A), ['12-21 Take the chicken out to defrost']); assert.deepStrictEqual(mine(B), mine(A));
  assert.deepStrictEqual(ok(A('day', {})).tasks[0].products.map((x) => x.name), ['Chicken'], 'the product it speaks of is shown with it');
  const row = ok(A('day', {})).tasks[0]; ok(A('done', { id: row.id, done: true }));
  assert.strictEqual(ok(B('day', {})).tasks[0].status, 'done', 'one tick finishes it for both');
  assert.strictEqual(ok(A('tasks', {})).tasks.length, 0, 'preparation is kept with the dish, not in the task library');
});

test('a dish that is swapped off takes its open preparation with it, and a day off moves it to the day before', () => {
  const { app, A, M, ok, schnitzel, potatoes, salmon, ids } = rotation();
  app.at('2026-12-18T15:00:00Z'); ok(A('kitchen', {})); ok(A('confirmMenu', { week: '2026-12-20' }));
  assert.deepStrictEqual(ok(M('day', {})).tasks.map((x) => x.date.slice(5) + ' ' + x.title), ['12-18 Formar las hamburguesas'], 'Thursday has passed: on Friday, before the supper');
  app.at('2026-12-20T15:00:00Z');
  const maria = () => ok(M('day', {})).tasks.map((x) => x.date.slice(5) + ' ' + x.title);
  assert.deepStrictEqual(maria(), ['12-22 Limpiar y cortar el pollo']);
  const row = ok(A('kitchen', { week: '2026-12-20' })).menu.find((m) => m.dish === schnitzel);
  ok(A('swapMenu', { id: row.id, dish: salmon }));
  assert.deepStrictEqual(maria(), []);
  ok(A('addTimeOff', { member: ids.maria, from: '2026-12-23', to: '2026-12-23', type: 'vacation', paid: true }));
  ok(A('addToMenu', { date: '2026-12-23', meal: 'supper', dish: potatoes }));
  assert.deepStrictEqual(maria(), ['12-22 Cortar las batatas en cuadritos']);
});

test('My day shows today\'s meals and tomorrow\'s supper once the menu is confirmed, and asks when it is not', () => {
  const { app, A, B, M, ok, ids } = rotation();
  assert.strictEqual(ok(A('day', {})).menu.ask, '', 'on Monday next week is not asked about yet');
  app.at('2026-12-16T15:00:00Z');
  assert.strictEqual(ok(A('day', {})).menu.ask, '2026-12-20'); assert.strictEqual(ok(M('day', {})).menu, undefined);
  ok(A('confirmMenu', { week: '2026-12-20' }));
  app.at('2026-12-21T15:00:00Z');
  const menu = ok(A('day', {})).menu;
  assert.deepStrictEqual([menu.today, menu.tomorrow.map((x) => x.name).sort(), menu.ask], [[], ['Rice', 'Schnitzel'], '']);
  app.sheets.Settings.appendRow(['menu shown to', ids.admin]);
  assert.ok(ok(A('day', {})).menu); assert.ok(!ok(B('day', {})).menu, 'only whoever has the menu sees it');
});

test('what a dish needs is a staple; a dish keeps its preparation when it is saved without it', () => {
  const { A, ok, schnitzel, chicken } = rotation();
  assert.strictEqual(ok(A('kitchen', {})).items.find((x) => x.id === chicken).staple, true);
  const d = ok(A('saveDish', { id: schnitzel, name: 'Schnitzel' })).dishes.find((x) => x.id === schnitzel);
  assert.strictEqual(d.preps.length, 2);
  const e = ok(A('saveDish', { id: schnitzel, name: 'Schnitzel', preps: d.preps.slice(0, 1) })).dishes.find((x) => x.id === schnitzel);
  assert.deepStrictEqual(e.preps.map((x) => x.titleEn), ['Take the chicken out to defrost']);
  assert.strictEqual(A('saveDish', { id: schnitzel, name: 'Schnitzel', preps: [{ titleEn: 'x', days: 1, owners: ['nobody'] }] }).error, 'bad_prep');
});

test('a product has a picture, kept apart from the lists; members can see it but not change it', () => {
  const { A, M, ok, chicken } = house();
  const v = ok(A('savePicture', { item: chicken, picture: JPEG })).pic;
  assert.ok(v); assert.strictEqual(ok(A('shop', {})).items.find((x) => x.id === chicken).pic, v);
  assert.strictEqual(ok(M('pictures', { ids: [chicken] })).pictures[chicken], JPEG);
  assert.strictEqual(M('savePicture', { item: chicken, picture: '' }).error, 'forbidden');
  assert.strictEqual(A('savePicture', { item: chicken, picture: 'https://example.com/x.jpg' }).error, 'bad_photo');
  ok(A('savePicture', { item: chicken, picture: '' }));
  assert.strictEqual(ok(A('shop', {})).items.find((x) => x.id === chicken).pic, ''); assert.deepStrictEqual(ok(A('pictures', { ids: [chicken] })).pictures, {});
});

test('a picture of the groceries ticks off the list and tells the helper what to do, and it is remembered', () => {
  const options = {}; const { app, A, M, ok, chicken, carrots } = house(options);
  options.seen = JSON.stringify({ found: [{ id: carrots, name: '' }, { id: '', name: 'Corn chips' }, { id: 'made-up', name: 'chicken' }] });
  ok(A('shopAdd', { item: carrots }));
  const r = ok(A('readBought', { image: JPEG }));
  assert.deepStrictEqual(r.found.map((f) => [f.item === carrots, f.item === chicken, f.name, f.onList]), [[true, false, 'Carrots', true], [false, false, 'Corn chips', false], [false, true, 'Chicken', false]]);
  assert.strictEqual(r.helper, 'Maria'); assert.strictEqual(r.days[0], '2026-12-14');
  assert.strictEqual(ok(A('shop', {})).list.length, 1, 'reading it changes nothing');
  const done = ok(A('putAway', { date: r.days[1], items: [{ item: carrots, home: 'cut' }, { name: 'Corn chips', home: 'bag' }, { item: chicken, home: '' }] }));
  assert.deepStrictEqual([done.bought, done.jobs], [1, 2]);
  const tasks = ok(M('day', {})).tasks;
  assert.deepStrictEqual(tasks.map((x) => [x.date, x.title, x.products.map((y) => y.name)]).sort(), [['2026-12-15', 'Lavar y cortar', ['Carrots']], ['2026-12-15', 'Poner en bolsitas para merienda', ['Corn chips']]]);
  assert.strictEqual(ok(A('readBought', { image: JPEG })).found.find((f) => f.name === 'Corn chips').home, 'bag');
  assert.strictEqual(M('readBought', { image: JPEG }).error, 'forbidden'); assert.strictEqual(A('putAway', { date: '2026-12-19', items: [{ item: carrots }] }).error, 'bad_date');
});

// ---- weeks ahead, editing a template, a whole day swiped (build 30)
const week = (A, ok, w) => names(ok(A('kitchen', { week: w })));

test('the weeks ahead are filled in from the templates in turn, eight of them, and only this week or next can be confirmed', () => {
  const { A, ok, app, weekA } = rotation();
  assert.deepStrictEqual(week(A, ok, '2026-12-27'), ['12-29 Salmon?']);
  assert.deepStrictEqual(week(A, ok, '2027-01-03'), ['01-03 Hamburgers?', '01-05 Rice?', '01-05 Schnitzel?']);
  assert.deepStrictEqual(week(A, ok, '2027-02-07'), ['02-09 Salmon?']);
  assert.deepStrictEqual(week(A, ok, '2027-02-14'), [], 'the ninth week is not there yet');
  const k = ok(A('kitchen', {}));
  assert.strictEqual(k.all.filter((m) => m.proposed).length, 3 * 4 + 1 * 4, 'every week comes in one answer'); assert.strictEqual(k.templateOf['2027-01-03'], weekA);
  assert.strictEqual(A('confirmMenu', { week: '2026-12-27' }).error, 'not_now');
  ok(A('confirmMenu', { week: '2026-12-20' }));
  app.at('2026-12-21T15:00:00Z'); assert.deepStrictEqual(week(A, ok, '2027-02-14'), ['02-14 Hamburgers?', '02-16 Rice?', '02-16 Schnitzel?']);
});

test('a template is changed by itself, and the weeks that still follow it change too; days changed by hand and confirmed weeks do not', () => {
  const { A, ok, weekA, schnitzel, salmon, potatoes, rice, burgers } = rotation();
  ok(A('confirmMenu', { week: '2026-12-20' }));
  const tue = ok(A('kitchen', { week: '2027-01-03' })).menu.find((m) => m.dish === schnitzel);
  ok(A('swapMenu', { id: tue.id, dish: burgers }));                                                  // January 5, by hand
  ok(A('editTemplate', { id: weekA, op: 'swap', day: 2, meal: 'supper', dish: schnitzel, to: salmon }));
  const v = ok(A('editTemplate', { id: weekA, op: 'add', day: 2, meal: 'supper', dish: potatoes }));
  assert.deepStrictEqual(v.templates.find((x) => x.id === weekA).rows.filter((r) => r.day === 2).map((r) => r.dish).sort(), [salmon, rice, potatoes].sort());
  assert.deepStrictEqual(week(A, ok, '2026-12-20'), ['12-20 Hamburgers', '12-22 Rice', '12-22 Schnitzel'], 'confirmed: stays');
  assert.deepStrictEqual(week(A, ok, '2027-01-03'), ['01-03 Hamburgers?', '01-05 Hamburgers?', '01-05 Rice?'], 'changed by hand: stays');
  assert.deepStrictEqual(week(A, ok, '2027-01-17'), ['01-17 Hamburgers?', '01-19 Rice?', '01-19 Salmon?', '01-19 Sweet potatoes?'], 'follows');
  ok(A('editTemplate', { id: weekA, op: 'remove', day: 0, meal: 'supper', dish: burgers }));
  assert.deepStrictEqual(week(A, ok, '2027-01-17'), ['01-19 Rice?', '01-19 Salmon?', '01-19 Sweet potatoes?']);
  assert.strictEqual(ok(A('editTemplate', { id: weekA, op: 'name', name: 'Our first week' })).templates.find((x) => x.id === weekA).name, 'Our first week');
  assert.strictEqual(A('editTemplate', { id: weekA, op: 'swap', day: 2, meal: 'supper', dish: burgers, to: salmon }).error, 'no_such_row');
});

test('a third week put in the rotation changes the weeks ahead; taking it out changes them back', () => {
  const { A, ok, weekB, schnitzel, burgers } = rotation();
  ok(A('confirmMenu', { week: '2026-12-20' }));
  ok(A('addToMenu', { date: '2026-12-14', meal: 'supper', dish: burgers }));
  const c = ok(A('saveTemplate', { week: '2026-12-13', name: 'Week 3' })).savedTemplate;
  assert.deepStrictEqual(week(A, ok, '2027-01-03').length, 3);
  ok(A('setTurn', { id: c, on: true }));
  assert.deepStrictEqual(week(A, ok, '2026-12-27'), ['12-29 Salmon?']);
  assert.deepStrictEqual(week(A, ok, '2027-01-03'), ['01-04 Hamburgers?']);
  assert.deepStrictEqual(week(A, ok, '2027-01-10'), ['01-10 Hamburgers?', '01-12 Rice?', '01-12 Schnitzel?']);
  ok(A('setTurn', { id: c, on: false }));
  assert.deepStrictEqual(week(A, ok, '2027-01-03'), ['01-03 Hamburgers?', '01-05 Rice?', '01-05 Schnitzel?']);
  ok(A('removeTemplate', { id: weekB }));
  assert.deepStrictEqual(week(A, ok, '2026-12-27').length, 3, 'the one week that is left comes every week');
});

test('a whole day goes into a template: in place of what is there, or added to it', () => {
  const { A, ok, weekA, weekB, salmon, potatoes, burgers } = rotation();
  ok(A('addToMenu', { date: '2026-12-22', meal: 'supper', dish: potatoes }));
  const day = (v, id) => v.templates.find((x) => x.id === id).rows.filter((r) => r.day === 2).length;
  assert.strictEqual(day(ok(A('dayToTemplate', { id: weekB, date: '2026-12-22', add: true })), weekB), 4, 'salmon stays');
  const v = ok(A('dayToTemplate', { id: weekB, date: '2026-12-22' }));
  assert.strictEqual(day(v, weekB), 3); assert.ok(!v.templates.find((x) => x.id === weekB).rows.some((r) => r.dish === salmon));
  assert.strictEqual(day(ok(A('dayToTemplate', { id: weekA, date: '2026-12-22' })), weekA), 3);
  assert.deepStrictEqual(week(A, ok, '2026-12-27'), ['12-29 Rice?', '12-29 Schnitzel?', '12-29 Sweet potatoes?'], 'the weeks ahead follow');
  assert.strictEqual(A('dayToTemplate', { id: weekA, date: '2026-12-24' }).error, 'empty_menu'); assert.ok(burgers);
});

test('a day of this week trades places with tomorrow, and its preparation moves with it', () => {
  const { app, A, M, ok, ids, schnitzel, salmon, rice } = rotation();
  ok(A('confirmMenu', { week: '2026-12-20' })); ok(A('addToMenu', { date: '2026-12-24', meal: 'supper', dish: salmon })); ok(A('addToMenu', { date: '2026-12-24', meal: 'school lunch', dish: rice }));
  app.at('2026-12-22T15:00:00Z');                                              // Tuesday: tonight's schnitzel is put off
  const maria = () => ok(M('day', {})).tasks.filter((x) => x.dish).map((x) => x.date.slice(5) + ' ' + x.title);
  assert.deepStrictEqual(maria(), ['12-22 Limpiar y cortar el pollo']);
  const before = ok(A('shop', {})).list.map((r) => r.item).sort();
  const v = ok(A('doTomorrow', { date: '2026-12-22', meals: 'supper' }));
  assert.strictEqual(v.movedTo, '2026-12-23'); assert.deepStrictEqual(names(v), ['12-20 Hamburgers', '12-23 Rice', '12-23 Schnitzel', '12-24 Rice', '12-24 Salmon']);
  assert.deepStrictEqual(maria(), ['12-23 Limpiar y cortar el pollo']);
  assert.deepStrictEqual(ok(A('shop', {})).list.map((r) => r.item).sort(), before, 'the shopping list is the same');
  const w = ok(A('doTomorrow', { date: '2026-12-24', meals: 'supper' }));
  assert.deepStrictEqual(names(w), ['12-20 Hamburgers', '12-23 Salmon', '12-24 Rice', '12-24 Rice', '12-24 Schnitzel'], 'lunch stays, the suppers trade'); assert.ok(ids && schnitzel);
  assert.strictEqual(A('doTomorrow', { date: '2026-12-23', meals: 'supper' }).error, 'bad_date');
});

test('a day of another week is copied to tomorrow, in place of what was there; a Friday goes to Sunday', () => {
  const { app, A, ok, chicken, potatoes } = rotation();
  ok(A('addToMenu', { date: '2026-12-15', meal: 'supper', dish: potatoes }));
  const v = ok(A('doTomorrow', { date: '2026-12-22', meals: 'all', week: '2026-12-13' }));                  // next Tuesday's, for tomorrow
  assert.deepStrictEqual(names(v), ['12-15 Rice', '12-15 Schnitzel']); assert.ok(v.added.includes(chicken));
  assert.deepStrictEqual(week(A, ok, '2026-12-20'), ['12-20 Hamburgers?', '12-22 Rice?', '12-22 Schnitzel?'], 'next week keeps its own');
  const list = ok(A('shop', {})).list.map((r) => r.item); assert.ok(list.includes(chicken)); assert.strictEqual(list.length, 2, 'the sweet potatoes left the list');
  app.at('2026-12-18T15:00:00Z');
  assert.strictEqual(ok(A('kitchen', {})).nextDay, '2026-12-20'); assert.strictEqual(ok(A('doTomorrow', { date: '2026-12-15', meals: 'supper' })).movedTo, '2026-12-20');
});

test('preparation is laid out for this week and next only', () => {
  const { A, ok, app } = rotation();
  ok(A('day', {}));
  const far = app.sheets.Schedule.rows.slice(1).filter((r) => String(r[2]) > '2026-12-26');
  assert.strictEqual(far.length, 0, JSON.stringify(far));
});

console.log(passed + ' checks passed');
