/**
 * Bays Chabad Home: back end (Google Apps Script, bound to the app's Google Sheet).
 *
 * One-time setup, run from the Apps Script editor:
 *   1. Run setup() once. It creates every tab with its headers and a Drive folder for uploads.
 *   2. Project Settings > Script properties: add PASSPHRASE with a phrase of your choice,
 *      and OPENAI_API_KEY with an OpenAI API key (used only to turn recordings into text).
 *   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   4. Put the web app URL into docs/config.js (backendUrl) in the repository.
 *   5. Optional, so Claude starts on a recording right away instead of waiting for its nightly check:
 *      add the script properties CLAUDE_TASK_ID and CLAUDE_TASK_TOKEN (see the README).
 *
 * Sign-in (build 6): each person has a private link and a 4-digit PIN. The first admin is created in the
 * app itself with the PASSPHRASE; after that, admins add people in the app. Every request is checked here
 * against the signed-in person's role before anything is read or changed (see ROUTES).
 * Link keys, PINs and sessions are kept only as scrambled values in the script properties, never in the Sheet.
 *
 * Updates (build 7): a change to this file on the main branch is published to the Sheet's script by
 * .github/workflows/backend.yml. Nobody needs to paste it into the editor.
 *
 * Nothing secret is stored in this file. The repository is public.
 */

var BUILD = '7';

// Tab name -> header row. Mirrors section 5 of the spec.
var TABS = {
  'Settings': ['key', 'value'],
  'Members': ['id', 'name', 'email', 'role', 'language', 'message channel', 'phone', 'calendar id', 'daily capacity minutes', 'days off', 'active'],
  'People': ['id', 'name', 'is a member', 'notes'],
  'Rooms': ['id', 'name en', 'name es', 'order'],
  'Tasks': ['id', 'title en', 'title es', 'area', 'category', 'room', 'about', 'type', 'frequency', 'anchor type', 'anchor value', 'lead days', 'pinned count', 'weight', 'default owner', 'parent task', 'deadline', 'urgency', 'active', 'created by', 'created on', 'notes'],
  'Schedule': ['id', 'task id', 'date', 'week', 'owner', 'original owner', 'sent by', 'send mode', 'status', 'done at', 'done by', 'carried from', 'not-done decision', 'decided by', 'decided at'],
  'Shifts': ['id', 'date', 'check in', 'check out', 'minutes', 'rate used', 'amount', 'edited by'],
  'Rates': ['hourly rate', 'effective from', 'set by'],
  'Pay weeks': ['week', 'total hours', 'total amount', 'paid', 'paid on', 'marked by'],
  'Hour offers': ['id', 'date', 'start', 'end', 'offered by', 'status', 'suggested start', 'suggested end', 'answered at', 'admin decision', 'note'],
  'Appointments': ['id', 'type', 'title', 'about', 'provider', 'date and time', 'place', 'owner', 'status', 'book-by date', 'lead days', 'calendar event ids'],
  'Returns': ['id', 'item', 'store', 'return-by date', 'drop-off place', 'label file link', 'status', 'task id', 'added by', 'returned on'],
  'Trips': ['id', 'name', 'start date', 'end date', 'who is going'],
  'Packing items': ['trip id', 'person', 'item', 'quantity', 'packed'],
  'Packing templates': ['name', 'person', 'item', 'quantity'],
  'Events': ['id', 'name', 'date', 'repeats yearly', 'planning lead time', 'type', 'place', 'gift needed', 'calendar event ids'],
  'Guests': ['id', 'name', 'household size', 'phone', 'email', 'notes', 'source', 'active'],
  'Invitations': ['guest id', 'shabbos date', 'meal', 'status', 'called on', 'called by'],
  'Visits': ['guest id', 'date', 'meal'],
  'Dishes': ['id', 'name en', 'name es', 'course', 'meal types', 'notes'],
  'Dish ingredients': ['dish id', 'item id', 'quantity', 'unit'],
  'Menus': ['id', 'date', 'meal type', 'course', 'dish id', 'for whom'],
  'Items': ['id', 'name en', 'name es', 'usual store', 'category', 'usual quantity'],
  'Shopping': ['id', 'item', 'quantity', 'store', 'source', 'source id', 'requested by', 'approval', 'decided by', 'decided at', 'status', 'order id', 'added by', 'bought on'],
  'Stores': ['name', 'order', 'how it is bought', 'order email', 'email subject', 'email template', 'reply-to'],
  'Orders': ['id', 'store', 'items', 'email text', 'sent at', 'sent by', 'status'],
  'Messages': ['to', 'channel', 'type', 'content', 'send at', 'sent at', 'status'],
  'Voice notes': ['id', 'from', 'purpose', 'audio file link', 'transcript', 'language', 'processed'],
  'Feedback': ['id', 'from', 'recorded at', 'screen', 'voice note id', 'what Claude understood', 'status', 'summary of the change', 'version it went live in'],
  'Jewish calendar': ['date', 'shabbos or yom tov', 'holiday name']
};

/** Creates any missing tab with its header row, and the Drive folder for uploads. Safe to run again. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (name) {
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('UPLOADS_FOLDER_ID')) {
    props.setProperty('UPLOADS_FOLDER_ID', DriveApp.createFolder('Bays Chabad Home uploads').getId());
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Text for a cell: trimmed to a length, and never treated as a formula by the Sheet. */
function plain_(value, max) {
  var text = String(value == null ? '' : value).slice(0, max || 300);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

/** Connection check used by the front end. Says only whether the first admin still has to be created. */
function doGet() {
  var out = { ok: true, build: BUILD };
  try { out.needsSetup = needsSetup_(PropertiesService.getScriptProperties(), members_().list); } catch (err) { out.needsSetup = false; }
  return json_(out);
}

/**
 * Every action the app can ask for, and who may ask for it:
 *   public  anyone, signed in or not (these check a link key, a PIN or the passphrase themselves)
 *   any     any signed-in, active person
 *   admin   signed-in admins only
 * An action that is not listed here does not exist. Members such as Maria reach only the "any" actions.
 */
var ROUTES = {
  who:       { who: 'public', run: who_ },
  bootstrap: { who: 'public', run: bootstrap_ },
  setpin:    { who: 'public', run: setPin_ },
  signin:    { who: 'public', run: signIn_ },
  me:        { who: 'any',    run: function (c) { return { ok: true, me: publicMember_(c.me) }; } },
  language:  { who: 'any',    run: setLanguage_ },
  signout:   { who: 'any',    run: signOut_ },
  people:    { who: 'admin',  run: people_ },
  addPerson: { who: 'admin',  run: addPerson_ },
  newLink:   { who: 'admin',  run: newLink_ },
  setActive: { who: 'admin',  run: setActive_ },
  feedback:  { who: 'admin',  run: function (c) { return saveFeedback_(c.body, c.me.name); }, ownLock: true }
};

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var route = Object.prototype.hasOwnProperty.call(ROUTES, body.action) ? ROUTES[body.action] : null;
    if (!route) return json_({ ok: false, error: 'unknown_action' });
    var c = { body: body, props: PropertiesService.getScriptProperties() };
    if (!route.ownLock) { lock.waitLock(20000); locked = true; }
    if (route.who !== 'public') {
      c.me = sessionMember_(c.props, body.session);
      if (!c.me) return json_({ ok: false, error: 'signed_out' });
      if (route.who === 'admin' && c.me.role !== 'admin') return json_({ ok: false, error: 'forbidden' });
    }
    return json_(route.run(c));
  } catch (err) {
    return json_({ ok: false, error: 'server', detail: String(err && err.message || err).slice(0, 200) });
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (ignore) {} }
  }
}

/** Saves the audio to Drive and adds one row each to Voice notes and Feedback. */
function saveFeedback_(body, sender) {
  if (!body.audio) return { ok: false, error: 'no_audio' };
  var bytes = Utilities.base64Decode(body.audio);
  if (bytes.length > 15 * 1024 * 1024) return { ok: false, error: 'too_large' };
  var now = new Date();
  var id = 'F' + Utilities.formatDate(now, 'America/New_York', 'yyyyMMdd-HHmmss');
  var mime = String(body.mime || 'audio/webm').split(';')[0];
  var ext = mime.indexOf('mp4') > -1 ? 'm4a' : (mime.indexOf('ogg') > -1 ? 'ogg' : 'webm');
  var folder = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('UPLOADS_FOLDER_ID'));
  var file = folder.createFile(Utilities.newBlob(bytes, mime, id + '.' + ext));
  var from = String(sender || 'unknown').slice(0, 60);
  var screen = String(body.screen || '').slice(0, 60);
  var heard = transcribe_(file);

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    ss.getSheetByName('Voice notes').appendRow([id, plain_(from, 60), 'feedback', file.getUrl(), plain_(heard.text, 5000), '', heard.text ? 'yes' : 'no: ' + heard.error]);
    ss.getSheetByName('Feedback').appendRow([id, plain_(from, 60), now, plain_(screen, 60), id, '', heard.text ? 'new' : 'new, not transcribed', '', '']);
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
  var started = heard.text ? startClaude_(id) : false;
  return { ok: true, id: id, transcribed: !!heard.text, started: started };
}

// ---------------------------------------------------------------- sign-in and roles (build 6)

var SESSION_DAYS = 30;     // how long a phone stays signed in before the PIN is asked again
var MAX_WRONG = 5;         // wrong PINs (or passphrases) in a row before a pause
var PAUSE_MINUTES = 15;    // the first pause; each later one is twice as long, up to a day
var PIN_ROUNDS = 200;

function now_() { return Date.now(); }
function fail_(code) { return { ok: false, error: code }; }
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join(''); }
/** A long random value: used for link keys, sessions and salts. */
function secret_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

var pepperCache_ = null;
/** A random value made once and kept in the script properties. Without it, nothing stored there can be checked. */
function pepper_(props) {
  if (!pepperCache_) {
    pepperCache_ = props.getProperty('PEPPER');
    if (!pepperCache_) { pepperCache_ = secret_(); props.setProperty('PEPPER', pepperCache_); }
  }
  return pepperCache_;
}
function hash_(props, text) { return hex_(Utilities.computeHmacSha256Signature(String(text), pepper_(props))); }
function pinHash_(props, pin, salt) {
  var h = salt + ':' + pin;
  for (var i = 0; i < PIN_ROUNDS; i++) h = hash_(props, h + ':' + salt);
  return h;
}
/** Compares two strings without stopping at the first difference. */
function same_(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}
function isSecret_(v) { return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v); }
function isPin_(v) { return typeof v === 'string' && /^\d{4}$/.test(v); }
function cleanName_(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 40); }

/** The Members tab as a list. A person is active only when the "active" cell says yes. */
function members_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Members');
  var values = sheet.getDataRange().getValues();
  var head = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var col = {};
  ['id', 'name', 'role', 'language', 'active'].forEach(function (n) {
    col[n] = head.indexOf(n);
    if (col[n] < 0) throw new Error('The Members tab is missing the column "' + n + '"');
  });
  var list = [];
  for (var r = 1; r < values.length; r++) {
    var id = String(values[r][col.id] || '').trim();
    if (!id) continue;
    list.push({
      row: r + 1, id: id, name: String(values[r][col.name] || ''),
      role: String(values[r][col.role]).trim().toLowerCase() === 'admin' ? 'admin' : 'member',
      language: String(values[r][col.language]).trim().toLowerCase() === 'es' ? 'es' : 'en',
      active: String(values[r][col.active]).trim().toLowerCase() === 'yes'
    });
  }
  return { sheet: sheet, col: col, width: head.length, list: list };
}
function memberById_(list, id) {
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}
/** What the app is told about a person. Never includes anything used to sign in. */
function publicMember_(m) { return { id: m.id, name: m.name, role: m.role, language: m.language }; }

function readAuth_(props, id) {
  try { return JSON.parse(props.getProperty('A_' + id) || 'null'); } catch (err) { return null; }
}
function writeAuth_(props, id, auth) { props.setProperty('A_' + id, JSON.stringify(auth)); }

/** True until there is an active admin who has been given a sign-in link. */
function needsSetup_(props, list) {
  for (var i = 0; i < list.length; i++) {
    if (list[i].role === 'admin' && list[i].active && readAuth_(props, list[i].id)) return false;
  }
  return true;
}

/** Gives a person a fresh link key. The old link, the PIN and every signed-in phone of theirs stop working. */
function issueKey_(props, id) {
  var old = readAuth_(props, id);
  if (old && old.k) props.deleteProperty('K_' + old.k);
  dropSessions_(props, id);
  var key = secret_();
  var keyHash = hash_(props, key);
  writeAuth_(props, id, { k: keyHash, p: '', s: '', f: 0, u: 0 });
  props.setProperty('K_' + keyHash, id);
  return key;
}

/** The active person a link key belongs to, with their sign-in record, or null. */
function memberByKey_(props, key) {
  if (!isSecret_(key)) return null;
  var keyHash = hash_(props, key);
  var id = props.getProperty('K_' + keyHash);
  if (!id) return null;
  var auth = readAuth_(props, id);
  if (!auth || auth.k !== keyHash) return null;
  var member = memberById_(members_().list, id);
  if (!member || !member.active) return null;
  return { member: member, auth: auth };
}

function openSession_(props, id) {
  var all = props.getProperties();
  var t = now_();
  var mine = [];
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('S_') !== 0) return;
    var s = null;
    try { s = JSON.parse(all[k]); } catch (err) {}
    if (!s || !(s.e > t)) props.deleteProperty(k);          // expired or unreadable
    else if (s.m === id) mine.push({ k: k, e: s.e });
  });
  mine.sort(function (a, b) { return a.e - b.e; });
  while (mine.length >= 5) props.deleteProperty(mine.shift().k);   // at most five signed-in devices each
  var token = secret_();
  props.setProperty('S_' + hash_(props, token), JSON.stringify({ m: id, e: t + SESSION_DAYS * 24 * 60 * 60 * 1000 }));
  return token;
}
function dropSessions_(props, id) {
  var all = props.getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('S_') !== 0) return;
    var s = null;
    try { s = JSON.parse(all[k]); } catch (err) {}
    if (!s || s.m === id) props.deleteProperty(k);
  });
}
/** The signed-in, still active person for a session, or null. Checked on every request. */
function sessionMember_(props, token) {
  if (!isSecret_(token)) return null;
  var name = 'S_' + hash_(props, token);
  var s = null;
  try { s = JSON.parse(props.getProperty(name) || 'null'); } catch (err) {}
  if (!s) return null;
  if (!(s.e > now_())) { props.deleteProperty(name); return null; }
  var member = memberById_(members_().list, s.m);
  return member && member.active ? member : null;
}

/**
 * Counts a wrong try in a record ({f, u, n}). Returns true when this try started a pause.
 * Each pause is twice as long as the one before (15 minutes, 30, an hour, up to a day), so guessing a PIN
 * with a stolen link would take years. A right PIN sets it all back to zero.
 */
function wrongTry_(rec) {
  rec.f = (rec.f || 0) + 1;
  if (rec.f < MAX_WRONG) return false;
  rec.f = 0;
  rec.n = (rec.n || 0) + 1;
  rec.u = now_() + Math.min(PAUSE_MINUTES * Math.pow(2, rec.n - 1), 24 * 60) * 60 * 1000;
  return true;
}
function paused_(rec) {
  return rec && rec.u > now_() ? { ok: false, error: 'paused', minutes: Math.ceil((rec.u - now_()) / 60000) } : null;
}

function addMemberRow_(m, name, role, language) {
  var id = 'M' + Utilities.formatDate(new Date(now_()), 'America/New_York', 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10);
  var row = [];
  for (var i = 0; i < m.width; i++) row.push('');
  row[m.col.id] = id;
  row[m.col.name] = plain_(name, 40);
  row[m.col.role] = role;
  row[m.col.language] = language;
  row[m.col.active] = 'yes';
  m.sheet.appendRow(row);
  return id;
}

// ---- the actions

/** A link key was opened: say whose it is and whether a PIN has been chosen yet. */
function who_(c) {
  var found = memberByKey_(c.props, c.body.key);
  if (!found) return fail_('bad_key');
  return { ok: true, name: found.member.name, language: found.member.language, hasPin: !!found.auth.p };
}

/** Creates the first admin. Works only while there is none, and only with the PASSPHRASE. */
function bootstrap_(c) {
  var m = members_();
  if (!needsSetup_(c.props, m.list)) return fail_('already_set_up');
  var guard = null;
  try { guard = JSON.parse(c.props.getProperty('BOOT') || 'null'); } catch (err) {}
  guard = guard || { f: 0, u: 0 };
  var wait = paused_(guard);
  if (wait) return wait;
  var expected = c.props.getProperty('PASSPHRASE');
  if (!expected || typeof c.body.passphrase !== 'string' || !same_(c.body.passphrase, expected)) {
    var started = wrongTry_(guard);
    c.props.setProperty('BOOT', JSON.stringify(guard));
    return started ? paused_(guard) : fail_('wrong_passphrase');
  }
  var name = cleanName_(c.body.name);
  if (!name) return fail_('bad_name');
  if (!isPin_(c.body.pin)) return fail_('bad_pin');
  var language = c.body.language === 'es' ? 'es' : 'en';
  var id = addMemberRow_(m, name, 'admin', language);
  var key = issueKey_(c.props, id);
  var auth = readAuth_(c.props, id);
  auth.s = secret_().slice(0, 16);
  auth.p = pinHash_(c.props, c.body.pin, auth.s);
  writeAuth_(c.props, id, auth);
  c.props.deleteProperty('BOOT');
  return { ok: true, key: key, session: openSession_(c.props, id), me: { id: id, name: name, role: 'admin', language: language } };
}

/** First visit with a link: the person chooses their PIN. Works only while none is set. */
function setPin_(c) {
  var found = memberByKey_(c.props, c.body.key);
  if (!found) return fail_('bad_key');
  if (found.auth.p) return fail_('has_pin');
  if (!isPin_(c.body.pin)) return fail_('bad_pin');
  found.auth.s = secret_().slice(0, 16);
  found.auth.p = pinHash_(c.props, c.body.pin, found.auth.s);
  found.auth.f = 0; found.auth.u = 0; found.auth.n = 0;
  writeAuth_(c.props, found.member.id, found.auth);
  return { ok: true, session: openSession_(c.props, found.member.id), me: publicMember_(found.member) };
}

function signIn_(c) {
  var found = memberByKey_(c.props, c.body.key);
  if (!found) return fail_('bad_key');
  var auth = found.auth;
  var wait = paused_(auth);
  if (wait) return wait;
  if (!auth.p) return fail_('no_pin');
  if (!isPin_(c.body.pin) || !same_(pinHash_(c.props, c.body.pin, auth.s), auth.p)) {
    var started = wrongTry_(auth);
    writeAuth_(c.props, found.member.id, auth);
    return started ? paused_(auth) : fail_('wrong_pin');
  }
  auth.f = 0; auth.u = 0; auth.n = 0;
  writeAuth_(c.props, found.member.id, auth);
  return { ok: true, session: openSession_(c.props, found.member.id), me: publicMember_(found.member) };
}

function signOut_(c) {
  c.props.deleteProperty('S_' + hash_(c.props, c.body.session));
  return { ok: true };
}

/** A person changes their own language. */
function setLanguage_(c) {
  var language = c.body.language === 'es' ? 'es' : (c.body.language === 'en' ? 'en' : '');
  if (!language) return fail_('bad_language');
  var m = members_();
  m.sheet.getRange(c.me.row, m.col.language + 1).setValue(language);
  c.me.language = language;
  return { ok: true, me: publicMember_(c.me) };
}

// ---- admins only

function people_(c) {
  var all = c.props.getProperties();
  return {
    ok: true,
    people: members_().list.map(function (p) {
      var auth = null;
      try { auth = JSON.parse(all['A_' + p.id] || 'null'); } catch (err) {}
      return { id: p.id, name: p.name, role: p.role, language: p.language, active: p.active, hasLink: !!auth, hasPin: !!(auth && auth.p) };
    })
  };
}

/** Adds a person and returns their link key once. It cannot be read again; a new link can be made instead. */
function addPerson_(c) {
  var name = cleanName_(c.body.name);
  if (!name) return fail_('bad_name');
  var role = c.body.role === 'admin' ? 'admin' : (c.body.role === 'member' ? 'member' : '');
  if (!role) return fail_('bad_role');
  var language = c.body.language === 'es' ? 'es' : 'en';
  var id = addMemberRow_(members_(), name, role, language);
  return { ok: true, id: id, key: issueKey_(c.props, id) };
}

function newLink_(c) {
  var person = memberById_(members_().list, String(c.body.id || ''));
  if (!person) return fail_('no_such_person');
  if (!person.active) return fail_('not_active');
  return { ok: true, id: person.id, key: issueKey_(c.props, person.id) };
}

/** Switches a person on or off. Off signs them out everywhere. The last admin cannot be switched off. */
function setActive_(c) {
  var m = members_();
  var person = memberById_(m.list, String(c.body.id || ''));
  if (!person) return fail_('no_such_person');
  var on = c.body.active === true;
  if (!on && person.id === c.me.id) return fail_('yourself');
  if (!on && person.role === 'admin') {
    var others = m.list.filter(function (p) { return p.id !== person.id && p.role === 'admin' && p.active && readAuth_(c.props, p.id); });
    if (!others.length) return fail_('last_admin');
  }
  m.sheet.getRange(person.row, m.col.active + 1).setValue(on ? 'yes' : 'no');
  if (!on) dropSessions_(c.props, person.id);
  return { ok: true };
}

// ---------------------------------------------------------------- recordings

/**
 * Asks Claude to handle one feedback row now, by starting its scheduled task.
 * Needs the script properties CLAUDE_TASK_ID and CLAUDE_TASK_TOKEN. Without them nothing happens
 * and the row waits for Claude's nightly check. Only the feedback id is sent, never the words or any data.
 * Returns true when Claude was started. Never throws, so a recording is saved either way.
 */
function startClaude_(id) {
  var props = PropertiesService.getScriptProperties();
  var task = props.getProperty('CLAUDE_TASK_ID');
  var token = props.getProperty('CLAUDE_TASK_TOKEN');
  if (!task || !token) return false;
  try {
    SpreadsheetApp.flush(); // the row must be in the Sheet before Claude looks for it
    var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/claude_code/routines/' + encodeURIComponent(task) + '/fire', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token, 'anthropic-version': '2023-06-01' },
      payload: JSON.stringify({ text: 'Started by the app for feedback id ' + id }),
      muteHttpExceptions: true
    });
    return res.getResponseCode() === 200;
  } catch (err) {
    return false;
  }
}

/**
 * Run by hand from the editor to check the connection to Claude. It starts Claude's task once
 * (Claude finds nothing new and stops) and shows in the log whether Claude answered.
 */
function testStartClaude() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('CLAUDE_TASK_ID') || !props.getProperty('CLAUDE_TASK_TOKEN')) {
    Logger.log('Not set up: add the script properties CLAUDE_TASK_ID and CLAUDE_TASK_TOKEN.');
    return false;
  }
  var ok = startClaude_('connection-test');
  Logger.log(ok ? 'Claude was started.' : 'Claude did not start. Check the two script properties.');
  return ok;
}

/**
 * Speech to text through OpenAI. The audio file is sent to OpenAI and the text comes back.
 * Needs the script property OPENAI_API_KEY. Optional property OPENAI_TRANSCRIBE_MODEL overrides the model.
 * Returns { text, error }. Never throws, so a failed transcription still saves the recording.
 */
function transcribe_(file) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('OPENAI_API_KEY');
  if (!key) return { text: '', error: 'no OPENAI_API_KEY set' };
  try {
    var res = UrlFetchApp.fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'post',
      headers: { Authorization: 'Bearer ' + key },
      payload: { file: file.getBlob(), model: props.getProperty('OPENAI_TRANSCRIBE_MODEL') || 'gpt-transcribe' },
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    var body = res.getContentText();
    if (code !== 200) {
      var msg = '';
      try { msg = JSON.parse(body).error.message; } catch (ignore) {}
      return { text: '', error: 'OpenAI answered ' + code + (msg ? ': ' + String(msg).slice(0, 160) : '') };
    }
    var text = String(JSON.parse(body).text || '').trim();
    if (text) { try { file.setDescription('transcribed ' + Date.now()); } catch (ignore) {} }
    return { text: text, error: text ? '' : 'no words heard in the recording' };
  } catch (err) {
    return { text: '', error: String(err && err.message || err).slice(0, 160) };
  }
}

/**
 * Transcribes every recording that has no text yet. Run it by hand from the editor after
 * adding the key, or any time a recording arrived while transcription was failing.
 */
function transcribePending() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var notes = ss.getSheetByName('Voice notes');
  var feedback = ss.getSheetByName('Feedback');
  var rows = notes.getDataRange().getValues();
  var fb = feedback.getDataRange().getValues();
  var done = 0;
  for (var r = 1; r < rows.length; r++) {
    if (rows[r][4]) continue; // already has a transcript
    var m = String(rows[r][3]).match(/\/d\/([^\/]+)/);
    if (!m) continue;
    var heard = transcribe_(DriveApp.getFileById(m[1]));
    notes.getRange(r + 1, 5).setValue(plain_(heard.text, 5000));
    notes.getRange(r + 1, 7).setValue(heard.text ? 'yes' : 'no: ' + heard.error);
    if (heard.text) {
      done++;
      for (var f = 1; f < fb.length; f++) {
        if (fb[f][0] === rows[r][0] && fb[f][6] === 'new, not transcribed') {
          feedback.getRange(f + 1, 7).setValue('new');
          startClaude_(rows[r][0]);
        }
      }
    }
  }
  return done;
}

// How long the audio of a recording is kept once it has been turned into text.
var KEEP_AUDIO_HOURS = 24;

/**
 * Removes the audio of recordings that were turned into text more than KEEP_AUDIO_HOURS ago.
 * The text stays in the Sheet. Recordings that have no text yet are never touched.
 * The audio goes to the Drive trash of the account that owns the Sheet, where Google removes it for good after 30 days.
 * Runs every hour once turnOnRecordingCleanup() has been run. Safe to run by hand.
 */
function deleteOldRecordings() {
  var notes = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Voice notes');
  var rows = notes.getDataRange().getValues();
  var cutoff = Date.now() - KEEP_AUDIO_HOURS * 60 * 60 * 1000;
  var removed = 0;
  for (var r = 1; r < rows.length; r++) {
    if (!String(rows[r][4]).trim()) continue; // no text yet: keep the audio
    var m = String(rows[r][3]).match(/\/d\/([^\/]+)/);
    if (!m) continue; // no audio link, or already removed
    try {
      var file = DriveApp.getFileById(m[1]);
      var since = transcribedAt_(file);
      if (since > cutoff) continue;
      file.setTrashed(true);
      notes.getRange(r + 1, 4).setValue('audio removed ' + Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd'));
      removed++;
    } catch (err) {
      // File missing or not reachable: leave the row as it is.
    }
  }
  return removed;
}

/** When a recording was turned into text. Falls back to when it was recorded. */
function transcribedAt_(file) {
  var m = String(file.getDescription() || '').match(/^transcribed (\d+)$/);
  return m ? Number(m[1]) : file.getDateCreated().getTime();
}

/** Run once from the editor to start the hourly cleanup. Running it again does not add a second one. */
function turnOnRecordingCleanup() {
  turnOffRecordingCleanup();
  ScriptApp.newTrigger('deleteOldRecordings').timeBased().everyHours(1).create();
}

/** Run from the editor to stop the hourly cleanup. Nothing already removed comes back. */
function turnOffRecordingCleanup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'deleteOldRecordings') ScriptApp.deleteTrigger(t);
  });
}

