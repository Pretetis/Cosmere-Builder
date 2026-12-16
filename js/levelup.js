// Subir de nível guiado: ao subir, um quadro mostra o que o nível novo dá
// (atributo, perícias, talento, limites, vida) e depois uma lista flutuante
// acompanha o que falta gastar, até tudo estar distribuído.
// Recebe do app.js, em init(ctx): state, budget() (saldos), derivedStats(),
// testMode() e goTo(sectionId).
const LevelUp = (() => {
  let ctx = null;
  let active = null;          // { level } enquanto houver algo a distribuir deste nível
  let doneTimer = null;

  function init(c) { ctx = c; }

  const esc = t => String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

  // O que o nível `to` acrescenta em relação a `from`
  function gains(from, to, before, after) {
    const a = CosData.computePointsAtLevel(from), b = CosData.computePointsAtLevel(to);
    const tierOf = l => (CosData.LEVEL_TABLE.find(r => r.level === l) || {}).tier || 1;
    const out = [];
    const add = (icon, text) => out.push({ icon, text });
    if (b.totalAttr > a.totalAttr) add('◆', `+${b.totalAttr - a.totalAttr} ponto${b.totalAttr - a.totalAttr > 1 ? 's' : ''} de atributo`);
    if (b.totalPericia > a.totalPericia) add('●', `+${b.totalPericia - a.totalPericia} graduaç${b.totalPericia - a.totalPericia > 1 ? 'ões' : 'ão'} de perícia`);
    if (b.totalTalents > a.totalTalents) add('✦', `+${b.totalTalents - a.totalTalents} talento${b.totalTalents - a.totalTalents > 1 ? 's' : ''}`);
    if (b.totalFlex > a.totalFlex) add('✧', `+${b.totalFlex - a.totalFlex} ponto livre (perícia ou talento)`);
    if (b.maxPericiaRank > a.maxPericiaRank) add('▲', `Perícias podem chegar à graduação ${b.maxPericiaRank}`);
    if (from === 1 && to >= 2) add('▲', 'Atributos podem passar de 3 (máximo 5)');
    if (tierOf(to) > tierOf(from)) add('★', `Patamar ${tierOf(to)}`);
    if (after && before && after.maxHealth > before.maxHealth) add('♥', `Vida máxima ${before.maxHealth} → ${after.maxHealth}`);
    return out;
  }

  // Itens que ainda faltam distribuir
  function pendingItems() {
    const b = ctx.budget();
    const items = [];
    if (b.attr > 0) items.push({ key: 'attr', left: b.attr, label: `Atributo${b.attr > 1 ? 's' : ''}`, section: 'attr-section' });
    if (b.pericia > 0) items.push({ key: 'pericia', left: b.pericia, label: `Graduaç${b.pericia > 1 ? 'ões' : 'ão'} de perícia`, section: 'pericias-section' });
    if (b.flex > 0) items.push({ key: 'flex', left: b.flex, label: `Ponto${b.flex > 1 ? 's' : ''} livre${b.flex > 1 ? 's' : ''}`, section: 'level-section' });
    if (b.talento > 0) items.push({ key: 'talento', left: b.talento, label: `Talento${b.talento > 1 ? 's' : ''}`, section: 'talents-section', tree: true });
    if (b.expertise > 0) items.push({ key: 'expertise', left: b.expertise, label: `Especialidade${b.expertise > 1 ? 's' : ''}`, section: 'expertise-section' });
    return items;
  }

  function start(from, to, before) {
    if (!ctx || to <= from) return;
    const after = ctx.derivedStats();
    showModal(to, gains(from, to, before, after));
    active = { level: to };
    clearTimeout(doneTimer);
    refresh();
  }

  function showModal(level, list) {
    document.getElementById('levelup-modal')?.remove();
    const el = document.createElement('div');
    el.id = 'levelup-modal';
    el.className = 'levelup-modal';
    el.innerHTML = `
      <div class="levelup-card" role="dialog" aria-labelledby="levelup-title">
        <div class="levelup-badge">${level}</div>
        <h3 id="levelup-title">Nível ${level}!</h3>
        <ul class="levelup-gains">${list.map(g => `<li><span>${g.icon}</span>${esc(g.text)}</li>`).join('') || '<li><span>•</span>Sem pontos novos neste nível.</li>'}</ul>
        ${ctx.testMode() ? '<p class="levelup-note">Modo teste: dá para subir de novo sem gastar.</p>' : '<p class="levelup-note">Distribua tudo antes de subir de novo. A lista no canto mostra o que falta.</p>'}
        <button class="btn primary" id="levelup-go">Distribuir</button>
      </div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('visible'));
    const close = () => { el.classList.remove('visible'); setTimeout(() => el.remove(), 250); };
    el.querySelector('#levelup-go').addEventListener('click', () => {
      close();
      const first = pendingItems()[0];
      if (first) ctx.goTo(first.section);
    });
    el.addEventListener('click', e => { if (e.target === el) close(); });
  }

  // Chamado a cada renderSidebar: atualiza a lista do que falta
  function refresh() {
    if (!ctx) return;
    let box = document.getElementById('levelup-tracker');
    if (!active) { box?.remove(); return; }
    if (active.level !== ctx.state.profile.level) { active = null; box?.remove(); return; }
    const items = pendingItems();
    if (!box) {
      box = document.createElement('div');
      box.id = 'levelup-tracker';
      box.className = 'levelup-tracker';
      (document.getElementById('viewport') || document.body).appendChild(box);
    }
    if (!items.length) {
      box.classList.add('done');
      box.innerHTML = `<div class="lt-title">Nível ${active.level} completo ✓</div>`;
      clearTimeout(doneTimer);
      doneTimer = setTimeout(() => { active = null; box.remove(); }, 2600);
      return;
    }
    clearTimeout(doneTimer);
    box.classList.remove('done');
    box.innerHTML = `
      <div class="lt-head"><span class="lt-title">Nível ${active.level}: falta distribuir</span><button class="lt-close" title="Esconder">×</button></div>
      ${items.map(i => `<button class="lt-item" data-section="${i.section}"><b>${i.left}</b> ${esc(i.label)}<span>→</span></button>`).join('')}`;
    box.querySelector('.lt-close').addEventListener('click', () => { active = null; box.remove(); });
    box.querySelectorAll('.lt-item').forEach(b => b.addEventListener('click', () => ctx.goTo(b.dataset.section)));
  }

  return { init, start, refresh, gains, pendingItems, isActive: () => !!active };
})();
