(function () {
  'use strict';
  const NS = window.__HPX;
  const selectors = NS.config.selectors.SILVER;
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let appearance, active = false, motion, scheduled = 0;
  let changes, sizes, canvas, renderer, list;
  let observed = [];

  function lightningSettings(palette, level, motion) {
    const color = { titanium: '#89afff', pearl: '#516695', midnight: '#665bff' }[palette];
    return {
      color, lightMode: palette === 'pearl', motion,
      intensity: [0, .72, 1, 1.25][level], opacity: [0, .48, .94, 1][level],
      bolts: level === 3 ? 2 : 1, spread: 1.15, branches: level === 3 ? .8 : .5,
      xOffset: 0, angle: 0, size: 1, thickness: 1, glow: 1, speed: 1,
      flicker: .6, mouseInteraction: true, mouseStrength: 1, clickStrike: true,
      intro: true, fade: .14, paused: false,
    };
  }

  function unmount() {
    renderer?.destroy();
    renderer = null;
    canvas?.remove();
    canvas = null;
  }

  function observe(nodes) {
    if (nodes.length === observed.length && nodes.every((node, i) => node === observed[i])) return;
    sizes.disconnect();
    observed = nodes;
    for (const node of nodes) sizes.observe(node);
  }

  function place() {
    scheduled = 0;
    const hosts = selectors.TICKETS_ROUTE.test(location.pathname)
      ? [...document.querySelectorAll(selectors.LIST)] : [];
    const tables = hosts.flatMap(node => [...node.querySelectorAll(selectors.TABLE)]);
    const table = tables.find(node => node.offsetWidth && node.querySelector(selectors.BODY));
    const body = table?.querySelector(selectors.BODY);
    const last = body?.querySelectorAll(selectors.ROW);
    const row = last?.[last.length - 1];
    const details = hosts.length ? [...document.querySelectorAll(selectors.DETAIL)] : [];
    observe([...new Set([...hosts, ...tables, body, row, ...details].filter(Boolean))]);
    const host = !details.some(node => node.offsetWidth) && table?.closest(selectors.LIST);
    if (list !== host) {
      list?.removeAttribute('data-hpx-silver-list');
      list = host || null;
      list?.setAttribute('data-hpx-silver-list', '');
    }
    if (!host || !appearance.silverLightning) return unmount();

    // Some versions of Halo stretch the table body to the bottom of the page.
    // Use its last data row in that case, never draw over a scrollable list.
    const bounds = host.getBoundingClientRect();
    const grid = table.getBoundingClientRect();
    const bottom = Math.min(innerHeight, Math.max(bounds.bottom, grid.bottom));
    const left = Math.max(0, grid.left, bounds.left);
    const right = Math.min(innerWidth, grid.right, bounds.right);
    const top = Math.max(0, bounds.top, bottom - grid.bottom < 100 && row
      ? row.getBoundingClientRect().bottom : grid.bottom);
    if (right - left < 160 || bottom - top < 100 || body.scrollHeight > body.clientHeight + 1) {
      return unmount();
    }

    if (canvas?.parentNode !== host) {
      unmount();
      canvas = document.createElement('canvas');
      canvas.className = 'hpx-silver-lightning';
      canvas.setAttribute('aria-hidden', 'true');
      host.appendChild(canvas);
    }
    Object.assign(canvas.style, {
      top: top + 'px', left: left + 'px', width: right - left + 'px', height: bottom - top + 'px',
    });
    if (!renderer && !canvas.hasAttribute('data-static')) {
      renderer = NS.ui.createSilverLightning(canvas, lightningSettings(appearance.silverPalette,
        appearance.silverLightning, motion), target => host.contains(target) && !target.closest(selectors.INTERACTIVE));
      if (!renderer) canvas.setAttribute('data-static', '');
    }
  }

  function schedule() {
    if (!scheduled && changes) scheduled = requestAnimationFrame(place);
  }

  function stop() {
    cancelAnimationFrame(scheduled);
    scheduled = 0;
    changes?.disconnect();
    sizes?.disconnect();
    changes = sizes = null;
    observed = [];
    list?.removeAttribute('data-hpx-silver-list');
    list = null;
    window.removeEventListener('resize', schedule);
    window.removeEventListener('popstate', schedule);
    document.removeEventListener('scroll', schedule, true);
    unmount();
  }

  function update() {
    const nextMotion = appearance.silverMotion && !reduced.matches;
    root.toggleAttribute('data-hpx-silver-still', active && !nextMotion);
    if (nextMotion !== motion) unmount();
    motion = nextMotion;
    if (!active) return stop();
    if (!changes) {
      sizes = new ResizeObserver(schedule);
      const relevant = [selectors.LIST, selectors.TABLE, selectors.BODY, selectors.ROW, selectors.DETAIL].join(',');
      changes = new MutationObserver(records => {
        for (const record of records) {
          if (observed.includes(record.target) || observed.some(node => !node.isConnected)) return schedule();
          for (const node of record.addedNodes) {
            if (node.nodeType === 1 && (node.matches(relevant) || node.querySelector(relevant))) return schedule();
          }
        }
      });
      changes.observe(document.body, { childList: true, subtree: true });
      window.addEventListener('resize', schedule);
      window.addEventListener('popstate', schedule);
      document.addEventListener('scroll', schedule, true);
    }
    renderer?.refresh(lightningSettings(appearance.silverPalette, appearance.silverLightning, motion));
    schedule();
  }

  function apply(settings, quiet) {
    const enable = settings.theme === 'silver' && !quiet;
    if (settings.theme === 'silver') root.dataset.hpxSilver = settings.silverPalette;
    else root.removeAttribute('data-hpx-silver');
    if (enable === active && (!enable || (settings.silverPalette === appearance.silverPalette &&
      settings.silverMotion === appearance.silverMotion && settings.silverLightning === appearance.silverLightning))) return;
    active = enable;
    appearance = settings;
    if (active) reduced.addEventListener('change', update);
    else reduced.removeEventListener('change', update);
    update();
  }

  NS.ui.silver = { apply };
})();
