// ============================================================
// Busca de talentos: acha pelo nome (sem acento, sem maiúscula) e leva a câmera
// até o nó, trocando de aba se preciso. Abre pelo botão da lupa, por "/" ou Ctrl+K.
// O app informa os candidatos (só árvores visíveis para o personagem) e o goTo.
// ============================================================

const SkillSearch = (() => {
  const MAX_RESULTS = 12;
  let candidates, goTo, statusOf, clsColor;
  let panel, input, list, results = [], sel = 0;

  const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function init(ctx) {
    ({ candidates, goTo, statusOf, clsColor } = ctx);
    panel = document.getElementById('skill-search');
    input = document.getElementById('skill-search-input');
    list = document.getElementById('skill-search-results');
    document.getElementById('btn-search')?.addEventListener('click', () => (isOpen() ? close() : open()));
    input?.addEventListener('input', () => { sel = 0; update(); });
    input?.addEventListener('keydown', onInputKey);
    list?.addEventListener('mousedown', e => {
      const li = e.target.closest('[data-idx]');
      if (!li) return;
      e.preventDefault();
      pick(Number(li.dataset.idx));
    });
    document.addEventListener('keydown', e => {
      const t = e.target;
      const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        open();
      }
    });
    document.addEventListener('mousedown', e => {
      if (isOpen() && !panel.contains(e.target) && !e.target.closest('#btn-search')) close();
    });
  }

  function isOpen() { return panel && panel.classList.contains('open'); }

  function open() {
    if (!panel) return;
    panel.classList.add('open');
    input.value = '';
    sel = 0;
    update();
    setTimeout(() => input.focus(), 0);
  }

  function close() {
    panel?.classList.remove('open');
    input?.blur();
  }

  function search(q) {
    const nq = norm(q).trim();
    if (!nq) return [];
    const seen = new Set();
    const scored = [];
    for (const c of candidates()) {
      const n = norm(c.skill.name);
      const i = n.indexOf(nq);
      const ie = c.skill.en ? norm(c.skill.en).indexOf(nq) : -1;
      if (i < 0 && ie < 0) continue;
      // Mesmo talento em várias especializações: um resultado por trilha
      const key = c.skill.name + '|' + c.tree;
      if (seen.has(key)) continue;
      seen.add(key);
      const score = (i === 0 ? 0 : i > 0 ? 1 : 2) + (n.length - nq.length) / 100;
      scored.push({ ...c, score });
    }
    return scored.sort((a, b) => a.score - b.score).slice(0, MAX_RESULTS);
  }

  const STATUS = { unlocked: '✓ Comprado', available: 'Disponível', locked: 'Bloqueado' };

  function update() {
    results = search(input.value);
    if (!input.value.trim()) {
      list.innerHTML = '<li class="ss-hint">Digite o nome de um talento (em português ou inglês).</li>';
      return;
    }
    if (!results.length) {
      list.innerHTML = '<li class="ss-hint">Nenhum talento encontrado nas árvores deste personagem.</li>';
      return;
    }
    sel = Math.min(sel, results.length - 1);
    list.innerHTML = results.map((r, i) => {
      const st = statusOf(r.skill);
      const sub = r.skill.sub && r.skill.sub !== '-' && r.skill.sub !== r.skill.cls ? ` · ${esc(r.skill.sub)}` : '';
      return `<li data-idx="${i}" class="ss-item${i === sel ? ' sel' : ''}">
        <span class="ss-name">${esc(r.skill.name)}</span>
        <span class="ss-meta"><i style="background:${clsColor(r.tree)}"></i>${esc(r.tree)}${sub}</span>
        <span class="ss-status ${st}">${STATUS[st]}</span>
      </li>`;
    }).join('');
  }

  function onInputKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (!results.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % results.length; update(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + results.length) % results.length; update(); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(sel); }
  }

  function pick(i) {
    const r = results[i];
    if (!r) return;
    close();
    goTo(r.skill);
  }

  return { init, open, close, search };
})();
