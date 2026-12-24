/** Settings migration after an update, and the only door to the options page. */
'use strict';
importScripts('/src/config/settings-schema.js');

async function migrate() {
  const { migrate: convert, ARCHIVE_KEY } = globalThis.HPX_SETTINGS;
  const stored = await chrome.storage.local.get(['hpx_settings', ARCHIVE_KEY]);
  const { settings, archive } = convert(stored.hpx_settings);
  const next = { hpx_settings: settings };
  if (Object.keys(archive).length) next[ARCHIVE_KEY] = { ...stored[ARCHIVE_KEY], ...archive };
  await chrome.storage.local.set(next); // both keys in one write: a failure keeps the old settings untouched
  await chrome.storage.local.remove(['hpx_halo_api', 'hpx_last_halo_origin', 'hpx_last_halo_tab_id']);
}

chrome.runtime.onInstalled.addListener(() => { migrate().catch(error => console.warn('[HPX] settings migration failed', error)); });
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.runtime.onMessage.addListener(message => { if (message && message.type === 'HPX_OPEN_OPTIONS') chrome.runtime.openOptionsPage(); });
