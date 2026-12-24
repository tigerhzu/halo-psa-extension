/**
 * Simple mode: hides the parts of Halo that are not on the keep lists.
 * Loaded at document_start so filtering happens before the first paint.
 * Nothing is removed; turning it off restores every node.
 */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el } = NS;
  const cfg = NS.config.selectors.SIMPLE;
  const HIDDEN = 'data-hpx-hidden';
  const PENDING = 'hpx_pending_team';
  const IDS = 'hpx_team_ids';
  const LOGOS = {
    'op team a': 'team-a', 'op team b': 'team-b', 'op team c': 'team-c', 'other support': 'team-other-support',
    'project manager': 'team-project-manager', 'sec op team a': 'team-sec-a', 'technical solutions division': 'team-technical-solutions',
    rd: 'team-rd', 'thailand team': 'team-thailand', 'sales&admin': 'team-sales-admin',
  };
  const hidden = new Map();
  let enabled = false;
  let teams = [];
  let live = null;

  // ── Labels ──
  /** "InfoSec" and "Info Sec" compare equal because Halo is not consistent. */
  const normalize = value => String(value || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/[‐‑‒–—―]/g, '-')
    .replace(/\s+/g, ' ').replace(/\s*:\s*$/, '').trim().toLowerCase();
  const setOf = labels => new Set(labels.map(normalize));
  const labelsOf = node => [node.getAttribute('aria-label'), node.getAttribute('title'), node.textContent].map(normalize).filter(Boolean);
  const matches = (node, set) => labelsOf(node).some(label => set.has(label));
  /** Team names may carry a ticket count: "Op Team A (12)". */
  const teamOf = node => normalize(node && node.textContent).replace(/\s*[([{]?\s*\d+\s*(?:tickets?)?\s*[)\]}]?$/, '');
  const teamKey = node => (node ? [normalize(node.textContent), teamOf(node)].find(key => teams.some(team => team.key === key)) || '' : '');

  const NAV_HIDE = setOf(cfg.NAV_HIDE);
  const HEADER_KEEP = setOf(cfg.HEADER_KEEP);
  const ACTION_KEEP = setOf(cfg.ACTION_KEEP);
  const MORE_KEEP = setOf(cfg.ACTION_KEEP_MORE);
  const DETAILS = cfg.DETAILS.map(section => ({ headings: setOf(section.headings), keep: setOf(section.keep) }));

  // ── Hiding ──
  /** Makes `nodes` the only hidden nodes of a section; everything else it hid before comes back. */
  function hide(section, nodes) {
    const next = new Set(nodes);
    (hidden.get(section) || []).forEach(node => { if (!next.has(node)) node.removeAttribute(HIDDEN); });
    next.forEach(node => { if (!node.hasAttribute(HIDDEN)) node.setAttribute(HIDDEN, ''); });
    hidden.set(section, next);
  }

  // ── Team tree ──
  const store = {
    read: key => { try { return sessionStorage.getItem(key) || ''; } catch (error) { return ''; } },
    write: (key, value) => { try { if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key); } catch (error) { /* optional */ } },
  };
  let teamIds = {};
  try { teamIds = JSON.parse(store.read(IDS)) || {}; } catch (error) { /* first visit */ }

  const params = () => new URL(location.href).searchParams;
  const onTickets = () => /^\/tickets(?:\/|$)/i.test(location.pathname);

  function treeRows() {
    const tree = document.getElementById(cfg.TREE_ID);
    return (tree ? Array.from(tree.querySelectorAll(cfg.TEAM_ROW)) : []).map(node => ({
      node, item: node.closest('li'), top: node.getAttribute('data-level') === '1', id: node.getAttribute('data-id') || '',
      key: node.getAttribute('data-level') === '1' ? teamKey(node.querySelector(cfg.TEAM_TITLE)) : '',
    })).filter(row => row.item);
  }

  function rememberIds(rows) {
    let changed = false;
    rows.forEach(({ key, id }) => { if (key && id && teamIds[key] !== id) { teamIds[key] = id; changed = true; } });
    if (changed) store.write(IDS, JSON.stringify(teamIds));
  }

  function filterTree(rows) {
    const query = params();
    const parent = normalize(query.get('selparentid'));
    const selected = teams.some(team => team.key === parent) ? parent
      : (rows.find(row => row.top && row.key && row.id === query.get('selid')) || {}).key;
    const wanted = new Set(selected ? [selected] : teams.map(team => team.key));
    const kept = rows.filter(row => wanted.has(row.key));
    if (teams.length && !kept.length) { hide('tree', []); return; } // unknown tree: leave Halo as it is
    if (selected) expand(kept[0]);
    hide('tree', rows.filter(row => (row.top ? !kept.includes(row) : !wanted.has(normalize(row.node.getAttribute('data-parentid'))) &&
      !kept.some(team => team.item.contains(row.item)))).map(row => row.item));
  }

  function collapsedState(node) {
    if (node.getAttribute('aria-expanded') === 'false' || /^(false|0)$/.test(node.getAttribute('data-expanded') || '') ||
        /^(true|1)$/.test(node.getAttribute('data-collapsed') || '')) return true;
    return /(chevron|caret|arrow)[-_ ]?(right|closed)|\bcollapsed\b/.test(String(node.getAttribute('class') || '').toLowerCase());
  }

  /** Opens the selected team once so its engineers are visible; later manual collapsing is respected. */
  function expand(row) {
    if (row.node.hasAttribute('data-hpx-expanded')) return;
    const control = [row.node, ...row.node.querySelectorAll(cfg.TEAM_EXPAND)].find(collapsedState);
    if (!control) return;
    row.node.setAttribute('data-hpx-expanded', '');
    control.click();
  }

  // ── Icon rail ──
  function filterRail() {
    const links = Array.from(live.links);
    const extra = links.filter(link => matches(link, NAV_HIDE));
    const timesheets = links.find(link => labelsOf(link).includes('timesheets'));
    hide('rail', timesheets && extra.length >= 3 ? extra : []);
    mountShortcuts(timesheets);
  }

  function shortcutUrl(team) {
    const id = teamIds[team.key];
    return '/tickets?area=1&mainview=team&viewid=0' + (id ? '&selid=' + encodeURIComponent(id) + '&sellevel=1&selparentid=All%20Teams' : '');
  }

  /** From the ticket list, switch team inside Halo instead of reloading the whole page. */
  function openTeam(event, team) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
    store.write(PENDING, team.key);
    const query = params();
    const row = onTickets() && (query.get('area') || '1') === '1' && !query.has('id') && treeRows().find(item => item.key === team.key);
    if (!row || query.get('selid') === row.id) return;
    event.preventDefault();
    store.write(PENDING, '');
    row.node.click();
  }

  function mountShortcuts(timesheets) {
    let root = live.shortcuts[0];
    if (!timesheets) return;
    const signature = teams.map(team => team.label).join('|');
    if (root && root.dataset.teams !== signature) { root.remove(); root = null; }
    if (!root) {
      root = el('div', { class: 'hpx-team-shortcuts', 'data-teams': signature }, ...teams.map(team => el('a', {
        class: 'hpx-team-shortcut', href: shortcutUrl(team), title: '前往 ' + team.label, onclick: event => openTeam(event, team),
      }, LOGOS[team.key]
        ? el('img', { class: 'hpx-team-logo', src: chrome.runtime.getURL('assets/ultimate-mode/' + LOGOS[team.key] + '-transparent.png'), alt: '', draggable: 'false' })
        : el('span', { class: 'hpx-team-logo', text: team.label.split(/\s+/).map(word => word[0]).join('').slice(0, 3).toUpperCase() }),
      el('span', { text: team.label.replace(/^Op\s+/i, '') }))));
    }
    if (timesheets.nextElementSibling !== root) timesheets.after(root);
    Array.from(root.children).forEach((link, index) => {
      const url = shortcutUrl(teams[index]);
      if (link.getAttribute('href') !== url) link.setAttribute('href', url);
    });
  }

  /** Finishes a shortcut that had to load the ticket page before its team id was known. */
  function resumePending(rows) {
    const key = onTickets() && store.read(PENDING);
    const row = key && rows.find(item => item.key === key);
    if (!row) return;
    store.write(PENDING, '');
    if (params().get('selid') !== row.id) row.node.click();
  }

  // ── Page header and ticket ──
  function filterHeader() {
    const buttons = Array.from(document.querySelectorAll(cfg.HEADER_BUTTONS));
    const known = buttons.length >= 4 && buttons.some(button => labelsOf(button).includes('new ticket'));
    hide('header', known ? buttons.filter(button => !matches(button, HEADER_KEEP)) : []);
  }

  const isResolved = node => labelsOf(node).some(label => cfg.INFOSEC_RESOLVED.test(label));
  const keepInMore = node => matches(node, MORE_KEEP) || isResolved(node);

  function filterActions() {
    const bars = Array.from(document.querySelectorAll(cfg.ACTION_BAR));
    const bar = bars.length > 1 ? bars.find(node => node.getClientRects().length) : bars[0];
    if (!bar) { hide('actions', []); hide('more', []); return; }
    const more = bar.querySelector(cfg.ACTION_MENU);
    const items = more ? Array.from(more.querySelectorAll(cfg.ACTION_ITEM)) : [];
    hide('actions', Array.from(bar.querySelectorAll(cfg.ACTION_BUTTON)).filter(button => {
      const labels = labelsOf(button);
      if (!labels.length || matches(button, ACTION_KEEP) || isResolved(button)) return false;
      // Halo has not moved this one into More, so hiding it would lose it.
      return !labels.some(label => MORE_KEEP.has(label) && !items.some(item => labelsOf(item).includes(label)));
    }));
    hide('more', items.some(keepInMore) ? items.filter(item => !keepInMore(item)) : []);
  }

  const utility = new WeakSet();
  /** Previous / share / print icons at the top right of a ticket. */
  function filterUtilities() {
    const all = Array.from(document.querySelectorAll(cfg.UTILITY_BUTTON)).filter(button => !button.closest('.hpx-toolbar, ' + cfg.ACTION_BAR));
    const buttons = all.filter(button => {
      if (all.some(other => other !== button && other.contains(button))) return false;
      if (!utility.has(button)) {
        const box = button.getBoundingClientRect();
        if (!box.width || box.top > 140 || box.right < innerWidth * 0.78 || box.width > 110 || box.height > 72) return false;
        utility.add(button); // measured once: a hidden button has no size any more
      }
      return true;
    });
    hide('utilities', buttons.length >= 3 ? buttons.filter(button => !labelsOf(button).includes('new ticket') && !matches(button, ACTION_KEEP)) : []);
  }

  function filterDetails() {
    const extra = [];
    Array.from(live.headers).forEach(header => {
      const section = DETAILS.find(item => item.headings.has(teamOf(header)));
      const group = section && header.closest(cfg.GROUP);
      if (!group) return;
      const found = new Set();
      let labeled = false;
      const drop = Array.from(group.querySelectorAll(cfg.GROUP_ROW)).filter(row => {
        const label = row.querySelector('label');
        const known = label && labelsOf(label).find(value => section.keep.has(value));
        if (known) found.add(known);
        const leading = !label && !labeled;
        labeled = labeled || !!label;
        return !known && !leading;
      });
      if (found.size >= 2) extra.push(...drop); // otherwise fields are still loading: show everything
    });
    hide('details', extra);
  }

  // ── Lifecycle ──
  function reconcile() {
    const rows = treeRows();
    rememberIds(rows);
    [() => filterTree(rows), filterRail, filterHeader].forEach(guarded);
    if (live.titles.length || live.headers.length) [filterActions, filterUtilities, filterDetails].forEach(guarded);
    else ['actions', 'more', 'utilities', 'details'].forEach(section => hide(section, []));
    resumePending(rows);
  }

  /** One failing section must not stop the others. */
  function guarded(section) {
    try { section(); } catch (error) { NS.warn('Simple mode section skipped', error); }
  }

  function turnOff() {
    hidden.forEach((nodes, section) => hide(section, []));
    Array.from(live.shortcuts).forEach(root => root.remove());
  }

  let seen = '';
  function newLayout() {
    const now = enabled && [live.rows, live.links, live.titles, live.headers].map(list => list.length).join();
    const changed = !!now && now !== seen;
    seen = now;
    return changed;
  }

  NS.features.simpleMode = {
    start: () => {
      const byClass = name => document.getElementsByClassName(name);
      live = {
        rows: byClass('treeviewnode'), links: byClass(cfg.NAV_LINK_CLASS), titles: byClass(cfg.TITLE_CLASS),
        headers: byClass(cfg.GROUP_HEADER_CLASS), shortcuts: byClass('hpx-team-shortcuts'),
      };
      NS.settings.subscribe(settings => {
        teams = window.HPX_SETTINGS.cleanTeams(settings.ultimateTeams).map(label => ({ label, key: normalize(label) }));
        enabled = settings.ultimateMode === true;
        document.documentElement.toggleAttribute('data-hpx-simple', enabled);
        NS.core.watch.schedule(true);
      });
      NS.core.watch.add({ name: 'simple-mode', when: () => enabled, run: on => (on ? reconcile() : turnOff()), urgent: newLayout });
    },
  };
})();
