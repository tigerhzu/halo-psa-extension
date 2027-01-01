/** Dark mode: Halo ships a complete dark theme behind one class, so its light class is swapped for that one. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el } = NS;
  const cfg = NS.config.selectors.THEME;
  const WAS = 'data-hpx-theme-was';
  const MARK = 'data-hpx-dark-mail';
  const KEPT = 'data-hpx-keep-colours';
  /** The stylesheet inverts the whole mail; pictures are turned back here, where that stylesheet cannot reach. */
  const MAIL_CSS = 'body { padding: 5px 10px; } img, video { filter: invert(1) hue-rotate(180deg); }';
  const root = document.documentElement;
  const byClass = name => document.getElementsByClassName(name);
  const light = cfg.LIGHT.map(byClass);
  const mails = cfg.MAIL_CLASSES.map(byClass);
  const editors = byClass(cfg.EDITOR_CLASS);
  const all = lists => lists.flatMap(list => Array.from(list));
  // Halo rewrites the whole class when its layout changes; put ours back before that is painted.
  const observer = new MutationObserver(() => { all(light).forEach(darken); Array.from(editors).forEach(keepColours); });
  const observe = node => observer.observe(node, { attributes: true, attributeFilter: ['class'] });
  let enabled = false;

  function darken(node) {
    node.setAttribute(WAS, cfg.LIGHT.find(name => node.classList.contains(name)));
    node.classList.remove(...cfg.LIGHT);
    node.classList.add(cfg.DARK);
    node.classList.replace(cfg.TREE_LIGHT, cfg.TREE_DARK);
    observe(node);
  }

  /** The text being written keeps its own colours: the stylesheet inverts them as a whole. */
  function keepColours(editor) {
    const item = editor.closest('[' + WAS + ']') && editor.closest(cfg.EDITOR_ITEM);
    if (!item || item.classList.contains(cfg.KEEP_COLOURS)) return;
    item.classList.add(cfg.KEEP_COLOURS);
    item.setAttribute(KEPT, '');
    observe(item);
  }

  function mailRoot(frame) {
    try { return frame.contentDocument && frame.contentDocument.documentElement; } catch (error) { return null; }
  }

  function darkenMail(frame) {
    const page = mailRoot(frame);
    // Last child of <html>: Halo replaces the head and the body, never what follows them.
    if (!page || (page.lastElementChild && page.lastElementChild.hasAttribute(MARK)) || !frame.closest('[' + WAS + ']')) return;
    page.append(el('style', { [MARK]: true, text: MAIL_CSS }));
  }

  function reconcile() {
    NS.ui.shades.toggle(true);
    all(light).forEach(darken);
    Array.from(editors).forEach(keepColours);
    all(mails).forEach(darkenMail);
    // Dark before Halo paints, but never behind a page that has no dark theme.
    const themed = byClass(cfg.DARK).length > 0 || (!byClass(cfg.APP_CLASS).length && !cfg.UNTHEMED.test(location.pathname));
    root.toggleAttribute('data-hpx-dark-canvas', themed);
  }

  function restore() {
    observer.disconnect();
    NS.ui.shades.toggle(false);
    document.querySelectorAll('[' + WAS + ']').forEach(node => {
      const was = node.getAttribute(WAS);
      node.classList.replace(cfg.DARK, was);
      if (was === 'theme-light2') node.classList.replace(cfg.TREE_DARK, cfg.TREE_LIGHT); // the only theme with a light tree
      node.removeAttribute(WAS);
    });
    document.querySelectorAll('[' + KEPT + ']').forEach(node => { node.classList.remove(cfg.KEEP_COLOURS); node.removeAttribute(KEPT); });
    all(mails).map(mailRoot).forEach(page => page && page.querySelectorAll('[' + MARK + ']').forEach(node => node.remove()));
    root.removeAttribute('data-hpx-dark-canvas');
  }

  NS.ui.dark = {
    start: () => {
      NS.settings.subscribe(settings => {
        enabled = settings.darkMode === true;
        if (enabled) reconcile(); else restore();
      });
      NS.core.watch.add({
        name: 'dark', when: () => enabled, run: on => { if (on) reconcile(); }, urgent: () => enabled && light.some(list => list.length > 0),
      });
    },
  };
})();
