// Checks of tasks and scheduling in backend/Code.gs. Run: node tests/tasks.test.js
const assert = require('assert');
const { load } = require('./mock-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
const DAY = 86400000;
const MON = '2026-12-14T15:00:00Z';   // Monday morning in New York; the week runs Sunday Dec 13 to Shabbos Dec 19

function house(at = MON) {
  const app = load({ props: { PASSPHRASE: 'open sesame' } });
  app.at(at);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const add = (name, role, language) => {
    const p = app.post({ action: 'addPerson', session: admin.session, name, role, language });
    return Object.assign(app.post({ action: 'setpin', key: p.key, pin: '7359' }), { id: p.id });
  };
  const helper = add('Helper', 'member', 'es');
  const task = (who, over) => {
    const r = app.post(Object.assign({ action: 'saveTask', session: admin.session, titleEn: 'Task', area: 'Home', category: 'Cleaning', frequency: 'weekly', weight: 2, owner: who }, over));
    assert.strictEqual(r.ok, true, JSON.stringify(r));
    return r.id;
  };
  const day = (person) => { const r = app.post({ action: 'day', session: person.session }); assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
  return { app, admin, helper, add, task, day, A: admin.me.id, H: helper.id };
}

test('Yom Tov and Shabbos are days off; the days around them are not', () => {
  const { app } = house();
  const off = (d) => app.ctx.dayOff_(d);
  const yomTov = ['2025-04-13', '2025-04-14', '2025-04-19', '2025-04-20', '2025-06-02', '2025-06-03', '2025-09-23', '2025-09-24', '2025-10-02', '2025-10-07', '2025-10-08', '2025-10-14', '2025-10-15',
    '2026-04-02', '2026-04-03', '2026-04-08', '2026-04-09', '2026-05-22', '2026-09-13', '2026-09-21', '2026-09-27', '2026-10-04',
    '2027-04-22', '2027-04-23', '2027-04-28', '2027-04-29', '2027-06-11', '2027-10-03', '2027-10-11', '2027-10-17', '2027-10-24'];
  yomTov.forEach((d) => assert.strictEqual(off(d), 'yomtov', d));
  // Yom Tov that falls on Shabbos is still Yom Tov
  ['2026-05-23', '2026-09-12', '2026-09-26', '2026-10-03', '2027-06-12', '2027-10-02', '2027-10-16', '2027-10-23'].forEach((d) => assert.strictEqual(off(d), 'yomtov', d));
  // erev Yom Tov, chol hamoed, fast days, Chanukah and Purim are working days
  ['2027-04-21', '2027-04-26', '2027-04-27', '2027-06-10', '2027-10-01', '2027-10-04', '2027-10-18', '2027-10-22', '2027-08-12', '2027-03-23', '2026-12-14'].forEach((d) => assert.strictEqual(off(d), '', d));
  assert.strictEqual(off('2026-12-19'), 'shabbos'); assert.strictEqual(off('2027-04-24'), 'shabbos');
});

test('a week is laid out once: daily tasks on every working day, weekly tasks spread so days stay level', () => {
  const { app, admin, helper, task, day, A, H } = house();
  task(H, { frequency: 'daily', titleEn: 'Sweep', titleEs: 'Barrer' });
  ['One', 'Two', 'Three', 'Four'].forEach((n) => task(A, { titleEn: n, weight: 3 }));
  const mine = day(admin);
  assert.strictEqual(mine.today, '2026-12-14');
  assert.deepStrictEqual(mine.days.map((d) => d.off), ['', '', '', '', '', '', 'shabbos']);
  assert.strictEqual(mine.tasks.length, 4);
  assert.deepStrictEqual(mine.tasks.map((t) => t.date).sort(), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], 'one a day, none before today');
  const hers = day(helper);
  assert.deepStrictEqual(hers.tasks.map((t) => t.date), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'], 'Monday to Friday, not Shabbos, not yesterday');
  assert.ok(hers.tasks.every((t) => t.title === 'Barrer'), 'in her language');
  const rows = app.sheets.Schedule.rows.length;
  day(admin); day(helper);
  assert.strictEqual(app.sheets.Schedule.rows.length, rows, 'opening the app again adds nothing');
  assert.ok(!app.sheets.Schedule.rows.some((r) => r[2] === '2026-12-19' || r[2] === '2026-12-26'), 'nothing on Shabbos, this week or next');
});

test('a custom time frame: every N days, weeks or months', () => {
  const { app, admin, task, A } = house();
  const bad = (frequency) => app.post({ action: 'saveTask', session: admin.session, titleEn: 'X', area: 'Home', category: 'Cleaning', frequency, weight: 2, owner: A }).error;
  ['every 1 days', 'every 31 days', 'every 53 weeks', 'every 25 months', 'every 2 years', 'every two weeks', 'every 2 weeks '].forEach((f) => assert.strictEqual(bad(f), 'bad_frequency', f));
  const d3 = task(A, { titleEn: 'Every 3 days', frequency: 'every 3 days' });
  const w2 = task(A, { titleEn: 'Every 2 weeks', frequency: 'every 2 weeks' });
  const m2 = task(A, { titleEn: 'Every 2 months', frequency: 'every 2 months' });
  let session = admin.session;
  for (let i = 0; i < 26 * 7; i++) {          // half a year, a day at a time
    let r = app.post({ action: 'day', session });
    if (r.error === 'signed_out') { session = app.post({ action: 'signin', key: admin.key, pin: '4821' }).session; r = app.post({ action: 'day', session }); }
    assert.strictEqual(r.ok, true, JSON.stringify(r));
    app.later(DAY);
  }
  const rows = app.sheets.Schedule.rows.slice(1).map((r) => ({ task: r[1], date: String(r[2]).slice(0, 10), week: String(r[3]).slice(0, 10) }));
  const of = (id) => rows.filter((r) => r.task === id).map((r) => r.date).sort();
  rows.forEach((r) => assert.strictEqual(app.ctx.dayOff_(r.date), '', r.date + ' is a working day'));
  const days = of(d3), num = (d) => Date.parse(d) / 86400000;
  assert.ok(days.length >= 58 && days.length <= 67, 'about every third day: ' + days.length);
  assert.strictEqual(new Set(days).size, days.length, 'never twice on a day');
  for (let i = 1; i < days.length; i++) assert.ok(num(days[i]) - num(days[i - 1]) >= 1 && num(days[i]) - num(days[i - 1]) <= 6, days[i - 1] + ' to ' + days[i]);   // 6 only across a three-day Yom Tov and Shabbos
  const weeks = of(w2).map((d) => app.ctx.weekStart_(d));
  assert.ok(weeks.length >= 12 && weeks.length <= 14, 'every other week: ' + weeks.length);
  for (let i = 1; i < weeks.length; i++) assert.strictEqual(num(weeks[i]) - num(weeks[i - 1]), 14);
  const months = of(m2).map((d) => +d.slice(0, 4) * 12 + +d.slice(5, 7));
  assert.ok(months.length >= 2 && months.length <= 4, 'every other month: ' + months.length);
  for (let i = 1; i < months.length; i++) assert.strictEqual(months[i] - months[i - 1], 2);
});

test('tasks said out loud wait for an admin before they reach anyone\'s day', () => {
  const said = [
    { title: 'Wash the sheets', title_es: 'Lavar las sábanas', who: 'helper', area: 'Home', category: 'Cleaning', frequency: 'every 2 weeks', weight: 3 },
    { title: '=HYPERLINK("x")', who: 'Nobody', area: 'Mars', category: 'Hacking', frequency: 'hourly', weight: 9, extra: 'ignored' },
    { title: '   ' }, null, 'words'
  ];
  const app = load({ props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'k', UPLOADS_FOLDER_ID: 'f' }, understood: said });
  app.at(MON);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Helper', role: 'member', language: 'es' });
  const helper = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  const audio = Buffer.from('sound').toString('base64');
  assert.strictEqual(app.post({ action: 'sayTask', session: helper.session, audio }).error, 'forbidden', 'admins only');
  assert.strictEqual(app.post({ action: 'sayTask', session: admin.session }).error, 'no_audio');
  assert.deepStrictEqual(app.post({ action: 'sayTask', session: admin.session, audio, mime: 'audio/webm' }), { ok: true, added: 2 });
  const list = app.post({ action: 'tasks', session: admin.session }).tasks;
  assert.strictEqual(list.length, 2);
  assert.deepStrictEqual(list.map((t) => [t.titleEn, t.titleEs, t.area, t.category, t.frequency, t.weight, t.owner, t.active, t.pending]), [
    ['Wash the sheets', 'Lavar las sábanas', 'Home', 'Cleaning', 'every 2 weeks', 3, p.id, false, true],
    ["'=HYPERLINK(\"x\")", '', 'Home', 'Cleaning', 'weekly', 2, admin.me.id, false, true]     // unknown values fall back; nothing can be read as a formula
  ]);
  assert.strictEqual(app.post({ action: 'day', session: helper.session }).tasks.length, 0, 'not on her day yet');
  assert.strictEqual(app.sheets.Schedule.rows.length, 1);
  const first = list[0];
  assert.strictEqual(app.post(Object.assign({ action: 'saveTask', session: admin.session }, first, { active: true })).ok, true);
  const after = app.post({ action: 'tasks', session: admin.session }).tasks[0];
  assert.strictEqual(after.active, true); assert.strictEqual(after.pending, false);
  assert.ok(app.sheets['Voice notes'].rows.some((r) => r[2] === 'quick add'));
});

test('when the words are not understood, they are kept as one task to fix by hand', () => {
  for (const understood of ['error', 'not json', []]) {
    const app = load({ props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'k', UPLOADS_FOLDER_ID: 'f' }, understood, heard: 'buy candles for Shabbos' });
    const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
    assert.deepStrictEqual(app.post({ action: 'sayTask', session: admin.session, audio: 'AAAA' }), { ok: true, added: 1 });
    const t = app.post({ action: 'tasks', session: admin.session }).tasks[0];
    assert.deepStrictEqual([t.titleEn, t.pending, t.owner], ['buy candles for Shabbos', true, admin.me.id]);
  }
  const quiet = load({ props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'k', UPLOADS_FOLDER_ID: 'f' }, heard: '' });
  const admin = quiet.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  assert.strictEqual(quiet.post({ action: 'sayTask', session: admin.session, audio: 'AAAA' }).error, 'not_heard');
  assert.strictEqual(quiet.post({ action: 'tasks', session: admin.session }).tasks.length, 0);
});

test('a task with no date stays on the list until it is ticked; nobody is asked about it', () => {
  const { app, admin, helper, task, day, A, H } = house();
  task(H, { titleEn: 'Fix the gate', frequency: 'one-time', category: 'Fixing' });
  task(H, { titleEn: 'Sweep', frequency: 'daily' });
  task(H, { titleEn: 'Call the roofer', frequency: 'one-time', date: '2026-12-15' });
  let mine = day(helper).tasks;
  const kinds = Object.fromEntries(mine.filter((t) => t.date === '2026-12-14' || t.list || t.title === 'Call the roofer').map((t) => [t.title, [t.kind, t.list]]));
  assert.deepStrictEqual(kinds, { 'Fix the gate': ['task', true], 'Sweep': ['routine', false], 'Call the roofer': ['task', false] });
  assert.ok(!('frequency' in mine[0]) && !('weight' in mine[0]));
  app.later(20 * DAY);                                         // three weeks on, never ticked
  mine = day(helper).tasks;
  const gate = mine.filter((t) => t.title === 'Fix the gate');
  assert.strictEqual(gate.length, 1, 'still there, once'); assert.strictEqual(gate[0].status, 'open');
  const asked = day(admin).notDone.map((t) => t.title);
  assert.deepStrictEqual(asked, ['Call the roofer'], 'the dated task is asked about; the list item and the routine are not');
  assert.strictEqual(app.post({ action: 'done', session: helper.session, id: gate[0].id, done: true }).ok, true);
  assert.strictEqual(day(helper).tasks.filter((t) => t.title === 'Fix the gate')[0].status, 'done', 'shown as done for the rest of that week');
  assert.strictEqual(app.post({ action: 'done', session: helper.session, id: gate[0].id, done: false }).ok, true);
  assert.strictEqual(day(helper).tasks.filter((t) => t.title === 'Fix the gate')[0].status, 'open', 'unticked: back on the list, not "not done"');
  app.post({ action: 'done', session: helper.session, id: gate[0].id, done: true });
  app.later(8 * DAY);
  assert.strictEqual(day(helper).tasks.filter((t) => t.title === 'Fix the gate').length, 0, 'gone the week after');
  assert.strictEqual(app.sheets.Schedule.rows.slice(1).filter((r) => String(r[1]) && app.sheets.Tasks.rows.some((t) => t[0] === r[1] && t[1] === 'Fix the gate')).length, 1, 'never laid out twice');
});

test('a task can belong to a room, and each person sees the room', () => {
  const { app, admin, helper, task, day, A, H } = house();
  const save = (extra) => app.post(Object.assign({ action: 'saveTask', session: admin.session, titleEn: 'Dust', area: 'Home', category: 'Cleaning', frequency: 'daily', weight: 1, owner: H }, extra));
  assert.strictEqual(save({ room: '  Living   room ' }).ok, true);
  assert.strictEqual(save({ titleEn: 'Mop', room: '=1+1' }).ok, true);
  assert.strictEqual(save({ titleEn: 'Sweep' }).ok, true);
  const list = app.post({ action: 'tasks', session: admin.session }).tasks;
  assert.deepStrictEqual(list.map((t) => t.room), ['Living room', "'=1+1", '']);
  const hers = day(helper).tasks.filter((t) => t.date === '2026-12-14');
  assert.deepStrictEqual(hers.map((t) => [t.title, t.room]).sort(), [['Dust', 'Living room'], ['Mop', "'=1+1"], ['Sweep', '']]);
  assert.strictEqual(app.post(Object.assign({ action: 'saveTask', session: admin.session }, list[0], { room: 'Kitchen' })).ok, true);
  assert.strictEqual(app.post({ action: 'tasks', session: admin.session }).tasks[0].room, 'Kitchen');
});

test('a room said out loud is kept, and matched to a room already in use', () => {
  const app = load({ props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'k', UPLOADS_FOLDER_ID: 'f' }, understood: [{ title: 'Wipe the windows', room: 'living ROOM' }, { title: 'Wipe the oven', room: 'Kitchen' }, { title: 'Sort the mail' }] });
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  app.post({ action: 'saveTask', session: admin.session, titleEn: 'Dust', area: 'Home', category: 'Cleaning', frequency: 'daily', weight: 1, owner: admin.me.id, room: 'Living room' });
  assert.strictEqual(app.post({ action: 'sayTask', session: admin.session, audio: 'AAAA' }).added, 3);
  assert.deepStrictEqual(app.post({ action: 'tasks', session: admin.session }).tasks.map((t) => t.room), ['Living room', 'Living room', 'Kitchen', '']);
});

test('the house\'s floors and rooms come from the Rooms tab, in its order, and voice uses them', () => {
  const said = [{ title: 'Clean the microwave', who: 'helper', room: 'kitchen', category: 'Cleaning', frequency: 'weekly', weight: 1 }];
  const app = load({ props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'k', UPLOADS_FOLDER_ID: 'f' }, understood: said });
  app.at(MON);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const p = app.post({ action: 'addPerson', session: admin.session, name: 'Helper', role: 'member', language: 'es' });
  const helper = app.post({ action: 'setpin', key: p.key, pin: '7359' });
  assert.deepStrictEqual(app.post({ action: 'tasks', session: admin.session }).rooms, [], 'an empty Rooms tab: no rooms');
  app.sheets.Rooms.rows.push(['R3', 'Top floor', 'Piso de arriba', 3, 'Top floor'], ['R1', 'Main floor', 'Planta principal', 1, 'Main floor'],
    ['R2', ' Kitchen ', 'Cocina', 2, 'Main floor'], ['R4', "Girls' room", 'Cuarto de las niñas', 4, 'Top floor'], ['R5', '', 'x', 5, 'Top floor']);
  const want = [{ name: 'Main floor', es: 'Planta principal', floor: 'Main floor' }, { name: 'Kitchen', es: 'Cocina', floor: 'Main floor' },
    { name: 'Top floor', es: 'Piso de arriba', floor: 'Top floor' }, { name: "Girls' room", es: 'Cuarto de las niñas', floor: 'Top floor' }];
  assert.deepStrictEqual(app.post({ action: 'tasks', session: admin.session }).rooms, want);
  assert.deepStrictEqual(app.post({ action: 'day', session: helper.session }).rooms, want, 'a member gets the room names too, for Spanish');
  app.post({ action: 'sayTask', session: admin.session, audio: Buffer.from('s').toString('base64') });
  assert.strictEqual(app.post({ action: 'tasks', session: admin.session }).tasks[0].room, 'Kitchen', 'matched to the house\'s own room');
});

test('tasks saved in the same second never share an id', () => {
  const { app, task, A } = house();
  const real = Math.random;
  let n = 0;
  Math.random = () => (n++ % 3 === 2 ? real() : 0.5);   // most draws repeat: the back end has to notice and draw again
  const ids = [];
  try { for (let i = 0; i < 30; i++) ids.push(task(A, { titleEn: 'Task ' + i })); } finally { Math.random = real; }
  assert.strictEqual(new Set(ids).size, 30);
  assert.strictEqual(new Set(app.sheets.Tasks.rows.slice(1).map((r) => r[0])).size, 30);
});

test('a routine on set days of the week: every Monday and Thursday, every other Tuesday', () => {
  const { app, admin, helper, task, day, H } = house();
  const mt = task(H, { titleEn: 'Garbage to the front', frequency: 'weekly', days: ['thu', 'mon', 'monday', 'sat', '=1'] });
  const tu = task(H, { titleEn: 'Clean the upstairs couch', frequency: 'every 2 weeks', days: ['tue'] });
  const dl = task(H, { titleEn: 'Daily', frequency: 'daily', days: ['mon'] });
  const lib = app.post({ action: 'tasks', session: admin.session }).tasks;
  const of = (id) => lib.find((t) => t.id === id);
  assert.deepStrictEqual(of(mt).days, ['mon', 'thu'], 'in week order, once each, never Shabbos');
  assert.deepStrictEqual(of(dl).days, [], 'days only for a routine every week or every N weeks');
  const row = app.sheets.Tasks.rows.find((r) => r[0] === mt);
  assert.deepStrictEqual([row[9], row[10]], ['days', 'mon thu']);
  assert.ok(!app.sheets.Tasks.rows.slice(1).some((r) => /^[=+\-@]/.test(String(r[10]))));
  let session = admin.session;
  for (let i = 0; i < 8 * 7; i++) {          // eight weeks, a day at a time
    let r = app.post({ action: 'day', session });
    if (r.error === 'signed_out') { session = app.post({ action: 'signin', key: admin.key, pin: '4821' }).session; r = app.post({ action: 'day', session }); }
    assert.strictEqual(r.ok, true, JSON.stringify(r));
    app.later(DAY);
  }
  const dates = (id) => app.sheets.Schedule.rows.slice(1).filter((r) => r[1] === id).map((r) => String(r[2]).slice(0, 10)).sort();
  const wd = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
  const garbage = dates(mt);
  assert.strictEqual(garbage.length, 20, 'twice a week for ten weeks (this week and next are always laid out)');
  assert.ok(garbage.every((d) => wd(d) === 1 || wd(d) === 4), 'only Mondays and Thursdays');
  assert.strictEqual(garbage[0], '2026-12-14', 'from today');
  const couch = dates(tu);
  assert.strictEqual(couch.length, 5, 'every other week of the ten');
  assert.ok(couch.every((d) => wd(d) === 2), 'only Tuesdays');
  for (let i = 1; i < couch.length; i++) assert.strictEqual((Date.parse(couch[i]) - Date.parse(couch[i - 1])) / DAY, 14);
});

test('a set day that is Yom Tov moves to the working day before', () => {
  const { task, day, helper, H } = house('2027-04-19T15:00:00Z');     // Monday; Thursday and Friday are the last days of Pesach
  task(H, { titleEn: 'Thursday job', frequency: 'weekly', days: ['thu'] });
  assert.deepStrictEqual(day(helper).tasks.map((t) => t.date), ['2027-04-21']);
});

test('changing the days of a routine lays its open days out again', () => {
  const { app, admin, task, day, helper, H } = house();
  const id = task(H, { titleEn: 'Shoe rack', frequency: 'weekly', days: ['mon', 'thu'] });
  assert.deepStrictEqual(day(helper).tasks.map((t) => t.date), ['2026-12-14', '2026-12-17']);
  const save = (over) => assert.strictEqual(app.post(Object.assign({ action: 'saveTask', session: admin.session, id, titleEn: 'Shoe rack', area: 'Home', category: 'Organization', frequency: 'weekly', weight: 1, owner: H }, over)).ok, true);
  save({ days: ['tue', 'fri'] });
  assert.deepStrictEqual(day(helper).tasks.map((t) => t.date).sort(), ['2026-12-15', '2026-12-18']);
  save({ days: [] });
  assert.strictEqual(day(helper).tasks.length, 1, 'with no days, once in the week on the lightest day');
  save({ days: [] });
  assert.strictEqual(day(helper).tasks.length, 1, 'saving it unchanged moves nothing');
});

test('days said out loud are kept for a weekly routine', () => {
  const said = [
    { title: 'Mop the main floor', who: 'helper', category: 'Cleaning', frequency: 'weekly', days: ['Monday', 'wed', 'Friday'], weight: 3 },
    { title: 'Monthly thing', who: 'helper', category: 'Cleaning', frequency: 'monthly', days: ['mon'], weight: 2 },
    { title: 'Every other Tuesday', who: 'helper', category: 'Cleaning', frequency: 'every 2 weeks', days: 'tuesday', weight: 2 }
  ];
  const app = load({ props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'k', UPLOADS_FOLDER_ID: 'f' }, understood: said });
  app.at(MON);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  app.post({ action: 'addPerson', session: admin.session, name: 'Helper', role: 'member', language: 'es' });
  assert.strictEqual(app.post({ action: 'sayTask', session: admin.session, audio: Buffer.from('s').toString('base64') }).added, 3);
  const list = app.post({ action: 'tasks', session: admin.session }).tasks;
  assert.deepStrictEqual(list.map((t) => t.days), [['mon', 'wed', 'fri'], ['mon'], ['tue']]);
});

test('a monthly routine on a set day comes once a month, on that day', () => {
  const { app, admin, task, day, A } = house();
  task(A, { titleEn: 'Clean the cars', frequency: 'monthly', days: ['sun'] });
  const days = [];
  for (let d = Date.parse('2026-12-20T15:00:00Z'); d < Date.parse('2027-04-20T15:00:00Z'); d += 7 * 86400000) {
    app.at(new Date(d).toISOString()); day(app.post({ action: 'signin', key: admin.key, pin: '4821' }));
  }
  app.sheets.Schedule.rows.slice(1).forEach((r) => days.push(String(r[2])));
  assert.ok(days.length >= 3 && days.length <= 5, days.join(' '));
  days.forEach((d) => assert.strictEqual(new Date(d + 'T12:00:00Z').getUTCDay(), 0, d));
  assert.strictEqual(new Set(days.map((d) => d.slice(0, 7))).size >= days.length - 1, true, days.join(' '));
});

test('a person sees only their own tasks, and nothing about how often or how heavy', () => {
  const { admin, helper, task, day, A, H } = house();
  task(A, { titleEn: 'Admin only' }); task(H, { titleEn: 'Helper only' });
  const hers = day(helper);
  assert.deepStrictEqual(hers.tasks.map((t) => t.title), ['Helper only']);
  assert.strictEqual(hers.people, undefined); assert.strictEqual(hers.notDone, undefined);
  assert.deepStrictEqual(Object.keys(hers.tasks[0]).sort(), ['area', 'category', 'date', 'dish', 'id', 'kind', 'list', 'products', 'room', 'sent', 'setups', 'status', 'steps', 'title', 'urgency']);
  assert.deepStrictEqual(day(admin).tasks.map((t) => t.title), ['Admin only']);
});

test('the week of Pesach: nothing lands on Yom Tov or Shabbos', () => {
  const { helper, task, day, H } = house('2027-04-18T14:00:00Z');   // Sunday; Pesach is Thursday and Friday
  task(H, { frequency: 'daily' });
  const r = day(helper);
  assert.deepStrictEqual(r.days.map((d) => d.off), ['', '', '', '', 'yomtov', 'yomtov', 'shabbos']);
  assert.deepStrictEqual(r.tasks.map((t) => t.date), ['2027-04-18', '2027-04-19', '2027-04-20', '2027-04-21']);
});

test('a one-time task goes on its date; a date on Shabbos moves to Friday; no date means this week', () => {
  const { admin, task, day, A } = house();
  task(A, { titleEn: 'Dated', frequency: 'one-time', date: '2026-12-16' });
  task(A, { titleEn: 'On Shabbos', frequency: 'one-time', date: '2026-12-19' });
  task(A, { titleEn: 'Whenever', frequency: 'one-time' });
  task(A, { titleEn: 'Later', frequency: 'one-time', date: '2027-03-10' });
  const by = Object.fromEntries(day(admin).tasks.map((t) => [t.title, t.date]));
  assert.strictEqual(by['Dated'], '2026-12-16'); assert.strictEqual(by['On Shabbos'], '2026-12-18');
  assert.ok(by['Whenever'] >= '2026-12-14' && by['Whenever'] <= '2026-12-18'); assert.strictEqual(by['Later'], undefined);
  assert.strictEqual(day(admin).tasks.length, 3, 'and each only once');
});

test('done and not done again; a member cannot mark someone else\'s task, an admin can', () => {
  const { app, admin, helper, task, day, A, H } = house();
  task(A, { titleEn: 'Mine' }); task(H, { titleEn: 'Hers' });
  const mine = day(admin).tasks[0], hers = day(helper).tasks[0];
  assert.strictEqual(app.post({ action: 'done', session: helper.session, id: mine.id, done: true }).error, 'forbidden');
  assert.strictEqual(app.post({ action: 'done', session: helper.session, id: hers.id, done: true }).ok, true);
  assert.strictEqual(day(helper).tasks[0].status, 'done');
  assert.strictEqual(app.post({ action: 'done', session: helper.session, id: hers.id, done: true }).error, 'not_now');
  assert.strictEqual(app.post({ action: 'done', session: helper.session, id: hers.id, done: false }).ok, true);
  assert.strictEqual(day(helper).tasks[0].status, 'open');
  assert.strictEqual(app.post({ action: 'done', session: admin.session, id: hers.id, done: true }).ok, true);
  assert.strictEqual(app.post({ action: 'done', session: admin.session, id: 'nope', done: true }).error, 'no_such_task');
});

test('sending a task: just this once leaves the task with its owner; from now on moves it for good', () => {
  const { app, admin, helper, task, day, A, H } = house();
  task(A, { titleEn: 'Dishes', frequency: 'daily' });
  const today = day(admin).tasks.find((t) => t.date === '2026-12-14');
  assert.strictEqual(app.post({ action: 'send', session: helper.session, id: today.id, to: H, mode: 'today' }).error, 'forbidden');
  assert.strictEqual(app.post({ action: 'send', session: admin.session, id: today.id, to: 'nobody', mode: 'today' }).error, 'no_such_person');
  assert.strictEqual(app.post({ action: 'send', session: admin.session, id: today.id, to: H, mode: 'today' }).ok, true);
  let hers = day(helper).tasks;
  assert.deepStrictEqual(hers.map((t) => [t.date, t.sent]), [['2026-12-14', true]]);
  assert.strictEqual(day(admin).tasks.length, 4, 'the rest of the week stays with the owner');
  const tomorrow = day(admin).tasks.find((t) => t.date === '2026-12-15');
  assert.strictEqual(app.post({ action: 'send', session: admin.session, id: tomorrow.id, to: H, mode: 'always' }).ok, true);
  assert.strictEqual(day(admin).tasks.length, 0);
  assert.strictEqual(day(helper).tasks.length, 5);
  assert.strictEqual(app.post({ action: 'tasks', session: admin.session }).tasks[0].owner, H);
  app.at('2026-12-21T15:00:00Z');
  assert.deepStrictEqual(day(helper).tasks.map((t) => t.date), ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'], 'and next week it is hers from Sunday on');
  assert.strictEqual(day(admin).tasks.length, 0);
});

test('what was not done goes to an admin: tomorrow or next week; daily tasks are never asked about', () => {
  const { app, admin, helper, task, day, A, H } = house();
  task(H, { titleEn: 'Daily thing', frequency: 'daily' });
  task(H, { titleEn: 'Weekly thing', frequency: 'one-time', date: '2026-12-14', weight: 3 });
  task(H, { titleEn: 'Other thing', frequency: 'one-time', date: '2026-12-14' });
  day(helper);
  app.at('2026-12-15T15:00:00Z');   // Tuesday: Monday's tasks were left open
  const a = day(admin);
  assert.deepStrictEqual(a.notDone.map((t) => [t.title, t.who, t.date]).sort(), [['Other thing', 'Helper', '2026-12-14'], ['Weekly thing', 'Helper', '2026-12-14']]);
  assert.strictEqual(day(helper).notDone, undefined, 'a member is not asked');
  const [one, two] = a.notDone;
  assert.strictEqual(app.post({ action: 'decide', session: helper.session, id: one.id, choice: 'tomorrow' }).error, 'forbidden');
  assert.strictEqual(app.post({ action: 'decide', session: admin.session, id: one.id, choice: 'never' }).error, 'bad_choice');
  assert.strictEqual(app.post({ action: 'decide', session: admin.session, id: one.id, choice: 'tomorrow' }).date, '2026-12-16');
  const next = app.post({ action: 'decide', session: admin.session, id: two.id, choice: 'week' }).date;
  assert.ok(next >= '2026-12-20' && next <= '2026-12-25', next);
  assert.strictEqual(app.post({ action: 'decide', session: admin.session, id: one.id, choice: 'tomorrow' }).error, 'no_such_task', 'only once');
  assert.deepStrictEqual(day(admin).notDone, []);
  const hers = day(helper).tasks;
  assert.ok(hers.some((t) => t.title === one.title && t.date === '2026-12-16' && t.status === 'open'));
  assert.ok(hers.some((t) => t.title === 'Daily thing' && t.date === '2026-12-14' && t.status === 'not done'));
});

test('a weekly task moved to next week comes up only once there; a task that is not weekly is still moved', () => {
  const { app, admin, helper, task, day, H } = house();
  task(H, { titleEn: 'Every week', frequency: 'weekly' });
  task(H, { titleEn: 'Every month', frequency: 'one-time', date: '2026-12-14' });
  day(helper);
  app.at('2026-12-20T15:00:00Z');   // Sunday of the next week: last week's were left open
  const a = day(admin);
  assert.deepStrictEqual(a.notDone.map((t) => t.title).sort(), ['Every month', 'Every week']);
  const count = (title, from, to) => { app.at(from + 'T15:00:00Z'); const n = day(helper).tasks.filter((t) => t.title === title && t.date >= from && t.date <= to).length; app.at('2026-12-20T15:00:00Z'); return n; };
  const weekly = a.notDone.find((t) => t.title === 'Every week'), other = a.notDone.find((t) => t.title === 'Every month');
  const when = app.post({ action: 'decide', session: admin.session, id: weekly.id, choice: 'week' });
  assert.strictEqual(when.ok, true);
  assert.ok(when.date >= '2026-12-27' && when.date <= '2027-01-01', when.date);
  const moved = app.post({ action: 'decide', session: admin.session, id: other.id, choice: 'week' });
  assert.ok(moved.date >= '2026-12-27' && moved.date <= '2027-01-01', moved.date);
  assert.deepStrictEqual(day(admin).notDone, [], 'both have left the list');
  assert.strictEqual(app.post({ action: 'decide', session: admin.session, id: weekly.id, choice: 'week' }).error, 'no_such_task', 'only once');
  assert.strictEqual(day(helper).tasks.filter((t) => t.title === 'Every week').length, 1, 'this week: once');
  assert.strictEqual(count('Every week', '2026-12-27', '2027-01-02'), 1, 'next week: once, not twice');
  assert.strictEqual(count('Every month', '2026-12-27', '2027-01-02'), 1, 'the other task was moved there');
});

test('on Friday, "tomorrow" means the next working day', () => {
  const { app, admin, helper, task, day, H } = house('2026-12-17T15:00:00Z');   // Thursday
  task(H, { frequency: 'one-time', date: '2026-12-17' });
  day(helper);
  app.at('2026-12-18T15:00:00Z');
  const item = day(admin).notDone[0];
  assert.strictEqual(app.post({ action: 'decide', session: admin.session, id: item.id, choice: 'tomorrow' }).date, '2026-12-20');
});

test('one admin can be the one who is asked about what was not done', () => {
  const { app, admin, helper, add, task, day, H } = house();
  const second = add('Admin Two', 'admin', 'en');
  task(H, { frequency: 'one-time', date: '2026-12-14' });
  day(helper);
  app.at('2026-12-15T15:00:00Z');
  assert.strictEqual(day(admin).notDone.length, 1); assert.strictEqual(day(second).notDone.length, 1);
  assert.strictEqual(app.post({ action: 'notDoneTo', session: helper.session, id: second.id }).error, 'forbidden');
  assert.strictEqual(app.post({ action: 'notDoneTo', session: admin.session, id: H }).error, 'no_such_person', 'not a member');
  assert.strictEqual(app.post({ action: 'notDoneTo', session: admin.session, id: second.id }).ok, true);
  assert.strictEqual(day(admin).notDone, undefined);
  const item = day(second).notDone[0];
  assert.strictEqual(app.post({ action: 'decide', session: admin.session, id: item.id, choice: 'tomorrow' }).error, 'forbidden');
  assert.strictEqual(app.post({ action: 'decide', session: second.session, id: item.id, choice: 'tomorrow' }).ok, true);
  assert.deepStrictEqual(app.post({ action: 'people', session: admin.session }).people.map((p) => p.notDoneTo), [false, false, true]);
});

test('a task done late leaves the not-done list', () => {
  const { app, admin, helper, task, day, H } = house();
  task(H, { frequency: 'one-time', date: '2026-12-14' });
  const t = day(helper).tasks[0];
  app.at('2026-12-15T15:00:00Z');
  assert.strictEqual(day(admin).notDone.length, 1);
  assert.strictEqual(app.post({ action: 'done', session: helper.session, id: t.id, done: true }).ok, true);
  assert.deepStrictEqual(day(admin).notDone, []);
});

test('only admins reach the task library; what they save is checked', () => {
  const { app, admin, helper, task, A, H } = house();
  for (const action of ['tasks', 'saveTask', 'send', 'decide', 'notDoneTo']) assert.strictEqual(app.post({ action, session: helper.session, titleEn: 'x' }).error, 'forbidden', action);
  const base = { action: 'saveTask', session: admin.session, titleEn: 'T', area: 'Home', category: 'Cleaning', frequency: 'weekly', weight: 2, owner: A };
  const bad = (over, code) => assert.strictEqual(app.post(Object.assign({}, base, over)).error, code, code);
  bad({ titleEn: ' ' }, 'bad_title'); bad({ area: 'Garage' }, 'bad_area'); bad({ category: 'Fun' }, 'bad_category'); bad({ frequency: 'hourly' }, 'bad_frequency');
  bad({ weight: 9 }, 'bad_weight'); bad({ owner: 'nobody' }, 'no_such_person'); bad({ date: '2026-12-16' }, 'bad_date'); bad({ frequency: 'one-time', date: '2026-02-31' }, 'bad_date');
  bad({ id: 'T-missing' }, 'no_such_task');
  assert.strictEqual(app.sheets.Tasks.rows.length, 1, 'nothing was saved');
  const id = task(A, { titleEn: '=IMPORTRANGE("x")' });
  assert.strictEqual(String(app.sheets.Tasks.rows[1][1])[0], "'", 'a title typed like a formula is kept as plain words');
  const list = app.post({ action: 'tasks', session: admin.session });
  assert.deepStrictEqual(list.tasks.map((t) => [t.id, t.frequency, t.weight, t.owner, t.active]), [[id, 'weekly', 2, A, true]]);
  assert.deepStrictEqual(list.people.map((p) => p.name), ['Admin One', 'Helper']);
});

test('changing a task: a new owner takes its open rows, switching it off removes them', () => {
  const { app, admin, helper, task, day, A, H } = house();
  const id = task(A, { titleEn: 'Plants', frequency: 'daily' });
  assert.strictEqual(day(admin).tasks.length, 5);
  const save = (over) => app.post(Object.assign({ action: 'saveTask', session: admin.session, id, titleEn: 'Water the plants', area: 'Home', category: 'Cleaning', frequency: 'daily', weight: 1, owner: A }, over));
  assert.strictEqual(save({ owner: H }).ok, true);
  assert.strictEqual(day(admin).tasks.length, 0);
  assert.deepStrictEqual([...new Set(day(helper).tasks.map((t) => t.title))], ['Water the plants']);
  assert.strictEqual(save({ owner: H, active: false }).ok, true);
  assert.strictEqual(day(helper).tasks.length, 0);
  assert.strictEqual(app.post({ action: 'tasks', session: admin.session }).tasks[0].active, false);
});

test('a monthly task comes once a month, a weekly task once a week, over three months', () => {
  const { app, admin, task, day, A } = house();
  task(A, { titleEn: 'Monthly', frequency: 'monthly' }); task(A, { titleEn: 'Weekly' });
  for (let w = 0; w < 13; w++) {
    app.at(new Date(Date.parse(MON) + w * 7 * 86400000).toISOString());
    if (w % 4 === 3) admin.session = app.post({ action: 'signin', key: admin.key, pin: '4821' }).session;   // a phone stays signed in 30 days
    day(admin);
  }
  const tasks = Object.fromEntries(app.sheets.Tasks.rows.slice(1).map((r) => [r[0], r[1]]));
  const rows = app.sheets.Schedule.rows.slice(1).map((r) => ({ title: tasks[r[1]], date: r[2], week: r[3] }));
  const perMonth = {};
  rows.filter((r) => r.title === 'Monthly').forEach((r) => { perMonth[r.date.slice(0, 7)] = (perMonth[r.date.slice(0, 7)] || 0) + 1; });
  assert.strictEqual(perMonth['2027-01'], 1); assert.strictEqual(perMonth['2027-02'], 1); assert.ok((perMonth['2026-12'] || 0) <= 1);
  const weeks = rows.filter((r) => r.title === 'Weekly').map((r) => r.week);
  assert.strictEqual(new Set(weeks).size, weeks.length, 'never twice in a week');
  assert.ok(weeks.length >= 13);
});

test('someone who was switched off gets no new tasks', () => {
  const { app, admin, helper, task, day, H } = house();
  task(H, { frequency: 'daily' });
  app.post({ action: 'setActive', session: admin.session, id: H, active: false });
  day(admin);
  assert.strictEqual(app.sheets.Schedule.rows.length, 1);
});

// ---- build 20: Jewish days, seasons, times a year, lead days, urgency, steps
test('Jewish days fall on the right dates (checked against Hebcal for 5787 and 5788)', () => {
  const { app } = house();
  const on = (key, hy) => app.ctx.iso_(app.ctx.jewishDay_(key, hy));
  const want = { 'tu-bishvat': '2027-01-23', 'purim': '2027-03-23', 'pesach': '2027-04-22', 'lag-baomer': '2027-05-25', 'shavuos': '2027-06-11',
    'gimmel-tammuz': '2027-07-08', 'elul': '2027-09-03', 'tisha-bav': '2027-08-12' };
  Object.keys(want).forEach((k) => assert.strictEqual(on(k, 5787), want[k], k));
  assert.strictEqual(on('rosh-hashana', 5788), '2027-10-02');
  assert.strictEqual(on('yom-kippur', 5788), '2027-10-11');
  assert.strictEqual(on('sukkos', 5788), '2027-10-16');
  assert.strictEqual(on('simchas-torah', 5788), '2027-10-24');
  assert.strictEqual(on('chanukah', 5788), '2027-12-25');
  assert.strictEqual(on('chanukah', 5787), '2026-12-05');
  assert.strictEqual(on('yud-tes-kislev', 5787), '2026-11-29');
  assert.strictEqual(on('yud-shevat', 5787), '2027-01-18');
  assert.strictEqual(on('yud-alef-nissan', 5787), '2027-04-18');
});

test('a yearly task two weeks before Pesach comes in the week it is due, on that day', () => {
  const { app, task, day, admin, A } = house('2027-04-05T15:00:00Z');   // Monday; Pesach is Thursday April 22
  const id = task(A, { titleEn: 'Clean the car for Pesach', frequency: 'yearly', anchorType: 'jewish', anchorValue: 'pesach', lead: 14 });
  assert.strictEqual(day(admin).tasks.length, 1);
  assert.strictEqual(day(admin).tasks[0].date, '2027-04-08', 'Thursday April 8, fourteen days before');
  const lib = app.post({ action: 'tasks', session: admin.session }).tasks.find((t) => t.id === id);
  assert.deepStrictEqual([lib.anchorType, lib.anchorValue, lib.lead], ['jewish', 'pesach', 14]);
  app.at('2027-04-12T15:00:00Z');
  assert.strictEqual(day(admin).tasks.length, 0, 'once a year: not the next week');
});

test('due on Yom Tov or Shabbos, it goes on the working day before', () => {
  const { task, day, admin, A } = house('2027-04-19T15:00:00Z');       // Monday of Pesach week
  task(A, { titleEn: 'On Pesach itself', frequency: 'yearly', anchorType: 'jewish', anchorValue: 'pesach', lead: 0 });
  assert.strictEqual(day(admin).tasks[0].date, '2027-04-21', 'Erev Pesach');
});

test('a season, a date, and Elul', () => {
  const { task, day, admin, A } = house('2027-06-20T15:00:00Z');   // Sunday; summer starts Monday June 21
  task(A, { titleEn: 'Summer', frequency: 'yearly', anchorType: 'season', anchorValue: 'summer' });
  task(A, { titleEn: 'A date', frequency: 'yearly', anchorType: 'date', anchorValue: '06-24' });
  const mine = day(admin).tasks.map((t) => t.title + ' ' + t.date).sort();
  assert.deepStrictEqual(mine, ['A date 2027-06-24', 'Summer 2027-06-21']);
  const later = house('2027-08-30T15:00:00Z');
  later.task(later.A, { titleEn: 'Check the mezuzos', frequency: 'yearly', anchorType: 'jewish', anchorValue: 'elul' });
  assert.ok(later.day(later.admin).tasks.some((t) => t.title === 'Check the mezuzos' && t.date === '2027-09-03'), '1 Elul is Friday September 3');
});

test('so many times a year: spread out, one of them pinned to its day', () => {
  const { app, task, admin, A } = house('2027-01-03T15:00:00Z');
  const id = task(A, { titleEn: 'AC filters', frequency: '3 times a year', anchorType: 'jewish', anchorValue: 'pesach', lead: 7 });
  const due = app.ctx.dueDates_(app.ctx.tasks_().list.find((t) => t.id === id), '2027-06-01').filter((d) => d.startsWith('2027'));
  assert.ok(due.includes('2027-04-15'), 'one a week before Pesach');
  assert.strictEqual(due.length, 3, 'three in the year');
  const gaps = due.slice(1).map((d, i) => app.ctx.dayNum_(d) - app.ctx.dayNum_(due[i]));
  assert.ok(gaps.every((g) => g >= 120 && g <= 125), 'about four months apart: ' + gaps);
  // with no day of its own, still three a year, spread
  const free = task(A, { titleEn: 'Twice', frequency: '2 times a year' });
  const two = app.ctx.dueDates_(app.ctx.tasks_().list.find((t) => t.id === free), '2027-06-01').filter((d) => d.startsWith('2027'));
  assert.strictEqual(two.length, 2);
  assert.strictEqual(app.post({ action: 'saveTask', session: admin.session, titleEn: 'x', area: 'Home', category: 'Cleaning', frequency: '13 times a year', weight: 2, owner: A }).error, 'bad_frequency');
});

test('a one-time task tied to a Jewish day comes once, at the next one', () => {
  const { app, task, day, admin, A } = house('2027-03-15T15:00:00Z');   // Monday; Purim is Tuesday March 23
  task(A, { titleEn: 'Order mishloach manos', frequency: 'one-time', anchorType: 'jewish', anchorValue: 'purim', lead: 7 });
  assert.strictEqual(day(admin).tasks.find((t) => t.title === 'Order mishloach manos').date, '2027-03-16');
  app.at('2027-03-22T15:00:00Z');
  assert.ok(!day(admin).tasks.some((t) => t.title === 'Order mishloach manos' && t.date > '2027-03-16'), 'only once');
});

test('urgent and start of the week go on the first working day', () => {
  const { task, day, admin, A } = house();   // Monday
  ['One', 'Two', 'Three'].forEach((n) => task(A, { titleEn: n, weight: 4 }));
  task(A, { titleEn: 'Start', urgency: 'start of week' });
  task(A, { titleEn: 'Now', frequency: 'one-time', urgency: 'urgent' });
  const mine = day(admin).tasks;
  assert.strictEqual(mine.find((t) => t.title === 'Start').date, '2026-12-14');
  const now = mine.find((t) => t.title === 'Now');
  assert.strictEqual(now.urgency, 'urgent');
});

test('what a task needs is checked: a time of year, lead days, urgency and steps', () => {
  const { app, admin, A } = house();
  const save = (over) => app.post(Object.assign({ action: 'saveTask', session: admin.session, titleEn: 'x', area: 'Home', category: 'Cleaning', frequency: 'yearly', weight: 2, owner: A }, over));
  assert.strictEqual(save({ anchorType: 'jewish', anchorValue: 'xmas' }).error, 'bad_anchor');
  assert.strictEqual(save({ anchorType: 'date', anchorValue: '02-30' }).error, 'bad_anchor');
  assert.strictEqual(save({ anchorType: 'moon', anchorValue: 'full' }).error, 'bad_anchor');
  assert.strictEqual(save({ anchorType: 'season', anchorValue: 'summer', lead: 500 }).error, 'bad_lead');
  assert.strictEqual(save({ urgency: 'whenever' }).error, 'bad_urgency');
  assert.strictEqual(save({ steps: [{ titleEn: 'a', frequency: 'hourly' }] }).error, 'bad_steps');
  assert.strictEqual(save({ steps: 'no' }).error, 'bad_steps');
  const weekly = save({ frequency: 'weekly', anchorType: 'jewish', anchorValue: 'pesach' });
  assert.strictEqual(weekly.ok, true);
  const row = app.sheets.Tasks.rows.find((r) => r[0] === weekly.id);
  assert.strictEqual(row[9], '', 'a weekly task is not tied to a time of year');
});

test('steps: one card and one tick; a step with its own turn shows only the first time in each turn', () => {
  const { app, task, day, admin, A } = house();
  const id = task(A, { titleEn: 'Set up the licht', days: ['fri'], steps: [{ titleEn: 'Put in candles' }, { titleEn: 'Shine the licht', titleEs: 'Brillar', frequency: 'monthly' }] });
  const lib = app.post({ action: 'tasks', session: admin.session });
  assert.strictEqual(lib.tasks.filter((t) => t.titleEn === 'Shine the licht').length, 0, 'a step is not a task of its own');
  assert.deepStrictEqual(lib.tasks.find((t) => t.id === id).steps.map((s) => s.titleEn + '/' + s.frequency), ['Put in candles/', 'Shine the licht/monthly']);
  let mine = day(admin).tasks;
  assert.strictEqual(mine.length, 1, 'only the task is on the day');
  assert.deepStrictEqual(mine[0].steps, ['Put in candles', 'Shine the licht'], 'the first Friday of the month: both');
  app.at('2026-12-21T15:00:00Z');
  mine = day(admin).tasks;
  assert.deepStrictEqual(mine.find((t) => t.date === '2026-12-25').steps, ['Put in candles'], 'later in the month: only the step done every time');
  // changing the steps: one kept, one dropped, one added
  const steps = app.post({ action: 'tasks', session: admin.session }).tasks.find((t) => t.id === id).steps;
  const r = app.post({ action: 'saveTask', session: admin.session, id, titleEn: 'Set up the licht', area: 'Home', category: 'Cleaning', frequency: 'weekly', days: ['fri'], weight: 2, owner: A,
    steps: [{ id: steps[0].id, titleEn: 'Put in new candles' }, { titleEn: 'Fill the oil' }] });
  assert.strictEqual(r.ok, true);
  const now = app.post({ action: 'tasks', session: admin.session }).tasks.find((t) => t.id === id).steps.map((s) => s.titleEn);
  assert.deepStrictEqual(now, ['Put in new candles', 'Fill the oil']);
  assert.strictEqual(app.post({ action: 'saveTask', session: admin.session, id, titleEn: 'Set up the licht', area: 'Home', category: 'Cleaning', frequency: 'weekly', days: ['fri'], weight: 2, owner: A }).ok, true);
  assert.strictEqual(app.post({ action: 'tasks', session: admin.session }).tasks.find((t) => t.id === id).steps.length, 2, 'saved without steps: they stay');
  const hers = app.post({ action: 'day', session: admin.session }).tasks.find((t) => t.date === '2026-12-25');
  assert.ok(hers.steps.includes('Fill the oil'));
});

test('steps and a time of year said out loud are kept', () => {
  const app = load({ props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'test' }, understood: JSON.stringify({ tasks: [
    { title: 'Kasher the kitchen', frequency: 'yearly', when: 'pesach', lead_days: 3, steps: [{ title: 'Boil the pots' }, { title: 'Cover the counters', frequency: 'nonsense' }] },
    { title: 'Fix the gate', frequency: 'one-time', urgent: true }] }) });
  app.at(MON);
  const admin = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Admin One', pin: '4821', language: 'en' });
  const r = app.post({ action: 'sayTask', session: admin.session, audio: Buffer.from('x').toString('base64') });
  assert.strictEqual(r.added, 2);
  const lib = app.post({ action: 'tasks', session: admin.session }).tasks;
  const k = lib.find((t) => t.titleEn === 'Kasher the kitchen');
  assert.deepStrictEqual([k.anchorType, k.anchorValue, k.lead, k.pending], ['jewish', 'pesach', 3, true]);
  assert.deepStrictEqual(k.steps.map((s) => s.titleEn + '/' + s.frequency), ['Boil the pots/', 'Cover the counters/']);
  assert.strictEqual(lib.find((t) => t.titleEn === 'Fix the gate').urgency, 'urgent');
});

console.log('\n' + passed + ' checks passed');
