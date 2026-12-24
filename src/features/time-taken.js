/**
 * Quick adjust bar under Halo's Time Taken fields. It only edits the native
 * hour/minute/second inputs; it never saves or submits the action.
 */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el } = NS;
  const LABEL = /^(?:time\s*(?:taken|spent)\b|花費時間|耗用時間|所花時間)/i;
  const LABEL_TAGS = 'label, span, div, td, th, legend, p, strong, b, h1, h2, h3, h4, h5, h6';
  const SCOPE = '.newaction, form, [role="dialog"]';
  const COMBINED = /^\s*(\d{1,3}):([0-5]\d)(?::([0-5]\d))?\s*$/;
  const UNITS = {
    hours: ['hour', 'hrs', 'hh', '小時', '時'],
    minutes: ['minute', 'min', 'mm', '分鐘', '分'],
    seconds: ['second', 'sec', 'ss', '秒'],
  };
  const PRESETS = [['-5 分', -5], ['+5 分', 5], ['+10 分', 10], ['+15 分', 15], ['+30 分', 30], ['+1 小時', 60]];
  const MAX_SECONDS = 99 * 3600 + 59 * 60 + 59;
  const MARK = 'data-hpx-time-adjuster';
  const EXPANDED = 'data-hpx-time-expanded';
  const groups = new Map();
  let inputs = null;
  let running = false;

  // ── Time values ──
  const number = value => parseInt(String(value == null ? '' : value).replace(/\D/g, ''), 10) || 0;
  const clamp = total => Math.max(0, Math.min(MAX_SECONDS, Math.round(total) || 0));
  const parts = total => [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  const pad = value => String(value).padStart(2, '0');
  function summary(total) {
    const [hours, minutes, seconds] = parts(total);
    return [hours && hours + ' 小時', minutes && minutes + ' 分鐘', seconds && seconds + ' 秒'].filter(Boolean).join(' ') || '0 分鐘';
  }
  /** Returns null for anything that is not a plain non-negative number. */
  const parseMinutes = text => (/^\d+(\.\d+)?$/.test(text.trim()) ? Math.round(Number(text)) : null);

  // ── Field discovery ──
  const own = node => !!node.closest('.hpx-tta');
  const typeOf = input => (input.getAttribute('type') || 'text').toLowerCase();
  const usable = input => !input.disabled && !input.hidden && ['number', 'text', 'tel', 'time'].includes(typeOf(input)) && !own(input);
  const hint = input => ['aria-label', 'placeholder', 'name', 'id', 'title', 'data-unit']
    .map(name => input.getAttribute(name) || '').join(' ').toLowerCase();
  const isCombined = input => usable(input) && !input.readOnly && typeOf(input) !== 'number' && COMBINED.test(input.value);

  function isUnit(input) {
    if (!usable(input) || typeOf(input) === 'time') return false;
    // Halo's running timer locks the seconds field; it is read but never written.
    if (input.readOnly) return /(?:^|[^a-z])(?:seconds?|secs?|ss)(?:$|[^a-z])|秒/.test(hint(input));
    const maxLength = Number(input.getAttribute('maxlength'));
    const max = Number(input.getAttribute('max'));
    if ((maxLength > 0 && maxLength <= 3) || (max > 0 && max <= 99)) return true;
    const text = hint(input);
    return Object.values(UNITS).some(words => words.some(word => text.includes(word))) || /^\s*\d{1,3}\s*$/.test(input.value);
  }

  function isLabel(node) {
    const text = Array.from(node.childNodes).filter(child => child.nodeType === 3).map(child => child.nodeValue).join('');
    return [text, node.getAttribute('aria-label'), node.getAttribute('title')].some(value => {
      const label = (value || '').replace(/\s+/g, ' ').trim();
      return label.length <= 40 && LABEL.test(label);
    });
  }

  function pickUnits(candidates) {
    if (candidates.length < 2 || candidates.length > 4) return null;
    const byParent = new Map();
    candidates.forEach(input => byParent.set(input.parentElement, (byParent.get(input.parentElement) || []).concat(input)));
    const siblings = Array.from(byParent.values());
    const chosen = (siblings.find(list => list.length >= 3) || siblings.find(list => list.length === 2) || candidates).slice(0, 3);
    const byHint = {};
    Object.entries(UNITS).forEach(([unit, words]) => {
      byHint[unit] = chosen.find(input => !Object.values(byHint).includes(input) && words.some(word => hint(input).includes(word)));
    });
    const complete = byHint.hours && byHint.minutes && (chosen.length < 3 ? !byHint.seconds : byHint.seconds);
    const fields = complete ? byHint : { hours: chosen[0], minutes: chosen[1], seconds: chosen[2] };
    return fields.hours.readOnly || fields.minutes.readOnly ? null : fields;
  }

  function findFields(label) {
    let combined = null;
    let node = label;
    for (let depth = 0; node && depth <= 10; depth += 1, node = node.parentElement) {
      const nearby = Array.from(node.querySelectorAll('input'));
      const fields = pickUnits(nearby.filter(isUnit));
      if (fields) return { container: node, fields };
      const single = !combined && nearby.find(isCombined);
      if (single) combined = { container: node, fields: { combined: single } };
    }
    return combined;
  }

  function inDataGrid(node) {
    const grid = node.closest('table, [role="grid"], [role="table"]');
    return !!grid && grid.querySelectorAll('tr, [role="row"]').length > 3;
  }

  const list = fields => [fields.combined, fields.hours, fields.minutes, fields.seconds].filter(Boolean);

  // ── Reading and writing ──
  function read(fields) {
    const match = fields.combined && COMBINED.exec(fields.combined.value);
    const [hours, minutes, seconds] = fields.combined
      ? (match || []).slice(1)
      : [fields.hours.value, fields.minutes.value, fields.seconds && fields.seconds.value];
    return clamp(number(hours) * 3600 + number(minutes) * 60 + number(seconds));
  }

  function setField(input, value) {
    if (!input || input.readOnly || input.disabled) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new FocusEvent('blur'));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }

  function write(fields, total) {
    const [hours, minutes, seconds] = parts(clamp(total)).map(pad);
    if (fields.combined) {
      setField(fields.combined, hours + ':' + minutes + (fields.combined.value.split(':').length > 2 ? ':' + seconds : ''));
      return;
    }
    setField(fields.hours, hours);
    setField(fields.minutes, minutes);
    setField(fields.seconds, seconds);
  }

  // ── Placement ──
  /** The row directly inside .details-group, or the first ancestor that is not laid out in a row. */
  function anchorFor(fields) {
    const all = list(fields);
    let row = all[0].parentElement;
    while (!all.every(input => row.contains(input))) row = row.parentElement;
    const group = row.closest('.details-group');
    if (group && group !== row) {
      while (row.parentElement !== group) row = row.parentElement;
      return row;
    }
    for (let depth = 0; depth < 4 && row.parentElement; depth += 1, row = row.parentElement) {
      const style = getComputedStyle(row.parentElement);
      if (!/grid/.test(style.display) && !(/flex/.test(style.display) && style.flexDirection.startsWith('row'))) break;
    }
    return row;
  }

  /** Halo gives Time Taken a third of the row; widen it only when nothing else shares the column. */
  function wideColumn(fields) {
    const all = list(fields);
    const column = all[0].closest('.details-group > .col-md-4.inline');
    if (!column || !all.every(input => column.contains(input))) return null;
    const shared = Array.from(column.querySelectorAll('input, select, textarea'))
      .some(field => !own(field) && field.type !== 'hidden' && !all.includes(field));
    return shared ? null : column;
  }

  function mount({ container, fields }) {
    const locked = !!(fields.seconds && fields.seconds.readOnly);
    const label = el('span', { class: 'hpx-tta-summary', 'aria-live': 'off' });
    const status = el('span', { class: 'hpx-tta-announcement', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    const minutes = el('input', {
      type: 'number', min: 0, step: 1, class: 'hpx-tta-input', placeholder: '分鐘數', 'aria-label': '輸入分鐘數',
      oninput: () => invalid(false),
      onkeydown: event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        event.stopPropagation();
        applyMinutes();
      },
    });

    function invalid(state) {
      minutes.classList.toggle('is-invalid', state);
      label.classList.toggle('is-invalid', state);
      if (state) minutes.setAttribute('aria-invalid', 'true');
      else minutes.removeAttribute('aria-invalid');
    }
    function refresh() {
      label.classList.remove('is-invalid');
      label.textContent = '目前 ' + summary(read(fields));
    }
    function apply(total) {
      write(fields, total);
      refresh();
      status.textContent = 'Time Taken 已調整為 ' + summary(read(fields));
    }
    function applyMinutes() {
      const value = parseMinutes(minutes.value);
      invalid(value === null);
      if (value === null) label.textContent = status.textContent = '請輸入 0 以上的分鐘數';
      else apply(value * 60);
    }
    // type="button" matters: these controls live inside Halo's own form.
    const button = (text, action, extra, title) =>
      el('button', { type: 'button', class: 'hpx-tta-btn' + (extra || ''), text, title, onclick: action });

    const root = el('div', { class: 'hpx-tta', role: 'group', 'aria-label': 'Time Taken 快速調整', [MARK]: 'true' }, label, status,
      ...PRESETS.map(([text, delta]) => button(text, () => apply(read(fields) + delta * 60))),
      button(locked ? '重設' : '歸零', () => apply(0), ' hpx-tta-btn--reset', locked ? '重設時、分；秒數由計時器控制' : null),
      minutes, button('套用', applyMinutes, ' hpx-tta-btn--apply'));

    const controller = new AbortController();
    const observer = new MutationObserver(refresh);
    list(fields).forEach(input => {
      ['input', 'change', 'blur'].forEach(type => input.addEventListener(type, refresh, { signal: controller.signal }));
      observer.observe(input, { attributes: true, attributeFilter: ['value'] });
    });

    const group = {
      container, fields, root, column: null,
      layout: () => {
        const column = wideColumn(fields);
        if (group.column !== column) {
          if (group.column) group.column.removeAttribute(EXPANDED);
          if (column) column.setAttribute(EXPANDED, 'true');
          group.column = column;
        }
        const anchor = anchorFor(fields);
        if (anchor.nextElementSibling !== root) anchor.after(root);
      },
      destroy: () => {
        controller.abort();
        observer.disconnect();
        root.remove();
        if (group.column) group.column.removeAttribute(EXPANDED);
        container.removeAttribute(MARK);
      },
    };
    container.setAttribute(MARK, 'true');
    group.layout();
    refresh();
    return group;
  }

  const alive = group => group.container.isConnected && group.root.isConnected && list(group.fields).every(input => input.isConnected);

  function reconcile(wanted) {
    if (!running) return;
    groups.forEach((group, container) => {
      if (wanted && alive(group)) group.layout();
      else { group.destroy(); groups.delete(container); }
    });
    if (!wanted) return;
    const roots = new Set();
    const owned = new Set();
    groups.forEach(group => { roots.add(group.root); list(group.fields).forEach(input => owned.add(input)); });
    Array.from(document.getElementsByClassName('hpx-tta')).forEach(root => { if (!roots.has(root)) root.remove(); });

    // Labels are only looked up inside forms that hold an unhandled time-like field.
    const scopes = new Set();
    Array.from(inputs).forEach(input => {
      const scope = !owned.has(input) && input.closest(SCOPE);
      if (scope && !Array.from(groups.values()).some(group => scope.contains(group.root)) &&
          (isCombined(input) || isUnit(input))) scopes.add(scope);
    });
    scopes.forEach(scope => scope.querySelectorAll(LABEL_TAGS).forEach(label => {
      if (!isLabel(label) || own(label) || inDataGrid(label)) return;
      const found = findFields(label);
      if (!found || groups.has(found.container) || list(found.fields).some(input => owned.has(input))) return;
      groups.set(found.container, mount(found));
      list(found.fields).forEach(input => owned.add(input));
    }));
  }

  NS.features.timeTaken = {
    groups,
    start: () => {
      running = true;
      if (inputs) { NS.core.watch.schedule(true); return; }
      inputs = document.getElementsByTagName('input');
      NS.core.watch.add({ name: 'time-taken', run: reconcile, when: () => groups.size > 0 || inputs.length > 0 });
    },
    stop: () => {
      groups.forEach(group => group.destroy());
      groups.clear();
      running = false;
    },
  };
})();
