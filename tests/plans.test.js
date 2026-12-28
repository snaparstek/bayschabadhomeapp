// Checks of trips and packing, events and their preparation, setups, and lists for others in backend/Code.gs. Run: node tests/plans.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
const MON = '2026-12-14T15:00:00Z';

function house() {
  const app = load({ props: { PASSPHRASE: 'open sesame' } });
  app.at(MON);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Maria', role: 'member', language: 'es' });
  const maria = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const as = (who) => (action, data) => app.post(Object.assign({ action, session: who.session }, data));
  const A = as(admin), M = as(maria);
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  return { app, A, M, ok, adminId: admin.me.id, mariaId: p.id };
}

test('only admins plan trips, events, setups and lists; Maria sees only a setup on her own task', () => {
  const { A, M, ok, mariaId, adminId } = house();
  ['trips', 'saveTrip', 'packLine', 'saveTripTemplate', 'events', 'saveEvent', 'removeEvent', 'saveEventTemplate', 'setups', 'saveSetup', 'removeSetup', 'outLists', 'listSources', 'saveOutList', 'removeOutList']
    .forEach((action) => assert.strictEqual(M(action, { id: 'x' }).error, 'forbidden', action));
  const mine = ok(A('saveTask', { titleEn: 'Set the Shabbos table', area: 'Home', category: 'Cleaning', frequency: 'weekly', weight: 2, owner: mariaId }));
  const other = ok(A('saveTask', { titleEn: 'Fix the gate', area: 'Home', category: 'Fixing', frequency: 'one-time', weight: 2, owner: adminId }));
  const photo = 'data:image/jpeg;base64,' + Buffer.from('a picture').toString('base64');
  const s1 = ok(A('saveSetup', { title: 'The Shabbos table', titleEs: 'La mesa de Shabbos', photo, tasks: [mine.id] })).saved;
  const s2 = ok(A('saveSetup', { title: 'The gate', photo, tasks: [other.id] })).saved;
  const seen = ok(M('setupPhoto', { id: s1 }));
  assert.strictEqual(seen.photo, photo, 'the photo comes back as it was kept');
  assert.strictEqual(M('setupPhoto', { id: s2 }).error, 'forbidden', 'not on her task');
  assert.strictEqual(A('saveSetup', { title: 'No photo' }).error, 'bad_photo');
  const day = ok(M('day', {}));
  assert.ok(day.tasks.some((t) => t.setups.indexOf(s1) > -1), 'her task carries its setup');
});

test('a trip\'s packing list by person; saved as a template, the next trip starts from it', () => {
  const { A, ok, adminId } = house();
  let v = ok(A('saveTrip', { name: 'Florida', from: '2027-01-10', to: '2027-01-17', who: [adminId] }));
  const trip = v.saved;
  ok(A('packLine', { op: 'add', trip, person: adminId, item: 'Sunscreen' }));
  v = ok(A('packLine', { op: 'add', trip, person: '', item: 'Tefillin', quantity: '1' }));
  const line = v.trips.find((t) => t.id === trip).items[0];
  v = ok(A('packLine', { op: 'packed', id: line.id }));
  assert.strictEqual(v.trips.find((t) => t.id === trip).items[0].packed, true);
  ok(A('saveTripTemplate', { trip, name: 'Flight' }));
  v = ok(A('saveTrip', { name: 'Israel', from: '2027-03-01', to: '2027-03-10', template: 'Flight' }));
  const next = v.trips.find((t) => t.id === v.saved);
  assert.deepStrictEqual(next.items.map((i) => i.item).sort(), ['Sunscreen', 'Tefillin']);
  assert.ok(next.items.every((i) => !i.packed), 'a new trip starts unpacked');
  ok(A('packLine', { op: 'add', trip: next.id, item: 'Passport', toTemplate: true }));
  v = ok(A('saveTrip', { name: 'Again', from: '2027-05-01', template: 'Flight' }));
  assert.strictEqual(v.trips.find((t) => t.id === v.saved).items.length, 3, 'the item was added to the template too');
  v = ok(A('saveTrip', { name: 'Same as last', from: '2027-06-01', fromLast: true }));
  assert.strictEqual(v.trips.find((t) => t.id === v.saved).items.length, 3);
  assert.strictEqual(A('saveTrip', { name: 'Bad', from: '2027-06-05', to: '2027-06-01' }).error, 'bad_date');
});

test('an event\'s preparation becomes tasks so many days before; saved again, they are laid out again; a template carries them', () => {
  const { app, A, ok, mariaId } = house();
  let v = ok(A('saveEvent', { name: 'Chanukah party', date: '2026-12-27', type: 'we host', prep: [{ title: 'Buy donuts', days: 1, owner: mariaId }, { title: 'Invite guests', days: 7 }] }));
  const tasks = () => app.sheets.Tasks.rows.slice(1).filter((r) => r[app.sheets.Tasks.rows[0].indexOf('active')] === 'yes');
  const head = app.sheets.Tasks.rows[0], col = (n) => head.indexOf(n);
  const got = tasks().map((r) => r[col('title en')] + ' ' + r[col('deadline')]).sort();
  assert.deepStrictEqual(got, ['Buy donuts 2026-12-25', 'Invite guests 2026-12-20'], 'Sunday minus 1 is Shabbos, so Friday');
  assert.strictEqual(tasks().find((r) => r[col('title en')] === 'Buy donuts')[col('default owner')], mariaId);
  v = ok(A('saveEvent', { id: v.saved, name: 'Chanukah party', date: '2026-12-27', prep: [{ title: 'Buy donuts', days: 2 }] }));
  assert.deepStrictEqual(tasks().map((r) => r[col('title en')] + ' ' + r[col('deadline')]), ['Buy donuts 2026-12-25'], 'the old tasks went');
  ok(A('saveEventTemplate', { event: v.saved, name: 'Party' }));
  v = ok(A('saveEvent', { name: 'Purim seudah', date: '2027-03-23', template: 'Party' }));
  assert.deepStrictEqual(v.events.find((e) => e.id === v.saved).prep.map((p) => p.title), ['Buy donuts']);
  ok(A('removeEvent', { id: v.saved }));
  assert.ok(!tasks().some((r) => r[col('deadline')] === '2027-03-21'));
});

test('a list for someone outside keeps its lines in order; the sources come from the app', () => {
  const { A, ok } = house();
  ok(A('saveRecord', { kind: 'contacts', values: { name: 'Dr. Katz', role: 'pediatrician', phone: '555' } }));
  const src = ok(A('listSources', {}));
  assert.ok(src.contacts.some((x) => x.indexOf('Dr. Katz') === 0));
  let v = ok(A('saveOutList', { title: 'Babysitter, weeknight', language: 'en', opening: 'Thank you for coming!', template: true,
    lines: [{ heading: 'Bedtime', text: 'Shneur at 7:30' }, { heading: 'Numbers', source: 'contact', text: 'Dr. Katz · pediatrician · 555' }, { text: '' }] }));
  const l = v.lists.find((x) => x.id === v.saved);
  assert.deepStrictEqual(l.lines.map((x) => x.text), ['Shneur at 7:30', 'Dr. Katz · pediatrician · 555'], 'empty lines are dropped');
  assert.strictEqual(l.template, true);
  v = ok(A('saveOutList', { id: l.id, title: l.title, lines: [{ text: 'Only this' }] }));
  assert.deepStrictEqual(v.lists[0].lines.map((x) => x.text), ['Only this']);
  assert.strictEqual(ok(A('removeOutList', { id: l.id })).lists.length, 0);
});

console.log(passed + ' checks passed');
