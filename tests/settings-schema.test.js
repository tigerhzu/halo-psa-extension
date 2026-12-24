'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
require('../src/config/settings-schema.js');
const { migrate, pick, cleanTeams, DEFAULT_TEAMS } = globalThis.HPX_SETTINGS;

test('2.0 settings keep every value 3.0 uses and archive the rest without credentials', () => {
  const old = {
    accent: '#123456', ultimateMode: true, ultimateTeams: ['My Team', 'RD'], ultimateTeamsCatalogVersion: 2, contactGroups: [{ name: 'A', members: [] }],
    defaultCcRecipients: [{ name: '', email: 'a@example.com' }], statusNotes: { enabled: false }, categoryFavorites: [{ pathTitles: ['X'] }],
    theme: 'silver', petPackages: { cat: 1 }, shortcutLinks: [{ url: 'https://example.com' }], apiKey: 'secret', azureApiKey: 'secret',
  };
  const { settings, archive } = migrate(old);
  assert.deepEqual(archive, { theme: 'silver', petPackages: { cat: 1 }, shortcutLinks: [{ url: 'https://example.com' }] });
  for (const key of Object.keys(settings)) assert.deepEqual(settings[key], old[key], key);
  assert.equal(Object.keys(settings).length, 8);
  assert.deepEqual(migrate(settings), { settings, archive: {} }, 'running twice changes nothing');
});

test('fresh and damaged settings get safe defaults', () => {
  for (const value of [undefined, null, [], 'x', { accent: 'red', ultimateMode: 'yes', contactGroups: {} }]) {
    const { settings } = migrate(value);
    assert.equal(settings.accent, '#ff7a1a');
    assert.equal(settings.ultimateMode, false);
    assert.equal('contactGroups' in settings, false);
    assert.deepEqual(settings.ultimateTeams, DEFAULT_TEAMS);
  }
});

test('looks that never coloured Halo keep Halo uncoloured', () => {
  assert.equal(migrate({ theme: 'default' }).settings.nativeAccent, false);
  assert.equal(migrate({ workspaceMode: 'quiet' }).settings.nativeAccent, false);
  assert.equal('nativeAccent' in migrate({ theme: 'cute-ios' }).settings, false);
});

test('old team lists gain the new defaults once and stay clean', () => {
  const { settings } = migrate({ ultimateTeams: ['My Team', 'op team a'] });
  assert.deepEqual(settings.ultimateTeams.slice(0, 2), ['My Team', 'op team a']);
  assert.equal(settings.ultimateTeams.length, DEFAULT_TEAMS.length + 1);
  assert.deepEqual(cleanTeams(['  A   B ', 'a b', '', null]), ['A B']);
  assert.equal(cleanTeams(Array.from({ length: 30 }, (_, index) => 'T' + index)).length, 20);
});

test('imports accept known, well-formed fields only', () => {
  assert.deepEqual(pick(JSON.parse('{"__proto__":{"x":1},"accent":"#abcdef","apiKey":"k","ultimateTeams":"no"}')), { accent: '#abcdef' });
  assert.deepEqual(pick(null), {});
});
