/** MAIN world: writes through the editor's own API so Halo's model is saved, not just the DOM. */
(function () {
  'use strict';
  const attempt = fn => { try { return fn() || null; } catch (error) { return null; } };

  function froala(el) {
    const box = el.closest('.fr-box');
    return (box && window.jQuery && attempt(() => window.jQuery(box).data('froala.editor'))) ||
      attempt(() => window.FroalaEditor.INSTANCES.find(item => {
        const node = item && (item.el || (item.$el && item.$el[0]));
        return node && (node === box || node.contains(el));
      }));
  }
  const tiny = el => attempt(() => window.tinymce.editors.find(item =>
    item.getBody() === el || (item.getContainer() && item.getContainer().contains(el))));

  function commitFroala(editor) {
    if (editor.undo && editor.undo.saveStep) editor.undo.saveStep();
    if (editor.events && editor.events.trigger) editor.events.trigger('contentChanged');
    return true;
  }

  function write(el, html) {
    const fr = froala(el);
    if (fr && fr.html && fr.html.set) { fr.html.set(html); return commitFroala(fr); }
    if (el.ckeditorInstance && el.ckeditorInstance.setData) { el.ckeditorInstance.setData(html); return true; }
    const mce = tiny(el);
    if (mce) { mce.setContent(html); if (mce.fire) mce.fire('change'); return true; }
    const model = attempt(() => window.angular.element(el).controller('ngModel'));
    if (!model || !model.$setViewValue) return false;
    model.$setViewValue(html);
    model.$render();
    attempt(() => window.angular.element(el).scope().$applyAsync());
    return true;
  }

  function insert(el, html) {
    const fr = froala(el);
    if (fr && fr.html && fr.html.insert) { fr.html.insert(html, true); return commitFroala(fr); }
    const mce = tiny(el);
    if (mce && mce.insertContent) { mce.insertContent(html); if (mce.fire) mce.fire('change'); return true; }
    el.focus();
    if (!(el.ownerDocument || document).execCommand('insertHTML', false, html)) return false;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  document.addEventListener('hpx:editor:write', event => {
    const { requestId, html, op } = event.detail || {};
    if (!requestId) return;
    let ok = false;
    try {
      const el = document.querySelector('[data-hpx-framework-write="1"]');
      ok = !!el && (op === 'insert' ? insert : write)(el, String(html == null ? '' : html));
    } catch (error) { ok = false; }
    document.dispatchEvent(new CustomEvent('hpx:editor:write-result', { detail: { requestId, ok } }));
  });
})();
