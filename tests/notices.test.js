// Checks of the notices an admin sends a person, in backend/Code.gs. Run: node tests/notices.test.js
const assert = require('assert');
const { load } = require('./mock-google');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }

function house(options = {}) {
  const app = load(Object.assign(options, { props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'test' } }));
  app.at('2026-12-14T15:00:00Z');                                                     // a Monday
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const add = (name, role, language, pin) => { const p = app.post({ action: 'addPerson', session: admin.session, name, role, language }); return app.post({ action: 'setpin', key: p.key, pin }); };
  const maria = add('Maria', 'member', 'es', '7359'), two = add('Admin Two', 'admin', 'en', '6180');
  const as = (p) => (action, data) => app.post(Object.assign({ action, session: p.session }, data));
  const A = as(admin), M = as(maria), B = as(two), ids = { admin: admin.me.id, maria: maria.me.id, two: two.me.id };
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  const mop = ok(A('saveTask', { titleEn: 'Mop the floor', titleEs: 'Trapear el piso', area: 'Home', category: 'Cleaning', frequency: 'daily', weight: 2, owner: ids.maria })).id;
  ok(A('day', {}));
  return { app, A, B, M, ids, ok, mop };
}

test('an admin tells a person about a task; it comes up for them, in their language, and the admins see when it was seen', () => {
  const { A, B, M, ids, ok, mop } = house();
  const sent = ok(A('notify', { to: ids.maria, task: mop })).sent;
  assert.deepStrictEqual([sent.length, sent[0].name, sent[0].title, sent[0].seen, sent[0].at], [1, 'Maria', 'Mop the floor', '', '2026-12-14 10:00']);
  const mine = ok(M('notices', {})).mine;
  assert.deepStrictEqual([mine.length, mine[0].kind, mine[0].title, mine[0].from], [1, 'notify', 'Trapear el piso', 'Admin One']); assert.ok(mine[0].row, 'today\'s row can be ticked from it');
  assert.strictEqual(ok(M('notices', {})).sent, undefined, 'a member does not see what was sent to others'); assert.deepStrictEqual(ok(B('notices', {})).mine, []);
  assert.deepStrictEqual(ok(M('noticeSeen', { id: mine[0].id })).mine, []);
  assert.strictEqual(ok(B('notices', {})).sent[0].seen, '2026-12-14 10:00');
});

test('ticking the task, from the notice or on the day, answers what was sent about it', () => {
  const { A, M, ids, ok, mop } = house();
  ok(A('notify', { to: ids.maria, task: mop })); ok(A('notify', { to: ids.maria, task: mop, kind: 'pin' }));
  const mine = ok(M('notices', {})).mine; assert.deepStrictEqual(mine.map((x) => x.kind), ['notify', 'pin']);
  ok(M('done', { id: mine[0].row, done: true }));
  assert.deepStrictEqual(ok(M('notices', {})).mine, []); assert.ok(ok(A('notices', {})).sent.every((x) => x.seen));
});

test('words typed for someone who reads Spanish are put into Spanish; if that fails they arrive as typed', () => {
  const { A, M, ids, ok } = house({ translated: 'Por favor cierra la puerta de atr\u00e1s' });
  ok(A('notify', { to: ids.maria, kind: 'pin', text: 'Please lock the back door' }));
  assert.strictEqual(ok(M('notices', {})).mine[0].text, 'Por favor cierra la puerta de atr\u00e1s'); assert.strictEqual(ok(A('notices', {})).sent[0].text, 'Please lock the back door');
  const h = house({ refuses: () => true });
  h.ok(h.A('notify', { to: h.ids.maria, text: 'Please lock the back door' })); assert.strictEqual(h.ok(h.M('notices', {})).mine[0].text, 'Please lock the back door');
  const same = house({ translated: 'NOT USED' }); same.ok(same.A('notify', { to: same.ids.two, text: 'Call the plumber' })); assert.strictEqual(same.ok(same.B('notices', {})).mine[0].text, 'Call the plumber');
});

test('sent twice before it is seen, a task\'s notice comes up once; an admin can take one back', () => {
  const { A, M, ids, ok, mop } = house();
  ok(A('notify', { to: ids.maria, task: mop })); ok(A('notify', { to: ids.maria, task: mop, text: 'Today please' }));
  const mine = ok(M('notices', {})).mine; assert.strictEqual(mine.length, 1);
  assert.deepStrictEqual(ok(A('noticeOff', { id: mine[0].id })).sent, []); assert.deepStrictEqual(ok(M('notices', {})).mine, []);
});

test('only admins send and take back, a person answers only their own, and nothing empty or unknown is sent', () => {
  const { A, B, M, ids, ok, mop } = house();
  assert.strictEqual(M('notify', { to: ids.admin, text: 'Hello' }).error, 'forbidden');
  const id = ok(A('notify', { to: ids.maria, task: mop })).sent[0].id;
  assert.strictEqual(M('noticeOff', { id }).error, 'forbidden'); assert.strictEqual(B('noticeSeen', { id }).error, 'no_such_row');
  assert.strictEqual(A('notify', { to: ids.maria }).error, 'bad_title'); assert.strictEqual(A('notify', { to: 'nobody', text: 'x' }).error, 'no_such_person');
  assert.strictEqual(A('notify', { to: ids.maria, task: 'T0' }).error, 'no_such_task'); assert.strictEqual(A('notify', { to: ids.admin, text: 'x' }).error, 'no_such_person');
  ok(A('notify', { to: ids.admin, kind: 'pin', text: '=1+1' })); assert.strictEqual(ok(A('notices', {})).mine[0].text, '=1+1', 'a pin on one\'s own day');
});

test('what was seen leaves the admins\' list after a day; a task that is switched off takes its notice with it', () => {
  const { app, A, M, ids, ok, mop } = house();
  ok(A('notify', { to: ids.maria, task: mop })); ok(M('noticeSeen', { id: ok(M('notices', {})).mine[0].id }));
  app.at('2026-12-15T15:00:00Z'); assert.strictEqual(ok(A('notices', {})).sent.length, 1);
  app.at('2026-12-16T15:00:00Z'); assert.strictEqual(ok(A('notices', {})).sent.length, 0);
  ok(A('notify', { to: ids.maria, task: mop })); ok(A('saveTask', { id: mop, titleEn: 'Mop the floor', area: 'Home', category: 'Cleaning', frequency: 'daily', weight: 2, owner: ids.maria, active: false }));
  assert.deepStrictEqual(ok(M('notices', {})).mine, []);
});

console.log(passed + ' checks passed');
