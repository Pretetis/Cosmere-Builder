// Tabela Metálica (Mistborn): escolha do caminho Metalnascido e dos metais,
// em dois passos (caminho → anéis Alomântico/Feruquímico).
// O estado e os redesenhos vêm do app.js via init().
const MetalTable = (() => {
  let state, notify, eraBlockReason, races, clsColor, renderSidebar, renderClassTabs, triggerTabSlide, rebuildTree;

  function init(ctx) {
    ({ state, notify, eraBlockReason, races, clsColor, renderSidebar, renderClassTabs, triggerTabSlide, rebuildTree } = ctx);
  }

  // ---- TABELA METÁLICA (escolha do caminho Metalnascido e dos metais) ----
  const PATH_BLURB = {
    'Brumoso':          'Um único poder alomântico, dominado como ninguém.',
    'Nascido da Bruma': 'Todos os poderes alomânticos, treinados em pares.',
    'Feruquemista':     'Todas as mentemetais — o legado dos Guardadores de Terris.',
    'Ferroso':          'Mestre de uma única mentemetal.',
    'Duplonato':        'Um poder alomântico e um feruquímico, que podem se combinar.',
  };

  const CATEGORY_ORDER_APP = {
    allo: ['Físico', 'Mental', 'Temporal', 'Aprimoramento', 'Divino'],
    feru: ['Físico', 'Cognitivo', 'Híbrido', 'Espiritual', 'Divino'],
  };

  let draft = null;

  function pathBlock(pathName) {
    const path = CosData.METALBORN_PATHS[pathName];
    if (!path) return 'Caminho desconhecido';
    if (!path.ancestries.includes(state.profile.race)) {
      return `Requer ${path.ancestries.map(r => races[r].name).join(' ou ')}`;
    }
    return eraBlockReason(path.era);
  }

  function metalsForArt(art) {
    return CosData.METALS.filter(m => CosData.eraAllows(m[art].era, state.profile.era));
  }

  function needs(pathName) {
    const p = CosData.METALBORN_PATHS[pathName];
    return { allo: p.allo, feru: p.feru };
  }

  function show() {
    if (state.profile.metalborn && state.profile.metalborn.locked) {
      notify('O caminho Metalnascido já foi despertado — só um Reset o redefine.');
      return;
    }
    const cur = state.profile.metalborn;
    draft = cur ? { path: cur.path, allo: [...(cur.allo || [])], feru: [...(cur.feru || [])] } : { path: null, allo: [], feru: [] };
    let overlay = document.getElementById('metal-table');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'metal-table';
      document.body.appendChild(overlay);
    }
    render();
    // Reflow em vez de requestAnimationFrame: com a aba em segundo plano o rAF
    // atrasa e reabria a tabela depois de confirmada
    void overlay.offsetWidth;
    overlay.classList.add('visible');
  }

  function hide() {
    document.getElementById('metal-table')?.classList.remove('visible');
  }

  function ringHtml(art) {
    const n = needs(draft.path)[art];
    const available = metalsForArt(art);
    const all = n === 'all';
    const selected = draft[art];
    const order = CATEGORY_ORDER_APP[art];
    const metals = [...CosData.METALS].sort((a, b) => {
      const ca = order.indexOf(a[art].category), cb = order.indexOf(b[art].category);
      return ca !== cb ? ca - cb : CosData.METALS.indexOf(a) - CosData.METALS.indexOf(b);
    });
    const N = metals.length;
    const size = 440, cx = size / 2, R = 172;
    const nodes = metals.map((m, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i / N);
      const x = cx + Math.cos(a) * R, y = cx + Math.sin(a) * R;
      const ok = available.includes(m);
      const sel = all ? ok : selected.includes(m.key);
      const info = m[art];
      const title = `${m.name} — ${info.effect}\n${art === 'allo' ? info.misting : info.ferring} · ${info.category} · ${CosData.ERA_LABEL[info.era]}${ok ? '' : ' (indisponível nesta era)'}`;
      return `<button class="mt-metal ${sel ? 'selected' : ''} ${ok ? '' : 'unavailable'} ${all ? 'fixed' : ''}"
          style="left:${x}px;top:${y}px;--metal-color:${m.color}" data-art="${art}" data-key="${m.key}" title="${title}">
          <img src="${m.svg}" alt=""><span>${m.name}</span></button>`;
    }).join('');
    const pick = selected.map(k => CosData.getMetal(k)).filter(Boolean)[0];
    const center = all
      ? `<div class="mt-center-title">${art === 'allo' ? 'Alomancia' : 'Feruquemia'}</div><div class="mt-center-sub">todos os poderes da era</div>`
      : pick
        ? `<img src="${pick.svg}" alt="" style="--metal-color:${pick.color}"><div class="mt-center-title">${pick.name}</div>
           <div class="mt-center-sub">${art === 'allo' ? pick.allo.misting : pick.feru.ferring}</div>
           <div class="mt-center-effect">${pick[art].effect}</div>`
        : `<div class="mt-center-title">${art === 'allo' ? 'Alomancia' : 'Feruquemia'}</div><div class="mt-center-sub">escolha um metal</div>`;
    return `<div class="mt-ring-wrap">
      <div class="mt-ring-label">${art === 'allo' ? 'Tabela Alomântica' : 'Tabela Feruquímica'}</div>
      <div class="mt-ring" style="width:${size}px;height:${size}px">
        <svg class="mt-ring-svg" viewBox="0 0 ${size} ${size}"><circle cx="${cx}" cy="${cx}" r="${R}" />
          <circle cx="${cx}" cy="${cx}" r="${R - 46}" class="inner"/></svg>
        ${nodes}
        <div class="mt-center">${center}</div>
      </div></div>`;
  }

  function render() {
    const overlay = document.getElementById('metal-table');
    const paths = Object.keys(CosData.METALBORN_PATHS);
    const step2 = !!draft.path;
    const n = step2 ? needs(draft.path) : null;
    const ready = step2 && (n.allo === 'all' || n.allo === draft.allo.length) && (n.feru === 'all' || n.feru === draft.feru.length);
    overlay.innerHTML = `
      <div class="mt-mist"></div>
      <button class="mt-close" aria-label="Fechar">&times;</button>
      <div class="mt-content">
        <div class="mt-kicker">${step2 ? 'Passo 2 de 2' : 'Passo 1 de 2'}</div>
        <h2 class="mt-title">${step2 ? 'Escolha seus metais' : 'Escolha seu caminho Metalnascido'}</h2>
        <p class="mt-subtitle">${step2
          ? 'Os poderes começam nascentes. Complete o objetivo de cada um na árvore para liberar seus talentos.'
          : 'Caminhos Metalnascidos são exclusivos: depois de comprar o talento-chave, não há volta.'}</p>
        ${!step2 ? `<div class="mt-paths">
          ${paths.map(p => {
            const block = pathBlock(p);
            const info = CosData.METALBORN_PATHS[p];
            return `<button class="mt-path ${block ? 'blocked' : ''}" data-path="${p}" style="--path-color:${clsColor(p)}">
              <div class="mt-path-name">${p}</div>
              <div class="mt-path-en">${info.en} · ${CosData.ERA_LABEL[info.era]}</div>
              <div class="mt-path-desc">${PATH_BLURB[p] || ''}</div>
              <div class="mt-path-key">Talento-chave: ${info.key}</div>
              ${block ? `<div class="mt-path-block">${block}</div>` : ''}
            </button>`;
          }).join('')}
        </div>` : `<div class="mt-rings">
          ${n.allo ? ringHtml('allo') : ''}
          ${n.feru ? ringHtml('feru') : ''}
        </div>
        <div class="mt-actions">
          <button class="btn mt-back">Voltar</button>
          <button class="btn primary mt-confirm" ${ready ? '' : 'disabled'}>Confirmar ${draft.path}</button>
        </div>`}
      </div>`;

    overlay.querySelector('.mt-close').addEventListener('click', hide);
    overlay.querySelectorAll('.mt-path').forEach(btn => btn.addEventListener('click', () => {
      const block = pathBlock(btn.dataset.path);
      if (block) { notify(block); return; }
      draft.path = btn.dataset.path;
      const nn = needs(draft.path);
      draft.allo = nn.allo === 'all' ? metalsForArt('allo').map(m => m.key) : draft.allo.slice(0, nn.allo || 0);
      draft.feru = nn.feru === 'all' ? metalsForArt('feru').map(m => m.key) : draft.feru.slice(0, nn.feru || 0);
      render();
    }));
    overlay.querySelectorAll('.mt-metal').forEach(btn => btn.addEventListener('click', () => {
      const art = btn.dataset.art;
      if (needs(draft.path)[art] === 'all') return;
      if (btn.classList.contains('unavailable')) { notify('Metal indisponível na era escolhida'); return; }
      draft[art] = [btn.dataset.key];
      render();
    }));
    overlay.querySelector('.mt-back')?.addEventListener('click', () => { draft.path = null; render(); });
    overlay.querySelector('.mt-confirm')?.addEventListener('click', () => {
      state.profile.metalborn = { path: draft.path, allo: draft.allo, feru: draft.feru, locked: false };
      hide();
      state.activeClass = draft.path;
      renderSidebar();
      renderClassTabs();
      triggerTabSlide(() => rebuildTree());
    });
  }

  return { init, show, hide };
})();
