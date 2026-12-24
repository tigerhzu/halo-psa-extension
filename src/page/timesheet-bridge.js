/** MAIN world: asks Halo's own calendar to move one time entry; Halo saves it itself. */
(function () {
  'use strict';
  const clean = text => String(text || '').replace(/\s+/g, ' ').trim();

  function hash(text) {
    let value = 2166136261;
    for (const char of clean(text).split('')) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
    return (value >>> 0).toString(16);
  }

  function label(text) {
    const match = /^\s*(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})\s*$/.exec(text || '');
    return match ? match[1].padStart(2, '0') + ':' + match[2] + ' – ' + match[3].padStart(2, '0') + ':' + match[4] : '';
  }

  /** Walks up the React owners of a node and returns the first value `pick` finds. */
  function fromOwners(node, pick) {
    const key = Object.getOwnPropertyNames(node).find(name => /^__react(?:Fiber|InternalInstance)\$/.test(name));
    for (let fiber = key && node[key], depth = 0; fiber && depth < 120; fiber = fiber.return, depth += 1) {
      const found = pick(fiber.memoizedProps || fiber.pendingProps || {}, fiber.stateNode);
      if (found) return found;
    }
    return null;
  }

  function findNode(screen, detail) {
    const nodes = Array.from(screen.querySelectorAll('.rbc-event'));
    return nodes.find(node => detail.targetToken && node.getAttribute('data-hpx-timesheet-move-token') === detail.targetToken) ||
      nodes.find(node => {
        const range = node.querySelector('.rbc-event-label');
        const content = node.querySelector('.rbc-event-content');
        return range && content && label(range.textContent) === detail.originalLabel && hash(content.textContent) === detail.fingerprintHash;
      });
  }

  function move(detail) {
    const from = Number(detail.nextStart);
    const to = Number(detail.nextEnd);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from || to > 1440) return '新的時間範圍無效。';
    const screen = document.querySelector('.timesheet-screen');
    const node = screen && findNode(screen, detail);
    if (!node) return '找不到要調整的時間紀錄。';
    const event = fromOwners(node, props => (typeof props.event === 'object' ? props.event : null));
    if (!event) return '無法取得 HaloPSA Calendar 的紀錄資料。';
    const day = new Date(event.start_date || event.start || event.actionarrivaldate || event.datetime);
    if (Number.isNaN(day.getTime())) return '無法解析原始紀錄日期。';
    const at = minutes => { const date = new Date(day); date.setHours(0, minutes, 0, 0); return date; };
    const change = { event, start: at(from), end: at(to) };

    const onEventDrop = fromOwners(node, props => (typeof props.onEventDrop === 'function' ? props.onEventDrop : null));
    const owner = !onEventDrop && fromOwners(screen, (props, state) => (state && typeof state.moveEvent === 'function' ? state : null));
    if (!onEventDrop && !owner) return '無法連接 HaloPSA Timesheet 更新功能。';
    const result = onEventDrop ? onEventDrop({ ...change, isAllDay: false })
      : owner.moveEvent.length >= 3 ? owner.moveEvent(event, change.start, change.end) : owner.moveEvent(change);
    // The caller waits for the new label instead of this promise.
    if (result && typeof result.then === 'function') result.then(null, () => {});
    return result === false ? 'HaloPSA 未接受這次時間調整。' : '';
  }

  document.addEventListener('hpx:timesheet:move', event => {
    const detail = event.detail || {};
    if (!detail.requestId) return;
    let reason;
    try { reason = move(detail); } catch (error) { reason = (error && error.message) || 'HaloPSA 更新失敗。'; }
    document.dispatchEvent(new CustomEvent('hpx:timesheet:move-result', { detail: { requestId: detail.requestId, ok: !reason, reason } }));
  });
})();
