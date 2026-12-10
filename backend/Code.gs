/**
 * Bays Chabad Home: back end (Google Apps Script, bound to the app's Google Sheet).
 *
 * One-time setup, run from the Apps Script editor:
 *   1. Run setup() once. It creates every tab with its headers and a Drive folder for uploads.
 *   2. Project Settings > Script properties: add PASSPHRASE with a phrase of your choice.
 *   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   4. Put the web app URL into docs/config.js (backendUrl) in the repository.
 *
 * Nothing secret is stored in this file. The repository is public.
 */

var BUILD = '1';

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

/** Connection check used by the front end. Returns no data. */
function doGet() {
  return json_({ ok: true, build: BUILD });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expected = PropertiesService.getScriptProperties().getProperty('PASSPHRASE');
    if (!expected || body.passphrase !== expected) return json_({ ok: false, error: 'wrong passphrase' });
    if (body.action !== 'feedback') return json_({ ok: false, error: 'unknown action' });
    lock.waitLock(20000);
    return json_(saveFeedback_(body));
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/** Saves the audio to Drive and adds one row each to Voice notes and Feedback. */
function saveFeedback_(body) {
  if (!body.audio) return { ok: false, error: 'no audio' };
  var bytes = Utilities.base64Decode(body.audio);
  if (bytes.length > 15 * 1024 * 1024) return { ok: false, error: 'recording too large' };
  var now = new Date();
  var id = 'F' + Utilities.formatDate(now, 'America/New_York', 'yyyyMMdd-HHmmss');
  var mime = String(body.mime || 'audio/webm').split(';')[0];
  var ext = mime.indexOf('mp4') > -1 ? 'm4a' : (mime.indexOf('ogg') > -1 ? 'ogg' : 'webm');
  var folder = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('UPLOADS_FOLDER_ID'));
  var file = folder.createFile(Utilities.newBlob(bytes, mime, id + '.' + ext));
  var from = String(body.from || 'unknown').slice(0, 60);
  var screen = String(body.screen || '').slice(0, 60);
  var transcript = transcribe_(file);

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.getSheetByName('Voice notes').appendRow([id, from, 'feedback', file.getUrl(), transcript, '', transcript ? 'yes' : 'no']);
  ss.getSheetByName('Feedback').appendRow([id, from, now, screen, id, '', transcript ? 'new' : 'new, not transcribed', '', '']);
  return { ok: true, id: id };
}

/**
 * Speech to text. Not connected yet: the service is still to be chosen (spec, section 7).
 * Returns an empty string until then, and the Feedback row is marked "new, not transcribed".
 */
function transcribe_(file) {
  return '';
}
