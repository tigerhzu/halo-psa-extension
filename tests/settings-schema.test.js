'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
require('../src/config/settings-schema.js');
const { migrate, pick } = globalThis.HPX_SETTINGS;

test('2.0 settings keep every value 3.0 uses and archive the rest without credentials', () => {
  const old = {
    accent: '#123456', ultimateMode: true, contactGroups: [{ name: 'A', members: [] }],
    defaultCcRecipients: [{ name: '', email: 'a@example.com' }], statusNotes: { enabled: false }, categoryFavorites: [{ pathTitles: ['X'] }],
    theme: 'silver', ultimateTeams: ['My Team'], shortcutLinks: [{ url: 'https://example.com' }], apiKey: 'secret', azureApiKey: 'secret',
  };
  const { settings, archive } = migrate(old);
  assert.deepEqual(archive, { theme: 'silver', ultimateTeams: ['My Team'], shortcutLinks: [{ url: 'https://example.com' }] });
  for (const key of Object.keys(settings)) assert.deepEqual(settings[key], old[key], key);
  assert.equal(Object.keys(settings).length, 6);
  assert.deepEqual(migrate(settings), { settings, archive: {} }, 'running twice changes nothing');
});

test('fresh and damaged settings get safe defaults', () => {
  for (const value of [undefined, null, [], 'x', { accent: 'red', ultimateMode: 'yes', contactGroups: {} }]) {
    const { settings } = migrate(value);
    assert.equal(settings.accent, '#ff7a1a');
    assert.equal(settings.ultimateMode, false);
    assert.equal('contactGroups' in settings, false);
  }
});

test('templates are kept and the removed colouring switch is archived', () => {
  const templates = [{ name: 'A', text: 'x\ny' }];
  assert.deepEqual(migrate({ accent: '#123456', ultimateMode: false, templates, nativeAccent: false }),
    { settings: { accent: '#123456', ultimateMode: false, templates }, archive: { nativeAccent: false } });
  assert.deepEqual(pick({ templates: 'no' }), {});
});

test('imports accept known, well-formed fields only', () => {
  assert.deepEqual(pick(JSON.parse('{"__proto__":{"x":1},"accent":"#abcdef","apiKey":"k","contactGroups":"no"}')), { accent: '#abcdef' });
  assert.deepEqual(pick(null), {});
  assert.deepEqual(pick({ darkMode: true }), { darkMode: true });
  assert.deepEqual(pick({ darkMode: 'yes' }), {});
});
