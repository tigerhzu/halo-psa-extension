/** One read/write interface over contenteditable, iframe and textarea editors. */
(function () {
  'use strict';
  const NS = window.__HPX;
  let sequence = 0;

  function getKind(el) {
    const tag = el && el.tagName ? el.tagName.toLowerCase() : '';
    return tag === 'textarea' || tag === 'input' ? 'textarea' : tag === 'iframe' ? 'iframe' : 'contenteditable';
  }

  function editable(el) {
    if (getKind(el) !== 'iframe') return el;
    try { return el.contentDocument.body; } catch (error) { return null; }
  }

  const textToHtml = text => String(text).split('\n').map(line => '<div>' +
    (line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') || '<br>') + '</div>').join('');

  /** The prototype setter is what React/Angular listen to; el.value = x is ignored by them. */
  function setValue(el, value) {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value);
  }

  function notify(target) {
    const options = { bubbles: true, cancelable: true };
    target.dispatchEvent(new InputEvent('input', options));
    target.dispatchEvent(new Event('change', options));
    target.dispatchEvent(new KeyboardEvent('keyup', options));
  }

  function throughPage(el, html, op) {
    if (!el.isConnected) return Promise.resolve(false);
    return new Promise(resolve => {
      const requestId = 'write-' + (sequence += 1);
      const finish = ok => {
        clearTimeout(timer);
        document.removeEventListener('hpx:editor:write-result', onResult);
        el.removeAttribute('data-hpx-framework-write');
        resolve(ok);
      };
      const onResult = event => { if (event.detail && event.detail.requestId === requestId) finish(!!event.detail.ok); };
      const timer = setTimeout(() => finish(false), 250);
      document.addEventListener('hpx:editor:write-result', onResult);
      el.setAttribute('data-hpx-framework-write', '1');
      document.dispatchEvent(new CustomEvent('hpx:editor:write', { detail: { requestId, html, op } }));
    });
  }

  function setHtml(el, html) {
    const target = editable(el);
    if (!target) return;
    if (getKind(el) === 'textarea') setValue(el, html);
    else target.innerHTML = html;
    notify(target);
  }

  function insertDirect(el, text) {
    const target = editable(el);
    if (!target) return;
    if (getKind(el) === 'textarea') {
      const start = el.selectionStart == null ? el.value.length : el.selectionStart;
      const end = el.selectionEnd == null ? start : el.selectionEnd;
      setValue(el, el.value.slice(0, start) + text + el.value.slice(end));
      if (el.selectionStart != null) el.selectionStart = el.selectionEnd = start + text.length;
    } else {
      const selection = target.ownerDocument.getSelection();
      if (selection && selection.rangeCount && target.contains(selection.getRangeAt(0).commonAncestorContainer)) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        range.insertNode(range.createContextualFragment(textToHtml(text)));
        selection.collapseToEnd();
      } else target.insertAdjacentHTML('beforeend', textToHtml(text));
    }
    notify(target);
  }

  const read = (el, field) => {
    const target = editable(el);
    return (target && (getKind(el) === 'textarea' ? target.value : target[field])) || '';
  };

  NS.core.adapter = {
    getKind,
    getText: el => read(el, 'innerText'),
    getHtml: el => read(el, 'innerHTML'),
    setHtml,

    /** canWrite is checked again after the async page call, so a draft edited meanwhile is never replaced. */
    async setHtmlReliable(el, html, options) {
      const allowed = () => !options || !options.canWrite || options.canWrite();
      if (!allowed()) return { ok: false, cancelled: true };
      if (getKind(el) !== 'textarea') {
        if (await throughPage(el, html, 'write')) return { ok: true };
        if (!allowed()) return { ok: false, cancelled: true };
      }
      setHtml(el, html);
      return { ok: true };
    },

    async insertText(el, text) {
      if (getKind(el) !== 'textarea') {
        const html = textToHtml(text);
        const full = this.getHtml(el) + html;
        if (await throughPage(el, html, 'insert') || await throughPage(el, full, 'write')) return;
      }
      insertDirect(el, text);
    },
  };
})();
