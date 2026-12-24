/** document_idle: starts the tools. One failing tool never blocks the others. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { statusNotes, templates, cc, timeTaken, timesheet, ticketReader, categoryPicker } = NS.features;
  const actions = document.getElementsByClassName('newaction');
  [statusNotes, templates, cc, timeTaken, timesheet, ticketReader, categoryPicker, NS.ui.control].forEach(tool => {
    try { tool.start(); } catch (error) { NS.warn('Tool failed to start', error); }
  });
  NS.core.watch.add({ name: 'status-notes', when: () => actions.length > 0, run: statusNotes.reconcile });
})();
