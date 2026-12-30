// Checks of staff hours, suggested hours, rate and pay, days off and "We're out of" in backend/Code.gs. Run: node tests/staff.test.js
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
  const maria = Object.assign(app.post({ action: 'setpin', key: p.key, pin: '7359' }), { id: p.id });
  const as = (who) => (action, data) => app.post(Object.assign({ action, session: who.session }, data));
  const A = as(admin), M = as(maria);
  const ok = (r) => { assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  return { app, admin, maria, A, M, ok, MID: p.id };
}
const mine = (staff, id) => staff.people.find((x) => x.id === id);

test('only admins see the rate, the pay and the days off; staff reach only their own hours and answers', () => {
  const { M, MID } = house();
  ['staff', 'setRate', 'markPaid', 'offerHours', 'cancelOffer', 'decideOffer', 'addTimeOff', 'removeTimeOff', 'decideRequest', 'shop'].forEach((action) => {
    assert.strictEqual(M(action, { member: MID, id: 'x' }).error, 'forbidden', action);
  });
  ['myWork', 'outOfItems'].forEach((action) => assert.strictEqual(M(action, {}).ok, true, action));
});

test('she enters the hours she came for a day: half hours or a typed number; again replaces it; 0 takes it away', () => {
  const { M, ok, app } = house();
  let w = ok(M('logHours', { date: '2026-12-14', hours: 4.5 }));
  assert.deepStrictEqual(w.hours, [{ date: '2026-12-14', hours: 4.5 }]);
  ok(M('logHours', { date: '2026-12-11', hours: '3,25' }));
  w = ok(M('logHours', { date: '2026-12-14', hours: 5 }));
  assert.deepStrictEqual(w.hours.map((h) => h.date + ' ' + h.hours), ['2026-12-14 5', '2026-12-11 3.25'], 'newest first');
  assert.strictEqual(app.sheets.Shifts.rows.length - 1, 2, 'one line a day');
  w = ok(M('logHours', { date: '2026-12-11', hours: 0 }));
  assert.strictEqual(w.hours.length, 1);
  assert.strictEqual(M('logHours', { date: '2026-12-14', hours: 17 }).error, 'bad_hours');
  assert.strictEqual(M('logHours', { date: '2026-12-14', hours: 4.3 }).error, 'bad_hours');
  assert.strictEqual(M('logHours', { date: '2026-12-15', hours: 4 }).error, 'bad_date', 'not a day still to come');
  assert.strictEqual(M('logHours', { date: '2026-11-01', hours: 4 }).error, 'bad_date', 'not long ago');
  assert.deepStrictEqual(Object.keys(w).sort(), ['daysOff', 'hours', 'offers', 'ok', 'today'], 'nothing about rate or pay');
  assert.deepStrictEqual(Object.keys(w.hours[0]).sort(), ['date', 'hours']);
});

test('pay is hours times the rate of that day; a new rate counts again the hours from its day that are not paid yet', () => {
  const { A, M, ok, MID } = house();
  ok(A('setRate', { member: MID, rate: 20, from: '2026-12-01' }));
  ok(M('logHours', { date: '2026-12-07', hours: 4 }));
  ok(M('logHours', { date: '2026-12-14', hours: 5 }));
  let s = mine(ok(A('staff', {})), MID);
  assert.strictEqual(s.rate, 20);
  assert.deepStrictEqual(s.weeks.map((w) => w.week + ' ' + w.hours + ' ' + w.amount), ['2026-12-13 5 100', '2026-12-06 4 80']);
  s = mine(ok(A('markPaid', { member: MID, week: '2026-12-06' })), MID);
  assert.strictEqual(s.weeks[1].paid, true);
  assert.strictEqual(s.weeks[1].paidOn, '2026-12-14');
  s = mine(ok(A('setRate', { member: MID, rate: 22.5, from: '2026-12-01' })), MID);
  assert.deepStrictEqual(s.weeks.map((w) => w.amount), [112.5, 80], 'the paid week stays as it was paid');
  assert.strictEqual(s.year.paid, 80);
  assert.strictEqual(s.year.hours, 4);
  assert.strictEqual(M('logHours', { date: '2026-12-07', hours: 6 }).error, 'week_paid', 'she cannot change a paid week');
  ok(A('logHours', { member: MID, date: '2026-12-07', hours: 6 }));
  assert.strictEqual(A('setRate', { member: MID, rate: -1 }).error, 'bad_rate');
  assert.strictEqual(A('markPaid', { member: MID, week: '2026-12-08' }).error, 'bad_week');
  s = mine(ok(A('markPaid', { member: MID, week: '2026-12-06', paid: false })), MID);
  assert.strictEqual(s.weeks[1].paid, false);
});

test('suggested hours: she accepts, says she cannot, or suggests another time, which an admin takes or turns down', () => {
  const { A, M, ok, MID, app } = house();
  assert.strictEqual(A('offerHours', { member: MID, date: '2026-12-13', start: '09:00', end: '13:00' }).error, 'bad_date', 'not a day gone by');
  assert.strictEqual(A('offerHours', { member: MID, date: '2026-12-19', start: '09:00', end: '13:00' }).error, 'day_off', 'not on Shabbos');
  assert.strictEqual(A('offerHours', { member: MID, date: '2026-12-15', start: '13:00', end: '09:00' }).error, 'bad_time');
  ok(A('offerHours', { member: MID, date: '2026-12-15', start: '09:00', end: '13:00' }));
  ok(A('offerHours', { member: MID, date: '2026-12-16', start: '09:00', end: '13:00' }));
  ok(A('offerHours', { member: MID, date: '2026-12-17', start: '09:00', end: '13:00', note: 'Shabbos prep' }));
  let w = ok(M('myWork', {}));
  assert.deepStrictEqual(w.offers.map((o) => o.date + ' ' + o.start + '-' + o.end), ['2026-12-15 09:00-13:00', '2026-12-16 09:00-13:00', '2026-12-17 09:00-13:00']);
  const [tue, wed, thu] = w.offers;
  w = ok(M('answerOffer', { id: tue.id, answer: 'accept' }));
  w = ok(M('answerOffer', { id: wed.id, answer: 'cant' }));
  assert.strictEqual(M('answerOffer', { id: thu.id, answer: 'other', start: '14:00', end: '12:00' }).error, 'bad_time');
  w = ok(M('answerOffer', { id: thu.id, answer: 'other', start: '10:00', end: '14:00' }));
  assert.strictEqual(w.offers.length, 0, 'once answered, a suggestion leaves her screen');
  assert.strictEqual(M('answerOffer', { id: tue.id, answer: 'cant' }).error, 'no_such_offer', 'answered once');
  let s = mine(ok(A('staff', {})), MID);
  assert.deepStrictEqual(s.offers.map((o) => o.status), ['accepted', 'declined', 'new time suggested']);
  assert.deepStrictEqual([s.offers[2].suggestedStart, s.offers[2].suggestedEnd], ['10:00', '14:00']);
  s = mine(ok(A('decideOffer', { id: thu.id, accept: true })), MID);
  assert.deepStrictEqual([s.offers[2].status, s.offers[2].start, s.offers[2].end], ['accepted', '10:00', '14:00']);
  ok(A('offerHours', { member: MID, date: '2026-12-18', start: '09:00', end: '11:00' }));
  const fri = mine(ok(A('staff', {})), MID).offers.find((o) => o.date === '2026-12-18');
  s = mine(ok(A('cancelOffer', { id: fri.id })), MID);
  assert.ok(!s.offers.some((o) => o.id === fri.id));
  assert.strictEqual(ok(M('myWork', {})).offers.length, 0);
  // someone else's suggestion cannot be answered
  const p = A('addPerson', { name: 'Other', role: 'member', language: 'en' });
  const other = app.post({ action: 'setpin', key: p.key, pin: '1357' });
  ok(A('offerHours', { member: MID, date: '2026-12-18', start: '09:00', end: '11:00' }));
  const hers = ok(M('myWork', {})).offers[0];
  assert.strictEqual(app.post({ action: 'answerOffer', session: other.session, id: hers.id, answer: 'accept' }).error, 'no_such_offer');
});

test('her flexible tasks go on the days she is coming; nothing of hers goes on a day off', () => {
  const { A, M, ok, MID, app } = house('2026-12-13T15:00:00Z');   // Sunday
  ok(A('offerHours', { member: MID, date: '2026-12-16', start: '09:00', end: '13:00' }));
  ok(M('answerOffer', { id: ok(M('myWork', {})).offers[0].id, answer: 'accept' }));
  ok(A('saveTask', { titleEn: 'Iron', area: 'Home', category: 'Cleaning', frequency: 'weekly', weight: 3, owner: MID }));
  ok(A('saveTask', { titleEn: 'Sweep', area: 'Home', category: 'Cleaning', frequency: 'daily', weight: 1, owner: MID }));
  ok(A('addTimeOff', { member: MID, from: '2026-12-17', to: '2026-12-18', type: 'vacation', paid: true }));
  const days = ok(M('day', {})).tasks;
  assert.strictEqual(days.find((t) => t.title === 'Iron').date, '2026-12-16', 'on the day she accepted');
  assert.deepStrictEqual(days.filter((t) => t.title === 'Sweep').map((t) => t.date), ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'], 'not on her days off');
  assert.deepStrictEqual(ok(M('myWork', {})).daysOff, [{ from: '2026-12-17', to: '2026-12-18', type: 'vacation' }]);
  // a day off added later takes her open rows off those days
  const s = mine(ok(A('addTimeOff', { member: MID, from: '2026-12-15', to: '2026-12-15', type: 'sick' })), MID);
  assert.ok(!ok(M('day', {})).tasks.some((t) => t.date === '2026-12-15'));
  assert.strictEqual(A('addTimeOff', { member: MID, from: '2026-12-15', to: '2026-12-10' }).error, 'bad_date');
  const sick = s.daysOff.find((x) => x.type === 'sick');
  ok(A('removeTimeOff', { id: sick.id }));
  assert.strictEqual(mine(ok(A('staff', {})), MID).daysOff.length, 1);
  assert.ok(app.sheets['Time off'].rows.length >= 2);
});

test('"We\'re out of": her report waits for an admin; approved, it goes on the list; a typed one becomes a product', () => {
  const { A, M, ok, MID } = house();
  ok(A('saveStore', { name: 'Bingo', group: 'main' }));
  const soap = ok(A('saveItem', { name: 'Dish soap', nameEs: 'Jabón de platos', store: 'Bingo', category: 'Household' })).saved;
  assert.ok(ok(M('outOfItems', {})).items.some((x) => x.id === soap && x.nameEs === 'Jabón de platos'));
  assert.deepStrictEqual(Object.keys(ok(M('outOfItems', {})).items[0]).sort(), ['id', 'name', 'nameEs', 'pic', 'staple'], 'names, pictures and whether it is a staple, no stores');
  ok(M('outOf', { item: soap }));
  assert.strictEqual(ok(M('outOf', { item: soap })).already, true, 'reported once');
  ok(M('outOf', { text: 'Sponges' }));
  ok(M('outOf', { text: 'jabón de platos' }));   // the Spanish name of a product is that product
  assert.strictEqual(M('outOf', {}).error, 'no_such_item');
  let v = ok(A('shop', {}));
  assert.strictEqual(v.list.length, 0, 'nothing on the list before an admin says yes');
  assert.deepStrictEqual(v.requests.map((r) => (r.item || r.text) + ' ' + r.by), [soap + ' Maria', 'Sponges Maria']);
  v = ok(A('decideRequest', { id: v.requests[0].id, approve: true }));
  assert.strictEqual(v.list.find((r) => r.item === soap).store, 'Bingo');
  v = ok(A('decideRequest', { id: v.requests[0].id, approve: true }));
  const sponge = v.items.find((x) => x.name === 'Sponges');
  assert.ok(sponge && v.list.some((r) => r.item === sponge.id), 'a new product, on the list');
  ok(M('outOf', { text: 'Candles' }));
  v = ok(A('decideRequest', { id: ok(A('shop', {})).requests[0].id, approve: false }));
  assert.strictEqual(v.requests.length, 0);
  assert.ok(!v.items.some((x) => x.name === 'Candles'), 'declined: no product made');
  ok(A('outOf', { text: 'Foil' }));
  v = ok(A('shop', {}));
  assert.strictEqual(v.requests.length, 0, 'an admin\'s own report needs no approval');
  const foil = v.items.find((x) => x.name === 'Foil');
  assert.ok(foil && v.list.some((r) => r.item === foil.id), 'straight on the list');
});

console.log('\n' + passed + ' checks passed');
