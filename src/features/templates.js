/** One-click templates above every note editor (New Ticket excluded). */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el, toast } = NS;
  const TEMPLATES = [
    ['到場處理', '【到場處理】\n• 到達時間：\n• 現場狀況：\n• 處理內容：\n• 處理結果：'],
    ['遠端處理', '【遠端處理】\n• 連線方式：\n• 問題描述：\n• 處理內容：\n• 處理結果：'],
    ['客戶確認正常', '【客戶確認正常】\n已與客戶確認，相關功能 / 設備運作正常，本次問題已排除。'],
    ['持續觀察中', '【持續觀察中】\n已完成初步處理，目前狀況穩定，將持續觀察後續狀況，如有異常會再回報。'],
  ];
  const bars = new Map();

  /** Outermost editors only, one per editor root (Froala adds hidden paste helpers beside the real one). */
  function findEditors() {
    const { EDITORS, EDITOR_ROOT } = NS.config.selectors;
    const all = Array.from(document.querySelectorAll(EDITORS.join(',')));
    const byRoot = new Map();
    all.forEach(node => {
      if (all.some(other => other !== node && other.contains(node))) return;
      const root = node.closest(EDITOR_ROOT) || node;
      const rank = EDITORS.findIndex(selector => node.matches(selector));
      const best = byRoot.get(root);
      if (!best || rank < best.rank) byRoot.set(root, { node, rank });
    });
    return Array.from(byRoot.values(), item => item.node);
  }

  const isNewTicket = editor => /\/newticket(?:\/|$)/i.test(location.pathname) || !!editor.closest(NS.config.selectors.NEW_TICKET);

  function isFieldLabel(node) {
    if (!node || node.classList.contains('hpx-toolbar')) return false;
    const text = node.textContent.replace(/\s+/g, ' ').trim().toLowerCase();
    return !!text && text.length <= 40 &&
      (node.tagName === 'LABEL' || NS.config.selectors.FIELD_KEYWORDS.some(word => text.includes(word)));
  }

  /** Above the field label when there is one, otherwise directly above the editor. */
  function findAnchor(editor) {
    let anchor = editor.closest(NS.config.selectors.EDITOR_ROOT) || editor;
    for (let depth = 0; depth < 3; depth += 1) {
      if (isFieldLabel(anchor.previousElementSibling)) return anchor.previousElementSibling;
      const parent = anchor.parentElement;
      if (!parent || parent === document.body || parent.childElementCount > 1) break;
      anchor = parent;
    }
    return anchor;
  }

  async function insert(editor, label, content) {
    const adapter = NS.core.adapter;
    try {
      await adapter.insertText(editor, (adapter.getText(editor).trim() ? '\n' : '') + content);
      toast('已插入範本：' + label, 'success');
    } catch (error) {
      NS.warn('Template insertion failed', error);
      toast('範本插入失敗，請再試一次。', 'error');
    }
  }

  function build(editor) {
    return el('div', { class: 'hpx-toolbar hpx-template-bar', role: 'group', 'aria-label': '插入範本' },
      el('span', { class: 'hpx-label', text: '範本' }),
      ...TEMPLATES.map(([label, content]) => el('button', {
        type: 'button', class: 'hpx-btn', title: content, text: label,
        onmousedown: event => event.preventDefault(), // keep the caret inside the editor
        onclick: event => { event.preventDefault(); event.stopPropagation(); insert(editor, label, content); },
      })));
  }

  function reconcile() {
    const editors = findEditors().filter(editor => !isNewTicket(editor));
    bars.forEach((bar, editor) => { if (!editors.includes(editor)) { bar.remove(); bars.delete(editor); } });
    editors.forEach(editor => {
      if (!bars.has(editor)) bars.set(editor, build(editor));
      const bar = bars.get(editor);
      const anchor = findAnchor(editor);
      if (bar.nextElementSibling !== anchor) anchor.before(bar);
    });
    // Halo sometimes clones a whole action panel, toolbar included.
    const known = new Set(bars.values());
    Array.from(document.getElementsByClassName('hpx-template-bar')).forEach(bar => { if (!known.has(bar)) bar.remove(); });
  }

  NS.features.templates = {
    start: () => NS.core.watch.add({
      name: 'templates', run: reconcile, when: () => bars.size > 0 || !!document.querySelector(NS.config.selectors.EDITOR_HINT),
    }),
  };
})();
