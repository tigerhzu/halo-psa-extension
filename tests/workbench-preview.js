(function () {
  const NS = window.__HPX;
  NS.features.templates = {list(){return NS.config.templates;},insert(id,editor){const p=document.createElement('p');p.textContent=NS.config.templates.find(x=>x.id===id).content;editor.appendChild(p);}};
  NS.features.noteWindow = {open(){window.open('/src/editor-window/editor.html?preview=1&session=preview','_blank');}};
})();
