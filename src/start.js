/** document_start: colour and simple mode are ready before Halo paints. */
(function () {
  'use strict';
  const NS = window.__HPX;
  NS.ui.accent.start();
  NS.ui.dark.start();
  NS.ui.marks.start();
  NS.features.simpleMode.start();
  NS.loadSettings();
  NS.core.watch.start();
})();
