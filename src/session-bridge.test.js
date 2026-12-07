const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('session bridge responds only to the configured parent and propagates logout', () => {
  const html = fs.readFileSync(require.resolve('../public/session-bridge.html'), 'utf8');
  const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
  const listeners = {};
  const messages = [];
  let token = 'account-a';
  const parent = { postMessage: (message, origin) => messages.push({ message, origin }) };
  const window = {
    DEVCONNECT_CONFIG: { skillmapUrl: 'https://skillmap.example.com' },
    parent,
    addEventListener: (event, listener) => { listeners[event] = listener; },
  };
  vm.runInNewContext(script, {
    window, URL, localStorage: { getItem: () => token },
  });
  listeners.message({ origin: 'https://attacker.example', source: parent, data: { type: 'skillmap-session-request' } });
  listeners.message({ origin: 'https://skillmap.example.com', source: {}, data: { type: 'skillmap-session-request' } });
  assert.equal(messages.length, 0);
  listeners.message({ origin: 'https://skillmap.example.com', source: parent, data: { type: 'skillmap-session-request' } });
  assert.equal(messages[0].origin, 'https://skillmap.example.com');
  assert.equal(messages[0].message.token, 'account-a');
  token = null;
  listeners.storage({ key: 'token' });
  assert.equal(messages[1].message.token, null);
});
