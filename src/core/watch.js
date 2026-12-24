/**
 * The only page-wide MutationObserver. Features register a cheap `when` test
 * and a `run` reconcile; ticket rows and history items never trigger them.
 */
(function () {
  'use strict';
  const NS = window.__HPX;
  const MIN_INTERVAL_MS = 120;
  const tasks = [];
  let observer = null;
  let frame = 0;
  let timer = 0;
  let lastRun = 0;
  let dirty = false;
  let settled = 0;

  function run() {
    frame = 0;
    dirty = false;
    lastRun = performance.now();
    tasks.forEach(task => {
      try {
        const wanted = task.when();
        if (wanted || task.active) task.run(!!wanted);
        task.active = !!wanted;
      } catch (error) { NS.warn(task.name + ' reconcile failed', error); }
    });
  }

  function schedule(now) {
    if (frame) return;
    if (document.hidden) { dirty = true; return; }
    const wait = now === true ? 0 : lastRun + MIN_INTERVAL_MS - performance.now();
    if (wait > 0) {
      if (!timer) timer = setTimeout(() => { timer = 0; schedule(true); }, wait);
      return;
    }
    clearTimeout(timer);
    timer = 0;
    frame = requestAnimationFrame(run);
  }

  function onMutations(records) {
    if (frame) return;
    const { PASSIVE, OWN_UI } = NS.config.selectors;
    let relevant = false;
    let lastTarget = null;
    for (const record of records) {
      if (record.target === lastTarget) continue;
      lastTarget = record.target;
      if (lastTarget.closest && lastTarget.closest(PASSIVE + ',' + OWN_UI)) continue;
      relevant = true;
      break;
    }
    // Newly mounted navigation must be filtered before it is painted.
    if (relevant) schedule(tasks.some(task => task.urgent && task.urgent()));
  }

  NS.core.watch = {
    add: task => { tasks.push(task); if (observer) schedule(true); },
    schedule,
    start: () => {
      if (observer) return;
      observer = new MutationObserver(onMutations);
      observer.observe(document.documentElement, { childList: true, subtree: true });
      // Halo changes some panels by class or text only, which the observer does not see: look again after a click.
      document.addEventListener('click', () => {
        clearTimeout(settled);
        settled = setTimeout(schedule, 250);
      }, { capture: true, passive: true });
      ['popstate', 'hashchange', 'pageshow'].forEach(type => window.addEventListener(type, () => schedule(true)));
      if (window.navigation) window.navigation.addEventListener('currententrychange', () => schedule(true));
      document.addEventListener('visibilitychange', () => { if (!document.hidden && dirty) schedule(true); });
      schedule(true);
    },
  };
})();
