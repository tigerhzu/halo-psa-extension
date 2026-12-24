/** Team icons in the style of Halo's own rail: 24-unit grid, one stroke width, coloured by the surrounding text. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const SVG = 'http://www.w3.org/2000/svg';
  const PERSON = 'M8.5 11a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z M2 20.5v-1A5 5 0 0 1 7 14.5h2.5';
  const PATHS = {
    a: PERSON + 'M12.5 20.5l4.25-10 4.25 10M14 17.2h5.5',
    b: PERSON + 'M13.5 10.5v10h3.6a2.75 2.75 0 0 0 0-5.5h-3.6M13.5 10.5h3.1a2.25 2.25 0 0 1 0 4.5',
    c: PERSON + 'M21 12.2a4.7 5 0 1 0 0 6.6',
    security: 'M12 3l7.5 2.8v5.7c0 4.4-2.9 7.7-7.5 9.5-4.6-1.8-7.5-5.1-7.5-9.5V5.8ZM8.8 12l2.3 2.3 4.2-4.6',
  };

  NS.ui.icon = name => {
    const svg = document.createElementNS(SVG, 'svg');
    const path = document.createElementNS(SVG, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'hpx-icon');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', PATHS[name]);
    svg.append(path);
    return svg;
  };
})();
