// Checks of the house and family lists (appointments, returns, important dates, school calendar, renewals, contacts, house manual)
// in backend/Code.gs. Run: node tests/family.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
const MON = '2026-12-14T15:00:00Z';   // Monday in New York

function house(at = MON) {
  const app = load({ props: { PASSPHRASE: 'open sesame' } });
  app.at(at);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Maria', role: 'member', language: 'es' });
  const maria = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const as = (who) => (action, data) => app.post(Object.assign({ action, session: who.session }, data));
  const A = as(admin), M = as(maria);
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  return { app, A, M, ok, adminId: admin.me.id };
}
const save = (A, kind, values, id) => A('saveRecord', { kind, values, id });

test('only admins keep the lists; Maria reads only the manual pages marked for everyone', () => {
  const { A, M, ok } = house();
  ['records', 'saveRecord', 'removeRecord', 'recordDone', 'upcoming'].forEach((action) => assert.strictEqual(M(action, { kind: 'contacts' }).error, 'forbidden', action));
  ok(save(A, 'manual', { section: 'Kitchen', title: 'Water shutoff', titleEs: 'Llave del agua', text: 'Under the sink', everyone: true }));
  ok(save(A, 'manual', { title: 'Alarm company', everyone: false }));
  ok(save(A, 'contacts', { name: 'Plumber Joe', role: 'plumber', phone: '555', manual: true }));
  ok(save(A, 'contacts', { name: 'Accountant', role: 'other' }));
  const m = ok(M('manual', {}));
  assert.deepStrictEqual(m.pages.map((x) => x.title), ['Water shutoff']);
  assert.deepStrictEqual(m.contacts.map((x) => x.name), ['Plumber Joe'], 'only contacts marked for the manual');
  assert.strictEqual(ok(A('manual', {})).pages.length, 2);
});

test('fields are checked: needed ones, dates, choices', () => {
  const { A } = house();
  assert.strictEqual(save(A, 'appointments', { type: 'doctor' }).error, 'missing_title');
  assert.strictEqual(save(A, 'appointments', { title: 'Checkup', date: 'Monday' }).error, 'bad_date');
  assert.strictEqual(save(A, 'appointments', { title: 'Checkup', type: 'vet' }).error, 'bad_choice');
  assert.strictEqual(save(A, 'appointments', { title: 'Checkup', time: '25:00' }).error, 'bad_time');
  assert.strictEqual(save(A, 'dates', { person: 'Zeidy' }).error, 'missing_date');
  assert.strictEqual(save(A, 'dates', { person: 'Zeidy', hebrew: '31 Adar' }).error, 'bad_hebrew_date');
  assert.strictEqual(save(A, 'nothing', {}).error, 'bad_kind');
  assert.strictEqual(save(A, 'contacts', { name: '=HYPERLINK("x")' }).ok, true);
});

test('a return becomes a task due the working day before; returned, the task goes away', () => {
  const { app, A, ok, adminId } = house();
  const r = ok(save(A, 'returns', { item: 'Blue sweater', returnBy: '2026-12-20', how: 'ups store' }));   // Dec 20 is Sunday; the day before is Shabbos
  const tasks = app.sheets.Tasks.rows, head = tasks[0], task = tasks[tasks.length - 1];
  assert.strictEqual(task[head.indexOf('title en')], 'Return: Blue sweater');
  assert.strictEqual(task[head.indexOf('deadline')], '2026-12-18', 'Friday, not Shabbos');
  assert.strictEqual(task[head.indexOf('default owner')], adminId);
  const ret = r.list.find((x) => x.id === r.saved);
  assert.ok(ret.soon && ret.when === '2026-12-20');
  ok(A('recordDone', { kind: 'returns', id: r.saved }));
  assert.strictEqual(task[head.indexOf('active')], 'no');
  assert.ok(!ok(A('upcoming', {})).list.some((x) => x.kind === 'returns'));
});

test('important dates come back each year, by the Hebrew or English date', () => {
  const { A, ok } = house();
  // 14 Adar 5787 is Purim, March 23, 2027 (checked against Hebcal); 5787 is not a leap year
  let v = ok(save(A, 'dates', { person: 'Purim birthday', type: 'birthday', follows: 'hebrew', hebrew: '14 Adar', remind: 7 }));
  assert.strictEqual(v.list.find((x) => x.id === v.saved).when, '2027-03-23');
  v = ok(save(A, 'dates', { person: 'Chanukah', follows: 'hebrew', hebrew: '25 Kislev' }));
  assert.strictEqual(v.list.find((x) => x.id === v.saved).when, '2027-12-25', 'this year\'s 25 Kislev (Dec 5, 2026) has passed');
  v = ok(save(A, 'dates', { person: 'Anniversary', type: 'anniversary', follows: 'english', english: '2010-12-17', remind: 5 }));
  const ann = v.list.find((x) => x.id === v.saved);
  assert.deepStrictEqual([ann.when, ann.soon], ['2026-12-17', true]);
  v = ok(save(A, 'dates', { person: 'Gold', follows: 'hebrew', hebrew: '1 Tishrei' }));
  assert.strictEqual(v.list.find((x) => x.id === v.saved).when, '2027-10-02', 'Rosh Hashana 5788');
  const up = ok(A('upcoming', {})).list;
  assert.deepStrictEqual(up.map((x) => x.title), ['Anniversary']);
});

test('a renewal that repeats moves to its next date when done; coming up shows what is near, soonest first', () => {
  const { A, ok } = house();
  const r = ok(save(A, 'renewals', { item: 'Car registration', type: 'car', due: '2026-12-31', repeats: 'every 2 years', remind: 30 }));
  ok(save(A, 'appointments', { title: 'Dentist', type: 'dentist', date: '2026-12-16', time: '15:30', status: 'booked' }));
  ok(save(A, 'appointments', { title: 'Eye exam', type: 'eyes', status: 'to book', bookBy: '2026-12-18' }));
  ok(save(A, 'appointments', { title: 'Far off', date: '2027-02-01', status: 'booked' }));
  ok(save(A, 'school', { what: 'Winter break', type: 'day off', from: '2026-12-18', to: '2027-01-01' }));
  let up = ok(A('upcoming', {})).list;
  assert.deepStrictEqual(up.map((x) => x.title), ['Eye exam', 'Dentist', 'Winter break', 'Car registration']);
  const v = ok(A('recordDone', { kind: 'renewals', id: r.saved }));
  const car = v.list.find((x) => x.id === r.saved);
  assert.deepStrictEqual([car.due, car.status], ['2028-12-31', 'upcoming']);
  up = ok(A('upcoming', {})).list;
  assert.ok(!up.some((x) => x.title === 'Car registration'));
});

test('the TV shows this week\'s appointments', () => {
  const { app, A, ok } = house();
  ok(save(A, 'appointments', { title: 'Dentist', about: 'Levi', date: '2026-12-16', time: '15:30', status: 'booked' }));
  ok(save(A, 'appointments', { title: 'Later', date: '2026-12-29', status: 'booked' }));
  const tv = ok(A('makeDeviceLink', { kind: 'tv' }));
  const t = ok(app.post({ action: 'board', device: tv.key }));
  assert.deepStrictEqual(t.appointments, [{ title: 'Dentist', about: 'Levi', date: '2026-12-16', time: '15:30' }]);
});

console.log(passed + ' checks passed');
