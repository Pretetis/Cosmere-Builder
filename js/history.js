// ============================================================
// Desfazer / refazer (Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z)
// Guarda fotos do personagem (sem o retrato e sem a aba aberta) a cada mudança:
// o app chama History.record() no fim de renderSidebar(). Carregar um save ou
// começar um personagem novo limpa o histórico (History.reset()).
// ============================================================

const History = (() => {
  const LIMIT = 80;
  let getSnapshot, restore, notify;
  let past = [], future = [], current = null, paused = false;

  function init(ctx) {
    ({ getSnapshot, restore, notify } = ctx);
    document.getElementById('btn-undo')?.addEventListener('click', undo);
    document.getElementById('btn-redo')?.addEventListener('click', redo);
    document.addEventListener('keydown', onKey);
    renderButtons();
  }

  function snap() { return JSON.stringify(getSnapshot()); }

  function reset() {
    past = []; future = [];
    current = getSnapshot ? snap() : null;
    renderButtons();
  }

  function record() {
    if (paused || !getSnapshot) return;
    const s = snap();
    if (current === null) { current = s; renderButtons(); return; }
    if (s === current) return;
    past.push(current);
    if (past.length > LIMIT) past.shift();
    future = [];
    current = s;
    renderButtons();
  }

  function apply(s) {
    paused = true;
    try { restore(JSON.parse(s)); } finally { paused = false; }
    renderButtons();
  }

  function undo() {
    if (!past.length) { notify('Nada para desfazer.'); return; }
    future.push(current);
    current = past.pop();
    apply(current);
  }

  function redo() {
    if (!future.length) { notify('Nada para refazer.'); return; }
    past.push(current);
    current = future.pop();
    apply(current);
  }

  function onKey(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const t = e.target;
    // Dentro de um campo de texto, Ctrl+Z é do próprio campo
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
  }

  function renderButtons() {
    const u = document.getElementById('btn-undo');
    const r = document.getElementById('btn-redo');
    if (u) { u.disabled = !past.length; u.title = `Desfazer (Ctrl+Z)${past.length ? ` · ${past.length}` : ''}`; }
    if (r) { r.disabled = !future.length; r.title = `Refazer (Ctrl+Y)${future.length ? ` · ${future.length}` : ''}`; }
  }

  return { init, record, reset, undo, redo, canUndo: () => past.length > 0, canRedo: () => future.length > 0 };
})();
