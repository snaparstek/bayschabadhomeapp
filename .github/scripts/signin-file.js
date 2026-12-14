// Writes the sign-in file for clasp from the CLASPRC_JSON secret.
// If the secret was pasted without its first or last lines, the file is rebuilt from the three values it must hold.
// No value is ever printed: only the names of what was found or is missing.
const fs = require('fs');
const os = require('os');
const path = require('path');

const raw = (process.env.CLASPRC_JSON || '').trim();
const NEEDED = ['client_id', 'client_secret', 'refresh_token'];
let found = null;
let how = 'as pasted';

try {
  const j = JSON.parse(raw);
  found = (j.tokens && j.tokens.default) || j.default || (j.client_id ? j : null);
} catch (err) {
  found = null;
}
if (!found || NEEDED.some((k) => !found[k])) {
  how = 'rebuilt from its parts';
  found = {};
  for (const k of NEEDED) {
    const m = raw.match(new RegExp('"' + k + '"\\s*:\\s*"([^"]+)"'));
    found[k] = m ? m[1].replace(/\s+/g, '') : '';
  }
}
const missing = NEEDED.filter((k) => typeof found[k] !== 'string' || !found[k]);
if (missing.length) {
  console.log('::error::The CLASPRC_JSON secret is missing: ' + missing.join(', ') + '. Copy the whole sign-in file again, from the first { to the last }.');
  process.exit(1);
}
const file = path.join(os.homedir(), '.clasprc.json');
const store = { tokens: { default: { client_id: found.client_id, client_secret: found.client_secret, type: 'authorized_user', refresh_token: found.refresh_token } } };
fs.writeFileSync(file, JSON.stringify(store), { mode: 0o600 });
console.log('Sign-in file written, ' + how + '.');
