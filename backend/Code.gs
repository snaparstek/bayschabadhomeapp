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
 * Nothing secret is stored in this file. The repository is public.
 */

var BUILD = '5';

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
  var heard = transcribe_(file);

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.getSheetByName('Voice notes').appendRow([id, plain_(from, 60), 'feedback', file.getUrl(), plain_(heard.text, 5000), '', heard.text ? 'yes' : 'no: ' + heard.error]);
  ss.getSheetByName('Feedback').appendRow([id, plain_(from, 60), now, plain_(screen, 60), id, '', heard.text ? 'new' : 'new, not transcribed', '', '']);
  var started = heard.text ? startClaude_(id) : false;
  return { ok: true, id: id, transcribed: !!heard.text, started: started };
}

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

