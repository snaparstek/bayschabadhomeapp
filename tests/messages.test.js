// Checks of email (tomorrow's list, the week, staff pay, not done, requests, store orders) and Google Calendar in backend/Code.gs.
// Run: node tests/messages.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }

function house(at = '2026-12-14T15:00:00Z') {   // Monday, 10 am in New York
  const app = load({ props: { PASSPHRASE: 'open sesame' } });
  app.at(at);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Maria', role: 'member', language: 'es' });
  const maria = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const as = (who) => (action, data) => app.post(Object.assign({ action, session: who.session }, data));
  const A = as(admin), M = as(maria);
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  ok(A('setContact', { id: admin.me.id, email: 'admin@example.com', channel: 'email' }));
  ok(A('setContact', { id: p.id, email: 'maria@example.com', channel: 'email' }));
  return { app, A, M, ok, adminId: admin.me.id, mariaId: p.id };
}

test('only admins set where messages go, send store orders and reach the order settings', () => {
  const { A, M } = house();
  ['setContact', 'contactOf', 'emailOrder', 'orderSettings', 'saveOrderSettings'].forEach((a) => assert.strictEqual(M(a, {}).error, 'forbidden', a));
  assert.strictEqual(A('setContact', { id: 'x', email: 'a@b.c' }).error, 'no_such_person');
});

test('in the evening each person gets tomorrow\'s list in their language; nothing goes out on Shabbos', () => {
  const { app, A, ok, mariaId } = house();
  ok(A('saveTask', { titleEn: 'Mop the floor', titleEs: 'Trapear el piso', area: 'Home', category: 'Cleaning', frequency: 'daily', weight: 2, owner: mariaId }));
  ok(A('day', {}));
  app.at('2026-12-15T01:30:00Z');   // Monday 8:30 pm
  app.ctx.messagesTick();
  const toMaria = app.mails.find((m) => m.to === 'maria@example.com');
  assert.strictEqual(toMaria.subject, 'Tu lista para mañana');
  assert.ok(toMaria.body.indexOf('Trapear el piso') > -1);
  const n = app.mails.length;
  app.ctx.messagesTick();
  assert.strictEqual(app.mails.length, n, 'once a day');
  app.at('2026-12-19T01:00:00Z');   // Friday 8 pm: Shabbos
  app.ctx.messagesTick();
  app.at('2026-12-19T20:00:00Z');   // Shabbos afternoon
  app.ctx.messagesTick();
  assert.strictEqual(app.mails.length, n, 'nothing on Shabbos');
  app.at('2026-12-20T03:30:00Z');   // Motzei Shabbos 10:30 pm
  app.ctx.messagesTick();
  assert.ok(app.mails.length > n, 'Sunday\'s list goes out after Shabbos');
});

test('Sunday morning: the week for everyone, and last week\'s staff pay for admins only', () => {
  const { app, A, M, ok, mariaId } = house();
  ok(A('setRate', { member: mariaId, rate: 20, from: '2026-12-01' }));
  ok(M('logHours', { date: '2026-12-14', hours: 4 }));
  app.at('2026-12-20T14:00:00Z');   // Sunday 9 am
  app.ctx.messagesTick();
  const toAdmin = app.mails.find((m) => m.to === 'admin@example.com' && m.subject === 'Your week');
  assert.ok(toAdmin.body.indexOf('Maria: 4 h · $80.00') > -1);
  const toMaria = app.mails.find((m) => m.to === 'maria@example.com' && m.subject === 'Tu semana');
  assert.ok(toMaria && toMaria.body.indexOf('$') < 0, 'she never sees pay');
});

test('a store that takes orders by email gets the items to buy there; they are marked ordered', () => {
  const { app, A, ok } = house();
  ok(A('saveStore', { name: 'KolSave', group: 'secondary' }));
  const milk = ok(A('saveItem', { name: 'Milk', store: 'KolSave', category: 'Dairy and eggs', quantity: '2' })).saved;
  ok(A('shopAdd', { item: milk }));
  assert.strictEqual(A('emailOrder', { store: 'KolSave' }).error, 'no_order_email');
  ok(A('saveOrderSettings', { store: 'KolSave', byEmail: true, email: 'orders@kolsave.example', subject: 'Order {date}', template: 'Hi,\n{items}\nThanks' }));
  assert.ok(ok(A('shop', {})).stores.find((s) => s.name === 'KolSave').byEmail);
  const v = ok(A('emailOrder', { store: 'KolSave' }));
  assert.strictEqual(v.ordered, 1);
  const mail = app.mails[app.mails.length - 1];
  assert.strictEqual(mail.to, 'orders@kolsave.example');
  assert.ok(mail.body.indexOf('- Milk · 2') > -1);
  assert.ok(!v.list.some((r) => r.item === milk), 'ordered items leave the list');
});

test('her "We\'re out of" request is emailed to the admins once', () => {
  const { app, A, M, ok } = house();
  ok(M('outOf', { text: 'Paper towels' }));
  app.ctx.messagesTick();
  app.ctx.messagesTick();
  assert.strictEqual(app.mails.filter((m) => m.subject === "Asked for: we're out of").length, 1);
});

test('appointments go into the person\'s calendar and come out when done or removed', () => {
  const { app, A, ok, adminId } = house();
  const r = ok(A('saveRecord', { kind: 'appointments', values: { title: 'Dentist', about: 'Levi', date: '2026-12-16', time: '15:30', owner: adminId, status: 'booked' } }));
  assert.strictEqual(app.calendar.length, 1);
  assert.deepStrictEqual([app.calendar[0].cal, app.calendar[0].title], ['admin@example.com', 'Dentist · Levi']);
  ok(A('saveRecord', { kind: 'appointments', id: r.saved, values: { time: '16:00' } }));
  assert.deepStrictEqual(app.calendar.map((e) => e.deleted), [true, false], 'changed: the old event goes, a new one comes');
  ok(A('recordDone', { kind: 'appointments', id: r.saved }));
  assert.ok(app.calendar.every((e) => e.deleted));
  ok(A('saveEvent', { name: 'Chanukah party', date: '2026-12-27' }));
  assert.strictEqual(app.calendar[app.calendar.length - 1].title, 'Chanukah party');
});

console.log(passed + ' checks passed');
