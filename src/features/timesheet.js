/** Edits start/end times of Timesheet entries in one list. Submitting stays with the user. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el, toast } = NS;
  const cfg = NS.config.selectors.TIMESHEET;
  const TOKEN = 'data-hpx-timesheet-move-token';
  const clean = text => String(text || '').replace(/\s+/g, ' ').trim();
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const clock = minutes => String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
  let screens = null;
  let sequence = 0;

  function parseRange(text) {
    const match = /^\s*(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})\s*$/.exec(text || '');
    if (!match) return null;
    const start = match[1] * 60 + Number(match[2]);
    const end = match[3] * 60 + Number(match[4]);
    return end > start && end <= 1440 ? { start, end } : null;
  }

  /** Must match the hash in src/page/timesheet-bridge.js. */
  function hash(text) {
    let value = 2166136261;
    for (const char of clean(text).split('')) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
    return (value >>> 0).toString(16);
  }

  /** "Ticket 123 - [Client] summary - note (No Charge)" */
  function parseDetails(text) {
    const [, ticket, client, body, billing] =
      /^(?:Ticket\s+([^\s-]+)\s*-\s*)?(?:\[([^\]]+)\]\s*)?(.*?)(?:\s*\(([^()]*(?:charge|收費)[^()]*)\))?\s*$/i.exec(clean(text));
    const [summary, ...note] = body.split(/\s+-\s+/);
    return { ticket: ticket || '', client: client || '', summary: clean(summary) || '未提供案件摘要', note: clean(note.join(' - ')), billing: billing || '' };
  }

  const rangeOf = node => parseRange((node.querySelector(cfg.EVENT_LABEL) || {}).textContent);
  const contentOf = node => clean((node.querySelector(cfg.EVENT_CONTENT) || {}).textContent);

  const collect = screen => Array.from(screen.querySelectorAll(cfg.EVENT)).map(node => {
    const range = rangeOf(node);
    return range && { node, ...range, fingerprint: hash(contentOf(node)), details: parseDetails(contentOf(node)) };
  }).filter(Boolean);

  function requestMove(entry) {
    return new Promise(resolve => {
      const requestId = 'ts-' + Date.now() + '-' + (sequence += 1);
      const finish = reason => {
        clearTimeout(timer);
        document.removeEventListener('hpx:timesheet:move-result', onResult);
        entry.node.removeAttribute(TOKEN);
        resolve(reason);
      };
      const onResult = event => {
        const detail = event.detail || {};
        if (detail.requestId === requestId) finish(detail.ok ? '' : detail.reason || 'HaloPSA 更新失敗。');
      };
      const timer = setTimeout(() => finish('HaloPSA 沒有回應。'), 2500);
      document.addEventListener('hpx:timesheet:move-result', onResult);
      entry.node.setAttribute(TOKEN, requestId);
      document.dispatchEvent(new CustomEvent('hpx:timesheet:move', {
        detail: {
          requestId, targetToken: requestId, fingerprintHash: entry.fingerprint,
          originalLabel: clock(entry.start) + ' – ' + clock(entry.end), nextStart: entry.nextStart, nextEnd: entry.nextEnd,
        },
      }));
    });
  }

  async function shows(screen, entry) {
    for (const until = Date.now() + 9000; Date.now() < until; await pause(100)) {
      const found = Array.from(screen.querySelectorAll(cfg.EVENT)).some(node => {
        const range = rangeOf(node);
        return range && range.start === entry.nextStart && range.end === entry.nextEnd && hash(contentOf(node)) === entry.fingerprint;
      });
      if (found) return true;
    }
    return false;
  }

  /** Done only when the calendar itself shows the new time; one retry covers a lost update. */
  async function move(screen, entry) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const reason = await requestMove(entry);
      if (reason) return reason;
      const done = await shows(screen, entry);
      await pause(1000);
      if (done) return '';
    }
    return 'HaloPSA 已收到更新，但畫面沒有顯示新的時間。';
  }

  function openEditor(screen) {
    const entries = collect(screen);
    if (!entries.length) { toast('目前 Timesheet 沒有可調整的時間紀錄。', 'error'); return; }
    let busy = false;
    const minutesOf = input => (/^\d{2}:\d{2}$/.test(input.value) ? input.value.slice(0, 2) * 60 + Number(input.value.slice(3)) : NaN);
    const status = el('p', { class: 'hpx-ts-status', role: 'status' });
    const cancel = el('button', { type: 'button', class: 'hpx-btn', text: '取消', onclick: () => shut() });
    const apply = el('button', { type: 'button', class: 'hpx-btn hpx-btn--primary', text: '套用時間調整', onclick: run });

    entries.forEach(entry => {
      const { ticket, client, summary, note, billing } = entry.details;
      const field = (name, value) => el('input', { type: 'time', step: 60, value: clock(value), 'aria-label': 'Ticket ' + ticket + ' ' + name, oninput: refresh });
      entry.from = field('開始時間', entry.start);
      entry.to = field('結束時間', entry.end);
      entry.duration = el('output');
      entry.row = el('div', { class: 'hpx-ts-row' },
        el('div', { class: 'hpx-ts-info' },
          el('strong', { text: ticket ? 'Ticket ' + ticket : '非 Ticket 紀錄' }),
          el('span', { text: [client || 'Client 未提供', billing].filter(Boolean).join(' · ') }),
          el('div', { text: summary, title: summary }), note ? el('small', { text: note, title: note }) : null),
        entry.from, el('span', { text: '→' }), entry.to, entry.duration);
    });

    function refresh() {
      let valid = true;
      const changes = entries.filter(entry => {
        entry.nextStart = minutesOf(entry.from);
        entry.nextEnd = minutesOf(entry.to);
        const length = entry.nextEnd - entry.nextStart;
        if (!(length > 0)) valid = false;
        entry.duration.textContent = length > 0 ? Math.floor(length / 60) + ' 小時 ' + (length % 60) + ' 分' : '時間無效';
        const changed = entry.nextStart !== entry.start || entry.nextEnd !== entry.end;
        entry.row.classList.toggle('is-changed', changed);
        return changed;
      });
      status.classList.toggle('is-error', !valid);
      status.textContent = !valid ? '每筆結束時間必須晚於開始時間，且不可跨越午夜。'
        : changes.length ? '將調整 ' + changes.length + ' 筆；尚未修改 HaloPSA。' : '尚未修改任何時間。';
      apply.disabled = busy || !valid || !changes.length;
      return changes;
    }

    async function run() {
      const changes = refresh();
      busy = apply.disabled = cancel.disabled = rows.inert = true; // times must not change while they are being sent
      let done = 0;
      let reason = '';
      for (const entry of changes) {
        status.textContent = '正在調整 ' + (done + 1) + ' / ' + changes.length + '…';
        reason = await move(screen, entry);
        if (reason) { reason = '「' + clock(entry.start) + ' – ' + clock(entry.end) + '」：' + reason; break; }
        entry.start = entry.nextStart;
        entry.end = entry.nextEnd;
        done += 1;
      }
      busy = cancel.disabled = rows.inert = false;
      if (!reason) {
        shut();
        toast('已完成 ' + done + ' 筆工時調整；請自行按 HaloPSA Submit 送出。', 'success');
        return;
      }
      refresh();
      status.classList.add('is-error');
      status.textContent = '已完成 ' + done + ' 筆後停止：' + reason;
      if (!dialog.open) toast(status.textContent, 'error'); // Chrome lets a second Escape close any dialog
    }

    const rows = el('div', { class: 'hpx-ts-list' }, ...entries.map(entry => entry.row));
    const dialog = el('dialog', { class: 'hpx-ts-dialog', 'aria-label': 'Timesheet 工時調整' },
      el('h2', { text: 'Timesheet 工時調整（' + entries.length + ' 筆）' }),
      rows, status, el('div', { class: 'hpx-ts-actions' }, cancel, apply));
    const shut = () => { dialog.close(); dialog.remove(); };
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    dialog.addEventListener('close', () => dialog.remove());
    dialog.addEventListener('click', event => { if (event.target === dialog && !busy) shut(); });
    document.body.append(dialog);
    refresh();
    dialog.showModal();
  }

  function reconcile() {
    Array.from(screens).forEach(screen => {
      const current = screen.querySelector('.hpx-ts-trigger');
      const submit = Array.from(screen.querySelectorAll('button')).find(button => /^(?:revert )?submit$/i.test(clean(button.textContent)));
      if (current && submit && current.previousElementSibling === submit) return;
      if (current) current.remove();
      if (submit) submit.after(el('button', {
        type: 'button', class: 'hpx-btn hpx-ts-trigger', text: '調整工時', title: '直接修改每筆工作的開始與結束時間', onclick: () => openEditor(screen),
      }));
    });
  }

  NS.features.timesheet = {
    parseDetails,
    start: () => {
      screens = document.getElementsByClassName(cfg.SCREEN_CLASS);
      NS.core.watch.add({ name: 'timesheet', run: reconcile, when: () => screens.length > 0 });
    },
  };
})();
