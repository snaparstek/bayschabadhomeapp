// Checks of the guest list, planning Shabbos meals, invitations and visits in backend/Code.gs. Run: node tests/guests.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }

function house(at = '2026-12-14T15:00:00Z') {   // Monday; the coming Shabbos is December 19
  const app = load({ props: { PASSPHRASE: 'open sesame' } });
  app.at(at);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Maria', role: 'member', language: 'es' });
  const maria = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const as = (who) => (action, data) => app.post(Object.assign({ action, session: who.session }, data));
  const A = as(admin), M = as(maria);
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  return { app, A, M, ok };
}
const named = (v, n) => v.guests.find((g) => g.name === n);

test('only admins see the guests', () => {
  const { M } = house();
  ['guests', 'saveGuest', 'importGuests', 'planGuest', 'inviteStatus', 'removeInvite', 'startInviting', 'setSeats', 'guestHistory'].forEach((a) => assert.strictEqual(M(a, {}).error, 'forbidden', a));
});

test('the list is pasted in once; names already there are skipped; a guest keeps food needs and children', () => {
  const { app, A, ok } = house();
  let v = ok(A('importGuests', { text: 'Cohen family, 5, 555-1111\nLevy\t2\n\nCohen family, 5\n=SUM(1)' }));
  assert.strictEqual(v.imported, 3);
  assert.deepStrictEqual(v.guests.map((g) => g.name).sort(), ['=SUM(1)', 'Cohen family', 'Levy']);
  const rows = app.sheets.Guests.rows;
  assert.ok(rows.some((r) => r[1] === "'=SUM(1)"), 'a name can never be read by the Sheet as a formula');
  assert.strictEqual(named(v, 'Cohen family').size, 5);
  assert.strictEqual(named(v, 'Levy').size, 2);
  v = ok(A('saveGuest', { id: named(v, 'Levy').id, name: 'Levy', size: 3, food: 'No nuts', children: 'Two, 4 and 7' }));
  assert.deepStrictEqual([named(v, 'Levy').size, named(v, 'Levy').food], [3, 'No nuts']);
  assert.strictEqual(A('saveGuest', { name: '' }).error, 'bad_name');
});

test('planning a Shabbos meal, inviting, and the visit it makes once the day has passed', () => {
  const { app, A, ok } = house();
  ok(A('importGuests', { text: 'Cohen family, 5\nLevy, 2' }));
  let v = ok(A('guests', {}));
  assert.deepStrictEqual(v.weeks.slice(0, 2), ['2026-12-19', '2026-12-26']);
  assert.strictEqual(v.seats, 12);
  const cohen = named(v, 'Cohen family').id, levy = named(v, 'Levy').id;
  ok(A('planGuest', { guest: cohen, date: '2026-12-19', meal: 'friday night' }));
  v = ok(A('planGuest', { guest: levy, date: '2026-12-19', meal: 'friday night' }));
  assert.strictEqual(ok(A('planGuest', { guest: levy, date: '2026-12-19', meal: 'friday night' })).already, true);
  assert.strictEqual(A('planGuest', { guest: levy, date: '2026-12-18', meal: 'friday night' }).error, 'bad_date', 'a Shabbos, by its Saturday');
  v = ok(A('startInviting', { date: '2026-12-19', meal: 'friday night' }));
  assert.deepStrictEqual(v.invites.map((i) => i.status), ['to call', 'to call']);
  const ci = v.invites.find((i) => i.guest === cohen).id, li = v.invites.find((i) => i.guest === levy).id;
  ok(A('inviteStatus', { id: ci, status: 'accepted' }));
  v = ok(A('inviteStatus', { id: li, status: 'another week' }));
  ok(A('saveDish', { name: 'Chicken soup' }));
  const soup = ok(A('kitchen', {})).dishes[0].id;
  ok(A('addToMenu', { date: '2026-12-18', meal: 'friday night', dish: soup }));
  app.at('2026-12-21T15:00:00Z');
  v = ok(A('guests', {}));
  assert.deepStrictEqual([named(v, 'Cohen family').lastVisit, named(v, 'Cohen family').visits], ['2026-12-19', 1]);
  assert.strictEqual(named(v, 'Levy').lastVisit, '');
  const h = ok(A('guestHistory', { id: cohen }));
  assert.deepStrictEqual(h.visits, [{ date: '2026-12-19', meal: 'friday night', dishes: ['Chicken soup'] }], 'what was served comes from the menu');
  assert.strictEqual(v.invites.length, 0, 'past weeks leave the plan');
  assert.strictEqual(ok(A('setSeats', { seats: 16 })).seats, 16);
});

console.log(passed + ' checks passed');
