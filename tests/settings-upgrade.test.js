'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('worker upgrade purges retired credentials and preserves unrelated preferences', () => {
  const root = path.resolve(__dirname, '..');
  const preferences = { accent: '#123456', contactGroups: [{ name: 'Support' }], petHidden: true };
  const storage = { hpx_settings: { ...preferences, provider: 'ornith', haloApiKey: 'legacy-fixture', apiKey: 'fixture', azureApiKey: 'fixture', ornithApiKey: 'fixture' },
    hpx_halo_api: { apiKey: 'halo-fixture' } };
  let writes = 0;
  const events = {};
  const event = name => ({ addListener(handler) { events[name] = handler; } });
  const context = vm.createContext({
    chrome: {
      storage: { local: {
        get(key, callback) { callback({ [key]: structuredClone(storage[key]) }); },
        remove(key) { delete storage[key]; },
        set(data) { writes++; Object.assign(storage, structuredClone(data)); },
      } },
      runtime: { onInstalled: event('install'), onStartup: event('startup'), onMessage: event('message') },
      action: { onClicked: event('action') },
      tabs: { onRemoved: event('tab') },
      windows: { onRemoved: event('window') },
    },
  });
  context.self = context;
  context.importScripts = (...files) => files.forEach(file => {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  });
  context.importScripts('src/background/service-worker.js');
  events.install({ reason: 'update' });
  for (const key of context.HPX_RETIRED_SETTINGS) assert.equal(Object.hasOwn(storage.hpx_settings, key), false);
  for (const [key, value] of Object.entries(preferences)) assert.deepEqual(storage.hpx_settings[key], value);
  assert.equal(Object.hasOwn(storage, 'hpx_halo_api'), false);
  events.startup();
  assert.equal(writes, 1);
  for (const type of ['HPX_AI_REQUEST', 'HPX_AI_PING', 'HPX_HALO_API']) assert.equal(events.message({ type }, {}, () => assert.fail(type)), false);
});

test('only GitHub update hosts can be requested and settings have no ticket API', () => {
  const manifest = require('../manifest.json');
  assert.deepEqual(manifest.optional_host_permissions, [
    'https://api.github.com/*', 'https://release-assets.githubusercontent.com/*',
  ]);
  const html = fs.readFileSync(path.join(__dirname, '..', manifest.options_ui.page), 'utf8');
  assert.doesNotMatch(html, /id="halo"|href="#halo"|halo-api-options|haloCreateForm/);
});
