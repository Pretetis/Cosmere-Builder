// Especialidades (cap. 3 do livro): seção da barra lateral.
// Regra: na criação, até 2 culturais + 1 por ponto de Intelecto; cada aumento de
// Intelecto dá outra. Talentos e recompensas podem dar mais (campo "Extras").
// profile.expertises = [{ name, kind }], profile.expertiseBonus = número de extras.
const Expertises = (() => {
  let state, effectiveAttributes, onChange = () => {};

  function init(ctx) {
    ({ state, effectiveAttributes } = ctx);
    if (ctx.onChange) onChange = ctx.onChange;
  }

  const esc = t => String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const KINDS = () => CosData.EXPERTISE_KINDS;
  // Assinatura do que está desenhado: a seção só se refaz quando algo mudou por fora
  // (desfazer, outro personagem, Intelecto); digitar não refaz (o clique seguinte não se perde)
  let lastSig = '';
  const sig = () => JSON.stringify([normalize(state.profile.expertises), slots().total, CosData.getSetting()]);

  function normalize(list) {
    return (Array.isArray(list) ? list : [])
      .map(e => ({ name: String(e?.name || '').trim(), kind: KINDS()[e?.kind] ? e.kind : 'cultural' }));
  }

  // Quantas o personagem tem direito: 2 culturais + Intelecto + extras
  function slots() {
    const int = Math.max(0, (effectiveAttributes().intelecto) || 0);
    const bonus = Math.max(0, Number(state.profile.expertiseBonus) || 0);
    return { cultural: 2, int, bonus, total: 2 + int + bonus };
  }

  // Só as preenchidas contam
  function chosen() { return normalize(state.profile.expertises).filter(e => e.name); }

  // Saldo: >0 faltam escolher, <0 passou do limite
  function pending() { return slots().total - chosen().length; }

  function has(kind, name) {
    const n = String(name || '').trim().toLowerCase();
    return !!n && chosen().some(e => e.kind === kind && e.name.toLowerCase() === n);
  }

  function datalists() {
    const setting = CosData.getSetting();
    return Object.keys(KINDS()).map(k =>
      `<datalist id="exp-sug-${k}">${CosData.expertiseSuggestions(k, setting).map(n => `<option value="${esc(n)}">`).join('')}</datalist>`).join('');
  }

  // force: redesenha mesmo com um campo da seção em foco (ações da própria seção)
  function render(force = false) {
    const box = document.getElementById('expertise-list');
    if (!box) return;
    const p = state.profile;
    p.expertises = normalize(p.expertises);
    const sl = slots(), left = pending();
    const cnt = document.getElementById('expertise-count');
    if (cnt) {
      cnt.textContent = `(${chosen().length}/${sl.total})`;
      cnt.classList.toggle('warn', left !== 0);
    }
    // Não redesenha enquanto o jogador digita aqui (o foco ficaria perdido)
    if (!force && box.dataset.ready && sig() === lastSig) {
      updateStatus(box);
      return;
    }
    box.dataset.ready = '1';
    const kinds = KINDS();
    box.innerHTML = `
      <p class="exp-hint">2 culturais + Intelecto (${sl.int})${sl.bonus ? ` + ${sl.bonus} extra${sl.bonus > 1 ? 's' : ''}` : ''} = <b>${sl.total}</b>. Cada ponto novo de Intelecto dá mais uma.</p>
      <div class="exp-status"></div>
      <div class="exp-rows">
        ${p.expertises.map((e, i) => `
        <div class="exp-row" data-i="${i}">
          <select class="exp-kind" aria-label="Tipo">${Object.entries(kinds).map(([k, l]) => `<option value="${k}"${k === e.kind ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <input type="text" class="exp-name" value="${esc(e.name)}" list="exp-sug-${e.kind}" placeholder="${e.kind === 'cultural' ? 'Ex.: Alethiano' : e.kind === 'arma' ? 'Ex.: Lança Longa' : e.kind === 'armadura' ? 'Ex.: Couro' : 'Nome'}">
          <button class="exp-del" title="Remover">×</button>
        </div>`).join('')}
      </div>
      <div class="exp-actions">
        <button class="radiant-choose-btn exp-add" id="exp-add">+ Especialidade</button>
        <label class="exp-bonus" title="Especialidades a mais dadas por talentos, recompensas ou treinamento">Extras <input type="number" id="exp-bonus" min="0" max="20" value="${sl.bonus}"></label>
      </div>
      ${datalists()}`;
    updateStatus(box);
    lastSig = sig();

    const rowOf = el => p.expertises[+el.closest('.exp-row').dataset.i];
    box.querySelectorAll('.exp-name').forEach(el => {
      el.addEventListener('input', () => { rowOf(el).name = el.value; lastSig = sig(); refreshCount(); });
      el.addEventListener('change', () => { rowOf(el).name = el.value.trim(); lastSig = sig(); onChange(); });
    });
    box.querySelectorAll('.exp-kind').forEach(el => el.addEventListener('change', () => {
      rowOf(el).kind = el.value; render(true); onChange();
    }));
    box.querySelectorAll('.exp-del').forEach(el => el.addEventListener('click', () => {
      p.expertises.splice(+el.closest('.exp-row').dataset.i, 1); render(true); onChange();
    }));
    box.querySelector('#exp-add').addEventListener('click', () => {
      const culturals = p.expertises.filter(e => e.kind === 'cultural').length;
      p.expertises.push({ name: '', kind: culturals < 2 ? 'cultural' : 'utilidade' });
      render(true);
      box.querySelector('.exp-row:last-child .exp-name')?.focus();
    });
    box.querySelector('#exp-bonus').addEventListener('change', e => {
      p.expertiseBonus = Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0));
      render(true); onChange();
    });
  }

  function refreshCount() {
    const cnt = document.getElementById('expertise-count');
    const sl = slots();
    if (cnt) { cnt.textContent = `(${chosen().length}/${sl.total})`; cnt.classList.toggle('warn', pending() !== 0); }
    const box = document.getElementById('expertise-list');
    if (box) updateStatus(box);
  }

  function updateStatus(box) {
    const el = box.querySelector('.exp-status');
    if (!el) return;
    const left = pending();
    const cult = chosen().filter(e => e.kind === 'cultural').length;
    const msgs = [];
    if (left > 0) msgs.push(`<span class="warn">Falta${left > 1 ? 'm' : ''} escolher ${left}.</span>`);
    if (left < 0) msgs.push(`<span class="warn">${-left} a mais do que o permitido.</span>`);
    if (!cult && chosen().length) msgs.push('<span class="note">Nenhuma cultural: na criação você pode escolher até duas.</span>');
    if (!msgs.length) msgs.push('<span class="ok">Tudo escolhido.</span>');
    el.innerHTML = msgs.join(' ');
  }

  // Texto curto para as fichas: "Alethiano, Viajante · Lança Longa (arma)"
  function sheetList() {
    return chosen().map(e => ({ ...e, label: KINDS()[e.kind] }));
  }

  return { init, render, slots, pending, chosen, has, normalize, sheetList };
})();
