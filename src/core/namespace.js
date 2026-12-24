/** Shared namespace, settings cache and small DOM helpers for every content module. */
(function () {
  'use strict';
  if (window.__HPX) return;

  const KEY = 'hpx_settings';
  const listeners = [];
  let current = {};
  let toastBox = null;
  let writes = Promise.resolve();

  /** el('button', { class: 'a', text: 'b', onclick: fn, 'aria-label': 'c' }, ...children) */
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    Object.entries(props || {}).forEach(([key, value]) => {
      if (value == null || value === false) return;
      if (key === 'text') node.textContent = value;
      else if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    });
    node.append(...children.filter(child => child != null));
    return node;
  }

  function toast(message, type) {
    if (!toastBox || !toastBox.isConnected) {
      toastBox = el('div', { class: 'hpx-toast-container' });
      document.body.append(toastBox);
    }
    const item = el('div', {
      class: 'hpx-toast hpx-toast--' + (type || 'info'), role: type === 'error' ? 'alert' : 'status', text: message,
    });
    toastBox.append(item);
    setTimeout(() => item.remove(), 2800);
  }

  const settings = {
    get: () => current,
    /** Queued read-modify-write, so unrelated fields and quick successive changes always survive. */
    merge: patch => {
      const write = writes.then(async () => {
        const data = await chrome.storage.local.get(KEY);
        const next = Object.assign({}, data && data[KEY], patch);
        await chrome.storage.local.set({ [KEY]: next });
        return next;
      });
      writes = write.catch(() => {});
      return write;
    },
    /** Runs now (once loaded) and again after every change. */
    subscribe: listener => { listeners.push(listener); if (settings.ready) listener(current, {}); },
    ready: false,
  };

  function publish(next) {
    const previous = current;
    current = next || {};
    settings.ready = true;
    listeners.forEach(listener => {
      try { listener(current, previous); } catch (error) { NS.warn('settings listener failed', error); }
    });
  }

  const NS = window.__HPX = {
    config: {}, core: {}, features: {}, ui: {}, el, toast, settings,
    warn: (...args) => console.warn('[HPX]', ...args),
    loadSettings: () => {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[KEY]) publish(changes[KEY].newValue);
      });
      chrome.storage.local.get(KEY, data => publish(data && data[KEY]));
    },
  };
})();
