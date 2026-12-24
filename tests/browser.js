'use strict';
/** Runs a local HTML fixture in headless Chrome/Edge and checks the JSON it leaves in <pre id="result">. */
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const TEMP = path.resolve(__dirname, '..', 'temp');
const BROWSER = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].find(candidate => candidate && fs.existsSync(candidate));

// Virtual time can run out before Chromium delivers a compositor frame, so frames become timers.
const FRAMES = '<script>window.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 16);</script>';

function browserTest(t, name) {
  if (!BROWSER) { t.skip('Chrome or Edge is required.'); return null; }
  fs.mkdirSync(TEMP, { recursive: true });
  const work = fs.mkdtempSync(path.join(TEMP, 'browser-test-'));
  try {
    const file = path.join(work, 'fixture.html');
    fs.writeFileSync(file, fs.readFileSync(path.join(__dirname, name), 'utf8')
      .replace('<head>', '<head><base href="' + pathToFileURL(__dirname + path.sep).href + '">' + FRAMES));
    const run = childProcess.spawnSync(BROWSER, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--allow-file-access-from-files',
      '--disable-background-timer-throttling', '--window-size=1400,900', '--user-data-dir=' + path.join(work, 'profile'),
      '--virtual-time-budget=60000', '--dump-dom', pathToFileURL(file).href,
    ], { encoding: 'utf8', timeout: 90000, maxBuffer: 8 * 1024 * 1024 });
    assert.equal(run.error, undefined, run.error && run.error.message);
    assert.equal(run.status, 0, run.stderr || 'Headless browser failed.');
    const match = /<pre id="result">([\s\S]*?)<\/pre>/.exec(run.stdout);
    assert.ok(match, 'Browser fixture must expose its result');
    const text = match[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    assert.ok(text.startsWith('{'), 'Browser fixture did not finish: ' + text);
    const result = JSON.parse(text);
    assert.deepEqual(result.checks.filter(check => !check.ok), []);
    t.diagnostic(result.checks.length + ' browser checks passed');
    return result;
  } finally {
    assert.equal(path.dirname(work), TEMP, 'Cleanup must stay inside workspace temp');
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

module.exports = { browserTest };
