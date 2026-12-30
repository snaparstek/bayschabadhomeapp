// Checks of sign-in and roles in backend/Code.gs. Run: node tests/backend.test.js
const assert = require('assert');
const { load } = require('./mock-google');

const MIN = 60 * 1000, DAY = 24 * 60 * MIN;
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok  ' + name); }
function firstAdmin(app, pin = '4821') {
  const r = app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'First Admin', pin, language: 'en' });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  return r;
}
const fresh = (options = {}) => load(Object.assign(options, { props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'test' } }));

test('a new house needs setup, and says nothing else', () => {
  const app = fresh();
  assert.deepStrictEqual(app.get(), { ok: true, build: app.ctx.BUILD, needsSetup: true });
});

test('the first admin needs the passphrase', () => {
  const app = fresh();
  assert.strictEqual(app.post({ action: 'bootstrap', passphrase: 'nope', name: 'X', pin: '1234' }).error, 'wrong_passphrase');
  assert.strictEqual(app.post({ action: 'bootstrap', name: 'X', pin: '1234' }).error, 'wrong_passphrase');
  assert.strictEqual(app.post({ action: 'bootstrap', passphrase: 'open sesame', name: '  ', pin: '1234' }).error, 'bad_name');
  assert.strictEqual(app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'X', pin: '12345' }).error, 'bad_pin');
  assert.strictEqual(app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'X', pin: 1234 }).error, 'bad_pin');
  assert.strictEqual(app.sheets.Members.rows.length, 1, 'nothing was added');
  const r = firstAdmin(app);
  assert.strictEqual(r.me.role, 'admin');
  assert.match(r.key, /^[0-9a-f]{64}$/); assert.match(r.session, /^[0-9a-f]{64}$/);
  assert.strictEqual(app.get().needsSetup, false);
});

test('setup cannot be repeated once an admin exists', () => {
  const app = fresh(); firstAdmin(app);
  assert.strictEqual(app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'Second', pin: '1111' }).error, 'already_set_up');
});

test('with no passphrase set, setup is closed', () => {
  const app = load({ props: {} });
  assert.strictEqual(app.post({ action: 'bootstrap', passphrase: '', name: 'X', pin: '1234' }).error, 'wrong_passphrase');
  assert.strictEqual(app.post({ action: 'bootstrap', name: 'X', pin: '1234' }).error, 'wrong_passphrase');
});

test('wrong passphrases bring a pause', () => {
  const app = fresh();
  for (let i = 0; i < 4; i++) assert.strictEqual(app.post({ action: 'bootstrap', passphrase: 'guess' + i, name: 'X', pin: '1234' }).error, 'wrong_passphrase');
  assert.strictEqual(app.post({ action: 'bootstrap', passphrase: 'guess', name: 'X', pin: '1234' }).error, 'paused');
  assert.strictEqual(app.post({ action: 'bootstrap', passphrase: 'open sesame', name: 'X', pin: '1234' }).error, 'paused', 'even the right one waits');
  app.later(16 * MIN);
  firstAdmin(app);
});

test('an admin who lost their link gets a fresh one with their name and the passphrase', () => {
  const app = fresh(); const first = firstAdmin(app);
  const added = app.post({ action: 'addPerson', session: first.session, name: 'Helper', role: 'member', language: 'es' });
  assert.strictEqual(app.post({ action: 'recover', passphrase: 'nope', name: 'First Admin' }).error, 'wrong_passphrase');
  assert.strictEqual(app.post({ action: 'recover', name: 'First Admin' }).error, 'wrong_passphrase');
  assert.strictEqual(app.post({ action: 'recover', passphrase: 'open sesame', name: 'Nobody' }).error, 'no_such_admin');
  assert.strictEqual(app.post({ action: 'recover', passphrase: 'open sesame', name: '' }).error, 'no_such_admin');
  assert.strictEqual(app.post({ action: 'recover', passphrase: 'open sesame', name: 'Helper' }).error, 'no_such_admin', 'not for members');
  assert.strictEqual(app.post({ action: 'me', session: first.session }).ok, true, 'nothing changed so far');
  const r = app.post({ action: 'recover', passphrase: 'open sesame', name: '  first admin ' });
  assert.strictEqual(r.ok, true, JSON.stringify(r)); assert.match(r.key, /^[0-9a-f]{64}$/);
  assert.deepStrictEqual(Object.keys(r).sort(), ['key', 'ok'], 'a link only: no session without a PIN');
  assert.strictEqual(app.post({ action: 'me', session: first.session }).error, 'signed_out', 'old phones are signed out');
  assert.strictEqual(app.post({ action: 'who', key: first.key }).error, 'bad_key', 'the old link is shut');
  assert.strictEqual(app.post({ action: 'signin', key: r.key, pin: '4821' }).ok, false, 'the old PIN is gone');
  assert.deepStrictEqual(app.post({ action: 'who', key: r.key }), { ok: true, name: 'First Admin', language: 'en', hasPin: false });
  const again = app.post({ action: 'setpin', key: r.key, pin: '9035' });
  assert.strictEqual(again.ok, true); assert.strictEqual(again.me.role, 'admin');
  assert.strictEqual(app.post({ action: 'who', key: added.key }).ok, true, 'other people are untouched');
  assert.ok(!JSON.stringify(app.props).includes(r.key), 'the new key is kept scrambled too');
});

test('guessing the passphrase on the lost-link door brings a pause', () => {
  const app = fresh(); firstAdmin(app);
  for (let i = 0; i < 4; i++) assert.strictEqual(app.post({ action: 'recover', passphrase: 'guess' + i, name: 'First Admin' }).error, 'wrong_passphrase');
  assert.strictEqual(app.post({ action: 'recover', passphrase: 'guess', name: 'First Admin' }).error, 'paused');
  assert.strictEqual(app.post({ action: 'recover', passphrase: 'open sesame', name: 'First Admin' }).error, 'paused', 'even the right one waits');
  app.later(16 * MIN);
  assert.strictEqual(app.post({ action: 'recover', passphrase: 'open sesame', name: 'First Admin' }).ok, true);
});

test('with no passphrase set, the lost-link door stays shut', () => {
  const app = fresh(); firstAdmin(app);
  delete app.props.PASSPHRASE;
  assert.strictEqual(app.post({ action: 'recover', passphrase: '', name: 'First Admin' }).error, 'wrong_passphrase');
  assert.strictEqual(app.post({ action: 'recover', name: 'First Admin' }).error, 'wrong_passphrase');
});

test('nothing used to sign in is kept in readable form', () => {
  const app = fresh(); const r = firstAdmin(app, '4821');
  const stored = JSON.stringify(app.props) + JSON.stringify(app.sheets.Members.rows);
  assert.ok(!stored.includes(r.key), 'link key'); assert.ok(!stored.includes(r.session), 'session');
  const record = JSON.parse(app.props['A_' + r.me.id]);
  assert.match(record.p, /^[0-9a-f]{64}$/, 'the PIN is kept scrambled'); assert.strictEqual(record.s.length, 16);
  assert.ok(Object.values(app.props).every((v) => v !== '4821' && !v.includes('"4821"')), 'PIN');
  assert.ok(!JSON.stringify(app.sheets.Members.rows).match(/[0-9a-f]{40}/), 'no scrambled values in the Sheet either');
});

test('a signed-in person is recognised; no session, a made-up one or junk is not', () => {
  const app = fresh(); const r = firstAdmin(app);
  assert.strictEqual(app.post({ action: 'me', session: r.session }).me.name, 'First Admin');
  assert.strictEqual(app.post({ action: 'me' }).error, 'signed_out');
  assert.strictEqual(app.post({ action: 'me', session: 'a'.repeat(64) }).error, 'signed_out');
  assert.strictEqual(app.post({ action: 'me', session: { $ne: 1 } }).error, 'signed_out');
  assert.strictEqual(app.post({ action: 'people' }).error, 'signed_out');
  assert.strictEqual(app.post({ action: 'toString', session: r.session }).error, 'unknown_action');
  assert.strictEqual(app.post({ action: 'constructor' }).error, 'unknown_action');
  assert.strictEqual(app.raw('not json').error, 'server');
});

function withMember(app, admin, role = 'member') {
  const added = app.post({ action: 'addPerson', session: admin.session, name: 'Helper', role, language: 'es' });
  assert.strictEqual(added.ok, true, JSON.stringify(added));
  return added;
}

test('a new person opens their link, chooses a PIN once, and signs in with it', () => {
  const app = fresh(); const admin = firstAdmin(app); const added = withMember(app, admin);
  assert.deepStrictEqual(app.post({ action: 'who', key: added.key }), { ok: true, name: 'Helper', language: 'es', hasPin: false });
  assert.strictEqual(app.post({ action: 'signin', key: added.key, pin: '1234' }).error, 'no_pin');
  assert.strictEqual(app.post({ action: 'setpin', key: added.key, pin: '12' }).error, 'bad_pin');
  const set = app.post({ action: 'setpin', key: added.key, pin: '7359' });
  assert.strictEqual(set.me.role, 'member');
  assert.strictEqual(app.post({ action: 'setpin', key: added.key, pin: '0000' }).error, 'has_pin', 'the PIN cannot be replaced through the link');
  assert.strictEqual(app.post({ action: 'who', key: added.key }).hasPin, true);
  assert.strictEqual(app.post({ action: 'signin', key: added.key, pin: '7359' }).ok, true);
  assert.strictEqual(app.post({ action: 'who', key: 'f'.repeat(64) }).error, 'bad_key');
  assert.strictEqual(app.post({ action: 'who', key: 'short' }).error, 'bad_key');
});

test('a member reaches only their own things: every admin action is refused', () => {
  const app = fresh(); const admin = firstAdmin(app); const added = withMember(app, admin);
  const member = app.post({ action: 'setpin', key: added.key, pin: '7359' });
  for (const action of ['people', 'addPerson', 'newLink', 'setActive', 'feedback']) {
    const r = app.post({ action, session: member.session, id: admin.me.id, name: 'Sneak', role: 'admin', active: false, audio: 'AAAA' });
    assert.strictEqual(r.error, 'forbidden', action);
  }
  assert.strictEqual(app.sheets.Members.rows.length, 3, 'nobody was added');
  assert.strictEqual(app.sheets.Feedback.rows.length, 1, 'no feedback was saved');
  assert.strictEqual(app.post({ action: 'me', session: admin.session }).ok, true, 'the admin is untouched');
  // a member cannot make themselves an admin by saying so
  assert.strictEqual(app.post({ action: 'me', session: member.session, role: 'admin' }).me.role, 'member');
  assert.strictEqual(app.post({ action: 'language', session: member.session, language: 'en', role: 'admin' }).me.role, 'member');
});

test('five wrong PINs bring a 15 minute pause, then the right PIN works again', () => {
  const app = fresh(); const admin = firstAdmin(app, '4821');
  for (let i = 0; i < 4; i++) assert.strictEqual(app.post({ action: 'signin', key: admin.key, pin: '000' + i }).error, 'wrong_pin');
  const fifth = app.post({ action: 'signin', key: admin.key, pin: '9999' });
  assert.strictEqual(fifth.error, 'paused'); assert.strictEqual(fifth.minutes, 15);
  assert.strictEqual(app.post({ action: 'signin', key: admin.key, pin: '4821' }).error, 'paused', 'the right PIN waits too');
  app.later(14 * MIN);
  assert.strictEqual(app.post({ action: 'signin', key: admin.key, pin: '4821' }).error, 'paused');
  app.later(2 * MIN);
  assert.strictEqual(app.post({ action: 'signin', key: admin.key, pin: '4821' }).ok, true);
});

test('each pause is twice as long as the last, up to a day', () => {
  const app = fresh(); const admin = firstAdmin(app, '4821');
  const expected = [15, 30, 60, 120, 240, 480, 960, 1440, 1440];
  for (const minutes of expected) {
    let last;
    for (let i = 0; i < 5; i++) last = app.post({ action: 'signin', key: admin.key, pin: '0000' });
    assert.strictEqual(last.error, 'paused'); assert.strictEqual(last.minutes, minutes);
    app.later((minutes + 1) * MIN);
  }
  assert.strictEqual(app.post({ action: 'signin', key: admin.key, pin: '4821' }).ok, true);
  let last;
  for (let i = 0; i < 5; i++) last = app.post({ action: 'signin', key: admin.key, pin: '0000' });
  assert.strictEqual(last.minutes, 15, 'back to the short pause after a right PIN');
});

test('a right PIN clears the count of wrong ones', () => {
  const app = fresh(); const admin = firstAdmin(app, '4821');
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < 4; i++) assert.strictEqual(app.post({ action: 'signin', key: admin.key, pin: '0000' }).error, 'wrong_pin');
    assert.strictEqual(app.post({ action: 'signin', key: admin.key, pin: '4821' }).ok, true);
  }
});

test('a phone stays signed in for 30 days, then the PIN is asked again', () => {
  const app = fresh(); const admin = firstAdmin(app);
  app.later(29 * DAY);
  assert.strictEqual(app.post({ action: 'me', session: admin.session }).ok, true);
  app.later(2 * DAY);
  assert.strictEqual(app.post({ action: 'me', session: admin.session }).error, 'signed_out');
  assert.strictEqual(app.post({ action: 'signin', key: admin.key, pin: '4821' }).ok, true);
});

test('signing out ends that session only', () => {
  const app = fresh(); const admin = firstAdmin(app);
  const second = app.post({ action: 'signin', key: admin.key, pin: '4821' });
  assert.strictEqual(app.post({ action: 'signout', session: admin.session }).ok, true);
  assert.strictEqual(app.post({ action: 'me', session: admin.session }).error, 'signed_out');
  assert.strictEqual(app.post({ action: 'me', session: second.session }).ok, true);
});

test('a new link stops the old link, the old PIN and every signed-in phone', () => {
  const app = fresh(); const admin = firstAdmin(app); const added = withMember(app, admin);
  const member = app.post({ action: 'setpin', key: added.key, pin: '7359' });
  const again = app.post({ action: 'newLink', session: admin.session, id: added.id });
  assert.notStrictEqual(again.key, added.key);
  assert.strictEqual(app.post({ action: 'who', key: added.key }).error, 'bad_key');
  assert.strictEqual(app.post({ action: 'me', session: member.session }).error, 'signed_out');
  assert.strictEqual(app.post({ action: 'who', key: again.key }).hasPin, false);
  assert.strictEqual(app.post({ action: 'me', session: admin.session }).ok, true, 'other people stay signed in');
  assert.strictEqual(app.post({ action: 'newLink', session: admin.session, id: 'nobody' }).error, 'no_such_person');
});

test('switching a person off signs them out and closes their link; on again reopens it', () => {
  const app = fresh(); const admin = firstAdmin(app); const added = withMember(app, admin);
  const member = app.post({ action: 'setpin', key: added.key, pin: '7359' });
  assert.strictEqual(app.post({ action: 'setActive', session: admin.session, id: added.id, active: false }).ok, true);
  assert.strictEqual(app.post({ action: 'me', session: member.session }).error, 'signed_out');
  assert.strictEqual(app.post({ action: 'signin', key: added.key, pin: '7359' }).error, 'bad_key');
  assert.strictEqual(app.post({ action: 'newLink', session: admin.session, id: added.id }).error, 'not_active');
  assert.strictEqual(app.post({ action: 'setActive', session: admin.session, id: added.id, active: true }).ok, true);
  assert.strictEqual(app.post({ action: 'signin', key: added.key, pin: '7359' }).ok, true);
});

test('the last admin cannot be switched off, and nobody switches themselves off', () => {
  const app = fresh(); const admin = firstAdmin(app);
  assert.strictEqual(app.post({ action: 'setActive', session: admin.session, id: admin.me.id, active: false }).error, 'yourself');
  const other = withMember(app, admin, 'admin');
  const second = app.post({ action: 'setpin', key: other.key, pin: '2468' });
  assert.strictEqual(app.post({ action: 'setActive', session: second.session, id: admin.me.id, active: false }).ok, true);
  assert.strictEqual(app.post({ action: 'setActive', session: second.session, id: other.id, active: false }).error, 'yourself');
  assert.strictEqual(app.get().needsSetup, false);
});

test('the people list shows who has opened their link, and never anything to sign in with', () => {
  const app = fresh(); const admin = firstAdmin(app); const added = withMember(app, admin);
  const list = app.post({ action: 'people', session: admin.session });
  assert.deepStrictEqual(list.people.map((p) => [p.name, p.role, p.language, p.active, p.hasLink, p.hasPin]),
    [['First Admin', 'admin', 'en', true, true, true], ['Helper', 'member', 'es', true, true, false]]);
  assert.ok(!JSON.stringify(list).includes(added.key) && !JSON.stringify(list).match(/[0-9a-f]{40}/));
});

test('each person changes only their own language', () => {
  const app = fresh(); const admin = firstAdmin(app); const added = withMember(app, admin);
  const member = app.post({ action: 'setpin', key: added.key, pin: '7359' });
  assert.strictEqual(app.post({ action: 'language', session: member.session, language: 'en', id: admin.me.id }).me.language, 'en');
  assert.strictEqual(app.post({ action: 'language', session: member.session, language: 'fr' }).error, 'bad_language');
  const list = app.post({ action: 'people', session: admin.session }).people;
  assert.deepStrictEqual(list.map((p) => p.language), ['en', 'en']);
});

test('a name typed like a formula is stored as plain words', () => {
  const app = fresh(); const admin = firstAdmin(app);
  app.post({ action: 'addPerson', session: admin.session, name: '=HYPERLINK("x")', role: 'member' });
  assert.strictEqual(String(app.sheets.Members.rows[2][1])[0], "'");
});

test('feedback is saved under the signed-in admin\'s name, whatever the phone claims', () => {
  const app = fresh(); const admin = firstAdmin(app);
  const r = app.post({ action: 'feedback', session: admin.session, from: 'Someone Else', screen: 'day', mime: 'audio/webm', audio: Buffer.from('sound').toString('base64') });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.transcribed, true);
  assert.strictEqual(app.sheets.Feedback.rows[1][1], 'First Admin');
  assert.strictEqual(app.sheets.Feedback.rows[1][6], 'new');
  assert.strictEqual(app.post({ action: 'feedback', passphrase: 'open sesame', audio: 'AAAA' }).error, 'signed_out', 'the old passphrase no longer sends feedback');
});

const JPEG = 'data:image/jpeg;base64,' + Buffer.from('a picture').toString('base64');
const SOUND = Buffer.from('sound').toString('base64');

test('a voice note and a picture go in together: the words said first, then the words in the picture', () => {
  const app = fresh({ heard: 'Add these to the list' }); const admin = firstAdmin(app);
  const r = app.post({ action: 'feedback', session: admin.session, screen: 'shop', mime: 'audio/mp4', audio: SOUND, image: JPEG });
  assert.deepStrictEqual([r.ok, r.transcribed, r.read], [true, true, true]);
  const note = app.sheets['Voice notes'].rows[1];
  assert.strictEqual(note[4], 'Add these to the list\n\nFrom the picture:\nMilk 2\nChallah\nThe picture shows: a handwritten list.');
  assert.strictEqual(note[6], 'yes'); assert.ok(note[3]); assert.ok(note[7]); assert.notStrictEqual(note[3], note[7]);
  assert.strictEqual(app.sheets['Voice notes'].rows[0][7], 'picture file link');
  assert.strictEqual(app.sheets.Feedback.rows.length, 2); assert.strictEqual(app.sheets.Feedback.rows[1][6], 'new');
});

test('a picture can be sent alone, and a picture that cannot be read still arrives', () => {
  const app = fresh(); const admin = firstAdmin(app);
  assert.strictEqual(app.post({ action: 'feedback', session: admin.session, image: JPEG }).read, true);
  assert.strictEqual(app.sheets['Voice notes'].rows[1][3], '');
  assert.strictEqual(app.sheets['Voice notes'].rows[1][4].indexOf('From the picture:'), 0);
  const dark = fresh({ seen: '' }); const boss = firstAdmin(dark);
  const r = dark.post({ action: 'feedback', session: boss.session, audio: SOUND, image: JPEG });
  assert.deepStrictEqual([r.ok, r.transcribed, r.read], [true, true, false]);
  assert.ok(dark.sheets['Voice notes'].rows[1][4].indexOf('could not be read') > 0);
  assert.ok(dark.sheets['Voice notes'].rows[1][7]); assert.strictEqual(dark.sheets.Feedback.rows[1][6], 'new');
});

test('only a real picture from an admin is taken', () => {
  const app = fresh(); const admin = firstAdmin(app); const added = withMember(app, admin);
  const member = app.post({ action: 'setpin', key: added.key, pin: '7359' });
  assert.strictEqual(app.post({ action: 'feedback', session: admin.session, image: 'https://example.com/x.jpg' }).error, 'bad_photo');
  assert.strictEqual(app.post({ action: 'feedback', session: admin.session }).error, 'no_audio');
  assert.strictEqual(app.post({ action: 'feedback', session: member.session, image: JPEG }).ok, false);
  assert.strictEqual(app.sheets.Feedback.rows.length, 1);
});

test('a recording that failed keeps its audio and gets its words later, beside the words of its picture', () => {
  const options = { heard: '' }; const app = fresh(options); const admin = firstAdmin(app);
  app.post({ action: 'feedback', session: admin.session, audio: SOUND, image: JPEG });
  assert.ok(/^no: /.test(app.sheets['Voice notes'].rows[1][6]));
  assert.strictEqual(app.ctx.deleteOldRecordings(), 0);
  options.heard = 'Now it works';
  assert.strictEqual(app.ctx.transcribePending(), 1);
  assert.strictEqual(app.sheets['Voice notes'].rows[1][4].indexOf('Now it works\n\nFrom the picture:\nMilk 2'), 0);
  assert.strictEqual(app.sheets['Voice notes'].rows[1][6], 'yes');
});

test('when the newer model refuses a request, a plainer one is tried, then the older model, and the Sheet says so', () => {
  const plain = fresh({ refuses: (q) => !!q.reasoning_effort }); const one = firstAdmin(plain);
  assert.strictEqual(plain.post({ action: 'feedback', session: one.session, image: JPEG }).read, true);
  assert.strictEqual(plain.sheets['Voice notes'].rows[1][6], 'yes');
  const app = fresh({ refuses: (q) => q.model === 'gpt-6-luna' }); const admin = firstAdmin(app);
  assert.strictEqual(app.post({ action: 'feedback', session: admin.session, image: JPEG }).read, true);
  assert.strictEqual(app.sheets['Voice notes'].rows[1][6], 'yes, with the older model');
});

test('a person typed into the Sheet by hand cannot sign in until an admin gives them a link', () => {
  const app = fresh(); const admin = firstAdmin(app);
  app.sheets.Members.appendRow(['M-hand', 'Typed In', '', 'admin', 'en', '', '', '', '', '', 'yes']);
  const list = app.post({ action: 'people', session: admin.session }).people;
  assert.strictEqual(list[1].hasLink, false);
  const link = app.post({ action: 'newLink', session: admin.session, id: 'M-hand' });
  assert.strictEqual(app.post({ action: 'who', key: link.key }).name, 'Typed In');
});

test('several looks in one trip, each only for those who may ask for it alone', () => {
  const app = fresh(); const admin = firstAdmin(app); const added = withMember(app, admin);
  const member = app.post({ action: 'setpin', key: added.key, pin: '7359' });
  const many = (who, list) => app.post({ action: 'many', session: who.session, list: list.map((action) => ({ action })) });
  assert.deepStrictEqual(many(admin, ['me', 'day', 'kids', 'kitchen', 'shop']).out.map((x) => x.ok), [true, true, true, true, true]);
  assert.deepStrictEqual(many(member, ['me', 'day', 'kids', 'shop', 'staff', 'people']).out.map((x) => x.error || 'ok'), ['ok', 'ok', 'forbidden', 'forbidden', 'forbidden', 'forbidden']);
  assert.deepStrictEqual(many(admin, ['addPerson', 'bootstrap', 'board', 'many', 'nothing']).out.map((x) => x.error), Array(5).fill('unknown_action'));
  assert.strictEqual(app.post({ action: 'many', list: [{ action: 'day' }] }).error, 'signed_out');
  const other = app.post({ action: 'many', session: member.session, list: [{ action: 'people', data: { session: admin.session, me: { role: 'admin' } } }] });
  assert.strictEqual(other.out[0].error, 'forbidden', 'nobody borrows a role inside a look');
});

test('a look does not wait in line and reads no tab twice; the first look of a day, which lays out tasks, does it under the lock', () => {
  const app = fresh(); const admin = firstAdmin(app);
  app.post({ action: 'saveTask', session: admin.session, titleEn: 'Task', area: 'Home', category: 'Cleaning', frequency: 'daily', weight: 2, owner: admin.me.id });
  const lock = app.ctx.LockService.getScriptLock(), real = app.ctx.LockService.getScriptLock; let held = 0;
  app.ctx.LockService.getScriptLock = () => Object.assign({}, lock, { waitLock() { held++; } });
  const reads = {}; Object.keys(app.sheets).forEach((n) => { const s = app.sheets[n], g = s.getDataRange; s.getDataRange = () => { reads[n] = (reads[n] || 0) + 1; return g(); }; });
  const look = () => { held = 0; Object.keys(reads).forEach((n) => delete reads[n]); return app.post({ action: 'many', session: admin.session, list: [{ action: 'day' }, { action: 'kids' }, { action: 'upcoming' }] }); };
  assert.ok(look().out[0].tasks.length); assert.strictEqual(held, 1);
  assert.ok(look().out[0].tasks.length); assert.strictEqual(held, 0);
  assert.deepStrictEqual(Object.keys(reads).filter((n) => reads[n] > 1), []);
  app.ctx.LockService.getScriptLock = real;
});

console.log('\n' + passed + ' checks passed');
