// Stand-ins for the Google services the back end uses, so backend/Code.gs can run on a computer for tests.
// Nothing here talks to Google, OpenAI or Claude.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function sheet(name) {
  const rows = [];
  return {
    name, rows,
    getLastRow: () => rows.length,
    setFrozenRows() {},
    appendRow(r) { rows.push(r.slice()); },
    getDataRange: () => ({ getValues: () => (rows.length ? rows.map((r) => r.slice()) : [[]]) }),
    getRange(r, c, nr, nc) {
      const range = {
        setValue(v) { while (rows.length < r) rows.push([]); rows[r - 1][c - 1] = v; return range; },
        setValues(vs) { vs.forEach((vr, i) => { while (rows.length < r + i) rows.push([]); vr.forEach((v, j) => { rows[r - 1 + i][c - 1 + j] = v; }); }); return range; },
        setFontWeight() { return range; },
        getValue: () => (rows[r - 1] || [])[c - 1]
      };
      return range;
    }
  };
}

function load(options = {}) {
  const props = Object.assign({}, options.props);
  const sheets = {};
  const files = [];
  const fetched = [];
  const propsApi = {
    getProperty: (k) => (k in props ? props[k] : null),
    setProperty(k, v) { props[k] = String(v); },
    deleteProperty(k) { delete props[k]; },
    getProperties: () => Object.assign({}, props),
    getKeys: () => Object.keys(props)
  };
  const ss = {
    getSheetByName: (n) => sheets[n] || null,
    getSpreadsheetTimeZone: () => 'America/New_York',
    insertSheet(n) { sheets[n] = sheet(n); return sheets[n]; }
  };
  const ctx = {
    console,
    PropertiesService: { getScriptProperties: () => propsApi },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      computeHmacSha256Signature: (value, key) => Array.from(crypto.createHmac('sha256', key).update(value).digest()).map((b) => (b > 127 ? b - 256 : b)),
      formatDate(d, tz, pattern) {
        const parts = {};
        new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
          .formatToParts(d).forEach((x) => { parts[x.type] = x.value; });
        return pattern.replace('yyyy', parts.year).replace('yy', parts.year.slice(2)).replace('MM', parts.month).replace('dd', parts.day)
          .replace('HH', parts.hour).replace('mm', parts.minute).replace('ss', parts.second);
      },
      base64Decode: (s) => Array.from(Buffer.from(s, 'base64')),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name, getBytes: () => bytes, getContentType: () => mime }),
      base64Encode: (bytes) => Buffer.from(bytes).toString('base64')
    },
    DriveApp: {
      createFolder: () => ({ getId: () => 'folder' }),
      getFolderById: () => ({
        createFile(blob) {
          const f = { blob, description: '', getId: () => String(files.indexOf(f)), getUrl: () => 'https://drive.example/file/d/' + files.indexOf(f) + '/view', getBlob: () => blob, setDescription(d) { f.description = d; }, getDescription: () => f.description, getDateCreated: () => new Date(), setTrashed() {} };
          files.push(f); return f;
        }
      }),
      getFileById: (id) => files[Number(id)]
    },
    UrlFetchApp: {
      fetch(url, o) {
        fetched.push({ url, payload: o && o.payload });
        if (url.indexOf('chat/completions') > -1) {
          const asked = JSON.parse(o.payload);
          if (options.refuses && options.refuses(asked)) return { getResponseCode: () => 400, getContentText: () => JSON.stringify({ error: { message: 'not supported' } }) };
          if (Array.isArray(asked.messages[1].content)) {   // a picture to read
            const seen = options.seen === undefined ? 'Milk 2\nChallah\nThe picture shows: a handwritten list.' : options.seen;
            return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ choices: [{ message: { content: seen } }] }) };
          }
          if (/^Translate the message/.test(asked.messages[0].content)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ choices: [{ message: { content: options.translated || 'ES ' + asked.messages[1].content } }] }) };
          if (options.understood === 'error') return { getResponseCode: () => 500, getContentText: () => '{}' };
          const rules = asked.messages[0].content;
          if (rules.indexOf('into aisles') > -1) {   // aisles said in a store: by default the first two products go in a first aisle
            const m = rules.match(/put in that aisle: (\[.*?\])\. Use only/);
            const listed = m ? JSON.parse(m[1]) : [];
            const aisles = options.aisles !== undefined ? options.aisles
              : [{ name: 'Aisle 1 - Produce', items: listed.slice(0, 2).map((x) => x.id) }, { name: 'Aisle 2 - Dairy', items: [] }];
            return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ choices: [{ message: { content: JSON.stringify({ aisles }) } }] }) };
          }
          const said = JSON.parse(o.payload).messages[1].content;
          const tasks = options.understood === undefined ? [{ title: said, who: '', area: 'Home', category: 'Cleaning', frequency: 'weekly', weight: 2 }] : options.understood;
          return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ choices: [{ message: { content: typeof tasks === 'string' ? tasks : JSON.stringify({ tasks }) } }] }) };
        }
        if (url.indexOf('openai') > -1) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ text: options.heard === undefined ? 'test words' : options.heard }) };
        return { getResponseCode: () => 200, getContentText: () => '{}' };
      }
    },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased() { return this; }, everyHours() { return this; }, create() {} }), deleteTrigger() {} },
    Logger: { log() {} }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'backend', 'Code.gs'), 'utf8'), ctx);
  ctx.setup();
  let offset = 0;
  ctx.now_ = () => Date.now() + offset;
  const setTime = (iso) => { offset = new Date(iso).getTime() - Date.now(); };   // e.g. '2026-12-14T15:00:00Z'
  return {
    ctx, props, sheets, files, fetched,
    later(ms) { offset += ms; },
    at: setTime,
    get: () => JSON.parse(ctx.doGet().text),
    post: (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text),
    raw: (text) => JSON.parse(ctx.doPost({ postData: { contents: text } }).text)
  };
}

module.exports = { load };
