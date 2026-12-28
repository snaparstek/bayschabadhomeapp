// Checks of the children's program, stars, prizes, chores and the board and TV links in backend/Code.gs. Run: node tests/children.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
const MON = '2026-12-14T15:00:00Z';   // Monday in New York; the week runs Sunday Dec 13 to Shabbos Dec 19

function house(at = MON) {
  const app = load({ props: { PASSPHRASE: 'open sesame' } });
  app.at(at);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Maria', role: 'member', language: 'es' });
  const maria = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const people = app.sheets.People.rows, head = people[0];
  [['K1', 'Ari', '#B4236A', 1], ['K2', 'Bina', '#0B7A6E', 2]].forEach(([id, name, color, order]) => {
    const row = head.map(() => '');
    row[head.indexOf('id')] = id; row[head.indexOf('name')] = name; row[head.indexOf('child')] = 'yes'; row[head.indexOf('color')] = color; row[head.indexOf('order')] = order;
    people.push(row);
  });
  const as = (who) => (action, data) => app.post(Object.assign({ action, session: who.session }, data));
  const A = as(admin), M = as(maria);
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  return { app, A, M, ok };
}
const kid = (v, id) => v.children.find((k) => k.id === id);

test('only parents reach the program; a member is refused everything', () => {
  const { M } = house();
  ['kids', 'addChild', 'giveStar', 'takeStar', 'saveProgramItem', 'moveProgramItem', 'swapChores', 'savePrize', 'givePrize', 'setFocus', 'saveChild', 'makeDeviceLink', 'stopDeviceLink', 'setWelcome'].forEach((action) => {
    assert.strictEqual(M(action, { id: 'x', kind: 'board' }).error, 'forbidden', action);
  });
});

test('items are for some children, daily, weekly or once; a chore is for one child', () => {
  const { A, ok } = house();
  let v = ok(A('saveProgramItem', { title: 'Modeh Ani', part: 'chinuch', children: ['all'], often: 'daily', time: 'morning', points: 1, icon: '🙏' }));
  ok(A('saveProgramItem', { title: 'Brush teeth', titleEs: 'Cepillarse', part: 'hygiene', children: ['K1'], time: 'bedtime' }));
  ok(A('saveProgramItem', { title: 'Learn Shema by heart', part: 'chinuch', children: ['K2'], often: 'once', points: 10 }));
  v = ok(A('saveProgramItem', { title: 'Clear the table', part: 'chores', children: ['K2'], often: 'weekly', points: 2 }));
  assert.strictEqual(A('saveProgramItem', { title: 'Set the table', part: 'chores', children: ['all'] }).error, 'one_child');
  assert.strictEqual(A('saveProgramItem', { title: 'X', part: 'sports', children: ['K1'] }).error, 'bad_part');
  assert.strictEqual(A('saveProgramItem', { title: 'X', part: 'manners', children: ['K9'] }).error, 'bad_children');
  assert.strictEqual(A('saveProgramItem', { title: 'X', part: 'manners', children: ['K1'], points: 0 }).error, 'bad_points');
  assert.deepStrictEqual(kid(v, 'K1').items.map((x) => x.title), ['Modeh Ani', 'Brush teeth']);
  assert.deepStrictEqual(kid(v, 'K2').items.map((x) => x.title), ['Modeh Ani', 'Learn Shema by heart', 'Clear the table']);
});

test('a parent gives a star: daily for the day, weekly for the week, once for good; points add up toward prizes', () => {
  const { app, A, ok } = house();
  const daily = ok(A('saveProgramItem', { title: 'Modeh Ani', part: 'chinuch', children: ['all'], points: 2 })).saved;
  const weekly = ok(A('saveProgramItem', { title: 'Clear the table', part: 'chores', children: ['K1'], often: 'weekly', points: 3 })).saved;
  const once = ok(A('saveProgramItem', { title: 'Learn Shema', part: 'chinuch', children: ['K1'], often: 'once', points: 10 })).saved;
  ok(A('savePrize', { name: 'Ice cream', points: 5, icon: '🍦' }));
  ok(A('savePrize', { name: 'Bike', points: 50, icon: '🚲', children: ['K1'] }));
  let v = ok(A('giveStar', { child: 'K1', item: daily, date: '2026-12-14' }));
  ok(A('giveStar', { child: 'K1', item: daily, date: '2026-12-14' }));                 // twice is still one star
  v = ok(A('giveStar', { child: 'K1', item: weekly, date: '2026-12-14' }));
  let k = kid(v, 'K1');
  assert.strictEqual(k.total, 5);
  assert.deepStrictEqual(k.week, { stars: 2, points: 5 });
  assert.deepStrictEqual(k.reached.map((p) => p.name), ['Ice cream']);
  assert.deepStrictEqual([k.next.name, k.next.left], ['Bike', 45]);
  assert.strictEqual(kid(v, 'K2').next.name, 'Ice cream', 'the bike is not for her');
  v = ok(A('giveStar', { child: 'K1', item: once, date: '2026-12-14' }));
  assert.ok(kid(v, 'K1').items.find((x) => x.id === once).done, 'shown done on its day');
  app.at('2026-12-15T15:00:00Z');
  v = ok(A('kids', {}));
  k = kid(v, 'K1');
  assert.strictEqual(k.items.find((x) => x.id === daily).done, false, 'a new day, a new star to earn');
  assert.strictEqual(k.items.find((x) => x.id === weekly).done, true, 'the weekly chore is done for the week');
  assert.ok(!k.items.find((x) => x.id === once), 'a milestone reached before leaves the list');
  ok(A('takeStar', { child: 'K1', item: daily, date: '2026-12-14' }));
  assert.strictEqual(kid(ok(A('kids', {})), 'K1').total, 13);
  assert.strictEqual(A('giveStar', { child: 'K1', item: daily, date: '2026-12-16' }).error, 'bad_date', 'not ahead');
  assert.strictEqual(A('giveStar', { child: 'K2', item: weekly, date: '2026-12-15' }).error, 'no_such_item', 'not her chore');
  assert.strictEqual(ok(A('givePrize', { child: 'K1', prize: kid(v, 'K1').reached[0].id })).children[0].reached[0].given, true);
});

test('nothing is given on Shabbos; afterwards Shabbos can be filled in', () => {
  const { app, A, ok } = house('2026-12-19T16:00:00Z');                                 // Shabbos
  const daily = ok(A('saveProgramItem', { title: 'Modeh Ani', part: 'chinuch', children: ['all'] })).saved;
  assert.strictEqual(ok(A('kids', {})).off, 'shabbos');
  assert.strictEqual(A('giveStar', { child: 'K1', item: daily, date: '2026-12-19' }).error, 'rest_day');
  app.at('2026-12-20T15:00:00Z');
  const v = ok(A('giveStar', { child: 'K1', item: daily, date: '2026-12-19' }));
  assert.strictEqual(v.date, '2026-12-19');
  assert.strictEqual(kid(v, 'K1').items[0].done, true);
});

test('chores move up and down in a child\'s list, and two children can swap chores', () => {
  const { A, ok } = house();
  const a = ok(A('saveProgramItem', { title: 'Clear the table', part: 'chores', children: ['K1'] })).saved;
  const b = ok(A('saveProgramItem', { title: 'Feed the fish', part: 'chores', children: ['K1'] })).saved;
  const c = ok(A('saveProgramItem', { title: 'Sweep', part: 'chores', children: ['K2'] })).saved;
  let v = ok(A('moveProgramItem', { id: b, dir: -1 }));
  assert.deepStrictEqual(kid(v, 'K1').items.map((x) => x.title), ['Feed the fish', 'Clear the table']);
  v = ok(A('swapChores', { id: a, with: c }));
  assert.deepStrictEqual(kid(v, 'K1').items.map((x) => x.title), ['Feed the fish', 'Sweep']);
  assert.deepStrictEqual(kid(v, 'K2').items.map((x) => x.title), ['Clear the table']);
  v = ok(A('saveProgramItem', { id: b, title: 'Feed the fish', children: ['K2'] }));
  assert.deepStrictEqual(kid(v, 'K2').items.map((x) => x.title).sort(), ['Clear the table', 'Feed the fish'], 'moved to her');
  assert.deepStrictEqual(kid(v, 'K1').items.map((x) => x.title), ['Sweep']);
});

test('the board and TV links: shown once, one of each, look only; a new link shuts the old one', () => {
  const { app, A, ok } = house();
  ok(A('saveProgramItem', { title: 'Modeh Ani', part: 'chinuch', children: ['all'] }));
  ok(A('setFocus', { focus: 'Kibbud av vaem' }));
  ok(A('saveChild', { id: 'K1', photo: 'data:image/jpeg;base64,AAAA' }));
  const added = ok(A('addChild', { name: 'Chaim', color: '#1F5FCC' }));
  assert.deepStrictEqual(added.children.map((k) => k.name), ['Ari', 'Bina', 'Chaim'], 'a new child comes last');
  assert.strictEqual(A('addChild', { name: 'chaim' }).error, 'child_exists');
  assert.strictEqual(A('saveChild', { id: 'K1', photo: 'https://example.com/x.png' }).error, 'bad_photo');
  const board = ok(A('makeDeviceLink', { kind: 'board' }));
  assert.ok(/^[0-9a-f]{64}$/.test(board.key));
  assert.ok(!JSON.stringify(app.props).includes(board.key), 'only a scrambled value is kept');
  const v = ok(app.post({ action: 'board', device: board.key }));
  assert.strictEqual(v.kind, 'board');
  assert.strictEqual(v.focus, 'Kibbud av vaem');
  assert.strictEqual(v.children[0].photo, 'data:image/jpeg;base64,AAAA');
  assert.ok(!('program' in v) && !('prizes' in v) && !('tonight' in v), 'the board gets only the lists');
  ['giveStar', 'kids', 'people', 'shop'].forEach((action) => assert.strictEqual(app.post({ action, device: board.key, session: board.key }).error, 'signed_out', action));
  const again = ok(A('makeDeviceLink', { kind: 'board' }));
  assert.strictEqual(app.post({ action: 'board', device: board.key }).error, 'bad_key');
  ok(app.post({ action: 'board', device: again.key }));
  const tv = ok(A('makeDeviceLink', { kind: 'tv' }));
  ok(A('setWelcome', { welcome: 'Good Shabbos and welcome!' }));
  ok(A('saveDish', { name: 'Chicken soup' }));
  const soup = ok(A('kitchen', {})).dishes[0].id;
  ok(A('addToMenu', { date: '2026-12-14', meal: 'supper', dish: soup }));
  const t = ok(app.post({ action: 'board', device: tv.key }));
  assert.deepStrictEqual(t.tonight.map((d) => d.name), ['Chicken soup']);
  assert.strictEqual(t.welcome, 'Good Shabbos and welcome!');
  ok(app.post({ action: 'board', device: again.key }));
  const links = ok(A('stopDeviceLink', { kind: 'tv' })).links;
  assert.deepStrictEqual(links, { board: true, tv: false });
  assert.strictEqual(app.post({ action: 'board', device: tv.key }).error, 'bad_key');
});

console.log(passed + ' checks passed');
