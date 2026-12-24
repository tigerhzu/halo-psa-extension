/** CC groups and default CC for Halo email actions. It fills the CC field and never sends. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el, toast } = NS;
  const cfg = NS.config.selectors.CC;
  const bars = new Map();
  const defaultApplied = new WeakMap();
  const writing = new WeakSet();
  const pause = () => new Promise(resolve => setTimeout(resolve, 150));
  const isTyping = node => !!node && (/^(INPUT|TEXTAREA)$/.test(node.tagName) || node.isContentEditable);

  function visible(node) {
    return node.isConnected && !node.disabled && node.type !== 'hidden' && !!node.getClientRects().length &&
      node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  }
  const writable = node => visible(node) && !node.readOnly;

  const members = list => (Array.isArray(list) ? list : [])
    .filter(member => member && typeof member.email === 'string' && member.email.indexOf('@') > 0)
    .map(member => ({ name: String(member.name || '').trim(), email: member.email.trim() }));

  const groups = () => (Array.isArray(NS.settings.get().contactGroups) ? NS.settings.get().contactGroups : [])
    .map(group => ({ name: String((group && group.name) || '').trim() || '（未命名群組）', members: members(group && group.members) }))
    .filter(group => group.members.length);

  const findField = root => Array.from(root.querySelectorAll(cfg.FIELD)).find(node => !node.matches(cfg.OTHER_RECIPIENTS)) || null;

  /** The visible react-select input beside the CC value field; never the one that belongs to To. */
  function findControl(field, usable) {
    if (field.matches(cfg.CONTROL)) return usable(field) ? { input: field, scope: field.parentElement } : null;
    let node = field.parentElement;
    for (let depth = 0; depth < 2 && node && !node.querySelector(cfg.OTHER_RECIPIENTS); depth += 1, node = node.parentElement) {
      const inputs = Array.from(node.querySelectorAll(cfg.CONTROL));
      if (inputs.length === 1 && usable(inputs[0])) return { input: inputs[0], scope: node };
      if (inputs.length) return null;
    }
    return null;
  }

  function windowOf(field) {
    let node = field.parentElement;
    for (let depth = 0; depth < 6 && node; depth += 1, node = node.parentElement) if (node.matches(cfg.WINDOW)) return node;
    return field.parentElement;
  }

  const composerOf = root => root.closest(cfg.ACTION) || root.closest(cfg.COMPOSER) || root;

  function titleOf(root) {
    let node = root;
    for (let depth = 0; depth < 12 && node; depth += 1, node = node.parentElement) {
      for (const selector of cfg.TITLES) {
        const title = node.querySelector(selector);
        const text = title && title.textContent.replace(/\s+/g, ' ').trim().toLowerCase();
        if (text) return text;
      }
    }
    return '';
  }

  const draftKey = composer => location.href + '|' + titleOf(composer);

  function findWindows() {
    if (/\/newticket(?:\/|$)/i.test(location.pathname)) return [];
    const windows = new Set();
    document.querySelectorAll(cfg.FIELD).forEach(field => {
      if (field.closest(NS.config.selectors.NEW_TICKET + ', .timesheet-screen')) return;
      const root = windowOf(field);
      if (windows.has(root) || !(visible(field) || findControl(field, visible))) return;
      const title = titleOf(root);
      if (cfg.EMAIL_TITLES.some(word => title.includes(word)) && !cfg.NOTE_TITLES.some(word => title.includes(word))) windows.add(root);
    });
    return Array.from(windows).filter(root => !Array.from(windows).some(other => other !== root && root.contains(other)));
  }

  function existing(field, control) {
    let text = control && control.input === field ? '' : field.value || '';
    const scope = control ? control.scope : field.parentElement;
    const copy = scope.cloneNode(true);
    copy.querySelectorAll('.hpx-toolbar').forEach(node => node.remove());
    text += ' ' + copy.textContent;
    scope.querySelectorAll('input[type="hidden"]').forEach(node => { text += ' ' + node.value; });
    return new Set(text.toLowerCase().match(/[^\s<>,;()"[\]]+@[^\s<>,;()"[\]]+/g) || []);
  }

  function setValue(input, value) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** Types each address like a user would; stops as soon as focus or the draft changes. */
  async function typeAddresses(composer, root, emails, canWrite, automatic) {
    let previous = null;
    let added = 0;
    for (const email of emails) {
      const field = canWrite() && findField(root.isConnected ? root : composer);
      const control = field && findControl(field, writable);
      if (!control) break;
      const { input } = control;
      const focused = document.activeElement;
      if (previous && focused !== input && (previous.isConnected || focused !== document.body)) break;
      if (!previous && automatic && focused !== input && isTyping(focused)) break;
      if (existing(field, control).has(email.toLowerCase())) continue;
      if (input.value) break;
      input.focus();
      if (document.activeElement !== input) break;
      previous = input;
      setValue(input, email);
      await pause();
      if (!canWrite() || !writable(input) || document.activeElement !== input || input.value !== email) break;
      ['keydown', 'keyup'].forEach(type => input.dispatchEvent(
        new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true })));
      await pause();
      added += 1;
    }
    return added;
  }

  async function add(root, list, label, automatic) {
    const say = (message, type) => { if (!automatic) toast(message, type); };
    const composer = composerOf(root);
    const draft = draftKey(composer);
    const canWrite = () => composer.isConnected && draftKey(composer) === draft;
    if (writing.has(composer)) { say('正在加入 CC 收件人，請稍候再試'); return; }
    const field = findField(root.isConnected ? root : composer);
    if (!field) { say('找不到 CC 欄位', 'error'); return; }
    const control = findControl(field, writable);
    const present = existing(field, control);
    const emails = Array.from(new Map(list.map(member => [member.email.toLowerCase(), member.email])).values())
      .filter(email => !present.has(email.toLowerCase()));
    if (!emails.length) { say('「' + label + '」已在 CC 中，未重複新增'); return; }

    if (control) {
      writing.add(composer);
      try {
        const added = await typeAddresses(composer, root, emails, canWrite, automatic);
        if (added === emails.length) say('已加入「' + label + '」（' + added + ' 位）到 CC', 'success');
        else say('只加入 ' + added + ' / ' + emails.length + ' 位，請確認 CC 欄位', 'error');
      } finally { writing.delete(composer); }
      return;
    }
    if (!writable(field) || (automatic && document.activeElement !== field && isTyping(document.activeElement))) {
      say('找不到可輸入的 CC 欄位', 'error');
      return;
    }
    const current = field.value.trim().replace(/[,;]\s*$/, '');
    field.focus();
    setValue(field, (current ? current + ', ' : '') + emails.join(', '));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    say('已加入「' + label + '」（' + emails.length + ' 位）到 CC', 'success');
  }

  function render(bar, root) {
    const manage = () => chrome.runtime.sendMessage({ type: 'HPX_OPEN_OPTIONS' });
    const button = (text, action, className) => el('button', {
      type: 'button', class: className || 'hpx-menu-item', text,
      onclick: event => {
        event.preventDefault();
        event.stopPropagation();
        const menu = event.currentTarget.closest('details');
        if (menu) menu.open = false;
        action();
      },
    });
    const list = groups();
    bar.replaceChildren(el('span', { class: 'hpx-label', text: 'CC' }), ...list.map(group =>
      el('details', { class: 'hpx-menu', name: 'hpx-cc' },
        el('summary', { class: 'hpx-btn', text: group.name + ' ▾' }),
        el('div', { class: 'hpx-menu-list' },
          button('✚ 全部加入 CC（' + group.members.length + ' 位）', () => add(root, group.members, group.name), 'hpx-menu-item hpx-menu-item--strong'),
          ...group.members.map(member => button(member.name ? member.name + '（' + member.email + '）' : member.email,
            () => add(root, [member], member.name || member.email))),
          button('⚙ 管理名單…', manage)))));
    if (!list.length) bar.append(button('尚無名單，點此管理…', manage, 'hpx-btn'));
  }

  function attach(root) {
    const bar = el('div', { class: 'hpx-toolbar hpx-cc-bar' });
    render(bar, root);
    let row = findField(root);
    for (let depth = 0; depth < 4 && row.parentElement !== root; depth += 1) row = row.parentElement;
    row.before(bar);
    return bar;
  }

  function applyDefault(root) {
    const composer = composerOf(root);
    const key = draftKey(composer);
    if (defaultApplied.get(composer) === key) return;
    defaultApplied.set(composer, key);
    const list = members(NS.settings.get().defaultCcRecipients);
    if (list.length) add(root, list, '自動 CC', true).catch(error => NS.warn('Default CC failed', error));
  }

  function reconcile() {
    if (!NS.settings.ready) return;
    const windows = findWindows();
    bars.forEach((bar, root) => { if (!windows.includes(root)) { bar.remove(); bars.delete(root); } });
    windows.forEach(root => {
      if (!bars.has(root) || !bars.get(root).isConnected) bars.set(root, attach(root));
      applyDefault(root);
    });
    const known = new Set(bars.values());
    Array.from(document.getElementsByClassName('hpx-cc-bar')).forEach(bar => { if (!known.has(bar)) bar.remove(); });
  }

  NS.features.cc = {
    start: () => {
      const closeMenus = keep => bars.forEach(bar => bar.querySelectorAll('details[open]').forEach(menu => {
        if (!menu.contains(keep)) menu.open = false;
      }));
      document.addEventListener('click', event => closeMenus(event.target));
      document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenus(null); });
      NS.settings.subscribe((next, previous) => {
        if (JSON.stringify(next.contactGroups) !== JSON.stringify(previous.contactGroups)) bars.forEach(render);
        NS.core.watch.schedule();
      });
      const titles = document.getElementsByClassName(cfg.TITLE_CLASS); // no title, no email action
      NS.core.watch.add({ name: 'cc', run: reconcile, when: () => bars.size > 0 || (titles.length > 0 && !!document.querySelector(cfg.FIELD)) });
    },
  };
})();
