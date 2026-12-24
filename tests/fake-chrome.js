/** Minimal chrome.* for browser fixtures; window.__store is the extension storage. */
(function () {
  'use strict';
  const listeners = [];
  const clone = value => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  window.__store = window.__store || {};
  window.__messages = [];
  window.chrome = {
    runtime: {
      lastError: null, getURL: path => new URL('../' + path, document.baseURI).href, getManifest: () => ({ version: '3.0.0' }),
      sendMessage: message => { window.__messages.push(message); return Promise.resolve(); },
    },
    storage: {
      local: {
        get: (key, done) => { const data = clone(window.__store); if (done) queueMicrotask(() => done(data)); return Promise.resolve(data); },
        set: (data, done) => {
          const changes = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, { oldValue: clone(window.__store[key]), newValue: clone(value) }]));
          Object.assign(window.__store, clone(data));
          queueMicrotask(() => { listeners.forEach(listener => listener(changes, 'local')); if (done) done(); });
          return Promise.resolve();
        },
      },
      onChanged: { addListener: listener => listeners.push(listener) },
    },
  };
  const checks = [];
  window.check = (name, ok) => checks.push({ name, ok: !!ok });
  window.wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  /** Runs the fixture, then writes the JSON that tests/browser.js reads. */
  window.runChecks = async body => {
    window.addEventListener('error', event => check('no page error: ' + event.message, false));
    window.addEventListener('unhandledrejection', event => check('no rejection: ' + (event.reason && event.reason.stack), false));
    const warn = console.warn;
    console.warn = (...args) => { if (args[0] === '[HPX]') check('no warning: ' + args.slice(1).map(String).join(' '), false); warn(...args); };
    try { await body(); } catch (error) { check('fixture finished: ' + error.stack, false); }
    document.getElementById('result').textContent = JSON.stringify({ checks });
  };
})();
