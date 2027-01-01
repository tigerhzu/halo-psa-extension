'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { browserTest } = require('./browser');

test('Time Taken preserves native fields, partial rerenders, manual drafts and teardown', t => {
  const result = browserTest(t, 'time-taken-browser-test.html');
  if (result) assert.ok(result.checks.length > 300, 'Run the complete layout and interaction fixture');
});
test('templates, CC, Timesheet, reader and Category work on a synthetic Halo page', t => { browserTest(t, 'tools-browser-test.html'); });
test('simple mode and accent filter, recolour and fully restore Halo', t => { browserTest(t, 'simple-mode-browser-test.html'); });
test('dark mode uses the Halo dark theme, keeps authored colours readable and fully restores', t => { browserTest(t, 'dark-mode-browser-test.html'); });
test('options page edits, saves, imports and never erases unrelated fields', t => { browserTest(t, 'options-browser-test.html'); });
