// Barra lateral no celular: vira uma gaveta que sobe de baixo, com abas
// (Personagem, Atributos, Perícias, Talentos, História, Ficha). A árvore continua
// visível em cima. No computador nada muda (as abas ficam escondidas).
const MobileDrawer = (() => {
  const TABS = [
    { key: 'char',  label: 'Personagem', sections: ['character-section', 'level-section', 'radiant-section', 'metalborn-section', 'spikes-section'] },
    { key: 'attr',  label: 'Atributos',  sections: ['attr-section', 'expertise-section'] },
    { key: 'per',   label: 'Perícias',   sections: ['pericias-section'] },
    { key: 'tal',   label: 'Talentos',   sections: ['talents-section', 'plan-section'] },
    { key: 'hist',  label: 'História',   sections: ['identity-section', 'gear-section', 'goals-section'] },
    { key: 'sheet', label: 'Ficha',      sections: ['sheet-section'] },
  ];
  const MQ = '(max-width: 768px)';
  let current = 'char';
  let onResize = () => {};
  let onCover = () => {};

  // Quanto da árvore a gaveta cobre (0 fechada, em tela cheia ou no computador)
  function coveredHeight() {
    const sb = document.getElementById('sidebar');
    const b = document.body.classList;
    if (!sb || !b.contains('has-drawer') || b.contains('drawer-full') || sb.classList.contains('closed')) return 0;
    return Math.max(0, window.innerHeight - sb.getBoundingClientRect().top);
  }
  const reportCover = () => onCover(coveredHeight());

  function init(ctx = {}) {
    if (ctx.onResize) onResize = ctx.onResize;
    if (ctx.onCover) onCover = ctx.onCover;
    const sidebar = document.getElementById('sidebar');
    if (!sidebar || document.getElementById('drawer-tabs')) return;
    for (const t of TABS) for (const id of t.sections) {
      const el = document.getElementById(id);
      if (el) el.dataset.drawerTab = t.key;
    }
    const bar = document.createElement('div');
    bar.id = 'drawer-tabs';
    bar.className = 'drawer-tabs';
    bar.setAttribute('role', 'tablist');
    bar.innerHTML = `
      <button class="drawer-grip" id="drawer-grip" aria-label="Expandir ou recolher a gaveta" title="Arraste para baixo para fechar; toque para expandir"><span></span></button>
      <div class="drawer-tab-row">${TABS.map(t => `<button class="drawer-tab" role="tab" data-tab="${t.key}">${t.label}</button>`).join('')}</div>`;
    // Alça e abas no topo da gaveta (ficam presas ao rolar)
    sidebar.prepend(bar);
    bar.querySelectorAll('.drawer-tab').forEach(b => b.addEventListener('click', () => select(b.dataset.tab)));

    // Toque na alça: meia altura ↔ tela cheia. Arrastar para baixo: fecha.
    const grip = bar.querySelector('#drawer-grip');
    let y0 = null, moved = false;
    grip.addEventListener('pointerdown', e => { y0 = e.clientY; moved = false; grip.setPointerCapture(e.pointerId); });
    grip.addEventListener('pointermove', e => {
      if (y0 == null) return;
      const dy = e.clientY - y0;
      if (Math.abs(dy) > 8) moved = true;
      if (dy > 0) sidebar.style.transform = `translateY(${dy}px)`;
    });
    grip.addEventListener('pointerup', e => {
      const dy = y0 == null ? 0 : e.clientY - y0;
      y0 = null;
      sidebar.style.transform = '';
      if (!moved) { document.body.classList.toggle('drawer-full'); return; }
      if (dy > 90) {
        if (document.body.classList.contains('drawer-full') && dy < 260) document.body.classList.remove('drawer-full');
        else { document.body.classList.remove('drawer-full'); document.getElementById('sidebar-toggle')?.click(); }
      } else if (dy < -60) document.body.classList.add('drawer-full');
    });
    grip.addEventListener('pointercancel', () => { y0 = null; sidebar.style.transform = ''; });

    // Abrir, fechar ou expandir a gaveta muda o que a árvore tem de espaço
    sidebar.addEventListener('transitionend', e => { if (e.target === sidebar) reportCover(); });
    new MutationObserver(reportCover).observe(sidebar, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(reportCover).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', reportCover);

    const mq = window.matchMedia(MQ);
    const apply = () => {
      document.body.classList.toggle('has-drawer', mq.matches);
      select(current);
      onResize();
      reportCover();
    };
    mq.addEventListener ? mq.addEventListener('change', apply) : mq.addListener(apply);
    apply();
  }

  function select(key) {
    if (!TABS.some(t => t.key === key)) key = 'char';
    current = key;
    document.querySelectorAll('#drawer-tabs .drawer-tab').forEach(b => {
      const on = b.dataset.tab === key;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('#sidebar [data-drawer-tab]').forEach(el => el.classList.toggle('drawer-on', el.dataset.drawerTab === key));
    const sb = document.getElementById('sidebar');
    if (sb && document.body.classList.contains('has-drawer')) sb.scrollTop = 0;
  }

  // Mostra a aba que contém a seção (usado por "falta distribuir" e afins)
  function showSection(id) {
    const t = TABS.find(t => t.sections.includes(id));
    if (t) select(t.key);
  }

  return { init, select, showSection, current: () => current, coveredHeight };
})();
